import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { bombMs, deckSize, handSize, pauseMs } from '../platform/party/guindilla.js';
import { back, face } from '../src/guindilla/art.js';
import { parseDeepLink } from '../src/mobile-utils.js';

function setup(count = 2, glasses = 5) {
  const game = createGames().guindilla;
  const { r, p } = game.newRoom({ name: 'Alba' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'Jugador ' + i });
  r.match = { id: 'prueba' };
  const act = (event, data = {}, who = r.players[r.turn], now = 1000) =>
    game.actions[event](r, who, { rev: r.rev, match: 'prueba', round: r.round, ...data }, now);
  act('configure', { glasses }, p);
  act('start', {}, p);
  return { game, r, p, act, view: (who = p) => game.state(r, who) };
}
// Una mesa conocida: empieza la primera persona y cada una tiene las cartas indicadas.
function table(total, ...hands) {
  const t = setup(hands.length);
  let id = 1000;
  Object.assign(t.r, { turn: 0, total });
  hands.forEach((ranks, i) => { t.r.players[i].hand = ranks.map(rank => ({ id: id++, rank })); });
  t.throw = (rank, now) => {
    const who = t.r.players[t.r.turn];
    t.act('play', { card: who.hand.find(card => card.rank === rank).id }, who, now);
  };
  t.glasses = () => t.r.players.map(player => player.glasses);
  return t;
}
const everything = r => [...r.deck, ...r.used, ...r.pile ? [r.pile] : [], ...r.players.flatMap(player => player.hand)];

test('Guindilla: reparte diez cartas, junta dos barajas desde cinco personas y no enseña las ajenas', () => {
  for (const count of [2, 4, 5, 8]) {
    const { r, view, act } = setup(count);
    assert.equal(everything(r).length, deckSize(count));
    assert.equal(new Set(everything(r).map(card => card.id)).size, deckSize(count));
    const s = view();
    assert.equal(s.hand.length, handSize);
    assert.equal(s.total, 0);
    assert.ok(!('deck' in s || 'used' in s));
    for (const other of s.players) {
      assert.deepEqual([other.count, other.glasses], [handSize, 5]);
      assert.ok(!('hand' in other || 'token' in other));
    }
    const waiting = r.players[(r.turn + 1) % count];
    assert.deepEqual(view(waiting).options, []);
    assert.throws(() => act('play', { card: waiting.hand[0].id }, waiting), /turno/);
  }
  assert.equal(deckSize(5), deckSize(4) * 2);
});

test('Guindilla: solo quien crea la sala elige los vasos, y solo 3 o 5', () => {
  const game = createGames().guindilla, { r, p } = game.newRoom({ name: 'Alba' }), { p: guest } = game.joinRoom(r, { name: 'Blas' });
  const set = (who, glasses) => game.actions.configure(r, who, { rev: r.rev, glasses });
  assert.throws(() => set(guest, 3), /creado la sala/);
  assert.throws(() => set(p, 99));
  set(p, 3);
  assert.equal(game.state(r, guest).settings.glasses, 3);
  game.actions.start(r, p, { rev: r.rev });
  assert.ok(r.players.every(player => player.glasses === 3));
});

test('Guindilla: se puede llegar a 21 pero no pasarse, y sin opciones toca beber', () => {
  const t = table(16, [5, 6, 1], [1, 2, 3], [0, 1]);
  assert.throws(() => t.throw(6), /rebosa/);
  assert.throws(() => t.act('sip'), /Aún puedes/);
  t.throw(5);
  assert.equal(t.r.total, 21);
  const blas = t.r.players[1];
  assert.deepEqual([t.view(blas).options, t.view(blas).mustSip], [[], true]);
  t.act('sip');
  assert.deepEqual([t.r.total, t.r.turn, t.glasses(), blas.hand.length], [0, 2, [5, 4, 5], 3]);
  t.r.total = 21;
  t.r.turn = 2;
  assert.equal(t.view(t.r.players[2]).options.length, 1);
  t.throw(0);
  assert.deepEqual([t.r.total, t.r.turn], [21, 0]);
});

test('Guindilla: las cartas que cambian la olla y las que hacen robar', () => {
  const t = table(20, ['set10', 'more2', 1], ['set21', 'set0', 1], ['set21', 'pass', 1]);
  t.throw('set10');
  assert.equal(t.r.total, 10);
  t.throw('set21');
  t.throw('set21');
  assert.equal(t.r.total, 21);
  t.throw('more2');
  assert.deepEqual(t.r.players.map(player => player.hand.length), [1, 4, 4]);
  t.throw('set0');
  assert.equal(t.r.total, 0);
  t.throw('pass');
  assert.deepEqual([t.r.total, t.r.turn], [0, 0]);
});

test('Guindilla: el salto y la vuelta atrás, entre varios y entre dos', () => {
  const t = table(0, ['skip', 'reverse', 1], [1, 2], [1, 'reverse', 2], [1, 2]);
  t.throw('skip');
  assert.equal(t.r.turn, 2);
  assert.equal(t.r.last.target, t.r.players[1].id);
  t.throw('reverse');
  assert.equal(t.r.turn, 1);
  t.throw(1);
  assert.equal(t.r.turn, 0);
  const two = table(0, ['skip', 'reverse', 1], [1, 2]);
  two.throw('skip');
  assert.equal(two.r.turn, 0);
  two.throw('reverse');
  assert.equal(two.r.turn, 1);
});

