import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';

function setup(name, players) {
  const game = createGames()[name];
  const { r: room, p: host } = game.newRoom({ name: 'Uno' });
  const others = Array.from({ length: players - 1 }, (_, index) => game.joinRoom(room, { name: 'Equipo ' + index }).p);
  const act = (who, action, details) => game.actions[action](room, who, {
    rev: room.rev, round: room.round, match: room.match?.id, ...details
  });
  act(host, 'start');
  room.match = { id: 'testing' };
  return { game, room, host, others, act };
}

test('Clave Cero oculta la carta, filtra pistas y permite respuestas simultáneas', () => {
  const { game, room, host, others: [one, two], act } = setup('clue', 3);
  room.card = ['Volcán', 'Tierra', ['lava', 'erupción', 'montaña']];
  assert.equal(game.state(room, one).card, undefined);
  assert.deepEqual(game.state(room, host).card, room.card);
  assert.throws(() => act(host, 'clue', { text: 'Puede expulsar LÁVA.' }), /prohibida/);
  assert.throws(() => act(host, 'guess', { text: 'volcán', attempt: 0 }), /disponible/);
  const rev = room.rev;
  act(one, 'guess', { text: 'Cementerio', attempt: 0, rev });
  act(host, 'clue', { text: 'Forma enormes nubes de ceniza.', rev });
  assert.deepEqual(game.state(room, two).clues, ['Forma enormes nubes de ceniza.']);
  assert.throws(() => act(one, 'guess', { text: 'Cementerio', attempt: 0, rev }), /procesó/);
  assert.equal(game.state(room, two).attempts, 0);
  act(two, 'guess', { text: 'vOlcan', attempt: 0, rev });
  assert.equal(room.phase, 'result');
  assert.equal(room.roundPoints, 3);
  assert.deepEqual(game.state(room, two).card, room.card);
});

test('Clave Cero conserva una pista enviada al mismo tiempo que el acierto', () => {
  const { game, room, host, others: [guest], act } = setup('clue', 3);
  room.card = ['Volcán', 'Tierra', ['lava', 'erupción', 'montaña']];
  const rev = room.rev;
  act(guest, 'guess', { text: 'volcán', attempt: 0 });
  assert.equal(room.phase, 'result');
  assert.equal(room.roundPoints, 3);
  assert.deepEqual(game.state(room, guest).clues, []);
  assert.throws(() => act(guest, 'clue', { text: 'Ceniza' }), /terminó/);
  act(host, 'clue', { text: 'Una nube de ceniza', rev });
  assert.deepEqual(game.state(room, guest).clues, ['Una nube de ceniza']);
  assert.equal(room.roundPoints, 3);
  assert.throws(() => act(host, 'clue', { text: 'Una segunda pista' }), /terminó/);
});

test('Órbita mantiene privados el objetivo y las posiciones y puntúa la mediana', () => {
  const { game, room, host, others: [one, two], act } = setup('orbit', 3);
  room.target = 53;
  assert.equal(game.state(room, host).target, 53);
  assert.equal(game.state(room, one).target, undefined);
  assert.throws(() => act(host, 'clue', { text: '50 en la escala' }), /cifra/);
  assert.throws(() => act(host, 'lock', { value: 53 }), /disponible/);
  const rev = room.rev;
  act(one, 'lock', { value: 47, rev });
  act(host, 'clue', { text: 'El vuelo de una cometa en domingo', rev });
  assert.equal(game.state(room, two).selection, undefined);
  assert.equal(game.state(room, two).median, undefined);
  assert.throws(() => act(one, 'lock', { value: 47 }), /disponible/);
  assert.throws(() => act(two, 'lock', { value: 61, match: 'old' }), /cambiado/);
  act(two, 'lock', { value: 61, rev });
  assert.equal(game.state(room, two).median, 54);
  assert.equal(game.state(room, two).target, 53);
  assert.equal(room.roundPoints, 3);
  act(host, 'next');
  assert.equal(room.players[room.turn], one);
  assert.throws(() => act(two, 'lock', { value: 20, round: 1 }), /cambiado/);
});

test('Órbita revela la mediana aunque toda la mesa juegue con una pista hablada', () => {
  const { game, room, host, others: [one, two], act } = setup('orbit', 3);
  room.target = 50;
  act(one, 'lock', { value: 43 });
  assert.equal(room.phase, 'clue');
  assert.equal(game.state(room, two).target, undefined);
  act(two, 'lock', { value: 57 });
  assert.equal(room.phase, 'result');
  assert.equal(room.roundPoints, 3);
  assert.equal(game.state(room, two).median, 50);
  assert.deepEqual(game.state(room, two).clues, []);
  act(host, 'clue', { text: 'Un día en el parque', rev: room.rev - 1 });
  assert.equal(room.phase, 'result');
  assert.equal(room.roundPoints, 3);
  assert.deepEqual(game.state(room, two).clues, ['Un día en el parque']);
  assert.throws(() => act(host, 'clue', { text: 'Una segunda pista' }), /terminó/);
  act(host, 'next');
  assert.throws(() => act(one, 'clue', { text: 'Ronda anterior', round: 1, rev: room.rev - 1 }), /cambiado/);
});

test('Clave Cero: las rondas se eligen en la sala y nunca son menos que jugadores', () => {
  for (const [count, chosen, rounds, goal] of [[3, undefined, 5, 8], [3, 3, 3, 5], [3, 10, 10, 16], [7, 3, 7, 12]]) {
    const game = createGames().clue;
    const { r: room, p: host } = game.newRoom({ name: 'Alba' });
    const guests = Array.from({ length: count - 1 }, (_, i) => game.joinRoom(room, { name: 'Amigo ' + i }).p);
    const configure = (who, rounds) => game.actions.configure(room, who, { rounds, rev: room.rev });
    assert.throws(() => configure(guests[0], 8), /elige las rondas/);
    assert.throws(() => configure(host, 4), /cuántas rondas/);
    if (chosen) configure(host, chosen);
    assert.equal(game.state(room, guests[0]).settings.rounds, chosen ?? 5);
    game.actions.start(room, host, { rev: room.rev });
    const state = game.state(room, host);
    assert.deepEqual([state.rounds, state.goal], [rounds, goal]);
  }
});
