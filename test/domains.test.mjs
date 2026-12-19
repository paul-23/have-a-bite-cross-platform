import { createHash } from 'node:crypto';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { request } from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { io } from 'socket.io-client';
import { fixture, action, state } from './support/platform-fixture.mjs';
import { buildOrigin, previousOrigins, siteOrigin, renderOrigin } from '../src/origins.js';
import { gameIds } from '../platform/games.js';
import { createRenderRelay, isRenderRelay } from '../platform/domain-routing.js';
import { parseAppLink, parseDeepLink, roomCodeFromUrl } from '../src/mobile-utils.js';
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

function get(url, host, headers = {}) {
  return new Promise((resolve, reject) => {
    request(url, { headers: { Host: host, ...headers } }, res => {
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
  assert.ok(isRenderRelay({ RENDER: 'true', RENDER_EXTERNAL_HOSTNAME: 'have-a-bite.onrender.com' }));
  assert.ok(!isRenderRelay({ RENDER: 'true', RENDER_EXTERNAL_HOSTNAME: 'otro-servicio.onrender.com' }));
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

test('enlaces públicos y apertura manual conservan el juego y la sala sin transferir secretos', () => {
  for (const id of gameIds) {
    for (const code of [null, 'ABC234']) {
      const manual = 'haveabite://open/' + id + '/' + (code ? '?room=' + code : '');
      assert.deepEqual(parseAppLink(manual, siteOrigin, games), { game: id, code });
      for (const origin of all) {
        for (const path of ['/' + id, '/' + id + '/', '/' + id + '/index.html']) {
          const url = origin + path + (code ? '?room=' + code : '');
          assert.deepEqual(parseAppLink(url, siteOrigin, games), { game: id, code });
        }
      }
    }
  }
  assert.deepEqual(parseAppLink('haveabite://open/', siteOrigin, games), { game: null, code: null });
  for (const url of ['haveabite://bad/orbit/', 'haveabite://open//evil.com/', 'haveabite://open/orbit/?room=BAD',
    'haveabite://open/link-device.html#device=123', 'haveabite://open/?friend=ABC234',
    'haveabite://open/orbit/?room=ABC234&room=DEF234', 'haveabite://open/orbit/?token=ABC',
    'https://other.example/orbit/', 'https://haveabiteplay.com/auth/google/callback', 'https://haveabiteplay.com/api/']) {
    assert.equal(parseAppLink(url, siteOrigin, games), null, url);
  }
});

test('la asociación de Android es JSON directo y las portadas versionadas se sirven sin redirigir', async t => {
  if (!existsSync(new URL('../www/index.html', import.meta.url))) return t.skip('Requiere npm run build');
  const f = await fixture(t);
  const links = await f.page('/.well-known/assetlinks.json', { redirect: 'error' });
  assert.equal(links.status, 200);
  assert.match(links.headers.get('content-type'), /application\/json/);
  const [{ target }] = await links.json();
  assert.equal(target.package_name, 'com.haveabite.games');
  assert.ok(target.sha256_cert_fingerprints.length);
  for (const id of ['lobby', ...gameIds]) {
    const paths = id === 'lobby' ? ['/'] : ['/' + id + '/', '/invite-' + id + '.html?room=ABC234'];
    const png = readFileSync(new URL('../link-site/previews/' + id + '.png', import.meta.url));
    const hash = createHash('sha256').update(png).digest('hex').slice(0, 12);
    const image = '/previews/' + id + '.' + hash + '.png';
    for (const path of paths) {
      const html = await (await f.page(path)).text();
      assert.ok(html.includes('property="og:url" content="' + siteOrigin + path + '"'), path);
      assert.ok(html.includes('rel="canonical" href="' + siteOrigin + path + '"'), path);
      assert.ok(html.slice(0, 1024).includes('property="og:image" content="' + siteOrigin + image + '"'), path);
      assert.ok(html.includes('name="twitter:image" content="' + siteOrigin + image + '"'), path);
    }
    const response = await f.page(image, { redirect: 'error' });
    assert.equal(response.headers.get('content-type'), 'image/png');
    assert.deepEqual(Buffer.from(await response.arrayBuffer()), png);
  }
});

test('al abrir una invitación en el navegador se entra al juego sin pantalla intermedia', async t => {
  if (!existsSync(new URL('../www/index.html', import.meta.url))) return t.skip('Requiere npm run build');
  const f = await fixture(t);
  // fetch de Node fuerza Sec-Fetch-Mode a cors. Usamos HTTP para simular una navegación.
  const navigate = path => get(f.url + path, new URL(f.url).host, { 'Sec-Fetch-Mode': 'navigate' });
  for (const id of gameIds) {
    const path = '/invite-' + id + '.html?room=abc234';
    assert.deepEqual(await navigate(path), [302, '/' + id + '/?room=ABC234']);
    const preview = await f.page(path, { redirect: 'error' });
    assert.match(preview.headers.get('vary'), /Sec-Fetch-Mode/i);
    assert.doesNotMatch(await preview.text(), /Jugar en el navegador|Abriendo tu invitación|<img |<a /);
  }
  for (const query of ['room=BAD', 'room=ABC234&room=DEF234', 'room=ABC234&game=orbit']) {
    assert.deepEqual(await navigate('/invite-ahorcado.html?' + query), [200, undefined]);
  }
});

test('Android instalado en un dominio anterior conserva el origen durante el arranque y al entrar en una sala', async t => {
  if (!existsSync(new URL('../www/index.html', import.meta.url))) return t.skip('Requiere npm run build');
  const f = await fixture(t);
  const relay = createRenderRelay(f.url);
  relay.server.listen(0, '127.0.0.1');
  await once(relay.server, 'listening');
  t.after(() => relay.close());
  const base = 'http://127.0.0.1:' + relay.server.address().port;
  const host = new URL(renderOrigin).host;
  for (const headers of [
    {'User-Agent':'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131 Mobile Safari/537.36'},
    {'User-Agent':'Mozilla/5.0 (Linux; Android 10; Mobile; wv) AppleWebKit/537.36'},
    {'Sec-CH-UA-Platform':'"Android"'},
    {'X-Requested-With':'com.haveabite.games'},
    {Referer:'android-app://com.haveabite.games/'}
  ]) {
    for (const path of ['/', '/index.html', '/michi-club/index.html?room=ABC234', '/link-device.html']) {
      assert.deepEqual(await get(f.url + path, host, headers),[200,undefined]);
      const page = await fetch(base + path,{headers,redirect:'error'});
      assert.equal(page.status,200);
      assert.match(await page.text(),/data-screen="(?:lobby|michi-club)"/);
    }
    const invite = await get(base+'/invite-organos.html?room=ABC234',host,{...headers,'Sec-Fetch-Mode':'navigate'});
    assert.deepEqual(invite,[302,'/organos/?room=ABC234']);
  }
  assert.deepEqual(await get(base+'/',host,{'User-Agent':'Desktop'}),[302,siteOrigin+'/']);
});
