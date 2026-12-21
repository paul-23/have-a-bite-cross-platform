import test from 'node:test';
import assert from 'node:assert/strict';
import { randomInt } from 'node:crypto';
import { createGames } from '../platform/games.js';
import { barPosition, cupsAnswer, durations, games, makeCard, aligned, passes, playMs, roundMs, roundsFor, seriesAnswer, stepMaze, sweep, tower } from '../src/bite-chaos/microgames.js';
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
const first = (from, to, ok) => { for (let at = from; at <= to; at++) if (ok(at)) return at; assert.fail('Sin momento válido'); };
function solution(id, card) {
  switch (id) {
    case 'stars': return moves(card.options.map((_, n) => card.options.indexOf(n + 1)));
    case 'reactor': return moves(card.rotors.flatMap((angle, i) => Array(4 - angle).fill(i)));
    case 'sparks': return moves(card.sequence);
    case 'orbit': {
      let at = 0;
      return card.gates.map((_, i) => ({ at: at = first(at + 1, playMs, ms => aligned(card, ms, i)), value: 0 }));
    }
    case 'color': case 'odd': case 'math': case 'parity': case 'compare': return moves(card.steps.map(step => step.answer));
    case 'opposite': return moves(card.directions.map(direction => (direction + 2) % 4));
    case 'memory': return moves(card.sequence);
    case 'code': return moves(card.digits);
    case 'sort': return moves(card.options.slice().sort((a,b) => a-b));
    case 'wire': return moves(card.order);
    case 'pairs': return moves(card.options.flatMap((face, i) =>
      card.options.indexOf(face) !== card.options.lastIndexOf(face) ? [i] : []));
    case 'zero': case 'signal': return moves([0], card.target);
    case 'bar': {
      let at = 0;
      return card.stages.map((stage, i) => ({ at: at = first(at + 1, playMs, ms => Math.abs(barPosition(card, i, ms) - stage.target) < 2), value: 0 }));
    }
    case 'pulse': return card.notes.map(at => ({ at: at + 30, value: 0 }));
    case 'targets': return card.pops.flatMap((pop, value) => pop.kind === 'target' ? [{ at: pop.at + 200, value }] : []);
    case 'cups': return moves([card.answer], 3400);
    case 'hold': return [{ at: 1000, value: 1 }, { at: 1000 + Math.round(card.fill * card.target / 100), value: 0 }];
    case 'mash': return Array.from({ length: card.taps }, (_, i) => ({ at: 300 + i * 90, value: 0 }));
    case 'maze': return moves(mazeRoute(card), 200);
    case 'freeze': return [];
    case 'dodge': return card.objects.map(({ at, lanes }) => ({ at: at - 240, value: [0, 1, 2].find(lane => !lanes.includes(lane)) }));
    case 'catch': return card.objects.map(({ at, lanes, bad }) => ({ at: at - 240, value: bad ? (lanes[0] + 1) % 3 : lanes[0] }));
    case 'stack': {
      const trace = [];
      for (let i = 1; i <= 4; i++) {
        const at = Array.from({ length: 200 }, (_, j) => (i - 1) * 2000 + 10 * j)
          .find(time => Math.abs(50 - (14 + .72 * sweep(time, card.period, card.offset + i * 240))) < 1);
        assert.ok(Number.isInteger(at));
        trace.push({ at, value: 0 });
      }
      return trace;
    }
    default: return moves([card.answer], (games[id].reveal ?? 0) + 200);
  }
}

