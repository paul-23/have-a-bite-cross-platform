import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { deckSize, handFor, ledSuit, playable, points, prey, scoreMs, takeMs, winning } from '../platform/party/madriguera.js';

const game = createGames().madriguera;
function setup(count = 3, rounds = 5) {
  const { r, p } = game.newRoom({ name: 'Alba' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'Jugador ' + i });
  r.match = { id: 'prueba' };
  const act = (event, data = {}, who = r.players[r.turn], now = 1000) =>
    game.actions[event](r, who, { rev: r.rev, match: 'prueba', round: r.round, ...data }, now);
  act('configure', { rounds }, p);
  act('start', {}, p);
  return { r, p, act, view: who => game.state(r, who) };
}
// «seta 5», «luna 13», «zorro», «zarigueya niebla»…
const trick = (...names) => names.map((name, i) => {
  const [kind, detail] = name.split(' '), rank = Number(detail);
  return rank ? { by: i, card: { id: i, suit: kind, rank } } : { by: i, card: { id: i, kind }, ...detail && { as: detail } };
});
const won = (...names) => winning(trick(...names)).by;

test('Madriguera: quién gana cada baza', () => {
  assert.equal(won('seta 5', 'seta 9', 'bellota 13'), 1, 'manda el palo de salida');
  assert.equal(won('seta 13', 'luna 1', 'seta 2'), 1, 'la luna gana a los demás palos');
  assert.equal(won('luna 4', 'luna 11', 'helecho 13'), 1);
  assert.equal(won('luna 13', 'vibora', 'seta 13'), 1, 'un animal gana a cualquier número');
  assert.equal(won('erizo', 'zorro', 'luna 13'), 1, 'el zorro caza al erizo');
  assert.equal(won('vibora', 'seta 4', 'erizo'), 2, 'el erizo caza a la víbora');
  assert.equal(won('zorro', 'vibora', 'seta 2'), 1, 'la víbora caza al zorro');
  assert.equal(won('erizo', 'zorro', 'vibora'), 2, 'con los tres, gana la víbora');
  assert.equal(won('erizo', 'erizo', 'seta 4'), 0, 'entre iguales, el primero');
  assert.equal(won('zorro', 'zorro'), 0);
  assert.equal(won('niebla', 'niebla', 'zarigueya niebla'), 0, 'todo niebla: quien salió');
  assert.equal(won('niebla', 'helecho 3', 'seta 12'), 1, 'la niebla no fija palo');
  assert.equal(won('zarigueya erizo', 'vibora', 'luna 3'), 0, 'la zarigüeya hace de erizo');
});

test('Madriguera: seguir el palo, sin que los animales obliguen ni estén obligados', () => {
  const hand = trick('seta 2', 'luna 5', 'zorro', 'niebla').map(play => play.card);
  const allowed = (...names) => playable(hand, trick(...names)).map(card => card.kind ?? card.suit);
  assert.deepEqual(allowed(), ['seta', 'luna', 'zorro', 'niebla']);
  assert.deepEqual(allowed('seta 9'), ['seta', 'zorro', 'niebla']);
  assert.deepEqual(allowed('niebla', 'luna 9'), ['luna', 'zorro', 'niebla']);
  assert.deepEqual(allowed('helecho 9'), ['seta', 'luna', 'zorro', 'niebla']);
  assert.equal(ledSuit(trick('erizo', 'seta 4')), null);
  assert.equal(ledSuit(trick('zarigueya erizo', 'seta 4')), null);
  assert.equal(ledSuit(trick('zarigueya niebla', 'seta 4')), 'seta');
});

