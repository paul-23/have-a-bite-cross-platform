import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { axes } from '../platform/party/decks.js';
import { spread } from '../src/orbit/dial.js';
import { goalFor, pointsFor, roundsFor } from '../src/orbit/rules.js';

function play(count = 4, settings = { mode: 'team', rounds: 5 }, language = 'es') {
  const game = createGames().orbit;
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  room.language = language;
  const players = [host, ...Array.from({ length: count - 1 }, (_, i) => game.joinRoom(room, { name: 'Amigo ' + i }).p)];
  room.match = { id: 'prueba' };
  const act = (who, action, data = {}) => game.actions[action](room, who, { match: room.match.id, round: room.round, rev: room.rev, ...data });
  act(host, 'configure', settings);
  act(host, 'start');
  const giver = () => room.players[room.turn], guessers = () => room.players.filter(p => p !== giver());
  // Coloca a cada persona a una distancia concreta del objetivo.
  const guess = (...distances) => {
    room.target = 50;
    guessers().forEach((p, i) => act(p, 'lock', { value: 50 + (distances[i] ?? distances.at(-1)) }));
  };
  return { game, room, players, host, act, giver, guessers, guess, view: p => game.state(room, p) };
}

test('Órbita: cuanto más cerca, más puntos', () => {
  const expected = [[0, 4], [1, 4], [2, 4], [3, 3], [5, 3], [6, 2], [9, 2], [10, 1], [13, 1], [14, 0], [90, 0]];
  for (const [distance, points] of expected) assert.equal(pointsFor(distance), points, String(distance));
});

test('Órbita en equipo: los puntos de quienes adivinan hacen media y suman para todos', () => {
  const g = play(4);
  g.guess(1, -5, 9);
  assert.deepEqual(g.room.recap.guesses.map(item => item.points), [4, 3, 2]);
  assert.deepEqual([g.room.recap.mean, g.room.recap.points, g.room.points], [3, 3, 3]);
  g.act(g.host, 'next');
  g.guess(0, 30, 30);
  assert.equal(g.room.recap.points, 1);
  assert.ok(g.players.every(p => p.score === 0));
});

test('Órbita en individual: cada uno suma lo suyo y todos dan pista las mismas veces', () => {
  const g = play(4, { mode: 'solo', rounds: 5 });
  assert.equal(g.room.rounds, 8);
  const given = new Map();
  for (let round = 1; round <= 8; round++) {
    const giver = g.giver(), before = giver.score;
    given.set(giver.id, (given.get(giver.id) ?? 0) + 1);
    const [first] = g.guessers(), had = first.score;
    g.guess(2, 5, 30);
    assert.equal(first.score - had, 4);
    assert.equal(giver.score - before, 2);
    if (round < 8) g.act(giver, 'next');
  }
  assert.equal(g.room.phase, 'finished');
  assert.deepEqual([...given.values()], [2, 2, 2, 2]);
  assert.equal(g.room.points, 0);
  const best = Math.max(...g.players.map(p => p.score));
  assert.deepEqual(g.game.winners(g.room), g.players.filter(p => p.score === best).map(p => p.id));
});

test('Órbita entre dos es un duelo: puntúa quien adivina y una buena pista vale un punto', () => {
  const g = play(2, { rounds: 5 }), [one, two] = g.players;
  assert.deepEqual([g.room.mode, g.room.rounds], ['solo', 6]);
  const scores = [];
  for (const [i, distance] of [0, 5, 9, 30, 13, 1].entries()) {
    g.guess(distance);
    scores.push([one.score, two.score]);
    if (i < 5) g.act(g.host, 'next');
  }
  // Rondas impares: pista de la primera persona; pares, de la segunda.
  assert.deepEqual(scores, [[1, 4], [4, 5], [4, 7], [4, 7], [4, 8], [8, 9]]);
  assert.equal(g.room.phase, 'finished');
  assert.deepEqual(g.game.winners(g.room), [two.id]);
});

