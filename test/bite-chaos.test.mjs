import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { createGames } from '../platform/games.js';
import { durations, games, makeCard, aligned, passes, playMs, roundMs, stepMaze, sweep, tower } from '../src/bite-chaos/microgames.js';
import { parseDeepLink, sharePayload } from '../src/mobile-utils.js';

function mazeRoute(card) {
  const available = [[0, []]];
  const seen = new Set([0]);
  for (const [position, moves] of available) {
    if (position === card.exit) return moves;
    for (let direction = 0; direction < 4; direction++) {
      const next = stepMaze(card, position, direction);
      if (seen.has(next)) continue;
      seen.add(next);
      available.push([next, moves.concat(direction)]);
    }
  }
  assert.fail('Laberinto sin salida');
}

const moves = (values, at = 3000) => values.map((value, i) => ({ at: at + i * 120, value }));
function solution(id, card) {
  switch (id) {
    case 'stars': return moves([1,2,3,4,5,6].map(n => card.options.indexOf(n)));
    case 'reactor': return moves(card.rotors.flatMap((angle, i) => Array(4 - angle).fill(i)));
    case 'sparks': return moves(card.sequence);
    case 'orbit': {
      let at = 0;
      return card.gates.map((_, i) => {
        while (at < playMs && !aligned(card, at, i)) at++;
        return { at, value: 0 };
      });
    }
    case 'opposite': return moves([(card.direction + 2) % 4]);
    case 'memory': return moves(card.sequence);
    case 'sort': return moves(card.options.slice().sort((a,b) => a-b));
    case 'pairs': return moves(card.options.flatMap((glyph, i) =>
      card.options.indexOf(glyph) !== card.options.lastIndexOf(glyph) ? [i] : []));
    case 'zero': case 'signal': return moves([0], card.target);
    case 'bar': return moves([0], Array.from({ length: 2500 }, (_, i) => i)
      .find(at => Math.abs(sweep(at, card.period) - card.target) < 3));
    case 'pulse': return card.beats.map(at => ({ at, value: 0 }));
    case 'maze': return moves(mazeRoute(card), 200);
    case 'freeze': return [];
    case 'dodge': case 'catch': return card.objects.map(({ at, lane }) => ({ at: at - 240, value: id === 'catch' ? lane : (lane + 1) % 3 }));
    case 'stack': {
      const trace = [];
      for (let i = 1; i <= 3; i++) {
        const at = Array.from({ length: 240 }, (_, j) => (i - 1) * 2400 + 10 * j)
          .find(time => Math.abs(50 - (14 + .72 * sweep(time, card.period, card.offset + i * 240))) < 1);
        assert.ok(Number.isInteger(at));
        trace.push({ at, value: 0 });
      }
      return trace;
    }
    default: return moves([card.answer]);
  }
}

test('Los 24 microjuegos generan retos distintos con una solución válida', () => {
  assert.equal(Object.keys(games).length, 24);
  for (const id of Object.keys(games)) {
    for (let i = 0; i < 10; i++) {
      const card = makeCard(id, randomInt);
      if (id === 'maze') assert.ok(mazeRoute(card).length >= 7 && mazeRoute(card).length <= 11);
      if (id === 'color') assert.notEqual(card.answer, card.ink);
      const trace = solution(id, card);
      assert.ok(trace.every(({ at }) => at >= 0 && at <= playMs), id);
      assert.equal(passes(id, card, trace), true, id);
    }
  }
});

test('El simulador rechaza pulsaciones incorrectas, fallos de tiempo y colisiones', () => {
  assert.equal(passes('freeze', {}, moves([0])), false);
  assert.equal(passes('zero', { target: 5000 }, moves([0], 3500)), false);
  assert.equal(passes('signal', { target: 5000 }, moves([0], 4860)), false);
  assert.equal(passes('memory', { sequence: ['✦'] }, moves(['✦'], 900)), false);
  assert.equal(passes('dodge', { objects: [{ lane: 1, at: 1000 }] }, []), false);
  assert.equal(passes('catch', { objects: [{ lane: 1, at: 1000 }] }, []), false);
  assert.equal(passes('pairs', { options: ['◆', '◆'] }, moves(['length','1'])), false);
  assert.equal(passes('sort', { options: [3, 5, 1] }, moves([3,5,1])), false);
  assert.equal(tower({ period: 1800, offset: 0 }, moves([0], 600)).dropped, true);
});

