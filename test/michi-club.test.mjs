import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createGames, gameIds } from '../platform/games.js';
import { puzzle, solutions } from '../platform/michi-club/puzzles.js';
import { strokeCell } from '../src/michi-club/stroke.js';
import { sweepDelay, waveDelay } from '../src/michi-club/effects.js';

const start = 100000;
function play(count, size = 5) {
  const game = createGames()['michi-club'];
  const { r, p } = game.newRoom({ name: 'Pau' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'Amic ' + i });
  game.actions.start(r, p, { size, rev: r.rev }, start);
  r.match = { id: 'm1' };
  const guess = (player, data, now = start + 500) =>
    game.actions.guess(r, player, { match: r.match.id, round: r.round, ...data }, now);
  const solve = (player, now) => {
    for (const cell of r.board.positions) if (!player.found.includes(cell)) guess(player, { cell }, now);
  };
  return { game, r, p, guess, solve };
}

test('Michi Club sigue a Fake News y genera zonas conexas con una única solución visible por deducción', () => {
  assert.equal(gameIds[gameIds.indexOf('fake-news') + 1], 'michi-club');
  assert.throws(() => play(1, 11));
  for (let n = 5; n <= 14; n++) {
    for (let count = 0; count < 50; count++) {
      const { positions, regions, given } = puzzle(n);
      const sorted = [...positions].sort((a, b) => a - b);
      assert.deepEqual(solutions({ n, regions, given }), [sorted]);
      assert.equal(new Set(sorted.map(cell => cell % n)).size, n);
      assert.equal(new Set(regions).size, n);
      assert.equal(new Set(sorted.map(cell => regions[cell])).size, n);
      assert.ok(given.length < n && given.every(cell => sorted.includes(cell)));
      for (const [row, cell] of sorted.entries()) {
        assert.equal(Math.floor(cell / n), row);
        if (row) assert.ok(Math.abs((cell % n) - (sorted[row - 1] % n)) > 1);
        const reached = new Set([cell]);
        for (const i of reached) {
          for (const j of [i - n, i + n, i - 1, i + 1]) {
            if (Math.abs(i % n - j % n) <= 1 && regions[i] === regions[j]) reached.add(j);
          }
        }
        assert.equal(reached.size, regions.filter(zone => zone === regions[cell]).length);
      }
    }
  }
});

test('Solitario sin reloj, una sola pista sin puntos y victoria al terminar', () => {
  const { game, r, p, guess, solve } = play(1, 8);
  assert.equal(game.competitive(r), false);
  assert.equal(r.deadline, null);
  assert.equal(game.tick(r, start + 900000), false);
  assert.equal(new Set(r.cats).size, 8);
  assert.equal(game.state(r, p).solution, undefined);
  guess(p, { hint: true });
  assert.equal(p.score, 0);
  assert.throws(() => guess(p, { hint: true }));
  assert.throws(() => guess(p, { cell: p.hint }));
  solve(p);
  assert.equal(p.score, (7 - r.board.given.length) * 10 + 20);
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), [p.id]);
  assert.deepEqual(game.state(r, p).solution, r.board.positions);
  game.actions.reset(r, p, { rev: r.rev });
  assert.equal(r.phase, 'lobby');
});

test('Un fallo no se cobra dos veces y tres fallos cierran un tablero individual', () => {
  const { game, r, p, guess } = play(1);
  const misses = r.board.regions.map((_, i) => i).filter(i => !r.board.positions.includes(i));
  for (const cell of [-1, 25, 0.1, '1', null]) assert.throws(() => guess(p, { cell }));
  assert.throws(() => guess(p, { cell: misses[0], match: 'otra' }));
  assert.equal(p.lives, 3);
  guess(p, { cell: misses[0] });
  assert.throws(() => guess(p, { cell: misses[0] }));
  assert.equal(p.lives, 2);
  guess(p, { cell: misses[1] });
  guess(p, { cell: misses[2] });
  assert.equal(r.phase, 'finished');
  assert.throws(() => guess(p, { hint: true }));
  assert.deepEqual(game.winners(r), []);
});

