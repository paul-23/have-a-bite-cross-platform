import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { fixture } from './support/platform-fixture.mjs';
import { buildSite, parsePage } from '../platform/site.js';
import { gameIds, legacyGameIds } from '../platform/games.js';
import { siteOrigin } from '../src/origins.js';
import { seoLanguages } from '../src/seo.js';

const at = path => new URL('../' + path, import.meta.url);
const { pages, sitemap } = buildSite();
const count = text => text.split(/\s+/).filter(Boolean).length;

test('cada juego tiene su guía en los tres idiomas, con el mismo contenido y una captura', () => {
  for (const id of gameIds) {
    const guide = parsePage(readFileSync(at(`src/guides/${id}.txt`), 'utf8'));
    assert.deepEqual(Object.keys(guide), seoLanguages, id);
    const shape = page => page.blocks.map(block => block.type + (block.items?.length ?? '')).join() + page.faq.length;
    for (const language of seoLanguages) {
      const page = guide[language];
      assert.equal(shape(page), shape(guide.es), id + ' ' + language);
      assert.ok(page.title.length <= 75 && page.description.length >= 80 && page.description.length <= 190, `${id} ${language}: ${page.title.length} y ${page.description.length}`);
      const words = count(page.blocks.flatMap(block => block.text ?? block.items.flat()).concat(page.faq.flat()).join(' '));
      assert.ok(words >= 250, `${id} ${language}: ${words} palabras`);
      assert.ok(existsSync(at(`src/site/${id}-${language}.webp`)), id + ' ' + language);
    }
  }
  assert.equal(readdirSync(at('src/guides')).length, gameIds.length);
});

test('las páginas no tienen enlaces rotos ni restos del formato y cada una apunta a sus versiones', () => {
  for (const [path, { html }] of pages) {
    assert.doesNotMatch(html.replace(/<script[\s\S]*?<\/script>/g, ''), /undefined|\*\*|\{email\}|\]\(/, path);
    assert.equal(html.match(/<h1\b/g).length, 1, path);
    for (const [, href] of html.matchAll(/<a\b[^>]*href="(\/[^"?#]*)/g)) {
      const game = /^\/([a-z0-9-]+)\/$/.exec(href)?.[1];
      assert.ok(pages.has(href) || href === '/' || href === '/privacidad.html' || gameIds.includes(game), `${path} → ${href}`);
    }
    const versions = [...html.matchAll(/hreflang="(?:es|ca|en)" href="([^"]+)"/g)].map(([, href]) => new URL(href).pathname);
    assert.ok(versions.includes(path) && versions.length === 3, path);
    for (const version of versions) if (version !== '/privacidad.html') assert.ok(pages.get(version).html.includes(`href="${siteOrigin + path}"`), `${version} no enlaza con ${path}`);
    // Recuperar la contraseña no se busca: no va en el mapa ni se indexa.
    assert.equal(sitemap.includes(`<loc>${siteOrigin + path}</loc>`), !html.includes('content="noindex"'), path);
    JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
  }
  // Ninguna dirección de las guías puede tapar la de un juego.
  for (const id of [...gameIds, ...Object.keys(legacyGameIds)]) assert.ok(!pages.has(`/${id}/`), id);
});

test('el servidor publica las guías, corrige la barra final y manda lo desconocido al índice', async t => {
  const f = await fixture(t);
  const get = path => fetch(f.url + path, { redirect: 'manual' });
  const guide = await get('/guias/ultima/');
  assert.equal(guide.status, 200);
  assert.match(await guide.text(), /<html lang="es">[\s\S]*Cómo jugar a Última/);
  for (const [path, status, target] of [['/guias/ultima', 301, '/guias/ultima/'], ['/ca/guies/no-existe/', 302, '/ca/guies/'], ['/en', 302, '/?lang=en'], ['/ca/', 302, '/?lang=ca']]) {
    const answer = await get(path);
    assert.deepEqual([answer.status, answer.headers.get('location')], [status, target], path);
  }
  const image = await get('/guias/a/ultima-ca.webp');
  assert.equal(image.headers.get('content-type'), 'image/webp');
  assert.equal((await get('/guias/a/no.webp')).status, 404);
  assert.match(await (await get('/sitemap-guias.xml')).text(), /<urlset/);
});

test('el lobby y cada juego enlazan con las guías, y las apps no las muestran', { skip: !existsSync(at('www/index.html')) && 'Requiere npm run build' }, () => {
  const lobby = readFileSync(at('www/index.html'), 'utf8');
  for (const [, key, href] of lobby.matchAll(/data-site="([^"]+)" href="([^"]+)"/g)) assert.ok(key === 'privacy' || pages.has(href), href);
  for (const id of gameIds) {
    const href = readFileSync(at(`www/${id}/index.html`), 'utf8').match(/class="hab-guide"><a data-site="[^"]+" href="([^"]+)"/)[1];
    assert.ok(pages.get(href)?.html.includes(`href="/${id}/"`), id + ' ' + href);
  }
  assert.match(readFileSync(at('src/mobile.css'), 'utf8'), /\.hab-native \.hab-guide/);
  assert.match(readFileSync(at('src/lobby/styles.css'), 'utf8'), /\.hab-native :is\(\.lobby-about, \.web-only\)/);
});