test('Órbita: sin elegir nada, dos juegan un duelo y tres o más en equipo; lo elegido manda siempre', () => {
  for (const [count, mode, expected] of [[2, undefined, 'solo'], [3, undefined, 'team'], [8, undefined, 'team'], [2, 'team', 'team'], [3, 'solo', 'solo']]) {
    assert.equal(play(count, { mode, rounds: 5 }).room.mode, expected);
  }
  assert.throws(() => play(2, { mode: 'otro', rounds: 5 }), /puntuar/);
});

test('Órbita en pareja: suman juntos y la meta depende de las rondas', () => {
  const g = play(2, { mode: 'team', rounds: 5 });
  assert.deepEqual([g.room.mode, g.room.rounds], ['team', 5]);
  assert.deepEqual([5, 8, 12].map(goalFor), [9, 15, 22]);
  assert.deepEqual([[5, 3], [8, 5], [12, 8]].map(([rounds, count]) => roundsFor('solo', rounds, count)), [6, 10, 16]);
  for (let round = 1; round <= 5; round++) {
    g.guess(round < 4 ? 0 : 40);
    if (round < 5) g.act(g.host, 'next');
  }
  assert.equal(g.room.points, 12);
  assert.equal(g.game.winners(g.room).length, 2);
  const { history } = g.view(g.host);
  assert.equal(history.length, 5);
  assert.ok(history.every(item => item.axes.length === 2 && item.by && item.guesses.length === 1));
});

test('Órbita guarda en secreto el objetivo y las posiciones hasta revelar', () => {
  const g = play(3), [one, two] = g.guessers();
  assert.equal(g.view(g.giver()).target, g.room.target);
  assert.equal(g.view(one).target, undefined);
  g.act(one, 'lock', { value: 63 });
  const view = g.view(two);
  assert.deepEqual(view.committed, [one.id]);
  assert.ok(!JSON.stringify([view.selection, view.recap, view.target, view.history]).includes('63'));
  assert.equal(g.view(g.giver()).recap, undefined);
  g.act(two, 'lock', { value: 10 });
  assert.equal(g.view(one).target, g.room.target);
});

test('Órbita: pistas sin cifras, escritas o habladas, y una que llega a la vez que la última jugada', () => {
  const g = play(3), giver = g.giver(), [one, two] = g.guessers();
  assert.throws(() => g.act(giver, 'clue', { text: '50 en la escala' }), /cifra/);
  assert.throws(() => g.act(one, 'clue', { text: 'Hola' }), /terminó/);
  assert.throws(() => g.act(giver, 'lock', { value: 50 }));
  const { rev } = g.room;
  g.act(one, 'lock', { value: 43, rev });
  g.act(two, 'lock', { value: 57, rev });
  assert.equal(g.room.phase, 'result');
  assert.equal(g.view(one).clue, '');
  g.act(giver, 'clue', { text: 'Un día en el parque', rev });
  assert.equal(g.view(one).clue, 'Un día en el parque');
  assert.equal(g.room.history[0].clue, 'Un día en el parque');
  assert.throws(() => g.act(giver, 'clue', { text: 'Otra' }), /terminó/);
  g.act(giver, 'next');
  assert.throws(() => g.act(two, 'lock', { value: 20, round: 1 }), /cambiado/);
});

test('Órbita: se puede cambiar de posición hasta que elige la última persona', () => {
  const g = play(3), [one, two] = g.guessers();
  g.act(one, 'lock', { value: 10 });
  assert.throws(() => g.act(one, 'lock', { value: 20 }));
  g.act(one, 'unlock');
  assert.throws(() => g.act(one, 'unlock'), /revelado/);
  for (const value of [-1, 101, 5.5, '50', undefined]) assert.throws(() => g.act(one, 'lock', { value }), /dial/);
  g.act(one, 'lock', { value: 20 });
  g.act(two, 'lock', { value: 30 });
  assert.throws(() => g.act(one, 'unlock'), /revelado/);
  assert.equal(g.room.recap.guesses.find(item => item.id === one.id).value, 20);
});

