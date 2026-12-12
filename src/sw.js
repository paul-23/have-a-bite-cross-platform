const invitation = /^\/invite-(hdp|virus|dobble|mind|stop|spark|clue|orbit|bite-chaos|codicia|bite-party|fake-news|motitas|totem-relampago|espectro-7)\.html\?room=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const notificationPath = path => path === '/?notifications=1' || invitation.test(path);

self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

self.addEventListener('push', event => {
  let payload;
  try { payload = event.data?.json(); } catch { /* The push still needs a visible notification. */ }
  const url = notificationPath(payload?.url) ? payload.url : '/?notifications=1';
  event.waitUntil(self.registration.showNotification(payload?.title || 'Have a Bite', {
    body: payload?.body || 'Tienes un aviso en Have a Bite.', tag: payload?.tag,
    icon: '/app-icon.png', silent: false, data: { url }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url;
  if (notificationPath(url)) event.waitUntil(clients.openWindow(url));
});
