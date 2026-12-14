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

test('Tripulación Chispa protege el escáner, pierde la carga al fallar y guarda la energía al salir', () => {
  const { game, room, host, others: [guest], act } = setup('spark', 2);
  room.deck = ['surge', 'core'];
  assert.throws(() => act(guest, 'explore'), /turno/);
  act(host, 'tool', { kind: 'scan' });
  assert.equal(game.state(room, host).peek, 'core');
  assert.equal(game.state(room, guest).peek, null);
  assert.throws(() => act(host, 'tool', { kind: 'shield' }), /Herramienta/);
  act(host, 'explore');
  assert.equal(room.charge, 2);
  act(host, 'explore');
  assert.equal(host.hull, 2);
  assert.equal(host.score, 0);
  assert.equal(room.charge, 0);
  room.deck = ['core', 'surge'];
  guest.score = 5;
  act(guest, 'tool', { kind: 'shield' });
  act(guest, 'explore');
  assert.equal(guest.hull, 3);
  act(guest, 'explore');
  act(guest, 'bank');
  assert.equal(room.phase, 'finished');
  assert.deepEqual(game.winners(room), [guest.id]);
});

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

test('Las maniobras son privadas, permiten desviar una sobrecarga y conservar energía', () => {
  const { game, room, host, others: [guest], act } = setup('spark', 2);
  room.deck = ['cell', 'supply', 'core', 'surge'];
  host.hand = ['reroute', 'shuffle'];
  guest.hand = ['reserve'];
  act(host, 'tool', { kind: 'scan' });
  assert.deepEqual(game.state(room, host).scan, ['surge', 'core', 'supply']);
  assert.deepEqual(game.state(room, guest).hand, ['reserve']);
  assert.equal(game.state(room, guest).scan, null);
  act(host, 'maneuver', { kind: 'reroute' });
  assert.equal(room.peek, null);
  assert.throws(() => act(host, 'maneuver', { kind: 'shuffle' }), /Maniobra/);
  act(host, 'explore');
  act(host, 'explore');
  assert.equal(host.hand.length, 2);
  act(host, 'bank');
  act(guest, 'explore');
  act(guest, 'maneuver', { kind: 'reserve' });
  act(guest, 'explore');
  assert.equal(guest.score, 1);
  assert.equal(guest.hull, 2);
});

test('Una sobrecarga capturada puede volver al mazo en secreto al guardar', () => {
  const { game, room, host, others: [guest], act } = setup('spark', 2);
  room.deck = ['core', 'cell', 'surge'];
  act(host, 'tool', { kind: 'shield' });
  act(host, 'explore');
  assert.equal(host.tools, 1);
  assert.throws(() => act(host, 'bank', { depth: -1 }), /sobrecarga/);
  act(host, 'bank', { depth: 1 });
  assert.equal(host.tools, 2);
  assert.deepEqual(room.deck, ['core', 'surge', 'cell']);
  assert.equal(game.state(room, guest).deck, undefined);
  act(guest, 'explore');
  assert.throws(() => act(guest, 'bank', { depth: 1 }), /sobrecarga/);
  assert.equal(guest.score, 0);
});