function setup(count, minutes = 3) {
  const game = createGames()['bite-chaos'];
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, index) =>
    game.joinRoom(room, { name: 'Amigo ' + index }).p)];
  const act = (who, action, data = {}, now) => game.actions[action](room, players[who], {
    rev: room.rev, round: room.round, match: room.match?.id, ...data
  }, now);
  act(0, 'start', { minutes });
  room.match = { id: 'testing' };
  return { game, room, players, act, view: who => game.state(room, players[who]) };
}

test('La sala puntúa una vez por ronda y cada jugador registra su reto sin esperar al resto', () => {
  const { room, game, players, act, view } = setup(3);
  const started = room.challenge.playAt;
  room.challenge = { ...room.challenge, id: 'math', card: { expression: '1 + 1', options: [1,2], answer: 2 } };
  const time = started + 3000;
  const sharedRevision = room.rev;
  act(0, 'lock', { trace: moves([2]), rev: sharedRevision }, time);
  assert.equal(view(1).card.answer, undefined);
  assert.equal(view(1).passed, undefined);
  assert.equal(view(1).submitted, false);
  assert.throws(() => act(0, 'lock', { trace: moves([2]) }, time), /registrado/);
  assert.throws(() => act(1, 'lock', { trace: moves([2], 8000) }, time), /movimientos/);
  act(1, 'lock', { trace: moves([1]), rev: sharedRevision }, time);
  act(2, 'lock', { trace: moves([2]), rev: sharedRevision }, time);
  assert.ok(game.tick(room, room.deadline));
  assert.equal(room.phase, 'result');
  assert.deepEqual(players.map(p => p.score), [100, 0, 100]);
  assert.equal(view(2).passed, true);
  assert.ok(game.tick(room, room.deadline));
  assert.equal(room.round, 2);
  assert.throws(() => act(1, 'lock', { trace: [], round: 1 }), /cambiado/);
  game.remove(room, players[0]);
  assert.equal(room.phase, 'play');
  assert.equal(room.host, players[1].id);
});

test('Bite Chaos compensa el retraso de red en reflejos y oculta el repaso hasta el resultado', () => {
  const { room, game, act, view } = setup(2);
  const started = room.challenge.playAt;
  room.challenge = { ...room.challenge, id: 'zero', card: { target: 3600 } };
  act(0, 'lock', { trace: moves([0], 3500) }, started + 4040);
  assert.throws(() => act(1, 'lock', { trace: moves([0], 3200) }, started + 4040), /demasiado tarde/);
  assert.equal(view(0).attempted, undefined);
  assert.equal(view(0).passed, undefined);
  game.tick(room, room.deadline);
  assert.equal(view(0).passed, true);
  assert.equal(view(0).attempted, true);
  assert.equal(view(0).players[0].bestStreak, 1);
  assert.equal(view(1).players[1].score, 0);

  game.tick(room, room.deadline);
  const next = room.challenge.playAt;
  room.challenge = { ...room.challenge, id: 'math', card: { expression: '2 × 3', options: [5,6,7], answer: 6 } };
  act(0, 'lock', { trace: moves([6]) }, next + 3000);
  assert.equal(view(1).solution, undefined);
  game.tick(room, room.deadline);
  assert.equal(view(1).solution, 6);
  assert.equal(view(0).players[0].streak, 2);
  assert.equal(view(0).players[0].bestStreak, 2);

  game.tick(room, room.deadline);
  game.tick(room, room.deadline);
  assert.equal(view(0).players[0].streak, 0);
  assert.equal(view(0).players[0].bestStreak, 2);
});

