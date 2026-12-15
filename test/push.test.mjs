import assert from 'node:assert/strict';
import test from 'node:test';
import webPush from 'web-push';
import { createPublicKey, randomBytes, verify } from 'node:crypto';
import { createWebPush, webPushReason } from '../platform/web-push.js';
import { createPush, webSubscription } from '../platform/push.js';

test('Web Push de Apple conserva las invitaciones como acciones de bandeja y prueba solo el dispositivo propio', async t => {
  const data = webSubscription({ endpoint: 'https://web.push.apple.com/test',
    keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) }
  });
  const record = { kind: 'web', endpoint: data.endpoint, data: JSON.stringify(data) };
  const unsubscribed = [];
  const store = {
    subscriptions: async id => id === 'perfil' ? [record] : [],
    unsubscribe: async (...args) => unsubscribed.push(args)
  };
  const keys = webPush.generateVAPIDKeys();
  const messages = [];
  let failure;
  t.mock.method(webPush, 'sendNotification', async (_subscription, json, options) => {
    messages.push({ payload: JSON.parse(json), options });
    if (failure) throw Object.assign(Error('Rechazado'), { statusCode: failure });
  });
  const push = createPush(store, {
    VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:avisos@example.com'
  });
  await push.deliver({ type: 'invite', id: 'primera', profile: 'perfil', game: 'secuencia', room: 'ABC234', text: 'Invitación' });
  assert.equal(messages[0].payload.url, '/?notifications=1');
  assert.equal(messages[0].payload.tag, 'invite-primera');
  assert.equal(messages[0].options.urgency, 'high');
  assert.equal(messages[0].options.TTL, 300);
  const { kind, endpoint } = record;
  assert.equal(await push.test('otro perfil', { kind, endpoint }), false);
  assert.equal(messages.length, 1);
  assert.equal(await push.test('perfil', { kind, endpoint }), true);
  assert.equal(messages[1].payload.body, 'Has recibido un aviso de prueba.');
  assert.equal(messages[1].options.TTL, 60);
  failure = 403;
  await assert.rejects(push.test('perfil', { kind, endpoint }), { statusCode: 403 });
  assert.deepEqual(unsubscribed, []);
  failure = 410;
  assert.equal(await push.test('perfil', { kind, endpoint }), false);
  assert.deepEqual(unsubscribed, [[kind, endpoint, 'perfil']]);
});

test('Los avisos móviles abren todas las mesas y rechazan destinos externos', async () => {
  const { notificationPath } = await import('../src/notifications.js');
  const { createGames } = await import('../platform/games.js');
  const origin = 'https://example.com';
  const games = Object.fromEntries(Object.keys(createGames()).map(id => [id, origin + '/' + id + '/']));
  for (const id of Object.keys(games)) {
    assert.equal(notificationPath('/invite-' + id + '.html?room=ABC234', origin, games), true);
  }
  assert.equal(notificationPath('/?notifications=1', origin, games), true);
  assert.equal(notificationPath('//other.example.com/invite-mind.html?room=ABC234', origin, games), false);
  assert.equal(notificationPath('/invite-mind.html?room=ABC234&other=1', origin, games), false);
});

