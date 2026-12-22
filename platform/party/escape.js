// Bite Escape: seis salas contra el reloj. Todo el mundo ve y mueve el mismo cierre, pero cada pantalla
// tiene pistas distintas. Para abrir hacen falta dos llaves, así que hay que ponerse de acuerdo.
import { randomInt } from 'node:crypto';
import { check, phrase, shuffled } from './rules.js';
import { logicTypes, puzzles, steps } from './escape-puzzles.js';
import { escapeLevels, escapeThemes, hintCost, maxHints, wrongCost } from '../../src/bite-escape/rules.js';

const restMs = 45_000, chatLines = 40;
const online = room => room.players.filter(player => player.online);
const keysNeeded = room => Math.min(2, online(room).length);

// Cada pista, baldosa, dirección o campana pertenece a un asiento. Si esa persona se desconecta,
// lo suyo pasa a quien siga jugando, y lo recupera al volver.
function owner(room, index) {
  const { players, round } = room, seat = players[(index + round) % players.length];
  if (seat.online) return seat;
  const present = online(room);
  return present.length ? present[index % present.length] : seat;
}
// Quién ve un paso de la melodía: siempre que se pueda, alguien que no tiene que tocarlo.
function witness(room, step) {
  const player = owner(room, room.puzzle.answer[step]);
  const others = online(room).filter(item => item !== player);
  return others.length ? others[step % others.length] : player;
}

function openRoom(room, now) {
  const type = room.plan[room.round - 1];
  room.phase = 'escape';
  room.puzzle = { type, version: 0, tips: [], keys: [], ...puzzles[type].create(escapeLevels[room.level].index, room.players.length) };
  room.ready = [];
  room.deadline = now + room.clock;
  room.enteredClock = room.clock;
}
function rest(room, phase, now) {
  room.phase = phase;
  room.ready = [];
  room.deadline = now + restMs;
}
function finish(room, escaped) {
  room.phase = 'finished';
  room.escaped = escaped;
  room.deadline = null;
  if (!escaped) room.clock = 0;
}
function clear(room, now) {
  room.clock = Math.max(1000, room.deadline - now);
  room.splits.push(room.enteredClock - room.clock);
  if (room.round === room.plan.length) finish(room, true);
  else rest(room, 'cleared', now);
}
function penalty(room, now, seconds, kind, player) {
  room.mistakes++;
  room.deadline -= seconds * 1000;
  room.event = { id: (room.event?.id ?? 0) + 1, kind, seconds, player: player.id };
  if (room.deadline <= now) finish(room, false);
}
function advance(room, now) {
  if (room.phase === 'briefing') return openRoom(room, now);
  room.round++;
  openRoom(room, now);
}
function changed(room, player) {
  room.puzzle.version++;
  room.puzzle.keys = [];
  room.puzzle.last = player.id;
}
function playing(room) {
  check(room.phase === 'escape');
  return room.puzzle;
}

export function stars(room) {
  if (!room.escaped) return 0;
  return 3 - (room.mistakes + room.hints > 4 ? 1 : 0) - (room.clock < escapeLevels[room.level].minutes * 60_000 * .15 ? 1 : 0);
}

// Lo que enseña la solución al superar la sala (o al quedarse sin tiempo en ella).
function solution(puzzle) {
  const { type, answer, items } = puzzle;
  if (type === 'floor') return { type };
  if (type === 'medals') return { type, medal: items[answer] };
  return { type, answer };
}

function puzzleView(room, player) {
  const { puzzle } = room, { type, board, version, tips, keys, last } = puzzle;
  const mine = index => owner(room, index) === player;
  const base = { type, board, version, tips, last, need: keysNeeded(room), keys: keys.filter(id => online(room).some(item => item.id === id)),
    ...puzzles[type].extra?.(puzzle) };
  if (type === 'floor') {
    const solo = online(room).length === 1;
    return {
      ...base, solo,
      // A solas se ven todas, pero la pantalla las ilumina por turnos.
      traps: puzzle.traps.map((cell, i) => ({ cell, group: i % 3, owner: i })).filter(trap => mine(trap.owner)).map(({ cell, group }) => ({ cell, group })),
      // Con más de cuatro personas, algunas comparten dirección.
      movers: steps.map((_, dir) => [dir, dir + steps.length].filter(i => i < Math.max(steps.length, room.players.length)).map(i => owner(room, i).id))
    };
  }
  if (type === 'ritual') {
    const told = new Set(tips.flatMap(tip => tip.steps));
    return {
      ...base, solo: online(room).length === 1,
      bells: Array.from({ length: board.bells }, (_, bell) => owner(room, bell).id),
      steps: puzzle.answer.map((bell, i) => {
        const seer = witness(room, i);
        return i < board.played || told.has(i) || seer === player ? { bell, by: seer.id } : { by: seer.id };
      })
    };
  }
  const holders = puzzle.clues.map((_, i) => owner(room, i));
  return {
    ...base, clues: puzzle.clues.filter((_, i) => holders[i] === player),
    shares: Object.fromEntries(room.players.map(item => [item.id, holders.filter(holder => holder === item).length]))
  };
}

