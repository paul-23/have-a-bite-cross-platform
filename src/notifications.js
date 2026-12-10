import { PushNotifications } from '@capacitor/push-notifications';

const invitation = /^\/invite-(hdp|virus|dobble|mind|stop|spark|clue|orbit)\.html\?room=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const notificationPath = path => path === '/?notifications=1' || invitation.test(path);
let nativeSetup;
let pending;

export function listenForPush(client, platform, open) {
  if (!nativeSetup) {
    nativeSetup = Promise.all([
      PushNotifications.addListener('registration', async ({ value }) => {
        try {
          await client.api('/subscriptions', 'POST', { kind: platform, token: value });
          client.set('push', { kind: platform, endpoint: value });
          pending?.resolve();
        } catch (error) {
          pending?.reject(error);
        }
      }),
      PushNotifications.addListener('registrationError', () => pending?.reject(Error('No se pudo registrar el dispositivo.'))),
      PushNotifications.addListener('pushNotificationActionPerformed', ({ notification }) => {
        if (notificationPath(notification.data?.url)) open(notification.data.url);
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
      return Error('En iPhone o iPad, abre Have a Bite en Safari. Pulsa Compartir → Añadir a pantalla de inicio y ábrela desde su icono.');
    }
    return Error('Para recibir avisos web, actualiza a iOS o iPadOS 16.4 o posterior y abre Have a Bite desde su icono.');
  }
  return Error('Abre Have a Bite directamente en una ventana normal de Chrome, Edge o Firefox actualizados para activar los avisos.');
}

export async function enablePush(client, native, platform, push) {
  if (native) {
    push = await push;
    push ??= (await client.api('/config')).push;
    if (!push[platform]) throw Error('Las notificaciones push todavía no están configuradas en este servidor.');
    if (!nativeSetup) throw Error('Abre el lobby principal de la aplicación para activar avisos.');
    await nativeSetup;
    const { receive } = await PushNotifications.requestPermissions();
    if (receive !== 'granted') throw Error('Permite las notificaciones desde los ajustes del dispositivo.');
    if (pending) throw Error('El dispositivo se está registrando.');
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => pending?.reject(Error('El registro de notificaciones no respondió.')), 12_000);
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

  if (!window.isSecureContext) throw Error('Abre la dirección HTTPS de Have a Bite directamente en el navegador.');
  if (!navigator.serviceWorker || !window.Notification?.requestPermission) throw unsupportedPush();
  if (!('PushManager' in window) && !(window.ServiceWorkerRegistration && 'pushManager' in ServiceWorkerRegistration.prototype)) throw unsupportedPush();
  // WebKit requires this call to happen during the button press, before awaiting configuration.
  if (Notification.permission !== 'granted' && await Notification.requestPermission() !== 'granted') {
    throw Error('Permite las notificaciones de Have a Bite en los ajustes del dispositivo.');
  }
  push = await push ?? (await client.api('/config')).push;
  if (!push?.web || !push.vapidKey) throw Error('Las notificaciones del navegador todavía no están configuradas en este servidor.');
  const key = Uint8Array.from(atob(push.vapidKey.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
  if (key.length !== 65 || key[0] !== 4) throw Error('La clave pública de los avisos no es válida.');
  const registration = await navigator.serviceWorker.register('/sw.js', { updateViaCache: 'none' });
  const ready = await navigator.serviceWorker.ready;
  if (ready.scope !== registration.scope) throw Error('El navegador no pudo activar los avisos.');
  if (!ready.pushManager) throw unsupportedPush();
  let subscription = await ready.pushManager.getSubscription();
  const previous = subscription?.options?.applicationServerKey;
  if (previous && (previous.byteLength !== key.length || new Uint8Array(previous).some((byte, index) => byte !== key[index]))) {
    await subscription.unsubscribe();
    subscription = null;
  }
  const saved = client.get('push');
  subscription ??= await ready.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
  await client.api('/subscriptions', 'POST', { kind: 'web', subscription });
  client.set('push', { kind: 'web', endpoint: subscription.endpoint });
  if (saved?.kind === 'web' && saved.endpoint !== subscription.endpoint) {
    await client.api('/subscriptions', 'DELETE', saved).catch(() => {});
  }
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
