import { createECDH } from 'node:crypto';
import webPush from 'web-push';

function publicUrl(value) {
  try {
    const url = new URL(value);
    if (url.protocol === 'https:' && url.hostname.includes('.') && !url.hostname.endsWith('.localhost')
        && !url.username && !url.password && !url.search && !url.hash && url.hostname !== '127.0.0.1') {
      return url.href;
    }
  } catch { /* Try the other configured contact. */ }
}

function contact(value) {
  const subject = value?.trim();
  if (/^mailto:[^@\s?]+@[^@\s?]+\.[^@\s?]+$/i.test(subject)) return subject;
  return publicUrl(subject);
}

export function createWebPush(env) {
  if (!env.VAPID_PRIVATE_KEY) return null;
  const site = publicUrl(env.HAB_PUBLIC_ORIGIN) || publicUrl(env.RENDER_EXTERNAL_URL);
  const subject = contact(env.VAPID_SUBJECT) || site;
  if (!subject) {
    console.warn('Web Push desactivado. Configura VAPID_SUBJECT con un correo mailto: o una URL HTTPS pública.');
    return null;
  }

  // The key used by PushManager must be the public half of the signing key.
  // Never create a new identity on a restart.
  const signer = createECDH('prime256v1');
  const raw = env.VAPID_PRIVATE_KEY.trim().replace(/=+$/, '');
  try {
    if (!/^[\w+/-]{43}$/.test(raw)) throw Error();
    signer.setPrivateKey(Buffer.from(raw, 'base64url'));
  } catch {
    console.warn('Web Push desactivado. Comprueba VAPID_PRIVATE_KEY en el servidor.');
    return null;
  }
  const privateKey = Buffer.from(raw, 'base64url').toString('base64url');
  const publicKey = signer.getPublicKey('base64url');
  if (env.VAPID_PUBLIC_KEY && env.VAPID_PUBLIC_KEY.trim() !== publicKey) {
    console.warn('VAPID_PUBLIC_KEY no coincide. Se usará la clave pública derivada de VAPID_PRIVATE_KEY.');
  }

  // Safari requires reusing the JWT for at least an hour. Only cache authorization,
  // never the encrypted notification, which is unique to each recipient.
  const tokens = new Map();
  function options(endpoint) {
    const { origin, hostname } = new URL(endpoint);
    if (hostname !== 'web.push.apple.com' && !hostname.endsWith('.web.push.apple.com')) {
      return { vapidDetails: { subject, publicKey, privateKey } };
    }
    const now = Math.floor(Date.now() / 1000);
    let token = tokens.get(origin);
    if (!token || token.refresh <= now) {
      const { Authorization } = webPush.getVapidHeaders(origin, site || subject, publicKey, privateKey,
        'aes128gcm', now + 12 * 3600);
      token = { Authorization, refresh: now + 3600 };
      tokens.set(origin, token);
    }
    return { vapidDetails: null, headers: { Authorization: token.Authorization }, contentEncoding: 'aes128gcm' };
  }

  return { publicKey, options };
}

// Never forward a provider response body, endpoint, or authorization header.
const reasons = new Set(['VapidPkHashMismatch', 'BadJwtToken', 'BadAuthorizationHeader', 'BadVapidPublicKey']);
export function webPushReason(error) {
  if (error.statusCode !== 403) return;
  try {
    const reason = JSON.parse(error.body)?.reason;
    if (reasons.has(reason)) return reason;
  } catch { /* Some providers only return a status code. */ }
  return 'WebPushForbidden';
}
