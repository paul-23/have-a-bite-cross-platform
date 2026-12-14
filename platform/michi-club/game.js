import { check } from '../party/rules.js';
import { puzzle, generator } from './puzzles.js';

const done = (room, p) => !p.lives || p.found.length === room.board.n;

function begin(room, now) {
  const solo = room.solo;
  const seed = solo?.mode === 'daily' ? 'daily:' + solo.day : solo?.mode === 'level' ? 'level:' + solo.level : undefined;
  const random = generator(seed);
  const board = puzzle(room.size, random);
  // A visible starter introduces each larger size.
  if (solo?.mode === 'level' && solo.level <= 16 && solo.level % 3 === 1) {
    const starter = board.positions.find(cell => !board.given.includes(cell)
      && board.regions.filter(zone => zone === board.regions[cell]).length > 1);
    if (starter !== undefined) board.given.push(starter);
  }
  room.board = board;
  room.round++;
  room.phase = 'play';
  room.cats = random.shuffle(Array.from({ length: Math.max(8, room.size) }, (_, i) => i)).slice(0, room.size);
  room.deadline = room.rounds > 1 ? now + (room.size - 2) * 25000 : null;
  for (const p of room.players) {
    Object.assign(p, { found: [...board.given], misses: [], lives: 3, hint: null, gained: 0, bonus: 0 });
  }
}

function settle(room, now) {
  room.phase = room.round === room.rounds ? 'finished' : 'result';
  room.deadline = room.phase === 'result' ? now + 6500 : null;
}

function guess(room, p, { cell, hint }, now) {
  const { board, players } = room;
  check(room.phase === 'play' && !done(room, p));
  if (hint === true) {
    check(p.hint === null);
    cell = board.positions.find(index => !p.found.includes(index));
    p.hint = cell;
  }
  check(Number.isInteger(cell) && cell >= 0 && cell < board.regions.length);
  check(!p.found.includes(cell) && !p.misses.includes(cell));
  let points = 0;
  if (board.positions.includes(cell)) {
    p.found.push(cell);
    points = hint === true ? 0 : 10;
    if (p.found.length === board.n) {
      points += 20;
      if (room.rounds > 1) {
        const finishers = players.filter(other => other.found.length === board.n).length;
        p.bonus = finishers === 1 ? 10 : finishers === 2 ? 5 : 0;
        points += p.bonus;
        room.deadline = Math.min(room.deadline, now + 15000);
      }
    }
  } else {
    p.misses.push(cell);
    p.lives--;
  }
  p.score += points;
  p.gained += points;
  if (players.every(other => done(room, other))) settle(room, now);
}

export const michiClub = {
  minPlayers: 1, maxPlayers: 8,
  start(room, { size = 5 }, now) {
    check(Number.isInteger(size) && size >= 5 && size <= (room.solo?.mode === 'daily' ? 14 : 10), 'Tamaño de tablero no válido.');
    room.rounds = room.players.length === 1 ? 1 : 3;
    room.round = 0;
    room.size = size;
    for (const p of room.players) p.score = 0;
    begin(room, now);
  },
  actions: { guess },
  tick(room, now) {
    if (!room.deadline || room.pausedAt || now < room.deadline || room.phase === 'finished') return false;
    if (room.phase === 'play') settle(room, now);
    else if (room.phase === 'result') begin(room, now);
    else return false;
    room.rev++;
    return true;
  },
  playerView(p) {
    return { count: p.found.length, score: p.score, gained: p.gained, lives: p.lives, bonus: p.bonus };
  },
  view(room, p) {
    const { n, regions, given, positions } = room.board;
    return {
      n, regions, given, cats: room.cats, round: room.round, rounds: room.rounds,
      found: p.found, misses: p.misses, hint: p.hint,
      deadline: room.deadline, serverNow: Date.now(),
      ...(room.solo ? { solo: room.solo } : {}),
      ...(room.phase === 'play' || (room.solo?.attempt && !p.lives) ? {} : { solution: positions })
    };
  },
  winners(room) {
    const high = Math.max(...room.players.map(p => p.score));
    if (room.rounds === 1) return room.players.filter(p => p.found.length === room.size).map(p => p.id);
    return high > 0 ? room.players.filter(p => p.score === high).map(p => p.id) : [];
  },
  competitive: room => room.rounds > 1
};
