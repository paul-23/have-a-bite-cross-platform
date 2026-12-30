import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import { existsSync, readFileSync } from 'node:fs';
import { once } from 'node:events';
import { fixture } from './support/platform-fixture.mjs';
import { siteOrigin } from '../src/origins.js';
import { gameIds } from '../platform/games.js';
import { gameTips, isSitePath } from '../platform/site.js';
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

test('los anuncios llegan al lobby, las guías, los artículos y la entrada de los juegos, con un nonce distinto en cada visita', { skip: !built }, async t => {
  const f = await fixture(t);
  const nonces = new Set(), paths = ['/', '/index.html', '/?lang=en', '/guias/ultima/', '/ca/guies/orbita/', '/en/guides/remote-game-night/', '/ultima/', '/ultima/?room=ABC234', '/stop/index.html', '/orbit/?lang=ca'];
  for (const path of paths) {
    const { status, csp, body } = await get(f.url, path);
    assert.equal(status, 200, path);
    const [, nonce] = csp.match(/script-src 'nonce-([^']+)' 'strict-dynamic'/);
    nonces.add(nonce);
    for (const tag of body.match(/<script\b[^>]*>/g)) assert.ok(tag.startsWith(`<script data-cfasync="false" nonce="${nonce}"`), path + ' ' + tag);
    assert.match(body, /href="\/ads\.css\?v=[a-f0-9]{16}"/, path);
    assert.match(body, /src="\/ads\.js\?v=[a-f0-9]{16}"/, path);
    // En los juegos la etiqueta de Google la pide ads.js, y nunca con una partida en marcha.
    const game = /^\/(?:ultima|stop|orbit)\//.test(path);
    assert.equal(/adsbygoogle\.js/.test(body), !game, path);
    assert.equal(/class="hab-tips"/.test(body), game, path);
    if (game) assert.ok(body.indexOf('class="hab-tips"') < body.lastIndexOf('</main>') && !/<a\b/.test(body.match(/<section class="hab-tips"[\s\S]*?<\/section>/)[0]), path);
  }
  assert.equal(nonces.size, paths.length);
});

test('lo +18, las páginas de información, los enlaces privados y otros dominios no llevan anuncios', { skip: !built }, async t => {
  const f = await fixture(t);
  const clean = async (path, headers) => {
    const { status, csp, body } = await get(f.url, path, headers);
    assert.equal(status, 200, path);
    assert.match(csp, /script-src 'self'(;|$)/, path);
    assert.doesNotMatch(body, /ads\.js|adsbygoogle/, path);
  };
  for (const path of ['/frases/', '/frases/?room=ABC234', '/guias/lengua-suelta/', '/guias/', '/contacto/', '/en/terms/', '/ca/privacitat/', '/privacidad.html', '/link-device.html', '/add-friend.html']) await clean(path);
  await clean('/', { host: 'localhost' });
  await clean('/ultima/', { host: 'localhost' });
  await clean('/ultima/', { 'x-hab-relay': 'render' });
  await clean('/guias/ultima/', { 'x-hab-relay': 'render' });
  await clean('/guias/ultima/', { host: 'localhost' });
});

test('cada juego lleva sus consejos en los tres idiomas y Lengua Suelta no', async t => {
  const f = await fixture(t);
  for (const id of gameIds) for (const language of ['es', 'ca', 'en']) {
    const html = gameTips(id, language);
    if (id === 'frases') { assert.equal(html, ''); continue; }
    assert.ok(html.replace(/<[^>]+>/g, ' ').trim().split(/\s+/).length > 30, id + ' ' + language);
    assert.doesNotMatch(html, /undefined|\*\*|<a\b/, id);
  }
  const answer = await get(f.url, '/guias/consejos/orbit/en');
  assert.match(answer.body, /^<section class="hab-tips" data-tips="orbit" lang="en"><h2>Tips for Órbita/);
  assert.equal((await get(f.url, '/guias/consejos/nada/en')).status, 404);
});

test('el HTML que se instala en las apps no incluye ninguna etiqueta de anuncios', { skip: !built }, () => {
  for (const page of ['index.html', 'ultima/index.html', 'stop/index.html']) {
    assert.doesNotMatch(readFileSync(new URL('../www/' + page, import.meta.url), 'utf8'), /ads\.js|adsbygoogle/, page);
  }
});

test('las guías, la privacidad y ads.txt responden también durante el relevo de servidores', async t => {
  const lobby = (_req, res) => res.writeHead(200).end('público');
  const front = createFront({ contact: contactOf(0, null), lobby, publicGames: new Set(), publicPage: isSitePath, holdMs: 50 });
  front.server.listen(0, '127.0.0.1');
  await once(front.server, 'listening');
  t.after(() => front.close());
  const origin = 'http://127.0.0.1:' + front.server.address().port;
  for (const path of ['/privacidad.html', '/ads.txt', '/app-ads.txt', '/guias/', '/en/guides/ultima/', '/guias/a/site.css', '/sitemap-guias.xml']) assert.equal((await get(origin, path)).body, 'público', path);
});

test('las apps llevan AdMob con los datos de la cuenta y la web nunca carga su archivo', { skip: !built }, async t => {
  const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
  const account = read('src/lobby/app-ads.txt').match(/pub-(\d+)/)[1], ads = read('src/app-ads.js');
  assert.equal(read('src/lobby/app-ads.txt'), read('src/lobby/ads.txt'));
  assert.ok(ads.includes(`ca-app-pub-${account}/`));
  for (const file of ['ios/App/App/Info.plist', 'android/app/src/main/AndroidManifest.xml']) assert.match(read(file), new RegExp(`ca-app-pub-${account}~\\d{10}`), file);
  // En iOS, sin permiso de rastreo, los anuncios no se personalizan.
  assert.match(ads, /npa: ios \|\| !answered/);
  assert.match(ads, /answered = info\.status === 'OBTAINED'/);
  assert.match(read('ios/App/App/PrivacyInfo.xcprivacy'), /<key>NSPrivacyTracking<\/key>\s*<false\/>/);
  assert.doesNotMatch(read('www/config.js'), /HAB_ADS_TEST/);
  const f = await fixture(t);
  for (const path of ['/', '/ultima/', '/guias/ultima/']) assert.doesNotMatch((await get(f.url, path)).body, /app-ads\.js/, path);
  assert.match(read('www/bridge.js'), /isPluginAvailable\(["']AdMob["']\)/);
});