test('Bite Chaos ordena solo los aciertos, comparte puestos y publica los puntos al revelar', () => {
  const { room, game, act, view } = setup(5);
  const started = room.challenge.playAt;
  room.challenge = { ...room.challenge, id: 'math', card: { expression: '1 + 1', options: [1,2], answer: 2 } };
  const finishes = [
    { value: 2, at: 3400 }, { value: 1, at: 1300 }, { value: 2, at: 2000 },
    { value: 2, at: 2460 }, { value: 2, at: 2080 }
  ];
  for (const [i, finish] of finishes.entries()) {
    act(i, 'lock', { trace: [finish] }, started + finish.at + 40);
    assert.equal(view(i).place, undefined);
    assert.equal(view(i).points, undefined);
  }
  game.tick(room, room.deadline);
  assert.deepEqual(view(0).players.map(p => p.score), [70, 0, 100, 80, 100]);
  assert.deepEqual(finishes.map((_, i) => view(i).place), [4, undefined, 1, 3, 1]);
  assert.equal(view(2).tied, true);
  assert.equal(view(4).tied, true);
});

test('Cesta cósmica premia la cuarta captura y los retos de aguante conservan puntos iguales', () => {
  const { room, game, act, view } = setup(2);
  const started = room.challenge.playAt;
  room.challenge = { ...room.challenge, id: 'catch', card: {
    objects: [0, 0, 0, 0, 2, 2].map((lane, i) => ({ lane, at: 1400 + 1000 * i }))
  } };
  act(0, 'lock', { trace: [{ at: 1300, value: 0 }] }, started + playMs + 110);
  act(1, 'lock', { trace: [{ at: 2000, value: 0 }, { at: 5100, value: 2 }] }, started + playMs + 35);
  game.tick(room, room.deadline);
  assert.equal(view(0).place, 1);
  assert.equal(view(1).points, 90);

  for (const id of ['freeze', 'dodge']) {
    game.tick(room, room.deadline);
    room.challenge = { ...room.challenge, id, card: { objects: [{ lane: 0, at: 1500 }] } };
    act(0, 'lock', { trace: [] }, room.challenge.playAt + playMs + 40);
    act(1, 'lock', { trace: [] }, room.challenge.playAt + playMs + 300);
    game.tick(room, room.deadline);
    assert.equal(view(0).points, 100);
    assert.equal(view(1).points, 100);
    assert.equal(view(0).place, undefined);
    assert.equal(view(1).place, undefined);
  }
});

test('Bite Chaos mantiene los puntos de los encuentros ya iniciados antes del cambio', () => {
  const { room, game, act, view } = setup(2);
  delete room.rankBySpeed;
  room.challenge = { ...room.challenge, id: 'math', card: { options: [1, 2], answer: 2 } };
  act(0, 'lock', { trace: moves([2], 1300) }, room.challenge.playAt + 1350);
  act(1, 'lock', { trace: moves([2], 2500) }, room.challenge.playAt + 2530);
  game.tick(room, room.deadline);
  assert.deepEqual(view(0).players.map(p => p.score), [100, 100]);
});

test('El temporizador dura 3, 4 o 5 minutos y baraja sin repetir hasta agotar el mazo', () => {
  for (const duration of durations) {
    const { game, room } = setup(1, duration);
    const start = room.challenge.endAt - roundMs;
    const played = [];
    while (room.phase !== 'finished') {
      played.push(room.challenge.id);
      game.tick(room, room.challenge.endAt);
    }
    assert.equal(room.challenge.endAt - start, duration * 60_000);
    assert.equal(played.length, duration * 5);
    assert.equal(new Set(played.slice(0,24)).size, Math.min(24, played.length));
    if (played.length > 24) assert.notEqual(played[23], played[24]);
    assert.deepEqual(game.winners(room), []);
  }
  assert.throws(() => setup(1, 2), /duración/);
  const { game, room } = setup(8);
  assert.throws(() => game.joinRoom(room, { name: 'Persona 9' }), /llena/);
});

test('Bite Chaos tiene enlaces propios y título al compartir', () => {
  const origin = 'https://have-a-bite-cross-platform.onrender.com';
  const url = origin + '/invite-bite-chaos.html?room=ABC234';
  assert.deepEqual(parseDeepLink(url, origin, { 'bite-chaos': origin + '/bite-chaos/' }), { game: 'bite-chaos', code: 'ABC234' });
  assert.match(sharePayload('bite-chaos', 'ABC234', url).title, /Bite Chaos/);
});
