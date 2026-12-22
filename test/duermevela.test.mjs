import test from 'node:test';
import assert from 'node:assert/strict';
import { readdir, stat } from 'node:fs/promises';
import { createGames } from '../platform/games.js';
import { score } from '../platform/party/duermevela.js';
import { cardIds, cards } from '../src/duermevela/cards.js';
import { handSize, offersFor } from '../src/duermevela/rules.js';

function play(count = 4, settings = { mode: 'online', laps: 1 }) {
  const game = createGames().duermevela;
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, i) => game.joinRoom(room, { name: 'Amigo ' + i }).p)];
  room.match = { id: 'prueba' };
  const act = (who, action, data = {}) => game.actions[action](room, who, { match: room.match.id, round: room.round, rev: room.rev, ...data });
  act(host, 'configure', settings);
  act(host, 'start');
  const dreamer = () => players.find(p => p.id === room.dreamer);
  const others = () => room.players.filter(p => p.id !== room.dreamer);
  const dream = (text = 'pista') => act(dreamer(), 'dream', { card: room.hands[room.dreamer][0], text });
  const offerAll = () => { for (const p of others()) act(p, 'offer', { cards: room.hands[p.id].slice(0, offersFor(room.players.length)) }); };
  const real = () => room.table.find(item => item.owner === room.dreamer).card;
  const wrong = p => room.table.find(item => item.owner !== room.dreamer && item.owner !== p.id).card;
  const pulse = (times = 1) => { for (let i = 0; i < times; i++) game.tick(room, room.deadline); };
  // Ninguna carta se pierde ni se repite, pase lo que pase.
  const whole = () => {
    const table = room.table?.map(item => item.card) ?? [room.dream, ...Object.values(room.offers).flat()].filter(Boolean);
    const all = [...room.deck, ...room.discard, ...Object.values(room.hands).flat(), ...table];
    assert.equal(all.length, cardIds.length);
    assert.equal(new Set(all).size, cardIds.length);
  };
  return { game, room, players, host, act, dreamer, others, dream, offerAll, real, wrong, pulse, whole, view: p => game.state(room, p) };
}

test('Duermevela tiene 84 cartas, cada una con su imagen y su descripción en tres idiomas', async () => {
  const folder = new URL('../src/duermevela/cards/', import.meta.url);
  assert.equal(cardIds.length, 84);
  assert.deepEqual((await readdir(folder)).sort(), cardIds.map(id => id + '.webp').sort());
  assert.equal(new Set(Object.values(cards).map(([es]) => es)).size, cardIds.length);
  for (const id of cardIds) {
    assert.ok(cards[id].length === 3 && cards[id].every(text => text.length > 12), id);
    assert.ok((await stat(new URL(id + '.webp', folder))).size < 90_000, id);
  }
});

test('una partida completa pasa por todos, no pierde cartas y acaba con su álbum', () => {
  for (const count of [3, 5, 8]) {
    const g = play(count, { mode: 'online', laps: 2 });
    const dreamers = [];
    for (let round = 1; round <= count * 2; round++) {
      assert.equal(g.room.phase, 'dream');
      assert.equal(g.room.round, round);
      assert.ok(Object.values(g.room.hands).every(hand => hand.length === handSize));
      dreamers.push(g.room.dreamer);
      g.dream('sueño ' + round);
      g.offerAll();
      assert.equal(g.room.phase, 'vote');
      assert.equal(g.room.table.length, 1 + (count - 1) * offersFor(count));
      g.others().forEach((p, i) => g.act(p, 'vote', { card: i ? g.wrong(p) : g.real() }));
      assert.equal(g.room.phase, 'result');
      g.whole();
      for (const p of g.players) g.act(p, 'ready');
    }
    assert.equal(g.room.phase, 'finished');
    assert.ok(g.players.every(p => dreamers.filter(id => id === p.id).length === 2));
    const { album, trick } = g.view(g.host);
    assert.equal(album.length, count * 2);
    assert.ok(album.every(item => cardIds.includes(item.card) && item.clue && item.by));
    assert.ok(trick === null || trick.count > 1);
    assert.ok(g.game.winners(g.room).length >= 1);
    g.act(g.host, 'reset');
    g.act(g.host, 'start');
    assert.ok(g.room.players.every(p => p.score === 0 && p.moon));
  }
});