test('Guindilla: la bomba se apaga con pan, a la vez, y quien no tiene bebe', () => {
  const t = table(18, ['bomb', 1, 2], [0, 3, 4], [5, 6], [0, 0, 1]);
  const [, blas, carla, dani] = t.r.players;
  t.throw('bomb');
  assert.deepEqual([t.r.phase, t.r.total, t.glasses()], ['bomb', 0, [5, 5, 4, 5]]);
  assert.deepEqual(t.r.waiting, [blas.id, dani.id]);
  assert.throws(() => t.act('bread', {}, carla));
  assert.throws(() => t.act('bread', { card: blas.hand[1].id }, blas), /pan/);
  // Los dos contestan con la misma revisión: ninguno tiene que esperar al otro.
  const { rev } = t.r;
  t.act('bread', { rev, card: dani.hand[0].id }, dani);
  t.act('bread', { rev, card: blas.hand[0].id }, blas);
  assert.deepEqual([t.r.phase, t.r.turn, t.r.deadline, t.glasses()], ['play', 1, null, [5, 5, 4, 5]]);
});

test('Guindilla: si se acaba el tiempo, el pan se echa solo', () => {
  const t = table(9, ['bomb', 1], [0, 3], [0, 6]);
  t.throw('bomb', 5000);
  assert.equal(t.r.deadline, 5000 + bombMs);
  assert.equal(t.game.tick(t.r, t.r.deadline - 1), false);
  const at = t.r.deadline;
  assert.equal(t.game.tick(t.r, at), true);
  assert.equal(t.game.tick(t.r, at), true);
  assert.deepEqual([t.r.phase, t.r.turn, t.glasses()], ['play', 1, [5, 5, 5]]);
  assert.equal(t.game.tick(t.r, at), false);
});

test('Guindilla: quedarse sin cartas cierra la mano y se reparte otra vez', () => {
  const t = table(3, [2], [1, 2], [3]);
  t.throw(2, 1000);
  assert.deepEqual([t.r.phase, t.glasses(), t.r.closer], ['pause', [5, 4, 4], t.p.id]);
  assert.throws(() => t.act('next', {}, t.r.players[1]));
  assert.equal(t.game.tick(t.r, 1000 + pauseMs), true);
  assert.deepEqual([t.r.phase, t.r.round, t.r.total, t.r.turn], ['play', 2, 0, 1]);
  assert.ok(t.r.players.every(player => player.hand.length === handSize));
  // También al contestar a una bomba con el último pan.
  const b = table(0, ['bomb', 1], [0], [0, 2]);
  b.throw('bomb');
  b.act('bread', { card: b.r.players[1].hand[0].id }, b.r.players[1]);
  assert.deepEqual([b.r.phase, b.r.waiting, b.glasses()], ['pause', [], [4, 5, 4]]);
  b.act('next', {}, b.p);
  assert.equal(b.r.phase, 'play');
});

test('Guindilla: el menú nuevo reparte lo que había y nadie se queda a cero', () => {
  const t = table(17, ['redeal', 1, 2, 3], [4, 5], [6]);
  const before = t.r.players.flatMap(player => player.hand.map(card => card.id)).sort();
  t.throw('redeal');
  const after = [...t.r.players.flatMap(player => player.hand.map(card => card.id)), t.r.pile.id].sort();
  assert.deepEqual(after, before);
  assert.deepEqual([t.r.total, t.r.turn, t.r.players.map(player => player.hand.length)], [0, 1, [2, 2, 2]]);
  const few = table(0, ['redeal', 1], [2], [3], [4], [5]);
  few.r.players[1].hand = [];
  few.r.players[2].hand = [];
  few.throw('redeal');
  assert.ok(few.r.players.every(player => player.hand.length === 1));
});

test('Guindilla: sin vasos se queda fuera, no vuelve a tener turno y gana quien resiste', () => {
  const t = table(20, [5, 6], [1, 2, 3], [1, 2, 3]);
  t.r.players[0].glasses = 1;
  t.act('sip');
  assert.deepEqual([t.glasses(), t.r.phase, t.r.turn], [[0, 5, 5], 'play', 1]);
  assert.equal(t.r.players[0].hand.length, 0);
  t.throw(1);
  t.throw(1);
  assert.equal(t.r.turn, 1);
  t.r.total = 21;
  t.r.players[1].hand = [{ id: 1, rank: 4 }];
  t.r.players[1].glasses = 1;
  t.act('sip');
  assert.deepEqual([t.r.phase, t.game.winners(t.r)], ['finished', [t.r.players[2].id]]);
  // Si la bomba deja fuera a todos los demás, gana quien la echó.
  const b = table(5, ['bomb', 1], [2, 3], [4, 5]);
  b.r.players[1].glasses = b.r.players[2].glasses = 1;
  b.throw('bomb');
  assert.deepEqual([b.r.phase, b.r.winner, b.r.waiting], ['finished', b.p.id, []]);
});

