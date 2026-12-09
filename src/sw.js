const invitation = /^\/invite-(hdp|virus|dobble|mind|stop|spark|clue|orbit)\.html\?room=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const notificationPath = path => path === '/?notifications=1' || invitation.test(path);

self.addEventListener('push', event => {
  const payload = event.data?.json();
  if (!payload || !notificationPath(payload.url)) return;
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body, tag: payload.tag, data: { url: payload.url }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url;
  if (notificationPath(url)) event.waitUntil(clients.openWindow(url));
});
