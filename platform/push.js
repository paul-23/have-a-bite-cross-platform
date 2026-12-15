import { noticeText } from '../src/i18n/notice.js';
import { ui } from './language.js';
import { sign } from 'node:crypto';
import { connect } from 'node:http2';
import webPush from 'web-push';
import { createWebPush, webPushReason } from './web-push.js';

const timeout = () => AbortSignal.timeout(10_000);
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function jwt(header, claims, algorithm, key) {
  const input = b64(header) + '.' + b64(claims);
  const signature = sign(algorithm, Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' });
  return input + '.' + signature.toString('base64url');
}

export function webSubscription(data) {
  if (!data || typeof data.endpoint !== 'string' || data.endpoint.length > 2300) throw Error('Suscripción no válida.');
  const url = new URL(data.endpoint);
  const known = ['fcm.googleapis.com', 'updates.push.services.mozilla.com', 'web.push.apple.com', 'wns.windows.com'];
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash
    || !known.some(host => url.hostname === host || url.hostname.endsWith('.' + host))
    || !/^[\w-]{87}$/.test(data.keys?.p256dh) || !/^[\w-]{22}$/.test(data.keys?.auth)) {
    throw Error('Suscripción no válida.');
  }
  return { endpoint: url.href, keys: { p256dh: data.keys.p256dh, auth: data.keys.auth } };
}

