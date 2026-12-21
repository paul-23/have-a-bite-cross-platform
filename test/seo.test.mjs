import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fixture } from './support/platform-fixture.mjs';
import { siteOrigin } from '../src/origins.js';
import { gameIds } from '../platform/games.js';
import { gameSeo, lobbySeo } from '../src/seo.js';
import messages from '../src/i18n/ui.json' with { type: 'json' };

const built = existsSync(new URL('../www/index.html', import.meta.url));
const decode = text => text.replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');
const title = html => decode(html.match(/<title>([^<]*)<\/title>/)[1]);

test('cada página tiene título, descripción, hreflang y datos estructurados válidos', { skip: !built && 'Requiere npm run build' }, async t => {
  const f = await fixture(t);
  for (const id of ['lobby', ...gameIds]) {
    const path = id === 'lobby' ? '/' : `/${id}/`;
    const seo = id === 'lobby' ? lobbySeo : gameSeo[id];
    const html = await (await f.page(path)).text();
    assert.equal(title(html), seo.title, path);
    assert.ok(seo.title.length <= 70 && seo.description.length <= 160, path + ': título o descripción demasiado largos');
    for (const language of ['es', 'ca', 'en']) {
      assert.ok(html.includes(`<link rel="alternate" hreflang="${language}" href="${siteOrigin}${path}?lang=${language}">`), path + ' ' + language);
    }
    assert.ok(html.includes(`<link rel="alternate" hreflang="x-default" href="${siteOrigin}${path}">`), path);
    const data = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/g)].map(match => JSON.parse(match[1]));
    assert.equal(data.length, 1, path);
    const types = data[0]['@graph'].map(item => item['@type']);
    assert.deepEqual(types, id === 'lobby' ? ['WebSite', 'Organization', 'ItemList', 'FAQPage'] : ['VideoGame', 'BreadcrumbList'], path);
  }
});

test('?lang= entrega la cabecera traducida y con su propia dirección canónica', { skip: !built && 'Requiere npm run build' }, async t => {
  const f = await fixture(t);
  for (const [path, id] of [['/', 'lobby'], ['/frases/', 'frases'], ['/ultima/', 'ultima']]) {
    const seo = id === 'lobby' ? lobbySeo : gameSeo[id];
    for (const [language, index] of [['ca', 0], ['en', 1]]) {
      const html = await (await f.page(path + '?lang=' + language)).text();
      assert.match(html, new RegExp(`<html lang="${language}"`));
      assert.equal(title(html), messages[seo.title][index], path + ' ' + language);
      assert.ok(decode(html).includes(`<meta name="description" content="${messages[seo.description][index]}">`), path + ' ' + language);
      assert.ok(html.includes(`<link rel="canonical" href="${siteOrigin}${path}?lang=${language}">`), path + ' ' + language);
      assert.ok(html.includes(`<meta property="og:locale" content="${language === 'ca' ? 'ca_ES' : 'en_GB'}">`));
      assert.equal(html.match(/property="og:locale"/g).length, 1);
    }
    const plain = await (await f.page(path + '?lang=xx')).text();
    assert.match(plain, /<html lang="es"/);
    assert.ok(plain.includes(`<link rel="canonical" href="${siteOrigin}${path}">`));
  }
  const privacy = await (await f.page('/privacidad.html?lang=en')).text();
  assert.match(privacy, /<html lang="en"/);
});

test('el sitemap agrupa los tres idiomas de cada juego y las invitaciones no se indexan', { skip: !built && 'Requiere npm run build' }, async t => {
  const f = await fixture(t);
  const sitemap = await (await f.page('/sitemap.xml')).text();
  for (const id of gameIds) {
    for (const suffix of ['', '?lang=es', '?lang=ca', '?lang=en']) assert.ok(sitemap.includes(`<loc>${siteOrigin}/${id}/${suffix}</loc>`), id + suffix);
  }
  assert.match(sitemap, /xmlns:xhtml="http:\/\/www\.w3\.org\/1999\/xhtml"/);
  assert.match(await (await f.page('/robots.txt')).text(), new RegExp(`Sitemap: ${siteOrigin}/sitemap.xml`));
  const invite = await (await f.page('/invite-frases.html?room=ABC234')).text();
  assert.match(invite, /<meta name="robots" content="noindex, follow">/);
  assert.doesNotMatch(invite, /application\/ld\+json/);
});
