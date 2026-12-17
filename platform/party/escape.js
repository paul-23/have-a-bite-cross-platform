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
  const notes = shuffled(range(6));
  const clues = [...notes, notes[randomInt(5)]].slice(0,5 + level);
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
  if (room.expedition && room.round % 3 === 1) {
    const faces = shuffled(range(4 + 2*level));
    room.device.seal = { faces, runes:shuffled(faces).slice(0,level+1), shared:false };
  }
}

function finish(room, escaped) {
  room.phase = 'finished';
  room.escaped = escaped;
  room.deadline = null;
  room.device = null;
}

function crew(room) {
  // El turno se ancla al asiento, no al número cambiante de conexiones.
  const pivot = (room.round - 1) % room.players.length;
  return [...room.players.slice(pivot), ...room.players.slice(0,pivot)].filter(p => p.online);
}

function checkOperator(room, player) {
  check(room.phase === 'escape' && crew(room)[0]?.id === player.id);
}

function penalty(room, now, seconds) {
  room.mistakes++;
  room.deadline -= seconds * 1000;
  if (room.deadline <= now) finish(room, false);
}

// El eco es efímero. Solo contiene los gestos del operador, nunca la solución.
export function preview(room, player, data) {
  if (!room?.match || room.phase !== 'escape' || !player?.online ||
      room.match.id !== data?.match || room.round !== data?.round) return;
  const [operator,...readers] = crew(room);
  if (room.device.seal) {
    if (!readers.includes(player) || !room.device.seal.faces.includes(data.rune)) return;
    return {match:room.match.id,round:room.round,operator:operator.id,reader:player.id,rune:data.rune};
  }
  if (operator !== player) return;
  const {input} = data;
  if (!Array.isArray(input) || input.length > room.device.answer.length ||
      !input.every(n => Number.isInteger(n) && n >= 0 && n < [4,6,10][(room.round-1)%3])) return;
  return {match:room.match.id,round:room.round,operator:player.id,input};
}

export const escape = {
  // Una transmisión no invalida una solución que ya iba de camino.
  acceptsConcurrent(room, event, rev) {
    return ['hint','unlock','inspect'].includes(event) && Number.isInteger(rev)
      && rev >= room.device?.firstRelay && rev < room.rev;
  },
  minPlayers: 1, maxPlayers: 6,
  start(room, data, now) {
    Object.assign(room, { phase: 'escape', round: 1, expedition:data.expedition === true, deadline: now + duration, mistakes: 0,
      hints: 0, escaped: false, remaining: 0, pausedAt: null });
    openLock(room);
  },
  view(room, player) {
    const overview = { round: room.round, locks, hints: room.hints, mistakes: room.mistakes };
    if (room.phase !== 'escape') return { ...overview, remaining: room.remaining };
    const [operator, ...readers] = crew(room);
    if (!operator) return overview;
    if (!readers.length) readers.push(operator);
    const timing = { ...overview, operator:operator.id, deadline:room.deadline, now:Date.now() };
    const { answer, panel, clues, sent, seal } = room.device;
    if (seal) {
      const keeper = readers[0];
      return { ...timing, seal:{ faces:seal.faces, count:seal.runes.length, shared:seal.shared, keeper:keeper.id,
        ...(readers.includes(player) || (operator === player && seal.shared) ? {runes:seal.runes} : {}) } };
    }
    // El manual viaja con la pista 1 y el código de colores con la 2.
    // Al cambiar la conexión, cada documento sigue a su pista, aunque cambie el lector.
    const owns = i => readers[i % readers.length] === player || (player === operator && sent.includes(i));
    const { key, ...controls } = panel;
    return {
      ...timing,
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
    inspect(room, player, {input}, now) {
      checkOperator(room,player);
      const seal = room.device.seal;
      check(seal && Array.isArray(input) && input.length === seal.runes.length &&
        new Set(input).size === input.length && input.every(rune => seal.faces.includes(rune)));
      delete room.device.firstRelay;
      if (seal.runes.every((rune,i) => input[i] === rune)) delete room.device.seal;
      else penalty(room,now,10);
    },
    transmit(room, player, data) {
      check(room.phase === 'escape');
      if (room.expedition) check(Boolean(room.device.seal) === (data.seal === true));
      const [operator, ...readers] = crew(room);
      check(operator !== player && readers.includes(player));
      const { clues, sent, seal } = room.device;
      if (seal) {
        check(readers[0] === player && !seal.shared);
        room.device.firstRelay ??= room.rev;
        seal.shared = true;
        return;
      }
      const owned = range(clues.length).filter(i => readers[i % readers.length] === player && !sent.includes(i));
      check(owned.length);
      room.device.firstRelay ??= room.rev;
      sent.push(...owned);
    },
    hint(room, player, _data, now) {
      checkOperator(room, player);
      check(!room.device.seal && room.revealed < room.device.answer.length - 1);
      check(room.deadline - now > 20_000, 'No queda tiempo para otra ayuda.');
      delete room.device.firstRelay;
      room.revealed++;
      room.hints++;
      room.deadline -= 20_000;
    },
    unlock(room, player, { input }, now) {
      checkOperator(room, player);
      check(!room.device.seal);
      const { answer } = room.device;
      const max = [4, 6, 10][(room.round - 1) % 3];
      check(Array.isArray(input) && input.length === answer.length &&
        input.every(value => Number.isInteger(value) && value >= 0 && value < max));
      if (!answer.every((value, i) => input[i] === value)) {
        delete room.device.firstRelay;
        penalty(room,now,15);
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
