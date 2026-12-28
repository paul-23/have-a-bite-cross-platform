import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gameIds } from '../platform/games.js';
import { gameMoods, moods } from '../src/lobby/moods.js';
import { action, fixture } from './support/platform-fixture.mjs';

test('la portada sabe qué plan encaja con cada juego', () => {
  assert.deepEqual(Object.keys(gameMoods).sort(), [...gameIds].sort());
  for (const [id, list] of Object.entries(gameMoods)) {
    assert.ok(list.length, id);
    for (const mood of list) assert.ok(moods[mood], id + ': ' + mood);
  }
  for (const mood of Object.keys(moods)) {
    if (mood !== 'any') assert.ok(Object.values(gameMoods).some(list => list.includes(mood)), mood);
  }
});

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

test('los textos del nacho y de los filtros están en los tres idiomas', async () => {
  const ui = JSON.parse(await readFile(new URL('../src/i18n/ui.json', import.meta.url), 'utf8'));
  const source = await readFile(new URL('../src/lobby/hello.js', import.meta.url), 'utf8');
  const lines = [...source.matchAll(/'([^'\n]*[.?])'/g)].map(match => match[1]).filter(line => line.includes(' '));
  assert.ok(lines.length > 25);
  for (const line of [...lines, ...Object.values(moods)]) assert.equal(ui[line]?.length, 2, line);
});