test('Carrera de ocho con progreso privado, bonificaciones, límite de tiempo y tres rondas', () => {
  assert.throws(() => play(9));
  const { game, r, p, guess, solve } = play(8, 6);
  const [, second, third] = r.players;
  assert.equal(game.competitive(r), true);
  assert.equal(r.deadline, start + 100000);
  const cell = r.board.positions.find(i => !p.found.includes(i));
  guess(p, { cell });
  const state = game.state(r, second);
  assert.equal(state.players[0].count, r.board.given.length + 1);
  assert.equal(state.players[0].found, undefined);
  assert.equal(state.positions, undefined);
  assert.equal(state.solution, undefined);
  assert.deepEqual(state.found, r.board.given);
  guess(second, { cell });
  solve(p, start + 1000);
  assert.equal(r.deadline, start + 16000);
  assert.throws(() => guess(p, { hint: true }));
  solve(second, start + 2000);
  solve(third, start + 3000);
  assert.equal(r.deadline, start + 16000);
  const base = (6 - r.board.given.length) * 10 + 20;
  assert.deepEqual(r.players.slice(0, 3).map(player => player.score), [base + 10, base + 5, base]);
  assert.equal(game.tick(r, r.deadline - 1), false);
  assert.equal(game.tick(r, r.deadline), true);
  assert.equal(r.phase, 'result');
  assert.deepEqual(game.state(r, third).solution, r.board.positions);
  assert.equal(game.tick(r, r.deadline), true);
  assert.equal(r.round, 2);
  assert.equal(p.score, base + 10);
  assert.equal(p.gained, 0);
  assert.throws(() => guess(second, { round: 1, hint: true }));
  game.tick(r, r.deadline);
  game.tick(r, r.deadline);
  assert.equal(r.round, 3);
  for (const player of r.players) solve(player, r.deadline - 50);
  assert.equal(r.phase, 'finished');
  assert.equal(r.deadline, null);
  assert.deepEqual(game.winners(r), [p.id]);
});

test('La carrera respeta la pausa y cancela el reloj si la sala se cierra', () => {
  const { r, game, p } = play(2);
  r.pausedAt = start;
  assert.equal(game.tick(r, r.deadline + 1), false);
  delete r.pausedAt;
  game.remove(r, p);
  assert.equal(r.phase, 'finished');
  assert.equal(r.deadline, null);
});

test('Los niveles suben hasta 10×10 y el reto rota de 11×11 a 14×14 a medianoche UTC', async () => {
  const { levelSize, today } = await import('../platform/michi-club/solo.js');
  assert.deepEqual([1, 3, 4, 7, 10, 13, 16, 80].map(levelSize), [5, 5, 6, 7, 8, 9, 10, 10]);
  assert.deepEqual([0, 1, 2, 3, 4].map(d => today(d * 86400000).size), [11, 12, 13, 14, 11]);
  assert.equal(today(86400000 - 1).day, '1970-01-01');
  assert.equal(today(86400000).day, '1970-01-02');
  const { game, r, p } = play(2, 10);
  assert.equal(game.state(r, p).regions.length, 100);
  assert.equal(new Set(r.cats).size, 10);
});

test('Las pistas de Michi Club avanzan desde el gato más cercano incluso en el reto de 14×14', () => {
  for (let n = 5; n <= 14; n++) {
    const delay = index => waveDelay([0], index, n);
    assert.equal(delay(1), delay(n));
    assert.ok(delay(1) < delay(n + 1));
    assert.ok(delay(n + 1) < delay(2));
    assert.ok(delay(n - 1) > delay(n));
    assert.ok(delay(n * n - 1) < 800);
    assert.equal(waveDelay([0, n * n - 1], n * n - 2, n), delay(1));
  }
});

test('En carrera, buscar junto a un gato consume una vida solo al jugador que falla y una vez por casilla', () => {
  const { r, p, guess } = play(2);
  const friend = r.players[1];
  const cat = r.board.positions.find(i => !p.found.includes(i));
  const next = cat % r.board.n ? cat - 1 : cat + 1;
  guess(p, { cell: cat });
  guess(friend, { cell: cat });
  guess(p, { cell: next });
  assert.throws(() => guess(p, { cell: next }));
  assert.deepEqual(p.misses, [next]);
  assert.equal(p.lives, 2);
  assert.equal(friend.lives, 3);
  assert.deepEqual(friend.misses, []);
});

test('Un barrido rápido termina en el primer borde atravesado, incluso en diagonal', () => {
  assert.deepEqual(strokeCell(.1, .9, 1.4, .9, 5), [4, 4]);
  assert.deepEqual(strokeCell(.9, .1, -.2, .1, 5), [0, 0]);
  assert.deepEqual(strokeCell(.5, .5, 1.5, 2.5, 5), [3, 4]);
  assert.deepEqual(strokeCell(.5, .5, -.5, -1.5, 5), [1, 0]);
  assert.deepEqual(strokeCell(.1, .1, 1, 1, 14), [13, 13]);
  assert.deepEqual(strokeCell(.5, .5, .35, .76, 10), [3, 7]);
});

test('El rebote de un barrido es progresivo y dura como máximo 45 ms entre la primera y la última casilla', () => {
  for (const steps of [2, 4, 9, 13]) {
    const times = Array.from({ length: steps + 1 }, (_, step) => sweepDelay(step, steps));
    assert.equal(times[0], 0);
    assert.ok(times.at(-1) <= 45);
    assert.ok(times.slice(1).every((time, i) => time > times[i]));
  }
});
