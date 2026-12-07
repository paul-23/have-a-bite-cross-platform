import { PushNotifications } from '@capacitor/push-notifications';

const invitation = /^\/invite-(hdp|virus|dobble|mind|stop)\.html\?room=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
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
        if (invitation.test(notification.data?.url)) open(notification.data.url);
      })
    ]);
    void nativeSetup.catch(() => {});
  }
  return nativeSetup;
}

export async function enablePush(client, native, platform) {
  const { push } = await client.api('/config');
  if (native) {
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

  if (!push.web) throw Error('Las notificaciones del navegador todavía no están configuradas en este servidor.');
  if (!window.isSecureContext || !('serviceWorker' in navigator) || !('PushManager' in window)) {
    throw Error('Este navegador necesita una sesión HTTPS compatible con notificaciones.');
  }
  if (await Notification.requestPermission() !== 'granted') throw Error('Permite las notificaciones en el navegador.');
  const registration = await navigator.serviceWorker.register('/sw.js');
  const ready = await navigator.serviceWorker.ready;
  if (ready.scope !== registration.scope) throw Error('El navegador no pudo activar los avisos.');
  const subscription = await ready.pushManager.getSubscription() || await ready.pushManager.subscribe({
    userVisibleOnly: true, applicationServerKey: push.vapidKey
  });
  await client.api('/subscriptions', 'POST', { kind: 'web', subscription });
  client.set('push', { kind: 'web', endpoint: subscription.endpoint });
}

export async function disablePush(client, native) {
  const subscription = client.get('push');
  if (!subscription) return;
  await client.api('/subscriptions', 'DELETE', subscription);
  client.set('push', null);
  if (native) await PushNotifications.unregister();
  else {
    const registration = await navigator.serviceWorker.getRegistration();
    const current = await registration?.pushManager.getSubscription();
    await current?.unsubscribe();
  }
}
