import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames, gameIds, legacyGameIds } from '../platform/games.js';
import { graceMs } from '../platform/party/ultima.js';
import { parseDeepLink } from '../src/mobile-utils.js';

const card = (id, rank, suit = 0) => ({ id, rank, suit });
const wild = (id, rank = 'wild') => card(id, rank, null);

function setup(count = 2) {
  const game = createGames().ultima;
  const { r, p } = game.newRoom({ name: 'Alba' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'Jugador ' + i });
  const act = (event, data = {}, who = r.players[r.turn], now = 1000) => game.actions[event](r, who, { rev: r.rev, ...data }, now);
  act('start', {}, p);
  return { game, r, p, act, view: (who = p) => game.state(r, who) };
}

// Una mesa conocida: un 5 coral arriba y el turno en la primera persona.
function table(count, ...hands) {
  const t = setup(count);
  Object.assign(t.r, { turn: 0, color: 0, top: card(200, 5) });
  hands.forEach((hand, i) => { t.r.players[i].hand = hand; });
  return t;
}

test('Última: reparte siete cartas de una baraja de 108 y no enseña las ajenas', () => {
  const { r, act, view } = setup(8);
  const cards = [r.top, ...r.deck, ...r.players.flatMap(player => player.hand)];
  assert.equal(cards.length, 108);
  assert.equal(new Set(cards.map(item => item.id)).size, 108);
  const amount = rank => cards.filter(item => item.rank === rank).length;
  assert.deepEqual([0, 7, 'skip', 'reverse', 'draw2', 'wild', 'wild4'].map(amount), [4, 8, 8, 8, 8, 4, 4]);
  assert.equal(typeof r.top.rank, 'number');
  const s = view();
  assert.equal(s.hand.length, 7);
  assert.equal(s.stock, 51);
  assert.ok(!('deck' in s || 'used' in s));
  for (const other of s.players) {
    assert.equal(other.count, 7);
    assert.ok(!('hand' in other || 'token' in other || 'graceUntil' in other));
  }
  const waiting = r.players[(r.turn + 1) % 8];
  assert.deepEqual(view(waiting).options, []);
  assert.equal(view(waiting).canDraw, false);
  assert.throws(() => act('draw', {}, waiting), /turno/);
  assert.throws(() => act('pass'), /roba del mazo/);
});

test('Última: encajan el color, el número, el símbolo y los comodines', () => {
  const { r, p, act, view } = table(2, [card(0, 5, 1), card(1, 9), card(2, 9, 2), wild(3), wild(4, 'wild4')], [card(9, 1), card(8, 1)]);
  assert.deepEqual(view().options, [0, 1, 3, 4]);
  assert.throws(() => act('play', { card: 2 }), /no encaja/);
  assert.throws(() => act('play', { card: 9 }), /no encaja/);
  assert.throws(() => act('play', { card: 3 }), /color/);
  assert.throws(() => act('play', { card: 3, color: 4 }), /color/);
  act('play', { card: 3, color: 2 });
  assert.equal(r.color, 2);
  assert.equal(r.turn, 1);
  r.turn = 0;
  assert.deepEqual(view().options, [2, 4]);
  assert.equal(p.hand.length, 4);
});

test('Última: +2 y +4 hacen robar y quitan el turno', () => {
  const { r, act } = table(3, [card(0, 'draw2'), card(1, 1), card(2, 1)], [card(3, 2), card(4, 2)], [wild(5, 'wild4'), card(6, 2), card(7, 2)]);
  act('play', { card: 0 });
  assert.equal(r.players[1].hand.length, 4);
  assert.equal(r.turn, 2);
  assert.deepEqual(r.last, { type: 'play', by: r.players[0].id, target: r.players[1].id, count: 2 });
  act('play', { card: 5, color: 3 });
  assert.equal(r.players[0].hand.length, 6);
  assert.equal(r.turn, 1);
  assert.equal(r.color, 3);
});

