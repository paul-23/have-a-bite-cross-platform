import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { once } from 'node:events';
import { fixture } from './support/platform-fixture.mjs';
import { siteOrigin } from '../src/origins.js';
import { createFront, contactOf } from '../platform/front.js';

const built = existsSync(new URL('../www/ads.js', import.meta.url));
const site = new URL(siteOrigin).host;

function get(base, path, headers = {}) {
  return new Promise((resolve, reject) => http.get(new URL(path, base), { headers: { host: site, ...headers } }, async res => {
    let body = '';
    for await (const part of res) body += part;
    resolve({ status: res.statusCode, csp: res.headers['content-security-policy'], body });
  }).on('error', reject));
}

test('los anuncios solo llegan al lobby y a las portadas, con un nonce distinto en cada visita', { skip: !built }, async t => {
  const f = await fixture(t);
  const nonces = new Set();
  for (const path of ['/', '/index.html', '/ultima/', '/ultima/?room=ABC234', '/stop/']) {
    const { status, csp, body } = await get(f.url, path);
    assert.equal(status, 200, path);
    const [, nonce] = csp.match(/script-src 'nonce-([^']+)' 'strict-dynamic'/);
    nonces.add(nonce);
    for (const tag of body.match(/<script\b[^>]*>/g)) assert.ok(tag.startsWith(`<script data-cfasync="false" nonce="${nonce}"`), path + ' ' + tag);
    assert.match(body, /src="\/ads\.js"/, path);
    // En los juegos la etiqueta de Google espera a saber que no se entra en una sala.
    assert.equal(body.includes('adsbygoogle.js'), !/ultima|stop/.test(path), path);
  }
  assert.equal(nonces.size, 5);
});

test('el juego +18, la privacidad, los enlaces privados y otros dominios no llevan anuncios', { skip: !built }, async t => {
  const f = await fixture(t);
  const clean = async (path, headers) => {
    const { status, csp, body } = await get(f.url, path, headers);
    assert.equal(status, 200, path);
    assert.match(csp, /script-src 'self'(;|$)/, path);
    assert.doesNotMatch(body, /ads\.js|adsbygoogle/, path);
  };
  for (const path of ['/frases/', '/privacidad.html', '/link-device.html', '/add-friend.html']) await clean(path);
  await clean('/', { host: 'localhost' });
  await clean('/ultima/', { 'x-hab-relay': 'render' });
});

test('el HTML que se instala en las apps no incluye ninguna etiqueta de anuncios', { skip: !built }, () => {
  for (const page of ['index.html', 'ultima/index.html', 'stop/index.html']) {
    assert.doesNotMatch(readFileSync(new URL('../www/' + page, import.meta.url), 'utf8'), /ads\.js|adsbygoogle/, page);
  }
});

test('la privacidad y ads.txt responden también durante el relevo de servidores', async t => {
  const lobby = (_req, res) => res.writeHead(200).end('público');
  const front = createFront({ contact: contactOf(0, null), lobby, publicGames: new Set(), holdMs: 50 });
  front.server.listen(0, '127.0.0.1');
  await once(front.server, 'listening');
  t.after(() => front.close());
  const origin = 'http://127.0.0.1:' + front.server.address().port;
  for (const path of ['/privacidad.html', '/ads.txt']) assert.equal((await get(origin, path)).body, 'público', path);
});