test('Madriguera: presas y puntos', () => {
  assert.equal(prey(trick('erizo', 'zorro', 'erizo')), 4);
  assert.equal(prey(trick('vibora', 'erizo', 'seta 13')), 3);
  assert.equal(prey(trick('zorro', 'vibora', 'erizo', 'luna 13')), 4, 'la víbora caza al zorro, no al erizo');
  assert.equal(prey(trick('seta 13', 'seta 2')), 1);
  assert.equal(prey(trick('zorro', 'zarigueya erizo')), 2);
  assert.equal(prey(trick('zorro', 'zarigueya niebla')), 0);
  assert.equal(points({ bid: 3, won: 3, prey: 2 }, 5), 8);
  assert.equal(points({ bid: 3, won: 1, prey: 9 }, 5), -2, 'sin clavarlo, las presas no cuentan');
  assert.equal(points({ bid: 0, won: 0, prey: 0 }, 5), 5);
  assert.equal(points({ bid: 0, won: 2, prey: 4 }, 5), -5);
});

test('Madriguera: las apuestas son secretas, simultáneas y se pueden cambiar hasta la última', () => {
  const { r, act, view } = setup(3), [a, b, c] = r.players, rev = r.rev;
  assert.equal(r.phase, 'bid');
  act('bid', { bid: 1 }, a);
  // Su pantalla aún no ha visto la apuesta anterior: vale igual.
  act('bid', { bid: 0, rev }, b);
  assert.deepEqual(view(c).bids, { [a.id]: true, [b.id]: true });
  assert.deepEqual(view(a).bids, { [a.id]: 1, [b.id]: true });
  act('bid', { bid: 0 }, a);
  for (const bid of [-1, 2, .5, '1', null, undefined, {}]) assert.throws(() => act('bid', { bid }, c));
  assert.throws(() => act('play', { card: a.hand[0].id }, a), /turno/);
  act('bid', { bid: 1 }, c);
  assert.equal(r.phase, 'play');
  assert.deepEqual(view(a).bids, { [a.id]: 0, [b.id]: 0, [c.id]: 1 });
  assert.throws(() => act('bid', { bid: 1 }, a), /apuestas/);
});

test('Madriguera: nadie ve cartas ajenas ni el mazo, y solo juega quien tiene el turno', () => {
  const { r, act, view } = setup(4);
  r.players.forEach(player => act('bid', { bid: 0 }, player));
  for (const player of r.players) {
    const s = view(player), text = JSON.stringify(s);
    assert.ok(!text.includes(player.token) && !('deck' in s));
    for (const other of r.players) {
      if (other === player) continue;
      for (const card of other.hand) assert.ok(!text.includes('"id":' + card.id + ','), 'se ve una carta ajena');
    }
    for (const seat of s.players) assert.ok(!('hand' in seat || 'bid' in seat || 'prey' in seat));
  }
  const waiting = r.players[(r.turn + 1) % 4];
  assert.deepEqual(view(waiting).options, []);
  assert.throws(() => act('play', { card: waiting.hand[0].id }, waiting), /turno/);
});

test('Madriguera: la zarigüeya no se juega sin decir qué hace', () => {
  const { r, act } = setup(2);
  r.players.forEach(player => act('bid', { bid: 0 }, player));
  const player = r.players[r.turn];
  player.hand = [{ id: 900, kind: 'zarigueya' }];
  for (const as of [undefined, 'zorro', 'luna']) assert.throws(() => act('play', { card: 900, as }), /zarigüeya/);
  act('play', { card: 900, as: 'niebla' });
  assert.equal(r.trick[0].as, 'niebla');
});