test('Última: Prohibido y Reversa con tres personas y con dos', () => {
  const three = table(3, [card(0, 'reverse'), card(1, 1), card(2, 1)], [card(3, 1), card(4, 1), card(7, 1)], [card(5, 'skip'), card(6, 1), card(8, 1)]);
  three.act('play', { card: 0 });
  assert.equal(three.r.turn, 2);
  three.act('play', { card: 5 });
  assert.equal(three.r.turn, 0, 'Prohibido respeta el sentido inverso');
  for (const rank of ['reverse', 'skip']) {
    const two = table(2, [card(0, rank), card(1, 1), card(2, 1)], [card(3, 1), card(4, 1)]);
    two.act('play', { card: 0 });
    assert.equal(two.r.turn, 0, rank);
  }
});

test('Última: la carta robada se juega o se pasa, y si no encaja pierde el turno', () => {
  const { r, act, view } = table(2, [card(0, 3), card(1, 3, 1)], [card(2, 3, 1), card(3, 4, 1)]);
  r.deck = [card(20, 8, 3), card(21, 8)];
  act('draw');
  assert.equal(view().drawn, 21);
  assert.equal(view(r.players[1]).drawn, null);
  assert.deepEqual(view().options, [21]);
  assert.throws(() => act('draw'), /robar/);
  assert.throws(() => act('play', { card: 0 }), /no encaja/);
  act('pass');
  assert.equal(r.turn, 1);
  act('draw');
  assert.equal(r.turn, 0);
  assert.equal(r.drawn, null);
});

test('Última: el descarte vuelve al mazo y sin cartas se puede pasar', () => {
  const { r, act, view } = table(2, [card(0, 3, 1), card(1, 3, 1)], [card(2, 3, 1), card(3, 4, 1)]);
  Object.assign(r, { deck: [], used: [card(30, 1, 2)] });
  act('draw');
  assert.equal(r.used.length, 0);
  assert.equal(view(r.players[1]).canDraw, false);
  assert.equal(view(r.players[1]).canPass, true);
  act('pass');
  assert.equal(r.turn, 0);
});

test('Última: hay un margen para cantarla y después cualquiera puede pillarte', () => {
  const { game, r, act, view } = table(3, [card(0, 1), card(1, 1, 1)], [card(2, 2), card(3, 2), card(4, 2)], [card(5, 3), card(6, 3)]);
  const [a, b, c] = r.players;
  const alert = who => view(c).players.find(player => player.id === who.id).alert;
  act('play', { card: 0 }, a, 1000);
  assert.equal(r.deadline, 1000 + graceMs);
  assert.equal(alert(a), 'grace');
  assert.throws(() => act('catch', { player: a.id }, b), /adelantado/);
  assert.equal(game.tick(r, 999 + graceMs), false);
  const { rev } = r;
  assert.equal(game.tick(r, 1000 + graceMs), true);
  assert.ok(r.rev > rev);
  assert.equal(alert(a), 'open');
  assert.equal(r.deadline, null);
  assert.throws(() => act('catch', { player: a.id }, a));
  act('catch', { player: a.id }, c);
  assert.equal(a.hand.length, 3);
  assert.equal(alert(a), null);
  assert.deepEqual(r.last, { type: 'caught', by: c.id, target: a.id, count: 2 });
  assert.throws(() => act('catch', { player: a.id }, b), /adelantado/);
  assert.equal(r.turn, 1, 'pillar no cambia el turno');
});

test('Última: cantarla protege, y sin cantarla no se puede ganar', () => {
  const { game, r, act, view } = table(2, [card(0, 'skip'), card(1, 1)], [card(2, 2), card(3, 2)]);
  const [a, b] = r.players;
  act('play', { card: 0 }, a, 1000);
  assert.equal(r.turn, 0);
  assert.throws(() => act('play', { card: 1 }), /Última/);
  act('call', {}, a);
  assert.equal(game.tick(r, 9999), false);
  assert.throws(() => act('catch', { player: a.id }, b), /adelantado/);
  assert.throws(() => act('call', {}, a), /no hace falta/);
  act('play', { card: 1 });
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), [a.id]);
  assert.equal(r.deadline, null);
  assert.throws(() => act('draw'), /turno/);
  act('reset', {}, a);
  assert.ok(!view().hand);
  act('start', {}, a);
  assert.ok(r.players.every(player => player.hand.length === 7 && !player.alert));
  assert.equal(r.winner, null);
});

