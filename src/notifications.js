import { PushNotifications } from '@capacitor/push-notifications';
import { parseDeepLink, tr } from './mobile-utils.js';

export function notificationPath(path, origin, games) {
  if (path === '/?notifications=1') return true;
  if (typeof path !== 'string' || !path.startsWith('/invite-')) return false;
  const parsed = parseDeepLink(new URL(path, origin).href, origin, games);
  return !!parsed && path === '/invite-' + parsed.game + '.html?room=' + parsed.code;
}
let nativeSetup;
let pending;

export function listenForPush(client, platform, open) {
  if (!nativeSetup) {
    nativeSetup = Promise.all([
      PushNotifications.addListener('registration', async ({ value }) => {
        const old = client.get('push');
        const account = client.get('profile')?.token;
        if (!account || (!pending && old?.kind !== platform)) return;
        try {
          await client.api('/subscriptions', 'POST', { kind: platform, token: value, language: window.habLocale?.locale });
          if (account !== client.get('profile')?.token) return;
          client.set('push', { kind: platform, endpoint: value });
          if (old?.kind === platform && old.endpoint !== value) {
            await client.api('/subscriptions', 'DELETE', old).catch(() => {});
          }
          pending?.resolve();
        } catch (error) {
          pending?.reject(error);
        }
      }),
      PushNotifications.addListener('registrationError', () => pending?.reject(Error(tr('No se pudo registrar el dispositivo.')))),
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        if (notificationPath(notification.data?.url, client.endpoint, window.GAME_URLS)) open(notification.data.url);
      })
    ]);
    void nativeSetup.catch(() => {});
  }
  return nativeSetup;
}

function unsupportedPush() {
  const appleMobile = /iPad|iPhone|iPod/i.test(navigator.userAgent)
    || navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1;
  if (appleMobile) {
    if (!navigator.standalone && !window.matchMedia('(display-mode: standalone)').matches) {
      return Error(tr('En iPhone o iPad, abre Have a Bite en Safari. Pulsa Compartir → Añadir a pantalla de inicio y ábrela desde su icono.'));
    }
    return Error(tr('Para recibir avisos web, actualiza a iOS o iPadOS 16.4 o posterior y abre Have a Bite desde su icono.'));
  }
  return Error(tr('Abre Have a Bite directamente en una ventana normal de Chrome, Edge o Firefox actualizados para activar los avisos.'));
}

