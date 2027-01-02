const invitation = /^\/invite-(frases|organos|simbolos|secuencia|hdp|virus|dobble|mind|stop|spark|clue|orbit|bite-chaos|codicia|bite-party|fake-news|motitas|totem-relampago|espectro-7|michi-club|pulso|ultima|guindilla|madriguera|ahorcado|frentazo|alter-ego|duermevela|bite-escape)\.html\?room=[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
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
  if (notificationPath(url)) event.waitUntil(openNotice(url));
});

async function openNotice(url) {
  if (url === '/?notifications=1') {
    const pages = await self.clients.matchAll({ type: 'window' });
    const lobby = pages.find(page => ['/', '/index.html'].includes(new URL(page.url).pathname));
    if (lobby) {
      try {
        await lobby.focus();
        lobby.postMessage({ type: 'hab-open-notifications' });
        return;
      } catch { /* A closed tab can disappear between matchAll and focus. */ }
    }
  }
  return self.clients.openWindow(url);
}