test('Última: cantar o pillar mientras otra persona juega no invalida su jugada', () => {
  const { r, act } = table(3, [card(0, 1), card(1, 1, 1)], [card(2, 2), card(3, 2), card(4, 2)], [card(5, 3), card(6, 3), card(7, 3)]);
  const [a, b] = r.players;
  act('play', { card: 0 }, a);
  const { rev } = r;
  act('call', { rev: rev - 1 }, a);
  act('play', { card: 2, rev }, b);
  assert.equal(r.turn, 2);
  assert.throws(() => act('draw', { rev }), /mesa/, 'una jugada de otro turno sí caduca');
  assert.throws(() => act('draw', { match: 'otra' , rev }), /mesa/);
});

test('Última: si alguien se va la mesa continúa y conserva todas las cartas', () => {
  for (const [leaver, direction, next] of [[0, 1, 1], [0, -1, 3], [2, 1, 0], [3, -1, 0]]) {
    const { game, r } = setup(4);
    Object.assign(r, { turn: 0, direction });
    const expected = r.players[next], player = r.players[leaver];
    game.remove(r, player);
    assert.equal(r.phase, 'play');
    assert.equal(r.players[r.turn], expected, [leaver, direction].join());
    assert.equal(1 + r.deck.length + r.used.length + r.players.flatMap(item => item.hand).length, 108);
  }
  const { game, r } = setup(2);
  game.remove(r, r.players[1]);
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), []);
});

test('Última: sustituye a Doble Pulso en enlaces y salas guardadas', () => {
  assert.ok(gameIds.includes('ultima') && !gameIds.includes('pulso'));
  assert.equal(legacyGameIds.pulso, 'ultima');
  const origin = 'https://haveabiteplay.com', games = { ultima: origin + '/ultima/' };
  for (const path of ['/ultima/', '/invite-ultima.html', '/pulso/', '/invite-pulso.html']) {
    assert.deepEqual(parseDeepLink(origin + path + '?room=ABC234', origin, games), { game: 'ultima', code: 'ABC234' }, path);
  }
  const { game, r, p, act, view } = setup(2);
  const old = { ...r, phase: 'play', tops: [card(1, 2), card(2, 3)], colors: [0, 1], bonus: null, match: { id: 'x' } };
  delete old.top;
  game.restore(old);
  assert.equal(old.phase, 'lobby');
  assert.ok(!('tops' in old || 'match' in old));
  game.rooms.set(old.code, old);
  game.actions.start(old, p, { rev: old.rev }, 0);
  assert.equal(old.phase, 'play');
  assert.equal(game.state(old, p).hand.length, 7);
  // Una partida de Última en curso se recupera tal cual.
  const top = r.top;
  game.restore(r);
  assert.equal(r.phase, 'play');
  assert.equal(view().top, top);
  assert.ok(act);
});

test('Última: partidas completas de 2 a 8 personas, con descuidos, conservan las 108 cartas', () => {
  for (let count = 2; count <= 8; count++) for (let round = 0; round < 12; round++) {
    const { game, r, act, view } = setup(count);
    let now = 0;
    for (let step = 0; r.phase === 'play' && step < 6000; step++) {
      now += 700;
      game.tick(r, now);
      const open = r.players.find(player => player.alert === 'open');
      if (open && step % 3 === 0) act('catch', { player: open.id }, r.players.find(player => player !== open), now);
      const quiet = r.players.find(player => ['grace', 'open'].includes(player.alert));
      if (quiet && step % 2) act('call', {}, quiet, now);
      const actor = r.players[r.turn], s = view(actor);
      const choice = s.hand.find(item => s.options.includes(item.id));
      if (choice && (s.hand.length > 1 || actor.alert === 'called')) act('play', { card: choice.id, color: step % 4 }, actor, now);
      else if (choice) act('call', {}, actor, now);
      else act(s.canDraw ? 'draw' : 'pass', {}, actor, now);
      const cards = [r.top, ...r.deck, ...r.used, ...r.players.flatMap(player => player.hand)];
      assert.equal(new Set(cards.map(item => item.id)).size, 108);
      assert.equal(cards.length, 108);
      for (const player of r.players) assert.ok(!player.alert || player.hand.length === 1);
    }
    assert.equal(r.phase, 'finished');
  }
});

