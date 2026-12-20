import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { answerMs, crew, favorMs, hideMs } from '../platform/party/spark.js';

let uid = 500;
const card = kind => ({ id: uid++, kind });
const cards = (...kinds) => kinds.map(card);

function setup(count = 2) {
  const game = createGames().spark;
  const { r, p } = game.newRoom({ name: 'Alba' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'Jugador ' + i });
  const act = (event, data = {}, who = r.players[r.turn], now = 1000) => game.actions[event](r, who, { rev: r.rev, ...data }, now);
  act('start', {}, p);
  const settle = (now = 1000 + answerMs) => game.tick(r, now);
  return { game, r, p, act, settle, view: (who = p) => game.state(r, who) };
}

// Una mesa conocida: el turno en la primera persona y el mazo que diga cada prueba (la cima es el final).
function table(count, deck, ...hands) {
  const t = setup(count);
  Object.assign(t.r, { turn: 0, turns: 1, deck: cards(...deck), turnRev: 0 });
  hands.forEach((hand, i) => { t.r.players[i].hand = cards(...hand); });
  return t;
}
const held = player => player.hand.map(item => item.kind).sort();
const total = r => r.deck.length + r.used.length + r.players.reduce((sum, player) => sum + player.hand.length, 0) + (r.hiding ? 1 : 0);

test('Chispa reparte cinco cartas y un escudo, con una sobrecarga menos que jugadores', () => {
  for (let count = 2; count <= 6; count++) {
    const { r, view } = setup(count);
    for (const player of r.players) {
      assert.equal(player.hand.length, 6);
      assert.equal(player.hand.filter(item => item.kind === 'shield').length, 1);
      assert.ok(!player.hand.some(item => item.kind === 'surge'));
    }
    assert.equal(r.deck.filter(item => item.kind === 'surge').length, count - 1);
    assert.equal(r.deck.filter(item => item.kind === 'shield').length, Math.max(1, Math.min(2, 6 - count)));
    const all = [...r.deck, ...r.players.flatMap(player => player.hand)];
    assert.equal(new Set(all.map(item => item.id)).size, all.length);
    const s = view();
    assert.equal(s.surges, count - 1);
    assert.equal(s.deck, r.deck.length);
    assert.ok(!('used' in s) && Array.isArray(s.hand));
    for (const other of s.players) assert.equal(other.count, 6);
  }
});

test('Chispa: robar termina el turno y solo quien roba ve la carta', () => {
  const { r, p, act, view } = table(3, ['radar', 'cat'], ['skip'], ['nope'], ['nope']);
  const [, one] = r.players;
  act('draw');
  assert.deepEqual(held(p), ['cat', 'skip']);
  assert.equal(r.turn, 1);
  assert.equal(view(p).last.secret, 'cat');
  assert.equal(view(r.players[2]).last.secret, undefined);
  assert.throws(() => act('draw', {}, p), /turno/);
  act('draw', {}, one);
  assert.equal(r.turn, 2);
});

test('Chispa: cada carta espera un momento por si alguien la frena con un Negativo', () => {
  const { r, p, act, settle, view } = table(3, ['cat', 'radar', 'alien', 'robot'], ['radar', 'nope'], ['nope'], ['nope', 'duck']);
  const [, one, two] = r.players;
  act('play', { cards: [p.hand[0].id] });
  assert.equal(r.pending.kind, 'radar');
  assert.equal(view(one).pending.kind, 'radar');
  assert.throws(() => act('draw'), /resuelva/);
  assert.throws(() => act('nope', { pending: r.pending.id }, p), /propia/);
  assert.equal(settle(1000 + answerMs - 1), false);
  act('nope', { pending: r.pending.id }, one, 2000);
  assert.equal(r.pending.nopes, 1);
  assert.throws(() => act('nope', { pending: r.pending.id }, one, 2100), /propia|Negativo/);
  act('nope', { pending: r.pending.id }, two, 2200);
  assert.equal(r.pending.nopes, 2);
  assert.equal(settle(2000 + answerMs), false, 'cada Negativo vuelve a dar margen');
  settle(2200 + answerMs);
  assert.equal(r.pending, null);
  assert.deepEqual(view(p).radar, ['robot', 'alien', 'radar']);
  assert.equal(view(one).radar, null);
  act('draw');
  assert.deepEqual(view(p).radar, ['alien', 'radar']);
  assert.equal(r.turn, 1);
});