test('Guindilla: si alguien se va la mesa sigue, también en plena bomba', () => {
  const t = table(4, [1, 2], [1, 2], [1, 2], [1, 2]);
  const [a, b, c, d] = t.r.players;
  t.game.remove(t.r, a);
  assert.equal(t.r.players[t.r.turn], b);
  t.r.direction = -1;
  t.r.turn = 1;
  t.game.remove(t.r, c);
  assert.equal(t.r.players[t.r.turn], b);
  t.game.remove(t.r, d);
  assert.equal(t.r.phase, 'finished');
  assert.deepEqual(t.game.winners(t.r), []);

  const x = table(4, ['bomb', 2], [0, 2], [0, 2], [1, 2]);
  const [bomber, second, third] = x.r.players;
  x.throw('bomb');
  x.game.remove(x.r, bomber);
  assert.equal(x.r.phase, 'bomb');
  x.act('bread', {}, third);
  x.game.remove(x.r, second);
  assert.deepEqual([x.r.phase, x.r.players[x.r.turn]], ['play', third]);
});

test('Guindilla: una jugada atrasada o de otra mano no cuenta', () => {
  const t = table(0, [1, 2, 3], [1, 2, 3]);
  const old = t.r.rev;
  t.throw(1);
  assert.throws(() => t.act('play', { rev: old, card: t.r.players[1].hand[0].id }), /cambiado/);
  assert.throws(() => t.act('play', { round: 9, rev: t.r.rev - 1, card: t.r.players[1].hand[0].id }), /cambiado/);
  assert.throws(() => t.act('play', { card: 'x' }), /rebosa/);
});

test('Guindilla: cientos de partidas al azar acaban sin perder ni repetir cartas', () => {
  for (let g = 0; g < 240; g++) {
    const count = 2 + g % 7, { game, r, act, view } = setup(count, g % 2 ? 3 : 5);
    let now = 1000, step = 0, gone = false;
    for (; r.phase !== 'finished' && step < 6000; step++) {
      if (step % 9 === 0) {
        const cards = everything(r);
        assert.equal(new Set(cards.map(card => card.id)).size, cards.length);
        // Las de quien se va vuelven al montón. La baraja se decide al repartir, con quienes había entonces.
        assert.ok([deckSize(2), deckSize(5)].includes(cards.length));
        assert.ok(r.total >= 0 && r.total <= 21);
      }
      if (g % 5 === 0 && step === 25 && r.players.length > 3) { game.remove(r, r.players[step % r.players.length]); gone = r.phase === 'finished'; continue; }
      if (r.phase === 'pause' || r.phase === 'bomb' && step % 3 === 0) { now = r.deadline; assert.equal(game.tick(r, now), true); continue; }
      if (r.phase === 'bomb') { act('bread', {}, r.players.find(player => player.id === r.waiting[0]), now); continue; }
      const who = r.players[r.turn], s = view(who);
      assert.ok(who.glasses > 0 && who.hand.length > 0);
      if (s.mustSip) act('sip', {}, who, now);
      else act('play', { card: s.options[(step * 7 + g) % s.options.length] }, who, now);
    }
    assert.equal(r.phase, 'finished');
    assert.equal(r.players.filter(player => player.glasses > 0).length, 1);
    // Quedarse a solas porque los demás se van cierra la partida, pero no la gana nadie.
    assert.deepEqual(game.winners(r), gone ? [] : [r.players.find(player => player.glasses > 0).id]);
  }
});

test('Guindilla: cada carta tiene su dibujo, sin identificadores repetidos, y su enlace abre la sala', () => {
  const ranks = [0, 1, 2, 3, 4, 5, 6, 7, 'more1', 'more2', 'pass', 'skip', 'reverse', 'set0', 'set10', 'set21', 'redeal', 'bomb'];
  const faces = ranks.map(rank => face({ rank }, 'Nombre'));
  assert.equal(new Set(faces).size, ranks.length);
  for (const drawing of [...faces, back()]) assert.doesNotMatch(drawing, /\bid=|undefined|NaN/);
  const origin = 'https://haveabiteplay.com', games = { guindilla: origin + '/guindilla/' };
  for (const path of ['/guindilla/', '/invite-guindilla.html']) {
    assert.deepEqual(parseDeepLink(origin + path + '?room=ABC234', origin, games), { game: 'guindilla', code: 'ABC234' }, path);
  }
});

test('Guindilla: ninguna carta repite número de una mano a la siguiente', () => {
  const t = setup(3), before = new Set(everything(t.r).map(card => card.id));
  const who = t.r.players[t.r.turn];
  who.hand = [{ id: 9999, rank: 'pass' }];
  t.act('play', { card: 9999 }, who);
  assert.equal(t.r.phase, 'pause');
  t.act('next', {}, t.p);
  assert.equal(t.r.phase, 'play');
  for (const card of everything(t.r)) assert.ok(!before.has(card.id), String(card.id));
});