// Mesa libre: un 5 coral arriba, con las opciones indicadas.
function free(count, settings, ...hands) {
  const t = setup(count);
  t.r.phase = 'lobby';
  t.act('configure', { mode: 'free', ...settings }, t.p);
  t.r.phase = 'play';
  Object.assign(t.r, { turn: 0, color: 0, top: card(200, 5), stack: 0 });
  hands.forEach((hand, i) => { t.r.players[i].hand = hand; });
  return t;
}

test('Última: la sala elige reglas clásicas o libres y solo el anfitrión las cambia', () => {
  const game = createGames().ultima;
  const { r, p } = game.newRoom({ name: 'Alba' });
  const guest = game.joinRoom(r, { name: 'Pau' }).p;
  const act = (event, data, who) => game.actions[event](r, who, { rev: r.rev, ...data }, 1000);
  assert.deepEqual(game.state(r, guest).settings, { mode: 'classic', multi: true, stack2: true, stack4: true });
  assert.throws(() => act('configure', { mode: 'free' }, guest), /anfitri|creado/);
  act('configure', { mode: 'free', stack4: false, multi: 'sí' }, p);
  assert.deepEqual(game.state(r, guest).settings, { mode: 'free', multi: true, stack2: true, stack4: false });
  act('start', {}, p);
  assert.throws(() => act('configure', { mode: 'classic' }, p), /anfitri|creado/);
  assert.equal(game.state(r, guest).settings.mode, 'free');
});

test('Última libre: se echan juntas varias cartas del mismo número', () => {
  const { r, p, act } = free(3, {}, [card(0, 5, 2), card(1, 5, 3), card(2, 5, 1), card(3, 7), card(4, 'skip')], [card(9, 1)], [card(8, 1)]);
  assert.throws(() => act('play', { cards: [0, 3] }), /mismo número/);
  assert.throws(() => act('play', { cards: [0, 0] }), /no encaja/);
  act('play', { cards: [1, 0, 2] });
  assert.deepEqual([r.top.id, r.color, r.turn, p.hand.length], [2, 1, 1, 2]);
  assert.deepEqual(r.last.cards, [1, 0, 2]);
  assert.equal(r.used.length, 3);
  // La primera debe encajar: un 7 verde no entra sobre un 5 de jade aunque detrás vaya otro 5.
  r.turn = 0;
  p.hand.push(card(5, 7, 0), card(6, 7, 1));
  assert.throws(() => act('play', { cards: [5, 6] }), /no encaja/);
  // En la partida clásica no se juntan.
  const classic = table(2, [card(0, 5, 2), card(1, 5, 3)], [card(9, 1)]);
  assert.throws(() => classic.act('play', { cards: [0, 1] }), /una en una/);
});

test('Última libre: juntar hasta quedarse sin cartas gana, y quedarse con una obliga a cantarla', () => {
  const { r, p, act } = free(2, {}, [card(0, 5, 2), card(1, 5, 3)], [card(9, 1), card(8, 2)]);
  act('play', { cards: [0, 1] });
  assert.deepEqual([r.phase, r.winner], ['finished', p.id]);
  const other = free(2, {}, [card(0, 5, 2), card(1, 5, 3), card(2, 9)], [card(9, 1), card(8, 2)]);
  other.act('play', { cards: [0, 1] }, other.p, 1000);
  assert.equal(other.p.alert, 'grace');
});