test('Los 30 microjuegos generan retos distintos con una solución válida y dentro del tiempo', () => {
  assert.equal(Object.keys(games).length, 30);
  for (const id of Object.keys(games)) {
    for (let i = 0; i < 40; i++) {
      const card = makeCard(id, randomInt);
      if (id === 'maze') assert.ok(mazeRoute(card).length >= 7 && mazeRoute(card).length <= 13);
      if (id === 'color') assert.ok(card.steps.every(step => step.word !== step.ink));
      // La mesa deduce la respuesta sin recibirla.
      if (card.steps) assert.deepEqual(card.steps.map(step => seriesAnswer(id, step)), card.steps.map(step => step.answer), id);
      if (id === 'cups') assert.equal(cupsAnswer(card), card.answer);
      const trace = solution(id, card);
      assert.ok(trace.length <= games[id].limit, id);
      assert.ok(trace.every(({ at }) => at >= 0 && at <= playMs), id);
      assert.equal(passes(id, card, trace), true, id);
    }
  }
});

test('El simulador rechaza pulsaciones incorrectas, fallos de tiempo y colisiones', () => {
  assert.equal(passes('freeze', {}, moves([0])), false);
  assert.equal(passes('zero', { target: 5000 }, moves([0], 4700)), false);
  assert.equal(passes('signal', { target: 5000, decoys: [] }, moves([0], 4860)), false);
  assert.equal(passes('memory', { sequence: ['✦'] }, moves(['✦'], 900)), false);
  assert.equal(passes('code', { digits: [1, 2] }, moves([1, 2], 900)), false);
  assert.equal(passes('dodge', { objects: [{ lanes: [1], at: 1000 }] }, []), false);
  assert.equal(passes('dodge', { objects: [{ lanes: [0, 2], at: 1000 }] }, moves([0], 500)), false);
  assert.equal(passes('pairs', { options: ['◆0', '◆1'] }, moves([0, 1])), false);
  assert.equal(passes('sort', { options: [3, -5, 1] }, moves([1, 3, -5])), false);
  assert.equal(passes('math', { steps: [{ answer: 4 }, { answer: 9 }, { answer: 2 }] }, moves([4, 9, 3])), false);
  assert.equal(passes('opposite', { directions: [0, 1] }, moves([2, 1])), false);
  assert.equal(passes('wire', { order: [3, 1, 0] }, moves([3, 0, 1])), false);
  assert.equal(tower({ period: 1800, offset: 0 }, moves([0], 600)).dropped, true);
});