export function createPush(store, env = process.env) {
  const fcm = env.FCM_SERVICE_ACCOUNT_JSON ? JSON.parse(env.FCM_SERVICE_ACCOUNT_JSON) : null;
  const apns = env.APNS_KEY && env.APNS_KEY_ID && env.APPLE_TEAM_ID && {
    key: env.APNS_KEY.replaceAll('\\n', '\n'), keyId: env.APNS_KEY_ID, team: env.APPLE_TEAM_ID,
    topic: env.APNS_TOPIC || 'com.haveabite.games',
    host: env.APNS_SANDBOX === 'true' ? 'https://api.sandbox.push.apple.com' : 'https://api.push.apple.com'
  };
  const vapid = createWebPush(env);
  const config = {
    android: !!fcm, ios: !!apns, web: !!vapid,
    vapidKey: vapid?.publicKey ?? null
  };
  let googleToken, googleRequest, appleToken;

  async function fcmAccess() {
    if (googleToken?.expires > Date.now()) return googleToken.value;
    if (!googleRequest) {
      const now = Math.floor(Date.now() / 1000);
      const endpoint = 'https://oauth2.googleapis.com/token';
      const assertion = jwt({ alg: 'RS256', typ: 'JWT' }, {
        iss: fcm.client_email, scope: 'https://www.googleapis.com/auth/firebase.messaging', aud: endpoint,
        iat: now, exp: now + 3600
      }, 'RSA-SHA256', fcm.private_key);
      googleRequest = fetch(endpoint, {
        method: 'POST', signal: timeout(),
        body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion })
      }).then(async response => {
        if (!response.ok) throw Error('FCM no autorizó el envío.');
        const token = await response.json();
        googleToken = { value: token.access_token, expires: Date.now() + (token.expires_in - 60) * 1000 };
        return googleToken.value;
      }).finally(() => { googleRequest = null; });
    }
    return googleRequest;
  }

  async function sendFcm(endpoint, payload) {
    const response = await fetch('https://fcm.googleapis.com/v1/projects/' + encodeURIComponent(fcm.project_id) + '/messages:send', {
      method: 'POST', signal: timeout(),
      headers: { authorization: 'Bearer ' + await fcmAccess(), 'content-type': 'application/json' },
      body: JSON.stringify({ message: {
        token: endpoint, notification: { title: payload.title, body: payload.body },
        android: { priority: 'high', ttl: payload.ttl + 's',
          notification: { tag: payload.tag, channel_id: 'partidas', default_sound: true } }, data: { url: payload.url }
      } })
    });
    if (response.ok) return false;
    const details = await response.json().catch(() => null);
    if (details?.error?.details?.some(item => item.errorCode === 'UNREGISTERED')) return true;
    throw Error('Firebase rechazó el envío.');
  }

  function sendApns(endpoint, payload) {
    const now = Math.floor(Date.now() / 1000);
    if (!appleToken || now - appleToken.time >= 3000) {
      appleToken = {
        time: now,
        value: jwt({ alg: 'ES256', kid: apns.keyId }, { iss: apns.team, iat: now }, 'sha256', apns.key)
      };
    }
    return new Promise((resolve, reject) => {
      const client = connect(apns.host);
      const timer = setTimeout(() => client.destroy(Error('APNs sin respuesta.')), 10_000);
      const finish = (error, expired) => {
        clearTimeout(timer);
        client.close();
        if (error) reject(error);
        else resolve(expired);
      };
      client.once('error', finish);
      const request = client.request({
        ':method': 'POST', ':path': '/3/device/' + endpoint,
        authorization: 'bearer ' + appleToken.value, 'apns-topic': apns.topic, 'apns-push-type': 'alert',
        'apns-expiration': String(now + payload.ttl), 'apns-collapse-id': payload.tag
      });
      let status;
      request.on('response', headers => { status = headers[':status']; });
      request.once('error', finish);
      request.resume();
      request.once('end', () => {
        if (status !== 410 && (status < 200 || status >= 300 || !status)) finish(Error('Apple rechazó el envío.'));
        else finish(null, status === 410);
      });
      request.end(JSON.stringify({ aps: { alert: { title: payload.title, body: payload.body }, sound: 'default' }, url: payload.url }));
    });
  }

  async function send(subscription, notice) {
    const { kind, endpoint } = subscription;
    if (!config[kind]) return false;
    const inbox = ['friend_request', 'invite', 'test', 'finish', 'report'].includes(notice.type);
    const url = inbox ? '/?notifications=1' : '/invite-' + notice.game + '.html?room=' + notice.room;
    const tag = notice.type === 'invite' ? 'invite-' + notice.id
      : inbox ? notice.id : notice.game + '-' + notice.room + '-' + notice.type;
    const ttl = notice.type === 'test' ? 60 : notice.type === 'invite' ? 300 : notice.type === 'turn' ? 24 : 3600;
    let expired = false;
    try {
      const { language, ...registration } = JSON.parse(subscription.data || '{}');
      const payload = { title: 'Have a Bite', body: noticeText(notice.text, ui(language)), url, tag, ttl };
      if (kind === 'android' && fcm) expired = await sendFcm(endpoint, payload);
      if (kind === 'ios' && apns) expired = await sendApns(endpoint, payload);
      if (kind === 'web' && vapid) {
        await webPush.sendNotification(registration, JSON.stringify(payload), {
          TTL: ttl,
          urgency: notice.type === 'finish' ? 'normal' : 'high', timeout: 10_000,
          ...vapid.options(registration.endpoint)
        });
      }
    } catch (error) {
      expired = kind === 'web' && [404, 410].includes(error.statusCode);
      if (!expired) throw error;
    }
    if (expired) await store.unsubscribe(kind, endpoint, notice.profile);
    return !expired;
  }

  return {
    config,
    async deliver(notice, isVisible = () => false) {
      if (!config.android && !config.ios && !config.web) return;
      for (const subscription of await store.subscriptions(notice.profile)) {
        if (isVisible()) return;
        void send(subscription, notice).catch(error => console.warn('Entrega push fallida', {
          kind: subscription.kind, reason: subscription.kind === 'web' ? webPushReason(error) : undefined,
          status: Number.isInteger(error.statusCode) ? error.statusCode : undefined
        }));
      }
    },
    async test(profile, registration) {
      const subscription = (await store.subscriptions(profile)).find(item =>
        item.kind === registration.kind && item.endpoint === registration.endpoint);
      if (!subscription) return false;
      return send(subscription, { profile, id: 'test-' + Date.now(), type: 'test', text: 'Has recibido un aviso de prueba.' });
    }
  };
}
