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