test('Última libre: los +2 y +4 se acumulan hasta que alguien no puede sumar', () => {
  const draw2 = (id, suit) => card(id, 'draw2', suit);
  const { r, act, view } = free(3, {},
    [draw2(0, 0), card(1, 9)], [draw2(10, 2), card(11, 9)], [wild(20, 'wild4'), draw2(21, 1), draw2(22, 3), card(23, 1)]);
  const [a, b, c] = r.players;
  r.deck = Array.from({ length: 20 }, (_, i) => card(100 + i, 3, 1));
  act('play', { card: 0 }, a);
  assert.deepEqual([r.stack, r.turn, b.hand.length], [2, 1, 2]);
  assert.deepEqual(view(b).options, [10]);
  act('play', { card: 10 }, b);
  assert.deepEqual([r.stack, r.turn], [4, 2]);
  // Sobre un +2 vale cualquier +2 y el +4.
  assert.deepEqual(view(c).options, [20, 21, 22]);
  act('play', { card: 20, color: 1 }, c);
  assert.deepEqual([r.stack, r.turn, r.color], [8, 0, 1]);
  // Sobre el +4 solo entra el +2 del color pedido, y aquí no lo hay.
  assert.deepEqual(view(a).options, []);
  assert.equal(view(a).canDraw, true);
  assert.throws(() => act('play', { card: 1 }, a), /no encaja/);
  act('draw', {}, a);
  assert.deepEqual([a.hand.length, r.stack, r.turn, r.last.count], [9, 0, 1, 8]);
  // Tras robar, la mesa vuelve a lo normal: el +4 pidió jade y se puede echar jade.
  assert.deepEqual(view(b).options, []);
  r.turn = 2;
  r.top = wild(30, 'wild4');
  r.stack = 4;
  assert.deepEqual(view(c).options, [21]);
});

test('Última libre: cada acumulación se puede apagar por separado', () => {
  const draw2 = (id, suit) => card(id, 'draw2', suit);
  const only4 = free(2, { stack2: false }, [draw2(0, 0), card(1, 9)], [draw2(10, 0), wild(11, 'wild4'), card(12, 9)]);
  only4.act('play', { card: 0 });
  assert.deepEqual(only4.view(only4.r.players[1]).options, [11]);
  const none = free(2, { stack2: false, stack4: false }, [draw2(0, 0), card(1, 9)], [draw2(10, 0), card(12, 9)]);
  none.act('play', { card: 0 });
  assert.deepEqual([none.r.stack, none.r.turn, none.r.players[1].hand.length], [0, 0, 4]);
});

test('Última libre: partidas completas con todo activado conservan las 108 cartas', () => {
  for (let count = 2; count <= 6; count++) for (let round = 0; round < 10; round++) {
    const { game, r, act, view } = setup(count);
    r.settings = { mode: 'free', multi: true, stack2: true, stack4: true };
    let now = 0;
    for (let step = 0; r.phase === 'play' && step < 6000; step++) {
      now += 700;
      game.tick(r, now);
      const quiet = r.players.find(player => ['grace', 'open'].includes(player.alert));
      if (quiet) act('call', {}, quiet, now);
      const actor = r.players[r.turn], s = view(actor);
      const choice = s.hand.find(item => s.options.includes(item.id));
      if (choice && (s.hand.length > 1 || actor.alert === 'called')) {
        const twins = typeof choice.rank === 'number' && s.drawn === null
          ? s.hand.filter(item => item !== choice && item.rank === choice.rank).map(item => item.id) : [];
        act('play', { cards: [choice.id, ...twins.slice(0, step % 3)], color: step % 4 }, actor, now);
      } else if (choice) act('call', {}, actor, now);
      else act(s.canDraw ? 'draw' : 'pass', {}, actor, now);
      const cards = [r.top, ...r.deck, ...r.used, ...r.players.flatMap(player => player.hand)];
      assert.equal(new Set(cards.map(item => item.id)).size, 108);
      assert.equal(cards.length, 108);
    }
    assert.equal(r.phase, 'finished');
  }
});