test('Chispa: un número impar de Negativos anula la carta, que se gasta igual', () => {
  const { r, p, act, settle } = table(2, ['cat', 'surge'], ['skip'], ['nope']);
  const [, one] = r.players;
  act('play', { cards: [p.hand[0].id] });
  act('nope', { pending: r.pending.id }, one);
  settle();
  assert.equal(r.last.type, 'cancelled');
  assert.equal(r.turn, 0);
  assert.equal(p.hand.length, 0);
  assert.equal(one.hand.length, 0);
  assert.deepEqual(r.used.map(item => item.kind), ['skip', 'nope']);
});

test('Chispa: Salto acaba un turno sin robar y Turbo da dos turnos al siguiente', () => {
  const { r, p, act, settle } = table(3, ['cat', 'cat', 'cat', 'cat'], ['skip', 'turbo'], ['turbo', 'turbo'], ['skip']);
  const [, one, two] = r.players;
  act('play', { cards: [p.hand[0].id] });
  settle();
  assert.equal(r.turn, 1);
  act('play', { cards: [one.hand[0].id] });
  settle();
  assert.deepEqual([r.turn, r.turns], [2, 2]);
  act('draw');
  assert.deepEqual([r.turn, r.turns], [2, 1]);
  act('play', { cards: [two.hand.find(item => item.kind === 'skip').id] });
  settle();
  assert.deepEqual([r.turn, r.turns], [0, 1]);
  // Quien recibe un Turbo puede devolverlo: pierde sus turnos y el siguiente juega dos.
  act('play', { cards: [p.hand[0].id] }, p);
  settle();
  act('play', { cards: [one.hand[0].id] });
  settle();
  assert.deepEqual([r.turn, r.turns], [2, 2]);
});

test('Chispa: Préstamo pide una carta y si no llega se entrega una al azar', () => {
  const { r, p, act, settle, view } = table(2, ['cat', 'cat'], ['favor', 'favor'], ['robot', 'shield']);
  const [, one] = r.players;
  assert.throws(() => act('play', { cards: [p.hand[0].id] }), /alguien/);
  assert.throws(() => act('play', { cards: [p.hand[0].id], target: p.id }), /alguien/);
  act('play', { cards: [p.hand[0].id], target: one.id });
  settle();
  assert.equal(view(one).favor.to, p.id);
  assert.throws(() => act('draw'), /resuelva/);
  assert.throws(() => act('give', { card: one.hand[0].id }, p), /pedido/);
  act('give', { card: one.hand.find(item => item.kind === 'robot').id }, one);
  assert.deepEqual(held(p), ['favor', 'robot']);
  assert.equal(view(p).last.secret, 'robot');
  act('play', { cards: [p.hand.find(item => item.kind === 'favor').id], target: one.id });
  settle(5000);
  assert.ok(r.favor);
  assert.equal(r.deadline, 5000 + favorMs);
  settle(5000 + favorMs);
  assert.deepEqual(held(p), ['robot', 'shield']);
  assert.equal(r.turn, 0, 'sigue siendo su turno');
});

