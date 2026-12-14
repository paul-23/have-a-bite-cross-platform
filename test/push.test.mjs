import assert from 'node:assert/strict';
import test from 'node:test';
import webPush from 'web-push';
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
  await push.deliver({ type: 'invite', id: 'primera', profile: 'perfil', game: 'mind', room: 'ABC234', text: 'Invitación' });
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

test('Los avisos móviles abren las 15 mesas y rechazan destinos externos', async () => {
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