test('nadie ve manos ajenas ni de quién es cada carta antes de tiempo', () => {
  const g = play(4);
  const [a, b, c] = g.others();
  const hidden = (viewer, id) => assert.ok(!JSON.stringify(g.view(viewer)).includes('"' + id + '"'));
  for (const card of g.room.hands[b.id]) hidden(a, card);
  g.dream();
  hidden(a, g.room.dream);
  g.act(b, 'offer', { cards: [g.room.hands[b.id][0]] });
  hidden(a, g.room.offers[b.id][0]);
  assert.deepEqual(g.view(a).done, [b.id]);
  g.act(a, 'offer', { cards: [g.room.hands[a.id][0]] });
  g.act(c, 'offer', { cards: [g.room.hands[c.id][0]] });
  g.act(b, 'vote', { card: g.real(), moon: true });
  const view = g.view(a);
  assert.ok(view.table.every(card => typeof card === 'string'));
  assert.deepEqual(view.done, [b.id]);
  assert.equal(view.vote, null);
  assert.equal(view.dream, undefined);
  assert.ok(!JSON.stringify(view).includes('owner'));
});

test('puntuación: pista perdida, pista partida, luna llena, engaños y pista redonda', () => {
  const players = ['s', 'a', 'b', 'c', 'd'].map(id => ({ id }));
  const table = players.map(({ id }) => ({ card: 'carta-' + id, owner: id }));
  const run = votes => score({ players, dreamer: 's', table, votes: Object.fromEntries(Object.entries(votes).map(([id, [to, moon]]) => [id, { card: 'carta-' + to, moon: !!moon }])) });
  assert.deepEqual(run({ a: ['s'], b: ['s', 1], c: ['s'], d: ['s'] }).gains, { s: 0, a: 2, b: 2, c: 2, d: 2 });
  assert.deepEqual(run({ a: ['b', 1], b: ['a'], c: ['a'], d: ['a'] }).gains, { s: 0, a: 5, b: 3, c: 2, d: 2 });
  const half = run({ a: ['s', 1], b: ['s'], c: ['a', 1], d: ['a'] });
  assert.deepEqual(half.gains, { s: 4, a: 7, b: 3, c: -1, d: 0 });
  assert.equal(half.neat, true);
  const one = run({ a: ['s'], b: ['a'], c: ['a'], d: ['a'] });
  assert.deepEqual([one.gains.s, one.gains.a, one.neat, one.faded], [3, 6, false, false]);
});

test('la luna llena se gasta una vez, vuelve si el sueño se desvanece y nadie baja de cero', () => {
  const g = play(4);
  g.dream();
  g.offerAll();
  for (const p of g.others()) g.act(p, 'vote', { card: g.real(), moon: true });
  assert.ok(g.room.faded && g.players.every(p => p.moon));
  g.act(g.host, 'go');
  for (const p of g.players) p.score = 0;
  g.dream();
  g.offerAll();
  const [a, b, c] = g.others(), cheat = g.room.table.find(item => item.owner === b.id).card;
  g.act(a, 'vote', { card: cheat, moon: true });
  g.act(b, 'vote', { card: g.real() });
  g.act(c, 'vote', { card: cheat });
  assert.deepEqual([a.score, a.moon, g.room.gains[a.id]], [0, false, 0]);
  assert.equal(b.score, 5);
  g.act(g.host, 'go');
  g.dream();
  g.offerAll();
  if (g.room.dreamer !== a.id) assert.throws(() => g.act(a, 'vote', { card: g.real(), moon: true }), /luna llena/);
});

test('en persona la pista escrita es opcional; en línea no', () => {
  const live = play(3, { mode: 'live', laps: 1 });
  live.dream('');
  assert.deepEqual([live.room.phase, live.view(live.host).clue], ['offer', '']);
  const online = play(3);
  assert.throws(() => online.dream('   '), /Escribe algo/);
  assert.throws(() => online.dream('x'.repeat(81)), /más corto/);
  assert.equal(online.room.phase, 'dream');
  assert.equal(online.room.hands[online.room.dreamer].length, handSize);
});