test('Safari reutiliza la firma por origen y cifra cada mensaje por separado con la clave correcta', t => {
  const keys = webPush.generateVAPIDKeys();
  const warnings = [];
  t.mock.method(console, 'warn', message => warnings.push(message));
  const now = Math.floor(Date.now() / 1000);
  let time = now;
  t.mock.method(Date, 'now', () => time * 1000);
  const vapid = createWebPush({
    VAPID_PRIVATE_KEY: ' ' + keys.privateKey + '=\n',
    VAPID_PUBLIC_KEY: webPush.generateVAPIDKeys().publicKey,
    VAPID_SUBJECT: 'https://localhost',
    RENDER_EXTERNAL_URL: 'https://have-a-bite-cross-platform.onrender.com'
  });
  assert.equal(vapid.publicKey, keys.publicKey);
  assert.equal(warnings.length, 1);
  assert.ok(!warnings[0].includes(keys.privateKey));
  const origin = 'https://web.push.apple.com';
  const registration = { endpoint: origin + '/demo', keys: {
    p256dh: webPush.generateVAPIDKeys().publicKey, auth: randomBytes(16).toString('base64url')
  } };
  const make = () => webPush.generateRequestDetails(registration, 'mensaje', vapid.options(registration.endpoint));
  const request = make();
  assert.equal(request.headers['Content-Encoding'], 'aes128gcm');
  const [, token, key] = /^vapid t=([\w.-]+), k=([\w-]+)$/.exec(request.headers.Authorization);
  assert.equal(key, keys.publicKey);
  const [header, claims, signature] = token.split('.');
  const decoded = JSON.parse(Buffer.from(claims, 'base64url'));
  assert.equal(decoded.aud, origin);
  assert.equal(decoded.sub, 'https://have-a-bite-cross-platform.onrender.com/');
  assert.ok(decoded.exp > now + 3600 && decoded.exp < now + 86400);
  const point = Buffer.from(key, 'base64url');
  const publicKey = createPublicKey({ format: 'jwk', key: {
    kty: 'EC', crv: 'P-256', x: point.subarray(1, 33).toString('base64url'), y: point.subarray(33).toString('base64url')
  } });
  assert.ok(verify('sha256', Buffer.from(header + '.' + claims),
    { key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')));
  time += 3599;
  registration.endpoint = origin + '/another';
  const next = make();
  assert.equal(request.headers.Authorization, next.headers.Authorization);
  assert.notDeepEqual(request.body, next.body);
  const another = vapid.options('https://a.web.push.apple.com/token').headers.Authorization;
  assert.equal(JSON.parse(Buffer.from(another.split('.')[1], 'base64url')).aud, 'https://a.web.push.apple.com');
  time += 1;
  assert.notEqual(make().headers.Authorization, request.headers.Authorization);
  assert.equal(vapid.options('https://fcm.googleapis.com/fcm/send/test').vapidDetails.publicKey, keys.publicKey);
});

test('Web Push protege los diagnósticos y conserva claves privadas que empiezan por cero', t => {
  t.mock.method(console, 'warn', () => {});
  assert.equal(createWebPush({ VAPID_PRIVATE_KEY: 'invalid', VAPID_SUBJECT: 'mailto:push@example.com' }), null);
  const secret = Buffer.alloc(32);
  secret[31] = 1;
  const vapid = createWebPush({ VAPID_PRIVATE_KEY: secret.toString('base64url'), VAPID_SUBJECT: 'mailto:push@example.com' });
  assert.match(vapid.options('https://web.push.apple.com/demo').headers.Authorization, /^vapid t=/);
  for (const reason of ['VapidPkHashMismatch', 'BadJwtToken', 'BadVapidPublicKey', 'BadAuthorizationHeader']) {
    assert.equal(webPushReason({ statusCode: 403, body: JSON.stringify({ reason }) }), reason);
  }
  assert.equal(webPushReason({ statusCode: 403, body: '{"reason":"datos privados"}' }), 'WebPushForbidden');
  assert.equal(webPushReason({ statusCode: 403, body: 'forbidden' }), 'WebPushForbidden');
  assert.equal(webPushReason({ statusCode: 410 }), undefined);
});

test('la prueba repara una sola vez la suscripción que Apple identifica como incompatible', async t => {
  const { testPush } = await import('../src/notifications.js');
  const push = { web: true, vapidKey: webPush.generateVAPIDKeys().publicKey };
  const endpoints = [];
  let reason = 'VapidPkHashMismatch', removed = 0;
  let subscription = { endpoint: 'https://web.push.apple.com/old', unsubscribe: async () => { removed++; } };
  const registration = {
    scope: 'https://example.com/',
    pushManager: {
      getSubscription: async () => subscription,
      subscribe: async () => (subscription = { endpoint: 'https://web.push.apple.com/new' })
    }
  };
  const state = { profile: { token: 'test' }, push: { kind: 'web', endpoint: subscription.endpoint } };
  const client = {
    get: key => state[key],
    set: (key, value) => { state[key] = value; },
    async api(route, method, data) {
      if (route === '/config') return { push };
      if (route !== '/subscriptions/test') return;
      endpoints.push(data.endpoint);
      if (reason) {
        const error = Object.assign(Error('Rechazado'), { reason });
        reason = null;
        throw error;
      }
    }
  };
  const notification = { permission: 'granted', requestPermission: () => assert.fail('Ya hay permiso') };
  const globals = {
    Notification: notification, window: { isSecureContext: true, Notification: notification, PushManager: {} },
    navigator: { serviceWorker: { register: async () => registration, ready: Promise.resolve(registration) } }
  };
  for (const [key, value] of Object.entries(globals)) {
    const original = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { value, configurable: true });
    t.after(() => original ? Object.defineProperty(globalThis, key, original) : delete globalThis[key]);
  }
  await testPush(client, false, 'web', push);
  assert.deepEqual(endpoints, ['https://web.push.apple.com/old', 'https://web.push.apple.com/new']);
  assert.equal(removed, 1);
  reason = 'BadJwtToken';
  await assert.rejects(testPush(client, false, 'web', push), { reason });
  assert.equal(removed, 1);
  assert.equal(endpoints.length, 3);
  assert.equal(state.push.endpoint, 'https://web.push.apple.com/new');
});