// Juega partidas enteras al azar, sin salirse de lo que ofrece la pantalla.
function finish({ r, act, view }, { leaveAt } = {}) {
  let now = 1000, steps = 0, left = false;
  while (r.phase !== 'finished') {
    assert.ok(++steps < 3000, 'la partida no avanza');
    if (leaveAt === steps && r.players.length > 2) {
      game.remove(r, r.players[Math.floor(Math.random() * r.players.length)]);
      left = true;
      continue;
    }
    const held = r.players.flatMap(player => player.hand);
    assert.equal(new Set(held.map(card => card.id)).size, held.length);
    if (r.phase === 'bid') {
      const player = r.players.find(other => other.bid === null);
      assert.equal(player.hand.length, r.cards);
      act('bid', { bid: Math.floor(Math.random() * (r.cards + 1)) }, player);
    } else if (r.phase === 'play') {
      const player = r.players[r.turn], { options, hand } = view(player);
      assert.ok(options.length, 'siempre hay algo que jugar');
      const card = options[Math.floor(Math.random() * options.length)];
      const banned = hand.find(other => !options.includes(other.id));
      if (banned) assert.throws(() => act('play', { card: banned.id }), /palo/);
      act('play', { card, as: Math.random() < .5 ? 'erizo' : 'niebla' }, player, now);
    } else {
      assert.equal(game.tick(r, now), false, 'la espera se respeta');
      if (r.phase === 'score') {
        assert.equal(r.results.length, r.players.length);
        if (!left) assert.equal(r.results.reduce((sum, result) => sum + result.won, 0), r.cards);
      }
      now += r.phase === 'take' ? takeMs : scoreMs;
      assert.equal(game.tick(r, now), true);
    }
    assert.doesNotThrow(() => JSON.stringify(r.players.map(view)));
  }
  return r;
}

test('Madriguera: partidas enteras de 2 a 8 personas, con 5, 7 y 10 rondas', () => {
  for (let count = 2; count <= 8; count++) for (const rounds of [5, 7, 10]) for (let i = 0; i < 6; i++) {
    const r = finish(setup(count, rounds));
    assert.equal(r.round, rounds);
    assert.equal(r.cards, handFor(rounds, count));
    assert.ok(r.cards * count <= deckSize);
    assert.ok(game.winners(r).length >= 1);
    for (const result of r.results) assert.equal(result.total, r.players.find(player => player.id === result.id).score);
    assert.equal(r.players.reduce((sum, player) => sum + player.won, 0), r.cards, 'todas las bazas tienen dueño');
  }
});

test('Madriguera: si alguien se va, se reparte otra vez esa ronda y la partida sigue', () => {
  for (let i = 0; i < 300; i++) finish(setup(3 + i % 6, 5), { leaveAt: 1 + Math.floor(Math.random() * 50) });
  const { r, act } = setup(3), [a] = r.players;
  a.score = 7;
  r.players.forEach(player => act('bid', { bid: 1 }, player));
  const before = r.players.flatMap(player => player.hand.map(card => card.id));
  game.remove(r, r.players[2]);
  assert.deepEqual([r.phase, r.round, a.score], ['bid', 1, 7]);
  assert.ok(r.players.every(player => player.bid === null && !before.includes(player.hand[0].id)));
  game.remove(r, r.players[1]);
  assert.equal(r.phase, 'finished', 'con una sola persona se acaba');
});

test('Madriguera: solo quien crea la sala elige las rondas y se salta la espera', () => {
  const { r, p } = game.newRoom({ name: 'Alba' }), { p: guest } = game.joinRoom(r, { name: 'Blas' });
  assert.throws(() => game.actions.configure(r, guest, { rev: r.rev, rounds: 10 }), /creado la sala/);
  for (const rounds of [6, '10', null]) assert.throws(() => game.actions.configure(r, p, { rev: r.rev, rounds }));
  const t = setup(2);
  t.r.players.forEach(player => t.act('bid', { bid: 1 }, player));
  t.act('play', { card: t.r.players[t.r.turn].hand[0].id, as: 'erizo' });
  t.act('play', { card: t.view(t.r.players[t.r.turn]).options[0], as: 'erizo' });
  assert.equal(t.r.phase, 'take');
  game.tick(t.r, 1000 + takeMs);
  assert.equal(t.r.phase, 'score');
  assert.throws(() => t.act('next', {}, t.r.players[1]));
  t.act('next', {}, t.p);
  assert.deepEqual([t.r.phase, t.r.round, t.r.cards], ['bid', 2, 2]);
});