test('no se puede hacer trampa con las cartas ni con los votos', () => {
  const g = play(4);
  const [a, b] = g.others();
  assert.throws(() => g.act(a, 'dream', { card: g.room.hands[a.id][0], text: 'x' }), /otra persona/);
  assert.throws(() => g.act(g.dreamer(), 'dream', { card: g.room.hands[a.id][0], text: 'x' }), /tu mano/);
  assert.throws(() => g.act(a, 'offer', { cards: [g.room.hands[a.id][0]] }));
  g.dream();
  for (const bad of [undefined, [], [g.room.hands[b.id][0]], g.room.hands[a.id].slice(0, 2), ['__proto__'], 'ballena']) {
    assert.throws(() => g.act(a, 'offer', { cards: bad }), /tu mano/);
  }
  assert.throws(() => g.act(g.dreamer(), 'offer', { cards: [g.room.hands[g.room.dreamer][0]] }));
  const [first, second] = g.room.hands[a.id];
  g.act(a, 'offer', { cards: [first] });
  assert.throws(() => g.act(a, 'offer', { cards: [second] }));
  g.act(a, 'takeBack');
  g.act(a, 'offer', { cards: [second] });
  g.whole();
  for (const p of g.others().slice(1)) g.act(p, 'offer', { cards: [g.room.hands[p.id][0]] });
  assert.throws(() => g.act(a, 'vote', { card: second }), /propia carta/);
  assert.throws(() => g.act(a, 'vote', { card: first }), /de la mesa/);
  assert.throws(() => g.act(g.dreamer(), 'vote', { card: second }));
  g.act(a, 'vote', { card: g.real() });
  g.act(a, 'vote', { card: g.wrong(a) });
  assert.equal(g.room.votes[a.id].card, g.wrong(a));
  assert.throws(() => g.act(b, 'go'));
  assert.throws(() => g.act(g.players.find(p => p !== g.host), 'configure', { mode: 'live', laps: 1 }));
});

test('quien se desconecta tiene margen y luego no bloquea la mesa', () => {
  const g = play(4);
  g.dreamer().online = false;
  const { dreamer } = g.room;
  g.pulse(21);
  assert.equal(g.room.dreamer, dreamer);
  g.pulse();
  assert.notEqual(g.room.dreamer, dreamer);
  assert.equal(g.room.phase, 'dream');
  g.whole();
  for (const p of g.players) p.online = true;
  g.dream();
  const [a, b, c] = g.others();
  a.online = false;
  g.act(b, 'offer', { cards: [g.room.hands[b.id][0]] });
  g.act(c, 'offer', { cards: [g.room.hands[c.id][0]] });
  assert.equal(g.room.phase, 'offer');
  g.pulse(9);
  assert.equal(g.room.phase, 'offer');
  g.pulse();
  assert.equal(g.room.phase, 'vote');
  g.act(b, 'vote', { card: g.real() });
  if (g.host !== b) assert.throws(() => g.act(b, 'hurry'));
  if (g.host.id === g.room.dreamer || g.host === b || g.host === c) g.act(g.host, 'hurry');
  else g.act(c, 'vote', { card: g.real() }), g.pulse(10);
  assert.equal(g.room.phase, 'result');
  g.pulse();
  assert.equal(g.room.phase, 'dream');
});

test('si alguien se va, la partida sigue con las mismas cartas mientras queden tres', () => {
  for (const moment of ['dream', 'offer', 'vote', 'result']) {
    for (const leaves of ['dreamer', 'guesser']) {
      const g = play(5);
      if (moment !== 'dream') g.dream();
      if (moment === 'offer') for (const p of g.others().slice(0, 3)) g.act(p, 'offer', { cards: [g.room.hands[p.id][0]] });
      if (['vote', 'result'].includes(moment)) g.offerAll();
      if (moment === 'vote') for (const p of g.others().slice(0, 3)) g.act(p, 'vote', { card: g.real() });
      if (moment === 'result') g.others().forEach((p, i) => g.act(p, 'vote', { card: i % 2 ? g.real() : g.wrong(p) }));
      const goes = leaves === 'dreamer' ? g.dreamer() : g.others().at(moment === 'result' ? 0 : -1);
      g.game.remove(g.room, goes);
      g.whole();
      assert.notEqual(g.room.phase, 'finished', moment + ' ' + leaves);
      assert.ok(!g.room.queue.includes(goes.id));
      const expected = moment === 'result' ? 'result' : leaves === 'dreamer' || moment === 'dream' ? 'dream' : { offer: 'vote', vote: 'result' }[moment];
      assert.equal(g.room.phase, expected, moment + ' ' + leaves);
      for (const p of g.room.players) assert.ok(JSON.stringify(g.view(p)));
    }
  }
  const g = play(3);
  g.game.remove(g.room, g.players[1]);
  assert.equal(g.room.phase, 'finished');
  assert.ok(g.view(g.host).album.length === 0);
  assert.deepEqual(g.game.winners(g.room), []);
});
