import test from 'node:test';
import assert from 'node:assert/strict';
import { restoreDeal } from '../platform/party/spectrum-deal.js';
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
  const start = (mode = 'colors') => {
    act(0, 'start', { mode });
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

function dealTable(count = 2) {
  const table = setup('espectro-7', count);
  table.start('deal');
  const { room, players } = table;
  assert.equal(room.stock.length + room.used.length + players.flatMap(player => player.wilds).length, 96);
  assert.equal(table.view(0).stock, undefined);
  assert.equal(table.view(0).pendingCards, undefined);
  Object.assign(room, { stock: [], used: [], effect: null, turn: 0, phase: 'deal' });
  for (const [i, player] of players.entries()) Object.assign(player, { line: [i + 1], out: null, wilds: [] });
  return { ...table, decide: (who, move, target, card) => table.act(who, 'decide', { move, card, targetId: players[target]?.id }) };
}

test('Reparto multiplica los números antes de sumar y un repetido pierde la ronda', () => {
  const { room, players, decide, view } = dealTable();
  players[0].line = [0, 3, 10, '×2', '+6', 'eco'];
  room.stock = [2];
  assert.throws(() => decide(1, 'hit'));
  decide(0, 'stay');
  assert.equal(view(1).rows[0].points, 42);
  decide(1, 'hit');
  assert.equal(room.phase, 'result');
  assert.equal(view(0).rows[1].out, 'repeat');
  assert.deepEqual(players.map(p => p.score), [42, 0]);
});

test('Espectro permite encadenar robos hasta plantarse y rota el inicio de la ronda', () => {
  const { room, players, game, decide, view } = dealTable();
  room.stock = [8, 7, 6, 5, 4, 3];
  decide(0, 'hit');
  decide(0, 'hit');
  assert.equal(view(1).actor, players[0].id);
  assert.deepEqual(players[0].line, [1, 3, 4]);
  decide(0, 'stay');
  assert.equal(view(1).actor, players[1].id);
  decide(1, 'stay');
  game.tick(room, room.deadline);
  assert.deepEqual(players.map(p => p.line), [[6], [5]]);
  decide(1, 'hit');
  decide(1, 'hit');
  assert.deepEqual(players[1].line, [5, 7, 8]);
  assert.equal(view(0).actor, players[1].id);
});

test('Roba tres guarda comodines y pausa el robo si hay una vida para salvarse', () => {
  const { room, players, decide, view } = dealTable(3);
  room.stock = [8, 'freeze', 2, 'life', 'triple'];
  decide(0, 'hit');
  assert.deepEqual(view(0).wilds, ['triple']);
  assert.deepEqual(view(1).wilds, []);
  assert.equal(view(1).players[0].wilds, undefined);
  assert.throws(() => decide(1, 'play', 2, 'triple'));
  decide(0, 'play', 1, 'triple');
  assert.equal(view(1).rescue.number, 2);
  assert.equal(view(1).actor, players[1].id);
  assert.deepEqual(room.stock, [8, 'freeze']);
  assert.throws(() => decide(0, 'hit'));
  decide(1, 'save');
  assert.deepEqual(players[1].line, [2]);
  assert.deepEqual(view(1).wilds, ['freeze']);
  assert.equal(view(0).actor, players[0].id);
  decide(1, 'play', 0, 'freeze');
  assert.equal(players[0].out, 'freeze');
  assert.equal(view(0).actor, players[1].id);
  assert.deepEqual(room.stock, [8]);
});

test('Reparto cierra al séptimo número, limita el robo y adjudica la victoria al puntuar', () => {
  const { room, players, game, decide, view } = dealTable();
  players[0].line = [0, 1, 2, 3, 4, 5, '×2', '+2'];
  players[0].score = 170;
  room.stock = [11, 12, 6, 'triple'];
  decide(0, 'hit');
  decide(0, 'play', 0, 'triple');
  assert.equal(room.phase, 'result');
  assert.deepEqual(room.stock, [11, 12]);
  assert.equal(view(1).rows[0].points, 59);
  assert.deepEqual(players.map(p => p.score), [229, 2]);
  game.tick(room, room.deadline);
  assert.equal(room.phase, 'finished');
  assert.deepEqual(game.winners(room), [players[0].id]);
});

test('Reparto transfiere la segunda vida, respeta el orden inicial y recicla solo descartes', () => {
  const { room, players, game, decide } = dealTable(3);
  players[0].line.push('life');
  room.stock = ['life'];
  room.discard = [12];
  decide(0, 'hit');
  decide(0, 'play', 1, 'life');
  assert.deepEqual(players[1].line, [2, 'life']);
  decide(0, 'stay');
  decide(1, 'hit');
  assert.deepEqual(players[1].line, [2, 'life', 12]);
  assert.deepEqual(room.used, ['life', 12]);
  decide(1, 'stay');
  decide(2, 'stay');
  room.stock = [7, 6, 5];
  game.tick(room, room.deadline);
  assert.deepEqual(players.map(p => p.line), [[7], [5], [6]]);
  assert.equal(room.turn, 1);
});

test('Los comodines pueden conservarse durante el recuento y no se vuelven a barajar', () => {
  const { room, players, decide, view, game } = dealTable();
  room.stock = [8, 5, 1, 'life', 'freeze'];
  decide(0, 'hit');
  decide(0, 'hit');
  decide(0, 'hit');
  decide(0, 'decline');
  assert.deepEqual(view(0).wilds, ['freeze', 'life']);
  assert.equal(players[0].out, 'repeat');
  assert.throws(() => decide(0, 'play', 1, 'freeze'));
  decide(1, 'stay');
  game.tick(room, room.deadline);
  assert.deepEqual(room.discard, [1]);
  assert.deepEqual(view(0).wilds, ['freeze', 'life']);
  decide(0, 'play', 1, 'freeze');
  assert.throws(() => decide(0, 'play', 1, 'life'));
  assert.deepEqual(view(0).wilds, ['life']);
  decide(0, 'play', 0, 'life');
  assert.equal(view(0).actor, players[0].id);
  assert.deepEqual(view(0).wilds, []);
});

test('El reloj conserva las vidas guardadas y no se reinicia por una intervención ajena', () => {
  const { room, players, game, decide, view } = dealTable(3);
  const deadline = room.deadline;
  players[1].wilds = ['life', 'life'];
  players[0].wilds = ['life'];
  decide(1, 'play', 2, 'life');
  assert.equal(room.deadline, deadline);
  assert.throws(() => decide(1, 'play', 2, 'life'));
  assert.deepEqual(view(1).wilds, ['life']);
  room.stock = [1];
  decide(0, 'hit');
  room.pausedAt = room.deadline - 500;
  assert.equal(game.tick(room, room.deadline + 10000), false);
  assert.equal(view(0).rescue.number, 1);
  delete room.pausedAt;
  game.tick(room, room.deadline);
  assert.deepEqual(view(0).wilds, ['life']);
  assert.equal(players[0].out, 'repeat');
  assert.equal(view(1).actor, players[1].id);
  game.tick(room, room.deadline);
  assert.equal(view(1).actor, players[2].id);
  game.tick(room, room.deadline);
  assert.equal(room.phase, 'result');
});

test('Recupera una sala antigua interrumpida por una acción durante el reparto', () => {
  const { room, players, view } = dealTable();
  for (const player of players) delete player.wilds;
  players[0].line = [];
  players[1].line = [];
  room.effect = { id: players[0].id, card: 'freeze' };
  room.pendingCards = [{ id: players[1].id, count: 1 }];
  room.used = ['freeze'];
  room.stock = ['triple'];
  restoreDeal(room, Date.now());
  restoreDeal(room, Date.now());
  assert.deepEqual(view(0).wilds, ['freeze']);
  assert.deepEqual(view(1).wilds, ['triple']);
  assert.deepEqual(room.used, []);
  assert.equal(view(0).rescue, null);
  assert.equal(view(0).actor, players[0].id);
});
