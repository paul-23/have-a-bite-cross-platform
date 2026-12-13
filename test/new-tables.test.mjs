import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { appInvitationUrl, parseDeepLink } from '../src/mobile-utils.js';
import { tableCatalog, tableIds } from '../src/table/catalog.js';

function setup(name, count = 2) {
  const game = createGames()[name];
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, index) =>
    game.joinRoom(room, { name: 'Amigo ' + index }).p)];
  const act = (who, action, data = {}, now = Date.now()) => game.actions[action](room, players[who], {
    rev: room.rev, round: room.round, match: room.match?.id, ...data
  }, now);
  const start = () => {
    act(0, 'start');
    room.match = { id: 'testing' };
  };
  return { game, room, players, start, act, view: who => game.state(room, players[who]) };
}

test('Las tres mesas validan aforo, anfitrión e invitaciones', () => {
  const origin = 'https://have-a-bite-cross-platform.onrender.com';
  for (const id of tableIds) {
    assert.throws(setup(id, 1).start, /2 jugadores/);
    const table = setup(id, tableCatalog[id].max);
    assert.throws(() => table.game.joinRoom(table.room, { name: 'Último' }), /llena/);
    assert.throws(() => table.act(1, 'start'), /disponible/);
    const games = { [id]: origin + '/' + id + '/' };
    const url = appInvitationUrl(origin, id, 'QA2345', games);
    assert.deepEqual(parseDeepLink(url, origin, games), { game: id, code: 'QA2345' });
  }
});

test('Motitas guarda las tres familias con un bono y el número repetido elimina todo el turno', () => {
  const { game, room, players, start, act, view } = setup('motitas');
  start();
  room.deck = [3, 2, 1];
  assert.throws(() => act(1, 'draw'), /disponible/);
  assert.throws(() => act(0, 'bank'), /primero/);
  assert.equal(view(1).deck, undefined);
  for (let i = 0; i < 3; i++) act(0, 'draw');
  assert.equal(view(1).available, 11);
  act(0, 'bank');
  assert.equal(players[0].score, 11);
  room.deck = [7, 7];
  act(1, 'draw');
  act(1, 'draw');
  assert.equal(view(0).phase, 'result');
  assert.deepEqual(view(0).harvest[1].drawn, [7, 7]);
  assert.equal(view(0).harvest[1].points, 0);
  assert.equal(players[1].score, 0);
  game.tick(room, room.deadline);
  assert.equal(view(0).actor, players[1].id);
  room.deck = [6];
  act(1, 'draw', {}, room.deadline - 1);
  game.tick(room, room.deadline);
  assert.equal(players[1].score, 6);
});

test('Tótem espera a todas las cartas, penaliza el falso reflejo y reconoce un único acierto', () => {
  const { game, room, players, start, act, view } = setup('totem-relampago', 3);
  start();
  room.symbols = { [players[0].id]: 3, [players[1].id]: 3, [players[2].id]: 1 };
  const dropAt = room.deadline - 500;
  assert.throws(() => act(1, 'lock', {}, dropAt), /disponible/);
  act(0, 'lock', { move: 'drop' }, dropAt);
  assert.deepEqual(view(1).dropped, [players[0].id]);
  assert.equal(view(1).symbols, undefined);
  assert.throws(() => act(0, 'lock', { move: 'drop' }, dropAt), /bajado/);
  act(1, 'lock', { move: 'drop' }, dropAt + 5);
  assert.equal(view(0).symbols, undefined);
  act(2, 'lock', { move: 'drop' }, dropAt + 10);
  assert.equal(view(0).phase, 'duel');
  assert.equal(view(1).symbols[players[0].id], 3);
  const openDeadline = view(0).deadline;
  const now = room.deadline - 1000;
  act(2, 'lock', {}, now);
  assert.equal(players[2].score, -1);
  assert.throws(() => act(2, 'lock', {}, now + 1), /pulsado/);
  act(1, 'lock', {}, now + 10);
  assert.equal(view(0).claimed, null);
  assert.equal(view(0).deadline, openDeadline);
  assert.throws(() => act(0, 'lock', {}, room.deadline), /disponible/);
  game.tick(room, room.deadline);
  assert.equal(view(0).claimed, players[1].id);
  assert.equal(players[1].score, 3);
  game.tick(room, room.deadline);
  assert.equal(view(1).round, 2);
  assert.throws(() => act(0, 'lock', { round: 1 }), /cambiado/);
});