test('Chispa: una pareja de tripulantes roba una carta al azar y solo la ven las dos personas', () => {
  const { r, p, act, settle, view } = table(3, ['cat', 'cat'], ['alien', 'alien', 'robot', 'duck'], ['shield'], []);
  const [, one, two] = r.players;
  assert.throws(() => act('play', { cards: [p.hand[0].id] }), /parejas/);
  assert.throws(() => act('play', { cards: [p.hand[2].id, p.hand[3].id], target: one.id }), /iguales/);
  assert.throws(() => act('play', { cards: [p.hand[0].id, p.hand[1].id], target: two.id }), /alguien/);
  act('play', { cards: [p.hand[0].id, p.hand[1].id], target: one.id });
  settle();
  assert.deepEqual(held(p), ['duck', 'robot', 'shield']);
  assert.equal(one.hand.length, 0);
  assert.equal(view(p).last.secret, 'shield');
  assert.equal(view(one).last.secret, 'shield');
  assert.equal(view(two).last.secret, undefined);
});

test('Chispa: el Negativo y el Escudo no se juegan sueltos', () => {
  const { p, act } = table(2, ['cat'], ['nope', 'shield'], []);
  assert.throws(() => act('play', { cards: [p.hand[0].id] }), /frenar/);
  assert.throws(() => act('play', { cards: [p.hand[1].id] }), /sola/);
});

test('Chispa: el escudo para la sobrecarga y la escondes donde quieras sin que nadie lo vea', () => {
  const { r, p, act, settle, view } = table(2, ['cat', 'robot', 'duck', 'surge'], ['shield', 'alien'], []);
  const [, one] = r.players;
  act('draw');
  assert.equal(r.hiding.by, p.id);
  assert.deepEqual(held(p), ['alien']);
  assert.equal(view(one).hiding.by, p.id);
  assert.throws(() => act('draw', {}, one), /turno/);
  assert.throws(() => act('hide', { depth: 9 }, p), /dónde/);
  assert.throws(() => act('hide', { depth: 1 }, one), /esconder/);
  act('hide', { depth: 1 }, p);
  assert.deepEqual(r.deck.map(item => item.kind), ['cat', 'robot', 'surge', 'duck']);
  assert.equal(view(p).hidden, 1);
  assert.equal(view(one).hidden, null);
  assert.equal(r.turn, 1);
  act('draw', {}, one);
  assert.equal(view(p).hidden, 0, 'la posición se actualiza al robar');
  // Si no elige a tiempo, se esconde al azar y el turno pasa.
  r.players[0].hand.push(card('shield'));
  act('draw', {}, p, 7000);
  assert.ok(r.hiding);
  settle(7000 + hideMs);
  assert.equal(r.hiding, null);
  assert.equal(r.deck.filter(item => item.kind === 'surge').length, 1);
  assert.equal(r.turn, 1);
});

test('Chispa: sin escudo quedas fuera y la última persona a bordo gana', () => {
  const { game, r, p, act, view } = table(3, ['cat', 'surge', 'surge'], ['radar'], ['skip'], []);
  const [, one, two] = r.players;
  act('draw');
  assert.equal(p.out, true);
  assert.equal(p.hand.length, 0);
  assert.equal(view(one).players[0].out, true);
  assert.equal(r.turn, 1);
  act('draw');
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), [two.id]);
  assert.equal(total(r), 5);
});

test('Chispa acepta Negativos y entregas aunque la mesa haya cambiado, pero no jugadas de otro turno', () => {
  const { game, r, p } = table(2, ['cat', 'cat'], ['radar', 'skip'], ['nope']);
  const [, one] = r.players;
  const stale = r.rev;
  game.actions.play(r, p, { rev: stale, cards: [p.hand[0].id] }, 1000);
  game.actions.nope(r, one, { rev: stale, pending: r.pending.id }, 1100);
  game.tick(r, 1100 + answerMs);
  game.actions.play(r, p, { rev: r.rev, cards: [p.hand[0].id] }, 5000);
  game.tick(r, 5000 + answerMs);
  assert.equal(r.turn, 1);
  assert.throws(() => game.actions.draw(r, one, { rev: stale }, 9000), /cambiado/);
});