export const escape = {
  minPlayers: 1, maxPlayers: 6,
  // Varias personas tocan el cierre a la vez: una jugada vale mientras la sala sea la misma.
  acceptsConcurrent: (_room, event) => !['start', 'reset', 'configure'].includes(event),
  start(room, _data, now) {
    const settings = room.settings ?? {};
    const theme = escapeThemes.includes(settings.theme) ? settings.theme : escapeThemes[randomInt(escapeThemes.length)];
    const level = Object.hasOwn(escapeLevels, settings.level ?? '') ? settings.level : 'normal';
    const plan = shuffled(logicTypes).slice(0, 4);
    plan.splice(2, 0, 'floor');
    Object.assign(room, { theme, level, plan: [...plan, 'ritual'], round: 1, clock: escapeLevels[level].minutes * 60_000, mistakes: 0, hints: 0,
      splits: [], chat: [], escaped: false, puzzle: null, event: null, pausedAt: null });
    rest(room, 'briefing', now);
  },
  lobbyView: room => ({ settings: { theme: room.settings?.theme ?? 'random', level: room.settings?.level ?? 'normal' } }),
  view(room, player) {
    const { theme, level, round, plan, mistakes, hints, splits, chat, event, phase } = room;
    const state = { theme, level, round, rounds: plan.length, mistakes, hints, splits, chat, event, ready: room.ready ?? [], total: escapeLevels[level].minutes * 60_000 };
    if (phase === 'finished') return { ...state, escaped: room.escaped, clock: room.clock, stars: stars(room), solution: room.puzzle && solution(room.puzzle) };
    const timing = { deadline: room.deadline, now: Date.now() };
    if (phase === 'briefing') return { ...state, ...timing, clock: room.clock, type: plan[0] };
    if (phase === 'cleared') return { ...state, ...timing, clock: room.clock, solution: solution(room.puzzle), next: plan[round] };
    return { ...state, ...timing, hintsLeft: maxHints - room.puzzle.tips.length, puzzle: puzzleView(room, player) };
  },
  actions: {
    configure(room, player, { theme, level }) {
      check(room.phase === 'lobby' && room.host === player.id);
      check((theme === 'random' || escapeThemes.includes(theme)) && Object.hasOwn(escapeLevels, level ?? ''));
      room.settings = { theme, level };
    },
    ready(room, player, _data, now) {
      check(['briefing', 'cleared'].includes(room.phase));
      if (!room.ready.includes(player.id)) room.ready.push(player.id);
      if (online(room).every(item => room.ready.includes(item.id))) advance(room, now);
    },
    go(room, player, _data, now) {
      check(['briefing', 'cleared'].includes(room.phase) && room.host === player.id);
      advance(room, now);
    },
    move(room, player, data) {
      const puzzle = playing(room);
      check(!puzzles[puzzle.type].live);
      puzzles[puzzle.type].move(puzzle, data);
      changed(room, player);
    },
    step(room, player, { dir, from }, now) {
      const puzzle = playing(room);
      check(puzzle.type === 'floor' && Number.isInteger(dir) && dir >= 0 && dir < 4);
      const { board } = puzzle;
      check(puzzleView(room, player).movers[dir].includes(player.id), 'Esa dirección la mueve otra persona.');
      check(from === board.token, 'La ficha ya se ha movido.');
      const x = board.token % board.cols + steps[dir][1], y = Math.floor(board.token / board.cols) + steps[dir][0];
      check(x >= 0 && y >= 0 && x < board.cols && y < board.rows, 'Por ahí no hay suelo.');
      const cell = y * board.cols + x;
      puzzle.last = player.id;
      board.moves++;
      if (puzzle.traps.includes(cell)) {
        if (!board.broken.includes(cell)) board.broken.push(cell);
        board.token = board.start;
        puzzle.tips = puzzle.tips.map(tip => ({ ...tip, route: [] }));
        return penalty(room, now, wrongCost.floor, 'fall', player);
      }
      board.token = cell;
      if (puzzles.floor.solved(puzzle)) clear(room, now);
    },
    play(room, player, { bell, step }, now) {
      const puzzle = playing(room);
      check(puzzle.type === 'ritual' && Number.isInteger(bell) && bell >= 0 && bell < puzzle.board.bells);
      check(owner(room, bell) === player, 'Esa campana la toca otra persona.');
      check(step === puzzle.board.played, 'Otra campana ha sonado antes.');
      puzzle.last = player.id;
      if (puzzle.answer[step] !== bell) {
        puzzle.board.played = 0;
        return penalty(room, now, wrongCost.ritual, 'note', player);
      }
      puzzle.board.played++;
      if (puzzles.ritual.solved(puzzle)) clear(room, now);
    },
    turn(room, player, { version }, now) {
      const puzzle = playing(room), rules = puzzles[puzzle.type];
      check(!rules.live);
      check(version === puzzle.version, 'El cierre acaba de cambiar. Míralo antes de girar la llave.');
      check(!rules.ready || rules.ready(puzzle), 'Tachad medallones hasta que solo quede uno.');
      if (puzzle.keys.includes(player.id)) {
        puzzle.keys = puzzle.keys.filter(id => id !== player.id);
        return;
      }
      puzzle.keys.push(player.id);
      if (puzzle.keys.filter(id => online(room).some(item => item.id === id)).length < keysNeeded(room)) return;
      puzzle.keys = [];
      if (rules.solved(puzzle)) clear(room, now);
      else penalty(room, now, wrongCost.lock, 'wrong', player);
    },
    hint(room, player, { count }, now) {
      const puzzle = playing(room);
      check(count === puzzle.tips.length, 'Alguien acaba de pedir una ayuda.');
      check(puzzle.tips.length < maxHints, 'No quedan más ayudas en esta sala.');
      check(room.deadline - now > hintCost * 1000, 'No queda tiempo para otra ayuda.');
      const tip = puzzles[puzzle.type].hint(puzzle);
      check(tip, 'Ya lo tenéis todo en su sitio. ¡Girad las llaves!');
      puzzle.tips.push(tip);
      if (!puzzles[puzzle.type].live) changed(room, player);
      room.hints++;
      room.deadline -= hintCost * 1000;
      room.event = { id: (room.event?.id ?? 0) + 1, kind: 'hint', seconds: hintCost, player: player.id };
    },
    say(room, player, { text }) {
      check(room.chat && room.phase !== 'lobby' && room.phase !== 'finished');
      room.chat = [...room.chat, { id: (room.chat.at(-1)?.id ?? 0) + 1, player: player.id, name: player.name, text: phrase(text, 140) }].slice(-chatLines);
    }
  },
  // Si alguien se va, sus pistas se reparten y la partida sigue.
  leave(room, player) {
    if (room.ready) room.ready = room.ready.filter(id => id !== player.id);
    // Quien se va no hace esperar a los que ya estaban listos.
    if (room.deadline && room.ready?.length && online(room).every(item => room.ready.includes(item.id))) room.deadline = Date.now();
    if (room.puzzle) room.puzzle.keys = room.puzzle.keys.filter(id => id !== player.id);
    return true;
  },
  tick(room, now) {
    if (!room.deadline || room.pausedAt || now < room.deadline) return false;
    if (room.phase === 'escape') finish(room, false);
    else if (['briefing', 'cleared'].includes(room.phase)) advance(room, now);
    else return false;
    room.rev++;
    return true;
  },
  // Las partidas guardadas con las reglas anteriores (prismas y paneles) no se pueden continuar.
  restore(room) {
    if (room.phase === 'lobby' || room.plan) return;
    room.phase = 'lobby';
    room.deadline = null;
    delete room.device;
    delete room.pausedAt;
  },
  winners: room => room.escaped ? room.players.map(player => player.id) : []
};
