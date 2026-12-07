const invitation = /^\/invite-(hdp|virus|dobble|mind|stop)\.html\?room=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

self.addEventListener('push', event => {
  const payload = event.data?.json();
  if (!payload || !invitation.test(payload.url)) return;
  event.waitUntil(self.registration.showNotification(payload.title, {
    body: payload.body, tag: payload.tag, data: { url: payload.url }
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const url = event.notification.data?.url;
  if (invitation.test(url)) event.waitUntil(clients.openWindow(url));
});
