import { test } from 'node:test';
import assert from 'node:assert/strict';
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
