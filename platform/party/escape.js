import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

const duration = 15 * 60_000;
const locks = 9;
const range = n => Array.from({ length: n }, (_, i) => i);

// El mapa nunca cruza su propio trazado. La vuelta de la tercera zona
// invierte el sentido de cada flecha, pero no el orden de los pasos.
function route(level) {
  const size = 5, moves = [-size, 1, size, -1];
  const start = randomInt(25);
  function walk(cell, visited, steps) {
    if (steps.length === 5 + level * 2) return steps;
    for (const dir of shuffled(range(4))) {
      const next = cell + moves[dir];
      if (next < 0 || next >= 25 || visited.includes(next) ||
        (dir % 2 && Math.floor(next / size) !== Math.floor(cell / size))) continue;
      const path = walk(next, [...visited, next], [...steps, dir]);
      if (path) return path;
    }
  }
  const answer = walk(start, [start], []);
  return { panel: { start }, answer, clues: answer.map(dir => (dir + level) % 4) };
}

function signal(level) {
  const key = shuffled(range(6));
  const clues = range(5 + level).map(() => randomInt(6));
  const answer = clues.map(symbol => key[symbol]);
  if (level === 1) answer.reverse();
  if (level === 2) answer.push(answer.shift());
  return { panel: { key }, answer, clues };
}

function turbine(level) {
  const base = range(5).map(() => randomInt(10));
  const clues = base.map(() => (level && randomInt(2) ? -1 : 1) * (1 + randomInt(4)));
  const answer = base.map((value, i) => (value + clues[i] * (level === 2 ? 2 : 1) + 10) % 10);
  return { panel: { base }, answer, clues };
}

function openLock(room) {
  const level = Math.floor((room.round - 1) / 3);
  room.device = [route, signal, turbine][(room.round - 1) % 3](level);
  room.revealed = 0;
  room.device.sent = [];
}

function finish(room, escaped) {
  room.phase = 'finished';
  room.escaped = escaped;
  room.deadline = null;
  room.device = null;
}

function crew(room) {
  const players = room.players.filter(p => p.online);
  if (!players.length) return [];
  const pivot = (room.round - 1) % players.length;
  return [...players.slice(pivot), ...players.slice(0, pivot)];
}

function checkOperator(room, player) {
  check(room.phase === 'escape' && crew(room)[0]?.id === player.id);
}

export const escape = {
  minPlayers: 1, maxPlayers: 6,
  start(room, _data, now) {
    Object.assign(room, { phase: 'escape', round: 1, deadline: now + duration, mistakes: 0,
      hints: 0, escaped: false, remaining: 0, pausedAt: null });
    openLock(room);
  },
  view(room, player) {
    const overview = { round: room.round, locks, hints: room.hints, mistakes: room.mistakes };
    if (room.phase !== 'escape') return { ...overview, remaining: room.remaining };
    const [operator, ...readers] = crew(room);
    if (!operator) return overview;
    if (!readers.length) readers.push(operator);
    const { answer, panel, clues, sent } = room.device;
    // El manual viaja con la pista 1 y el código de colores con la 2.
    // Al cambiar la conexión, cada documento sigue a su pista, aunque cambie el lector.
    const owns = i => readers[i % readers.length] === player || (player === operator && sent.includes(i));
    const { key, ...controls } = panel;
    return {
      ...overview, operator: operator.id, deadline: room.deadline, now: Date.now(),
      length: answer.length, panel: player === operator ? controls : undefined,
      manual: owns(0), legend: owns(1) ? key : undefined,
      // Las pistas se redistribuyen al desconectarse o regresar un lector.
      strips: clues.map((value, i) => {
        const owner = readers[i % readers.length];
        return { owner: owner.id, shared: sent.includes(i), ...(owns(i) ? { value } : {}) };
      }),
      hint: answer.slice(0, room.revealed)
    };
  },
  actions: {
    transmit(room, player) {
      check(room.phase === 'escape');
      const [operator, ...readers] = crew(room);
      check(operator !== player && readers.includes(player));
      const { clues, sent } = room.device;
      const owned = range(clues.length).filter(i => readers[i % readers.length] === player && !sent.includes(i));
      check(owned.length);
      sent.push(...owned);
    },
    hint(room, player, _data, now) {
      checkOperator(room, player);
      check(room.revealed < room.device.answer.length - 1);
      room.revealed++;
      room.hints++;
      room.deadline -= 20_000;
      if (room.deadline <= now) finish(room, false);
    },
    unlock(room, player, { input }, now) {
      checkOperator(room, player);
      const { answer } = room.device;
      const max = [4, 6, 10][(room.round - 1) % 3];
      check(Array.isArray(input) && input.length === answer.length &&
        input.every(value => Number.isInteger(value) && value >= 0 && value < max));
      if (!answer.every((value, i) => input[i] === value)) {
        room.mistakes++;
        room.deadline -= 15_000;
        if (room.deadline <= now) finish(room, false);
      } else if (room.round === locks) {
        room.remaining = Math.max(0, room.deadline - now);
        finish(room, true);
      } else {
        room.round++;
        openLock(room);
      }
    }
  },
  tick(room, now) {
    if (room.phase !== 'escape' || room.pausedAt || now < room.deadline) return false;
    finish(room, false);
    room.rev++;
    return true;
  },
  winners: room => room.escaped ? room.players.map(p => p.id) : []
};