test('Chispa: quien se va deja sus cartas y lo pendiente se anula', () => {
  const { game, r, p, act } = table(3, ['surge', 'cat', 'cat'], ['favor'], ['nope', 'duck'], ['robot']);
  const [, one, two] = r.players;
  act('play', { cards: [p.hand[0].id], target: one.id });
  game.remove(r, one);
  assert.equal(r.pending, null);
  assert.equal(r.phase, 'play');
  assert.equal(r.players.length, 2);
  assert.equal(r.players[r.turn], p);
  act('draw');
  assert.equal(r.players[r.turn], two);
  act('draw');
  // Con la sobrecarga a medio esconder, vuelve al mazo al azar.
  two.hand.push(card('shield'));
  p.hand.push(card('shield'));
  r.deck.push(card('surge'));
  act('draw', {}, p);
  game.remove(r, p);
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), [two.id]);
});

test('Chispa: las salas con las reglas antiguas vuelven a la sala de espera', () => {
  const game = createGames().spark;
  const { r, p } = game.newRoom({ name: 'Alba' });
  Object.assign(r, { phase: 'play', deck: ['cell', 'surge'], charge: 2, revealed: [], turn: 0 });
  Object.assign(p, { hull: 3, tools: 2, score: 1, hand: ['reserve'] });
  game.restore(r);
  assert.equal(r.phase, 'lobby');
  assert.equal(r.charge, undefined);
  assert.equal(p.hand, undefined);
  assert.equal(game.state(r, p).phase, 'lobby');
});

test('Chispa: partidas completas al azar conservan todas las cartas y siempre acaban', () => {
  const pick = items => items[Math.floor(Math.random() * items.length)];
  for (let count = 2; count <= 6; count++) for (let round = 0; round < 40; round++) {
    const { game, r } = setup(count);
    const size = total(r);
    let now = 1000, steps = 0;
    while (r.phase === 'play') {
      assert.ok(++steps < 3000, 'la partida no acaba');
      now += 100;
      const actor = r.players[r.turn];
      try {
        if (r.hiding) game.actions.hide(r, actor, { rev: r.rev, depth: Math.random() < .5 ? 'random' : 0 }, now);
        else if (r.favor) game.actions.give(r, r.players.find(player => player.id === r.favor.from), { rev: r.rev, card: pick(r.players.find(player => player.id === r.favor.from).hand).id }, now);
        else if (r.pending) {
          const noper = r.players.find(player => !player.out && player.id !== r.pending.latest && player.hand.some(item => item.kind === 'nope'));
          if (noper && Math.random() < .3) game.actions.nope(r, noper, { rev: r.rev, pending: r.pending.id }, now);
          else { now += answerMs; game.tick(r, now); }
        } else {
          const others = r.players.filter(player => player !== actor && !player.out && player.hand.length);
          const single = actor.hand.filter(item => ['turbo', 'skip', 'shuffle', 'radar'].includes(item.kind) || item.kind === 'favor' && others.length);
          const pairs = crew.filter(kind => actor.hand.filter(item => item.kind === kind).length > 1 && others.length);
          const roll = Math.random();
          if (pairs.length && roll < .25) {
            const kind = pick(pairs), pair = actor.hand.filter(item => item.kind === kind).slice(0, 2);
            game.actions.play(r, actor, { rev: r.rev, cards: pair.map(item => item.id), target: pick(others).id }, now);
          } else if (single.length && roll < .55) {
            const chosen = pick(single);
            game.actions.play(r, actor, { rev: r.rev, cards: [chosen.id], target: pick(others)?.id }, now);
          } else game.actions.draw(r, actor, { rev: r.rev }, now);
        }
      } catch (error) {
        assert.fail(error.message + ' en ' + JSON.stringify({ pending: r.pending, favor: r.favor, hiding: !!r.hiding }));
      }
      r.rev++;
      assert.equal(total(r), size);
      assert.equal(r.players.filter(player => !player.out).length - 1 <= r.deck.filter(item => item.kind === 'surge').length + (r.hiding ? 1 : 0), true);
    }
    assert.equal(r.phase, 'finished');
    assert.equal(game.winners(r).length, 1);
  }
});
