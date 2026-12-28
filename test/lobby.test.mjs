import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gameIds } from '../platform/games.js';
import { compose } from '../src/lobby/hello.js';
import { summaries } from '../src/lobby/summaries.js';
import { rotatingGame, todaysGame } from '../src/lobby/today.js';
import { action, fixture } from './support/platform-fixture.mjs';

test('un código de sala lleva a su juego y no se puede ir probando sin límite', async t => {
  const f = await fixture(t);
  const host = await f.peer('orbit');
  const { code } = await action(host, 'create', { name: 'Ana' });
  const look = (value, expected) => f.api('/rooms/' + value, 'GET', undefined, undefined, expected);
  assert.deepEqual(await look(code), { game: 'orbit', code });
  assert.equal((await look(code.toLowerCase())).code, code);
  for (let i = 0; i < 20; i++) await look('ZZZZZZ', 404);
  await look('ZZZZZZ', 429);
  await look(code, 429);
});

test('en cada juego los textos llegan antes que los scripts que los usan', async () => {
  for (const id of gameIds) {
    const html = await readFile(new URL('../www/' + id + '/index.html', import.meta.url), 'utf8');
    const scripts = [...html.matchAll(/<script([^>]*)src="([^"?]+)/g)].map(([, attributes, src]) => ({ src: src.split('/').at(-1), late: /\sdefer\b/.test(attributes) }));
    // El tema va el primero y sin esperar: si no, la página se ve un instante con el otro.
    assert.deepEqual([scripts.find(script => script.src === 'look.js')?.late, scripts.findIndex(script => script.src === 'look.js') < 2], [false, true], id);
    const language = scripts.findIndex(script => script.src === 'language.js'), first = scripts.findIndex(script => script.src === 'config.js');
    assert.ok(language >= 0 && language < first && (!scripts[language].late || scripts[first].late), id);
  }
});

test('el primer fotograma espera a que la aplicación monte la página', async () => {
  for (const page of ['index', ...gameIds.map(id => id + '/index')]) {
    const html = await readFile(new URL('../www/' + page + '.html', import.meta.url), 'utf8');
    const late = /<script blocking="render"[^>]*app\.js[^>]*>/.test(html.slice(0, html.indexOf('</head>')));
    const end = html.includes('<link rel="expect" href="#hab-end" blocking="render">') && html.indexOf('id="hab-end"') > html.lastIndexOf('<script');
    assert.ok(late !== end, page);
  }
});

test('las frases de bienvenida están en los tres idiomas', async () => {
  const ui = JSON.parse(await readFile(new URL('../src/i18n/ui.json', import.meta.url), 'utf8'));
  const source = await readFile(new URL('../src/lobby/hello.js', import.meta.url), 'utf8');
  const lines = [...source.matchAll(/'([^'\n]*[.?])'/g)].map(match => match[1]).filter(line => line.includes(' '));
  assert.ok(lines.length > 25);
  for (const line of lines) assert.equal(ui[line]?.length, 2, line);
});

test('«El de hoy» pasa por todos los juegos antes de repetir y la administración puede elegirlo', () => {
  const day = 86_400_000, start = Date.UTC(2026, 11, 28, 12);
  for (const count of [2, 3, 7, 8, 14, 15, 21, 22]) {
    const ids = ['frases', ...Array.from({ length: count - 1 }, (_, i) => 'juego-' + i)];
    const seen = new Set(Array.from({ length: count - 1 }, (_, i) => rotatingGame(ids, start + i * day)));
    assert.equal(seen.size, count - 1, String(count));
    assert.ok(!seen.has('frases'));
  }
  const ids = [...gameIds];
  assert.equal(todaysGame(ids, { game: 'orbit', until: null }, start), 'orbit');
  assert.equal(todaysGame(ids, { game: 'orbit', until: start + 1 }, start), 'orbit');
  assert.equal(todaysGame(ids, { game: 'orbit', until: start }, start), rotatingGame(ids, start), 'caducado');
  assert.equal(todaysGame(ids, false, start), null, 'apagado');
  assert.equal(todaysGame(ids.filter(id => id !== 'orbit'), { game: 'orbit', until: null }, start), rotatingGame(ids.filter(id => id !== 'orbit'), start), 'oculto');
});

test('la frase del cartel cabe siempre en su hueco y conserva el orden de las palabras', () => {
  const wide = word => .55 * word.length, space = .22, art = { width: 130, bottom: 120 };
  for (const line of ['Calienta, que sales.', 'Alguien va a hacer trampas. Mira a tu derecha.', 'Este año el amigo invisible se decide jugando.', 'Hola']) for (const [width, height] of [[280, 176], [350, 200], [900, 190]]) {
    const words = line.split(' '), { size, lines } = compose(words.map(wide), space, { width, height, art, most: 60 });
    assert.equal(lines.map(({ from, to }) => words.slice(from, to).join(' ')).join(' '), line);
    assert.ok(size >= 16 && lines.length * size * 1.02 <= height + .01, line);
    lines.forEach(({ from, to, grow }, i) => {
      const long = (words.slice(from, to).reduce((sum, word) => sum + wide(word), 0) + space * (to - from - 1)) * size * grow;
      const beside = height - (lines.length - i) * 1.02 * size < art.bottom;
      assert.ok(long <= (beside ? width - art.width : width) + .01, line + ' ' + width);
      assert.ok(grow >= 1, 'ninguna línea se encoge');
    });
  }
});

test('cada juego tiene su resumen para el dorso, corto y traducido', async () => {
  const phrases = JSON.parse(await readFile(new URL('../src/i18n/ui.json', import.meta.url), 'utf8'));
  assert.deepEqual(Object.keys(summaries).sort(), [...gameIds].sort());
  for (const [id, text] of Object.entries(summaries)) for (const line of [text, ...phrases[text] ?? ['', '']]) assert.ok(line && line.length <= 72, id + ': ' + line);
});