test('Órbita: el tema se cambia una vez, antes de la pista y de la primera jugada', () => {
  const g = play(3), giver = g.giver(), [one] = g.guessers(), { axis } = g.room;
  assert.ok(g.view(giver).canSwap && !g.view(one).canSwap);
  assert.throws(() => g.act(one, 'swap'));
  g.act(giver, 'swap');
  assert.notEqual(g.room.axis, axis);
  assert.throws(() => g.act(giver, 'swap'), /cambiar de tema/);
  const other = play(3);
  other.act(other.guessers()[0], 'lock', { value: 10 });
  assert.throws(() => other.act(other.giver(), 'swap'), /cambiar de tema/);
});

test('Órbita: quien no contesta no bloquea la ronda y quien se va no la rompe', () => {
  const g = play(4), [one, two] = g.guessers();
  assert.throws(() => g.act(g.host, 'reveal'), /Todavía/);
  g.act(one, 'lock', { value: 50 });
  assert.throws(() => g.act(two, 'reveal'));
  g.act(g.host, 'reveal');
  assert.deepEqual([g.room.phase, g.room.recap.guesses.length], ['result', 1]);
  g.act(g.host, 'next');
  // Se va quien daba la pista: misma ronda, siguiente persona.
  const gone = g.giver();
  g.game.remove(g.room, gone);
  assert.deepEqual([g.room.round, g.room.phase], [2, 'clue']);
  assert.notEqual(g.giver(), gone);
  // Se va la única persona que faltaba por elegir: se revela.
  const [first, last] = g.guessers();
  g.act(first, 'lock', { value: 50 });
  g.game.remove(g.room, last);
  assert.equal(g.room.phase, 'result');
  assert.ok(g.view(first).recap.guesses.length === 1);
  g.act(g.giver(), 'next');
  // Quien crea la sala puede pasar el turno de alguien desconectado.
  const away = g.giver();
  if (away.id !== g.room.host) {
    away.online = false;
    g.act(g.room.players.find(p => p.id === g.room.host), 'reveal');
    assert.notEqual(g.giver(), away);
  }
  g.game.remove(g.room, g.room.players[1]);
  assert.equal(g.room.phase, 'finished');
  assert.ok(JSON.stringify(g.view(g.room.players[0])));
});

test('Órbita: los temas no se repiten en la sala hasta agotarlos y son todos distintos', () => {
  assert.ok(axes.length >= 200);
  assert.equal(new Set(axes.map(pair => pair.join('|'))).size, axes.length);
  const g = play(2, { mode: 'team', rounds: 12 }), seen = new Set();
  for (let match = 0; match < Math.floor(axes.length / 12); match++) {
    for (let round = 1; round <= 12; round++) {
      assert.ok(!seen.has(g.room.axis));
      seen.add(g.room.axis);
      g.guess(0);
      if (round < 12) g.act(g.host, 'next');
    }
    g.act(g.host, 'reset');
    g.act(g.host, 'start');
  }
  const english = play(2, undefined, 'en');
  english.room.axis = axes.findIndex(([left]) => left === 'Frío');
  assert.deepEqual(english.view(english.host).axes, ['Cold', 'Hot']);
});

test('Órbita: una mesa de las reglas anteriores vuelve a la sala de espera', () => {
  const g = play(3);
  g.game.restore(g.room);
  assert.equal(g.room.phase, 'clue');
  Object.assign(g.room, { deck: [['Frío', 'Caliente']], phase: 'guess' });
  delete g.room.history;
  g.game.restore(g.room);
  assert.equal(g.room.phase, 'lobby');
  assert.ok(g.view(g.host).settings);
  g.act(g.host, 'start');
  assert.equal(g.view(g.host).axes.length, 2);
});

test('Órbita separa los avatares que caen juntos sin cambiar el orden', () => {
  for (const angles of [[0, 0, 0], [-120, -119, 30, 31, 32, 119], [10, 50, 90], []]) {
    const slots = spread(angles, 12);
    assert.equal(slots.length, angles.length);
    slots.forEach((slot, i) => assert.ok(!i || slot - slots[i - 1] >= 12 - 1e-9));
  }
  assert.deepEqual(spread([10, 50, 90], 12), [10, 50, 90]);
  assert.deepEqual(spread([0, 0, 0], 12), [-12, 0, 12]);
});