test('Tótem baja las cartas pendientes al vencer el plazo y comparte pulsaciones casi simultáneas', () => {
  const { game, room, players, start, act, view } = setup('totem-relampago');
  start();
  room.symbols = { [players[0].id]: 5, [players[1].id]: 5 };
  game.tick(room, room.deadline);
  assert.deepEqual(view(0).dropped, players.map(player => player.id));
  const now = room.deadline - 1000;
  act(1, 'lock', {}, now);
  act(0, 'lock', {}, now + 70);
  game.tick(room, room.deadline);
  assert.deepEqual(view(0).duelWinners, players.map(player => player.id));
  assert.deepEqual(players.map(player => player.score), [2, 2]);
});

test('Espectro resuelve elecciones simultáneas sin mostrar las ajenas y premia el prisma completo', () => {
  const { game, room, players, start, act, view } = setup('espectro-7', 3);
  start();
  room.hands[players[0].id] = [1, 2, 3];
  room.hands[players[1].id] = [2, 4, 5];
  act(0, 'lock', { color: 2 });
  assert.equal(view(0).selection, 2);
  assert.equal(view(1).selection, undefined);
  assert.equal(view(1).recap, null);
  assert.throws(() => act(0, 'lock', { color: 3 }), /sellado/);
  assert.throws(() => act(1, 'lock', { color: '2' }), /color/);
  act(1, 'lock', { color: 2 });
  act(2, 'lock', { color: null });
  assert.deepEqual(view(1).recap.map(result => result.collision), [true, true, false]);
  assert.deepEqual(players.map(player => player.score), [0, 0, 0]);
  game.tick(room, room.deadline);
  players[0].colors = [0, 1, 2, 3, 4, 5];
  room.highlight = 6;
  room.hands[players[0].id] = [4, 5, 6];
  assert.throws(() => act(0, 'lock', { color: 2 }, room.deadline - 5), /color/);
  act(0, 'lock', { color: 6 }, room.deadline - 5);
  game.tick(room, room.deadline);
  const result = view(1).recap[0];
  assert.equal(result.complete, true);
  assert.equal(result.points, 26);
  assert.deepEqual(view(0).colors, []);
});

test('Espectro reparte tres cartas privadas y permite arriesgar una cuarta con opción de saturación', () => {
  const { room, players, start, act, view } = setup('espectro-7', 6);
  start();
  for (const [index, player] of players.entries()) {
    assert.equal(new Set(view(index).hand).size, 3);
    assert.deepEqual(view(index).hand, room.hands[player.id]);
    assert.equal(view(index).hands, undefined);
    assert.equal(view(index).deck, undefined);
  }
  assert.equal(room.deck.length, 24);
  assert.equal(Object.values(room.powers).length, 6);
  assert.equal(view(0).powers, undefined);
  assert.equal(view(0).power, room.powers[players[0].id]);
  room.powers[players[1].id] = 'seal';
  room.hands[players[0].id] = [0, 1, 2];
  room.hands[players[1].id] = [3, 4, 5];
  room.deck = [4, 6];
  assert.throws(() => act(0, 'lock', { color: 6 }), /mano/);
  act(0, 'lock', { move: 'draw' });
  assert.equal(view(0).hand.length, 4);
  assert.deepEqual(view(0).extra, { color: 6, drawn: [6], bust: false, saved: false });
  assert.equal(view(1).extra, undefined);
  assert.throws(() => act(0, 'lock', { move: 'draw' }), /una vez/);
  act(1, 'lock', { move: 'draw' });
  assert.equal(view(1).extra.bust, true);
  assert.equal(view(1).selection, null);
  assert.throws(() => act(1, 'lock', { color: 3 }), /sellado/);
  act(0, 'lock', { color: 6 });
  assert.equal(view(0).selection, 6);
});

