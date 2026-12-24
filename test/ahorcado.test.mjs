import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGames, gameIds } from '../platform/games.js';
import { wordBank } from '../platform/party/ahorcado.js';
import { alphabet, keyFor, newLetters } from '../src/ahorcado/letters.js';
import { parseDeepLink, sharePayload } from '../src/mobile-utils.js';
import { action, fixture, state } from './support/platform-fixture.mjs';

function play(count, random = 'team') {
  const game = createGames().ahorcado;
  const { r, p } = game.newRoom({ name: 'Ana' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'P' + i });
  const act = (event, player, extra = {}, now) => game.actions[event](r, player, {
    match: 'session', round: r.round, rev: r.rev, ...extra
  }, now);
  if (random !== 'race') act('configure', p, { random });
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
    assert.ok(bank.length > 650, lang + ': ' + bank.length);
    assert.equal(new Set(bank.map(([word]) => word)).size, bank.length);
    for (const [word, hint] of bank) {
      assert.ok(hint && !keyFor(hint).includes(keyFor(word)), word);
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

test('Cada letra se descubre una sola vez: ni un fallo ni la jugada de un rival repiten las que ya estaban', () => {
  const filled = new Set(), found = (mask, answer) => newLetters(mask, answer, filled).map(({ index, char, missed }) => [index, char, missed]);
  assert.deepEqual(found('___ ____\'_'), []);
  assert.deepEqual(found('A__ _A__\'_'), [[0, 'A', false], [4, 'A', false]]);
  assert.deepEqual(found('A__ _A__\'_'), []);
  assert.deepEqual(found('A_Ó _A__\'_'), [[2, 'Ó', false]]);
  // Al acabar solo se añaden las que faltaban.
  assert.deepEqual(found('A_Ó _A__\'_', 'AVÓ CASA\'S').map(([index,, missed]) => [index, missed]), [[1, true], [3, true], [5, true], [6, true], [8, true]]);
  assert.deepEqual(found('A_Ó _A__\'_', 'AVÓ CASA\'S'), []);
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

// Resuelve la palabra de la ronda con el tablero de una persona.
const solve = (g, player, now) => { for (const c of new Set([...g.r.word].map(keyFor))) if (alphabet.includes(c)) g.act('guess', player, { letter: c }, now); };
const miss = (g, player, count, now) => {
  const wrong = [...alphabet].filter(c => ![...g.r.word].some(x => keyFor(x) === c)).slice(0, count);
  for (const letter of wrong) g.act('guess', player, { letter }, now);
};

test('Con amigos, una palabra al azar es una carrera: cada uno su tablero y quien la elige mira', () => {
  const g = play(3, 'race'), { game, r, p, q, act, view } = g, s = r.players[2], now = Date.now() + 10_000;
  assert.deepEqual(game.state(r, p).versus, true);
  act('choose', p, { random: true });
  assert.equal(r.giver, p.id);
  assert.equal(view(p).answer, r.word);
  assert.throws(() => act('guess', p, { letter: 'A' }, now));
  // Nadie puede adelantarse a la cuenta atrás.
  assert.throws(() => act('guess', q, { letter: 'A' }, r.race.from - 1));
  miss(g, q, 2, now);
  assert.equal(view(q).misses, 2);
  assert.equal(view(s).misses, 0);
  assert.equal(view(s).used, '');
  // Los rivales ven el avance, no las letras; quien mira sí las ve.
  const seen = view(s);
  assert.equal(seen.answer, undefined);
  assert.deepEqual(seen.race.racers.map(({ id, misses, mask }) => [id, misses, mask]), [[q.id, 2, undefined], [s.id, 0, undefined]]);
  assert.ok(view(p).race.racers.every(({ mask }) => typeof mask === 'string'));
  solve(g, s, r.race.from + 12_400);
  assert.equal(r.phase, 'result');
  assert.equal(r.race.winner, s.id);
  assert.equal(view(q).race.time, 12_400);
  assert.equal(view(q).solved, false);
  assert.equal(view(s).solved, true);
  assert.equal(view(q).answer, r.word);
  assert.deepEqual(r.players.map(player => player.score), [0, 0, 1]);
  act('next', q);
  assert.equal(r.giver, q.id);
  assert.equal(view(p).race, undefined);
});

test('La carrera acaba sin ganador si todos completan el robot y no la frena quien se ha desconectado', () => {
  const g = play(4, 'race'), { r, p, q, act } = g, [, , s, t] = r.players, now = Date.now() + 10_000;
  act('choose', p, { random: true });
  miss(g, q, 6, now);
  assert.equal(r.phase, 'play');
  assert.throws(() => miss(g, q, 7, now));
  t.online = false;
  miss(g, s, 6, now);
  assert.equal(r.phase, 'result');
  assert.equal(r.race.winner, null);
  assert.deepEqual(r.players.map(player => player.score), [0, 0, 0, 0]);
});

test('Quien mira solo cierra la ronda si los demás se han ido o llevan un rato parados', () => {
  const { r, p, q, act, view } = play(3, 'race'), now = Date.now();
  act('choose', p, { random: true }, now);
  assert.equal(view(p).canFinish, true);
  assert.equal(view(q).canFinish, false);
  assert.throws(() => act('finish', q, {}, now + 60_000));
  assert.throws(() => act('finish', p, {}, now + 10_000));
  act('finish', p, {}, now + 26_000);
  assert.equal(r.phase, 'result');
  act('next', p);
  act('choose', q, { random: true }, now);
  p.online = r.players[2].online = false;
  act('finish', q, {}, now + 1);
  assert.equal(r.phase, 'result');
});

test('Entre rivales, una palabra escrita se adivina a medias y da puntos a quien toca', () => {
  const g = play(3, 'race'), { game, r, p, q, act, view, letter } = g, s = r.players[2];
  act('choose', p, { text: 'robot' });
  assert.equal(view(q).race, undefined);
  for (const c of 'ROB') letter(c, q);
  letter('T', s);
  assert.deepEqual(r.players.map(player => player.score), [0, 1, 1]);
  act('next', p);
  act('choose', q, { text: 'robot' });
  for (const c of 'ACDEFG') letter(c, s);
  assert.deepEqual(r.players.map(player => player.score), [0, 2, 1]);
  while (r.phase !== 'finished') {
    act('next', p);
    const giver = r.players.find(player => player.id === r.giver);
    act('choose', giver, { random: true });
    solve(g, giver === q ? p : q, Date.now() + 10_000);
  }
  assert.deepEqual(game.winners(r), [q.id]);
});

test('Si alguien se va, la partida sigue: cambia el turno o corre la carrera sin esa persona', () => {
  const { game, r, p, q, act } = play(4, 'race'), [, , s, t] = r.players;
  game.remove(r, p);
  assert.equal(r.phase, 'choose');
  assert.equal(r.round, 1);
  assert.equal(r.giver, q.id);
  act('choose', q, { random: true });
  game.remove(r, t);
  assert.deepEqual(Object.keys(r.race.boards), [s.id]);
  game.remove(r, q);
  assert.equal(r.phase, 'finished');
});

test('Las partidas de la misma sala no repiten palabras', () => {
  const { r, p, act } = play(1), words = [];
  for (let match = 0; match < 12; match++) {
    for (let round = 0; round < 5; round++) {
      words.push(r.word);
      for (const c of [...alphabet]) if (r.phase === 'play') act('guess', p, { letter: c });
      if (r.phase === 'result') act('next', p);
    }
    act('reset', p);
    act('start', p);
  }
  assert.equal(new Set(words).size, words.length);
});

test('Una partida empezada antes de la carrera sigue con el tablero compartido', () => {
  const { game, r, p, q, act, letter } = play(3);
  act('choose', p, { text: 'robot' });
  delete r.versus; delete r.race;
  game.restore(r);
  letter('R', q);
  assert.equal(r.used, 'R');
  for (const c of 'OBT') letter(c, q);
  act('next', q);
  assert.equal(r.giver, q.id);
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
