import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { readFileSync } from 'node:fs';
import { io } from 'socket.io-client';
import { fixture, action, state } from './support/platform-fixture.mjs';
import { buildOrigin, previousOrigins, siteOrigin, renderOrigin } from '../src/origins.js';
import { gameIds } from '../platform/games.js';
import { createRenderRelay, isRenderRelay } from '../platform/domain-routing.js';
import { parseDeepLink, roomCodeFromUrl } from '../src/mobile-utils.js';
import { migrateNativeStorage } from '../src/platform-client.js';

const games = Object.fromEntries(gameIds.map(id => [id, siteOrigin + '/' + id + '/']));
const all = [siteOrigin, ...previousOrigins];
test('los cuatro dominios llevan a la misma sala, también con las rutas históricas', () => {
  for (const origin of all) {
    assert.equal(buildOrigin(origin + '/').origin, 'https://haveabiteplay.com');
    for (const game of gameIds) {
      for (const path of ['/invite-' + game + '.html?room=abc234', '/invite.html?game=' + game + '&room=ABC234',
        '/' + game + '/?room=ABC234', '/' + game + '/index.html?room=ABC234']) {
        assert.deepEqual(parseDeepLink(origin + path, siteOrigin, games), { game, code: 'ABC234' });
      }
      assert.equal(roomCodeFromUrl(origin + '/' + game + '/?room=abc234', games[game]), 'ABC234');
    }
    assert.deepEqual(parseDeepLink(origin + '/invite-virus.html?room=ABC234', siteOrigin, games), { game: 'organos', code: 'ABC234' });
  }
  for (const origin of ['https://haveabiteplay.com.example.org', 'https://other@haveabiteplay.com',
    'http://haveabiteplay.com', 'https://haveabiteplay.com:1234', 'https://other.enzonic.dev']) {
    assert.equal(parseDeepLink(origin + '/invite-orbit.html?room=ABC234', siteOrigin, games), null);
  }
  assert.equal(buildOrigin('https://play.example.org').origin, 'https://play.example.org');
  assert.throws(() => buildOrigin('http://haveabiteplay.com'));
  assert.throws(() => buildOrigin(siteOrigin + '/app'));
});

test('la actualización nativa recupera sesión, preferencias y partidas una sola vez', () => {
  const values = new Map();
  const storage = {
    get length() { return values.size; }, key: i => [...values.keys()][i],
    setItem: (k, v) => values.set(k, v), getItem: k => values.get(k), removeItem: k => values.delete(k)
  };
  const old = 'hab:' + renderOrigin + ':', current = 'hab:' + siteOrigin + ':';
  for (const key of ['profile', 'rooms:ahorcado', 'push', 'sound']) values.set(old + key, key);
  values.set('hab:language', 'ca');
  migrateNativeStorage(storage);
  for (const key of ['profile', 'rooms:ahorcado', 'push', 'sound']) assert.equal(values.get(current + key), key);
  assert.equal(values.get('hab:language'), 'ca');
  values.delete(current + 'profile');
  values.set(old + 'profile', 'stale');
  migrateNativeStorage(storage);
  assert.equal(values.has(current + 'profile'), false);
});

test('las apps declaran los cuatro dominios para las invitaciones', () => {
  const android = readFileSync(new URL('../android/app/src/main/AndroidManifest.xml', import.meta.url), 'utf8');
  const ios = readFileSync(new URL('../ios/App/App/App.entitlements', import.meta.url), 'utf8');
  for (const origin of all) {
    const host = new URL(origin).hostname;
    assert.ok(ios.includes('applinks:' + host + '</string>'));
    for (const id of gameIds) assert.ok(android.includes('android:host="' + host + '" android:path="/invite-' + id + '.html"'));
  }
});

function get(url, host) {
  return new Promise((resolve, reject) => {
    request(url, { headers: { Host: host } }, res => {
      res.resume();
      resolve([res.statusCode, res.headers.location]);
    }).on('error', reject).end();
  });
}

test('la navegación antigua conserva la ruta, pero la API y las actualizaciones no redirigen', async t => {
  const f = await fixture(t);
  for (const alias of previousOrigins) {
    const host = new URL(alias).host;
    for (const path of ['/', '/invite.html?game=hdp&room=ABC234', '/michi-club/index.html?room=ABC234',
      '/invite-ahorcado.html?room=ABC234', '/link-device.html', '/add-friend.html?friend=ABC234']) {
      assert.deepEqual(await get(f.url + path, host), [302, siteOrigin + path]);
    }
    for (const path of ['/health', '/api/config', '/mobile-updates/v1/manifest.json', '/.well-known/assetlinks.json']) {
      assert.equal((await get(f.url + path, host))[1], undefined);
    }
  }
  assert.equal((await get(f.url + '/', new URL(siteOrigin).host))[1], undefined);
});

test('Render reenvía API y WebSocket sin crear una segunda mesa ni perder el perfil', async t => {
  assert.ok(isRenderRelay({ RENDER: 'true', RENDER_EXTERNAL_URL: renderOrigin }));
  assert.ok(!isRenderRelay({ HAB_PUBLIC_ORIGIN: renderOrigin }));
  const f = await fixture(t);
  const relay = createRenderRelay(f.url);
  relay.server.listen(0, '127.0.0.1');
  await once(relay.server, 'listening');
  const base = 'http://127.0.0.1:' + relay.server.address().port;
  const old = io(base + '/ahorcado', { transports: ['websocket'], reconnection: false });
  t.after(async () => { old.disconnect(); await relay.close(); });
  await Promise.race([once(old, 'connect'), once(old, 'connect_error').then(([error]) => { throw error; })]);
  const { code } = await action(old, 'create', { name: 'Ana' });
  const guest = await f.peer('ahorcado');
  await action(guest, 'join', { name: 'Pau', code });
  await state(guest, s => s.players.length === 2);
  const profile = await f.api('/profile', 'POST', { name: 'Ana', avatar: '🌙' });
  const response = await fetch(base + '/api/profile', { headers: { Authorization: 'Bearer ' + profile.token } });
  assert.equal((await response.json()).id, profile.id);
  const path = '/invite-ahorcado.html?room=' + code;
  const page = await fetch(base + path, { redirect: 'manual' });
  assert.equal(page.headers.get('location'), siteOrigin + path);
  const ota = await fetch(base + '/mobile-updates/v1/manifest.json', { redirect: 'error' });
  assert.ok([200, 404].includes(ota.status));
});