test('Espectro gasta Vida extra al repetir y Roba tres se corta al saturar la mano', () => {
  const { room, players: [a, b], start, act, view } = setup('espectro-7');
  start();
  room.hands = { [a.id]: [0, 1, 2], [b.id]: [0, 1, 2] };
  room.powers = { [a.id]: 'life', [b.id]: 'triple' };
  room.deck = [6, 2, 4, 1];
  assert.throws(() => act(0, 'lock', { move: 'triple' }), /Roba tres/);
  act(0, 'lock', { move: 'draw' });
  assert.equal(view(0).extra.saved, true);
  assert.equal(view(0).selection, undefined);
  assert.deepEqual(view(0).hand, [0, 1, 2]);
  assert.equal(view(1).extra, undefined);
  act(1, 'lock', { move: 'triple' });
  assert.deepEqual(view(1).extra.drawn, [4, 2]);
  assert.deepEqual(view(1).hand, [0, 1, 2, 4]);
  assert.deepEqual(room.deck, [6]);
  assert.equal(view(1).selection, null);
  act(0, 'lock', { color: 0 });
  assert.equal(view(0).recap[0].saved, true);
  assert.equal(view(0).recap[1].bust, true);
});

test('Espectro roba tres cartas distintas en orden y Eco premia a un color vecino', () => {
  const { room, players: [a, b], start, act, view } = setup('espectro-7');
  start();
  room.hands = { [a.id]: [0, 1, 2], [b.id]: [0, 1, 2] };
  room.powers = { [a.id]: 'triple', [b.id]: 'echo' };
  room.highlight = 3;
  room.deck = [5, 6, 3];
  act(0, 'lock', { move: 'triple' });
  assert.deepEqual(view(0).extra.drawn, [3, 6, 5]);
  assert.deepEqual(view(0).hand, [0, 1, 2, 3, 6, 5]);
  assert.throws(() => act(0, 'lock', { move: 'draw' }), /una vez/);
  act(0, 'lock', { color: 5 });
  act(1, 'lock', { color: 2 });
  assert.deepEqual(view(0).recap.map(result => result.points), [6, 5]);
});

test('Espectro solo protege contra choques cuando el bloqueo es único', () => {
  const { game, room, players: [a, b], start, act, view } = setup('espectro-7');
  start();
  room.hands = { [a.id]: [0, 1, 2], [b.id]: [0, 1, 2] };
  room.powers = { [a.id]: 'seal', [b.id]: 'triple' };
  assert.throws(() => act(1, 'lock', { move: 'seal', color: 0 }), /Bloqueo/);
  act(0, 'lock', { move: 'seal', color: 0 });
  assert.equal(view(1).seals, undefined);
  assert.equal(view(1).recap, null);
  act(1, 'lock', { color: 0 });
  assert.deepEqual(view(0).recap.map(result => result.collision), [false, true]);
  game.tick(room, room.deadline);
  room.hands = { [a.id]: [0, 1, 2], [b.id]: [0, 1, 2] };
  room.powers = { [a.id]: 'seal', [b.id]: 'seal' };
  act(0, 'lock', { move: 'seal', color: 1 }, room.deadline - 20);
  act(1, 'lock', { move: 'seal', color: 1 }, room.deadline - 10);
  assert.deepEqual(view(0).recap.map(result => result.collision), [true, true]);
});

test('Las tres mesas avanzan y cierran una partida aunque haya desconexiones', () => {
  for (const id of tableIds) {
    const { game, room, start, view, act } = setup(id);
    start();
    let transitions = 0;
    while (room.phase !== 'finished' && transitions++ < 120) {
      assert.equal(game.tick(room, room.deadline), true);
    }
    assert.equal(room.phase, 'finished');
    assert.equal(view(0).round, view(0).rounds);
    assert.deepEqual(game.winners(room), []);
    act(0, 'reset');
    assert.equal(room.phase, 'lobby');
  }
});