test('Los retos nuevos aplican sus reglas: ritmo, dianas, carga, turbina y meteoritos', () => {
  const notes = [1000, 1500, 2000, 2500, 3000, 3500];
  const beat = skip => notes.flatMap((at, i) => i === skip ? [] : [{ at: at + 40, value: 0 }]);
  assert.equal(passes('pulse', { notes }, beat(-1)), true);
  assert.equal(passes('pulse', { notes }, beat(2)), true, 'se perdona una nota');
  assert.equal(passes('pulse', { notes }, beat(2).slice(1)), false);
  assert.equal(passes('pulse', { notes }, [...beat(-1), { at: 3900, value: 0 }, { at: 4000, value: 0 }]), false, 'aporrear no vale');

  const pops = [...Array(7)].map((_, i) => ({ cell: i, at: 500 + i * 600, kind: 'target' })).concat({ cell: 8, at: 5000, kind: 'bomb' });
  const shots = pops.slice(0, 6).map((pop, value) => ({ at: pop.at + 100, value }));
  assert.equal(passes('targets', { pops, life: 900 }, shots), true);
  assert.equal(passes('targets', { pops, life: 900 }, [...shots, { at: 5100, value: 7 }]), false, 'una bomba lo estropea');
  assert.equal(passes('targets', { pops, life: 900 }, shots.map(shot => ({ ...shot, at: shot.at + 1200 }))), false, 'tarde no cuenta');

  const hold = { fill: 1500, target: 70 };
  assert.equal(passes('hold', hold, [{ at: 800, value: 1 }, { at: 800 + 1050, value: 0 }]), true);
  assert.equal(passes('hold', hold, [{ at: 800, value: 1 }, { at: 800 + 1500, value: 0 }]), false);

  const taps = gap => Array.from({ length: 30 }, (_, i) => ({ at: 200 + i * gap, value: 0 }));
  assert.equal(passes('mash', { taps: 30 }, taps(60)), true);
  assert.equal(passes('mash', { taps: 30 }, taps(20)), false, 'demasiado rápido para un dedo');

  const objects = [0, 1, 2, 0, 1, 2].map((lane, i) => ({ lanes: [lane], at: 1000 + i * 700, bad: i === 5 }));
  const follow = upto => objects.slice(0, upto).map(({ at, lanes }) => ({ at: at - 200, value: lanes[0] }));
  assert.equal(passes('catch', { objects }, follow(5)), true);
  assert.equal(passes('catch', { objects }, follow(6)), false, 'un meteorito cuenta como fallo');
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
  room.challenge = { ...room.challenge, id: 'compare', card: { steps: [{ sides: ['1', '2'], answer: 2 }] } };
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
  room.challenge = { ...room.challenge, id: 'math', card: { steps: [{ expression: '2 × 3', options: [5,6,7], answer: 6 }] } };
  act(0, 'lock', { trace: moves([6]) }, next + 3000);
  assert.equal(view(1).solution, undefined);
  assert.equal(view(1).card.steps[0].answer, undefined);
  game.tick(room, room.deadline);
  assert.deepEqual(view(1).solution, [6]);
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
  room.challenge = { ...room.challenge, id: 'compare', card: { steps: [{ sides: ['1', '2'], answer: 2 }] } };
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

test('Cesta cósmica premia la quinta captura y los retos de aguante conservan puntos iguales', () => {
  const { room, game, act, view } = setup(2);
  const started = room.challenge.playAt;
  room.challenge = { ...room.challenge, id: 'catch', card: {
    objects: [0, 0, 0, 0, 0, 2, 2].map((lane, i) => ({ lanes: [lane], at: 1000 + 900 * i, bad: false }))
  } };
  act(0, 'lock', { trace: [{ at: 900, value: 0 }] }, started + playMs + 110);
  act(1, 'lock', { trace: [{ at: 1500, value: 0 }, { at: 5100, value: 2 }] }, started + playMs + 35);
  game.tick(room, room.deadline);
  assert.equal(view(0).place, 1);
  assert.equal(view(0).count, 5);
  assert.equal(view(1).points, 90);

  for (const id of ['freeze', 'dodge', 'targets']) {
    game.tick(room, room.deadline);
    const pops = Array.from({ length: 6 }, (_, cell) => ({ cell, at: 600 + cell * 700, kind: 'target' }));
    room.challenge = { ...room.challenge, id, card: { objects: [{ lanes: [0], at: 1500 }], pops, life: 900, tricks: [] } };
    const trace = delay => id === 'targets' ? pops.map((pop, value) => ({ at: pop.at + delay, value })) : [];
    act(0, 'lock', { trace: trace(100) }, room.challenge.playAt + playMs + 40);
    act(1, 'lock', { trace: trace(600) }, room.challenge.playAt + playMs + 300);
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
  room.challenge = { ...room.challenge, id: 'compare', card: { steps: [{ sides: ['1', '2'], answer: 2 }] } };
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
    // La duración es aproximada: un número entero de retos de 13,5 s cada uno.
    assert.equal(played.length, roundsFor(duration));
    assert.equal(room.challenge.endAt - start, played.length * roundMs);
    assert.ok(Math.abs(played.length * roundMs - duration * 60_000) < roundMs);
    assert.equal(new Set(played).size, played.length, 'no se repite ningún reto');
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

test('Bite Chaos vuelve a repartir la ronda guardada con el formato anterior', () => {
  const { room, game, view } = setup(2);
  room.challenge = { ...room.challenge, id: 'missing', card: { sequence: ['◆', '✦'], options: ['◆', '✦', '▲'], answer: '◆' } };
  delete room.challenge.version;
  room.deck.push('desaparecido');
  game.restore(room);
  assert.ok(Array.isArray(room.challenge.card.shown));
  assert.ok(!room.deck.includes('desaparecido'));
  assert.ok(Array.isArray(view(0).card.remaining));
});