export async function enablePush(client, native, platform, push, replaceEndpoint) {
  if (native) {
    push = await push;
    push ??= (await client.api('/config')).push;
    if (platform === 'ios' && !push.ios) {
      throw Error(tr('En iPhone puedes activar los avisos web desde Safari. Añade Have a Bite a la pantalla de inicio y abre ese icono.'));
    }
    if (!push[platform]) throw Error(tr('Las notificaciones push todavía no están configuradas en este servidor.'));
    if (!nativeSetup) throw Error(tr('Abre el lobby principal de la aplicación para activar avisos.'));
    await nativeSetup;
    if (platform === 'android') {
      await PushNotifications.createChannel({
        id: 'partidas', name: tr('Partidas y amigos'), importance: 4, visibility: 0, vibration: true
      });
    }
    const { receive } = await PushNotifications.requestPermissions();
    if (receive !== 'granted') throw Error(tr('Permite las notificaciones desde los ajustes del dispositivo.'));
    if (pending) throw Error(tr('El dispositivo se está registrando.'));
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => pending?.reject(Error(tr('El registro de notificaciones no respondió.'))), 12_000);
      const finish = (error) => {
        clearTimeout(timer);
        pending = null;
        if (error) reject(error);
        else resolve();
      };
      pending = { resolve: () => finish(), reject: error => finish(error) };
      void PushNotifications.register().catch(error => finish(error));
    });
  }

  if (!window.isSecureContext) throw Error(tr('Abre la dirección HTTPS de Have a Bite directamente en el navegador.'));
  if (!navigator.serviceWorker || !window.Notification?.requestPermission) throw unsupportedPush();
  if (!('PushManager' in window) && !(window.ServiceWorkerRegistration && 'pushManager' in ServiceWorkerRegistration.prototype)) throw unsupportedPush();
  // WebKit requires this call to happen during the button press, before awaiting configuration.
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
    throw Error(tr('Permite las notificaciones de Have a Bite en los ajustes del dispositivo.'));
  }
  push = await push ?? (await client.api('/config')).push;
  if (!push?.web || !push.vapidKey) throw Error(tr('Las notificaciones del navegador todavía no están configuradas en este servidor.'));
  const key = Uint8Array.from(atob(push.vapidKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  if (key.length !== 65 || key[0] !== 4) throw Error(tr('La clave pública de los avisos no es válida.'));
  const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  const ready = await navigator.serviceWorker.ready;
  if (ready.scope !== registration.scope) throw Error(tr('El navegador no pudo activar los avisos.'));
  if (!ready.pushManager) throw unsupportedPush();
  let subscription = await ready.pushManager.getSubscription();
  const saved = client.get('push');
  const previous = subscription?.options?.applicationServerKey;
  // Some versions of WebKit omit applicationServerKey. Never discard an unknown
  // subscription unless the provider confirmed a mismatch or our key changed.
  const keyChanged = previous
    ? previous.byteLength !== key.length || new Uint8Array(previous).some((byte, index) => byte !== key[index])
    : saved?.vapidKey && saved.endpoint === subscription?.endpoint && saved.vapidKey !== push.vapidKey;
  if (subscription && (subscription.endpoint === replaceEndpoint || keyChanged)) {
    await subscription.unsubscribe();
    subscription = null;
  }
  subscription ??= await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await client.api('/subscriptions', 'POST', { kind: 'web', subscription, language: window.habLocale?.locale });
  client.set('push', { kind: 'web', endpoint: subscription.endpoint, vapidKey: push.vapidKey });
  if (saved?.kind === 'web' && saved.endpoint !== subscription.endpoint) {
    await client.api('/subscriptions', 'DELETE', saved).catch(() => {});
  }
}

export async function testPush(client, native, platform, setup) {
  const account = client.get('profile')?.token;
  if (!native) await enablePush(client, false, platform, setup);
  const target = client.get('push');
  const send = ({ kind, endpoint }) => client.api('/subscriptions/test', 'POST', { kind, endpoint });
  try {
    await send(target);
  } catch (error) {
    if (native || error.reason !== 'VapidPkHashMismatch' || !account
        || account !== client.get('profile')?.token || target.endpoint !== client.get('push')?.endpoint) throw error;
    // The lobby may have been open across a deployment. Obtain the current
    // public key before replacing only the rejected registration, once.
    await enablePush(client, false, platform, null, target.endpoint);
    const fresh = client.get('push');
    if (!fresh || account !== client.get('profile')?.token || fresh.endpoint === target.endpoint) throw error;
    await send(fresh);
  }
}

// Renew only an existing opt-in. A first permission request always needs a tap.
export async function refreshPush(client, native, platform, setup) {
  const saved = client.get('push');
  const account = client.get('profile')?.token;
  if (!account || saved?.kind !== (native ? platform : 'web')) return;
  const permission = native ? (await PushNotifications.checkPermissions()).receive : window.Notification?.permission;
  if (permission !== 'granted') return;
  const config = await setup;
  if (!config?.[saved.kind] || account !== client.get('profile')?.token || saved.endpoint !== client.get('push')?.endpoint) return;
  await enablePush(client, native, platform, config);
}

export async function disablePush(client, native) {
  const subscription = client.get('push');
  if (!subscription) return;
  await client.api('/subscriptions', 'DELETE', subscription);
  client.set('push', null);
  if (native) await PushNotifications.unregister();
  else {
    const registration = await navigator.serviceWorker.getRegistration();
    const current = await registration?.pushManager?.getSubscription();
    await current?.unsubscribe();
  }
}

export async function dismissInvitationNotice(id) {
  const registration = await navigator.serviceWorker?.getRegistration();
  const notices = await registration?.getNotifications?.({ tag: 'invite-' + id });
  for (const notice of notices ?? []) notice.close();
}

export async function dismissResolvedInvitations(active, requestedAt) {
  const registration = await navigator.serviceWorker?.getRegistration();
  const notices = await registration?.getNotifications?.();
  const tags = new Set(active.map(id => 'invite-' + id));
  for (const notice of notices ?? []) {
    if (notice.timestamp <= requestedAt && notice.tag.startsWith('invite-') && !tags.has(notice.tag)) notice.close();
  }
}
