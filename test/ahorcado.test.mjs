import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGames, gameIds } from '../platform/games.js';
import { wordBank } from '../platform/party/ahorcado.js';
import { alphabet, keyFor } from '../src/ahorcado/letters.js';
import { parseDeepLink, sharePayload } from '../src/mobile-utils.js';
import { action, fixture, state } from './support/platform-fixture.mjs';

function play(count) {
  const game = createGames().ahorcado;
  const { r, p } = game.newRoom({ name: 'Ana' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'P' + i });
  const act = (event, player, extra = {}) => game.actions[event](r, player, {
    match: 'session', round: r.round, rev: r.rev, ...extra
  });
  act('start', p);
  r.match = { id: 'session' };
  const letter = (letter, player = p) => act('guess', player, { letter });
  const view = player => game.state(r, player);
  return { game, r, p, q: r.players[1], act, letter, view };
}

test('El Ahorcado sigue a Michi Club y tiene invitaciones y enlace profundo', () => {
  assert.deepEqual(gameIds.slice(-3), ['michi-club', 'ahorcado', 'bite-escape']);
  const origin = 'https://example.org';
  const url = origin + '/invite-ahorcado.html?room=ABC234';
  assert.deepEqual(parseDeepLink(url, origin, { ahorcado: origin + '/ahorcado/' }), { game: 'ahorcado', code: 'ABC234' });
  assert.match(sharePayload('ahorcado', 'ABC234', url).title, /Ahorcado/);
  assert.throws(() => play(9));
});

test('Los tres bancos tienen pistas sin la solución y solo letras disponibles en el teclado', () => {
  for (const lang of ['es', 'ca', 'en']) {
    const bank = wordBank(lang);
    assert.ok(bank.length > 150);
    assert.equal(new Set(bank.map(([word]) => word)).size, bank.length);
    for (const [word, hints] of bank) {
      assert.ok(hints.length && hints.every(h => h && !keyFor(h).includes(keyFor(word))), word);
      assert.ok([...word].every(c => (alphabet + " ·'-").includes(keyFor(c))), word);
    }
  }
});

test('Solo propone cinco palabras diferentes, puntúa aciertos y permite volver a la sala', () => {
  const { game, r, p, letter, act, view } = play(1);
  const words = new Set();
  for (let round = 1; round <= 5; round++) {
    assert.equal(r.phase, 'play');
    assert.equal(view(p).answer, undefined);
    assert.equal(view(p).giver, null);
    words.add(r.word);
    for (const c of new Set([...r.word].map(keyFor))) if (alphabet.includes(c)) letter(c);
    assert.equal(r.points, round);
    assert.equal(view(p).answer, r.word);
    if (round < 5) act('next', p);
  }
  assert.equal(words.size, 5);
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), [p.id]);
  act('reset', p);
  assert.equal(view(p).phase, 'lobby');
  assert.equal(view(p).answer, undefined);
});

test('Autor privado, validación, letras repetidas, acentos, Ñ y Ç y rechazo de intentos antiguos', () => {
  const { p, q, act, r, view, letter } = play(2);
  assert.throws(() => act('choose', q, { text: 'hola' }));
  for (const text of ['<b>abc', 'aa', '***', '🌙', 'número 1', 'a'.repeat(25)]) {
    assert.throws(() => act('choose', p, { text }));
  }
  assert.throws(() => act('choose', p, { text: 'café', clue: 'Cafetería' }));
  act('choose', p, { text: 'Niña  Çà', clue: 'Una pista' });
  assert.equal(view(q).mask, '____ __');
  assert.equal(view(q).answer, undefined);
  assert.equal(view(p).answer, 'NIÑA ÇÀ');
  assert.throws(() => letter('N'));
  for (const invalid of ['', 'ABC', 'Ó', null]) assert.throws(() => letter(invalid, q));
  letter('N', q);
  letter('A', q);
  letter('C', q);
  assert.equal(view(q).mask, 'N__A _À');
  assert.throws(() => letter('C', q));
  assert.equal(r.misses, 1);
  for (const c of 'IÑÇ') letter(c, q);
  assert.equal(r.phase, 'result');
  assert.equal(r.points, 1);
  act('next', q);
  assert.equal(r.giver, q.id);
  act('choose', q, { random: true });
  assert.equal(view(q).answer, undefined);
  assert.throws(() => act('guess', q, { letter: 'A', round: 1 }));
  assert.throws(() => act('guess', q, { letter: 'A', match: 'previous' }));
  letter('A', q);
  letter('B', p);
});

test('Seis fallos compartidos revelan la solución, rotación equitativa y resultados en grupos de 2 a 8', () => {
  for (let n = 2; n <= 8; n++) {
    const { r, p, game, act, letter, view } = play(n);
    const turns = new Map(r.players.map(player => [player, 0]));
    for (let i = 0; i < r.rounds; i++) {
      const giver = r.players[i % n];
      const other = r.players[(i + 1) % n];
      turns.set(giver, turns.get(giver) + 1);
      act('choose', giver, { text: 'robot' });
      for (const c of 'ACDEF') letter(c, other);
      assert.equal(r.phase, 'play');
      letter('G', other);
      assert.equal(view(other).answer, 'ROBOT');
      assert.equal(r.points, 0);
      assert.throws(() => letter('R', other));
      if (i + 1 < r.rounds) act('next', p);
    }
    assert.equal(new Set(turns.values()).size, 1);
    assert.equal(r.phase, 'finished');
    assert.deepEqual(game.winners(r), []);
  }
});

test('Si el autor pierde la conexión al elegir, la mesa puede seguir al azar', () => {
  const { p, q, act, view } = play(2);
  p.online = false;
  assert.equal(view(q).canRandom, true);
  assert.throws(() => act('choose', q, { text: 'casa' }));
  act('choose', q, { random: true });
  assert.equal(view(q).phase, 'play');
});

test('Socket.IO no envía la solución al adivinar ni al restaurar la partida tras reiniciar', async t => {
  const f = await fixture(t);
  const a = await f.peer('ahorcado'), b = await f.peer('ahorcado');
  const host = await action(a, 'create', { name: 'A' });
  const guest = await action(b, 'join', { name: 'B', code: host.code });
  await action(a, 'start', { rev: 0 });
  const choose = await state(a, s => s.phase === 'choose');
  await action(a, 'choose', { rev: choose.rev, text: 'pingüino' });
  const playing = await state(b, s => s.phase === 'play');
  assert.ok(!JSON.stringify(playing).includes('PINGÜINO'));
  await action(b, 'guess', { round: 1, match: playing.match, letter: 'U' });
  await f.restart();
  const back = await f.peer('ahorcado');
  await action(back, 'resume', guest);
  const restored = await state(back, s => s.phase === 'play');
  assert.equal(restored.mask, '____Ü___');
  assert.equal(restored.answer, undefined);
  assert.equal(restored.used, 'U');
});
