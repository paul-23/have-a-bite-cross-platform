import { randomInt } from 'node:crypto';
import { check } from '../party/rules.js';
import { durations, games, introMs, makeCard, passes, playMs, revealMs, roundMs, shuffle } from '../../src/bite-chaos/microgames.js';

const ids = Object.keys(games);
const maxTrace = { choice: 1, direction: 1, timing: 1, sequence: 8, maze: 40, lanes: 24, stack: 3, freeze: 1, pulse: 2 };

function begin(room, startAt) {
  if (!room.deck.length) {
    room.deck = shuffle(ids, randomInt);
    if (room.deck.at(-1) === room.challenge?.id) room.deck.unshift(room.deck.pop());
  }
  const id = room.deck.pop();
  room.round++;
  room.challenge = { id, card: makeCard(id, randomInt), playAt: startAt + introMs, endAt: startAt + roundMs };
  room.deadline = startAt + revealMs;
  room.phase = 'play';
  room.results = {};
}

function finishRound(room) {
  for (const player of room.players) {
    const passed = room.results[player.id]?.passed === true;
    room.results[player.id] = { passed };
    if (passed) player.score += 100;
  }
  room.phase = 'result';
  room.deadline = room.challenge.endAt;
}

function finishMatch(room) {
  const high = Math.max(...room.players.map(player => player.score));
  room.champions = high > 0 ? room.players.filter(player => player.score === high).map(player => player.id) : [];
  room.phase = 'finished';
  room.deadline = null;
}

function replay(room, player, { trace }, receivedAt) {
  const { id, card, playAt } = room.challenge;
  const elapsed = receivedAt - playAt;
  const { kind } = games[id];
  check(room.phase === 'play' && elapsed >= -150 && receivedAt < room.deadline, 'Este reto ya está cerrado.');
  check(!Object.hasOwn(room.results, player.id), 'Ya has registrado este reto.');
  check(Array.isArray(trace) && trace.length <= maxTrace[kind], 'Registro de movimientos no válido.');
  if (kind === 'lanes' || kind === 'freeze' && !trace.length) {
    check(elapsed >= playMs - 450, 'El reto todavía está en marcha.');
  }
  let previous = -1;
  for (const move of trace) {
    check(move && Number.isInteger(move.at) && move.at >= previous && move.at >= 0 && move.at <= playMs
      && move.at <= elapsed + 200 && (typeof move.value === 'number' && Number.isInteger(move.value)
        || typeof move.value === 'string' && move.value.length < 24), 'Registro de movimientos no válido.');
    if (kind === 'lanes') check(Number.isInteger(move.value) && move.value >= 0 && move.value <= 2);
    previous = move.at;
  }
  if (kind === 'timing' && trace.length) trace = [{ ...trace[0], at: elapsed }];
  room.results[player.id] = { passed: passes(id, card, trace) };
}

function publicCard(id, card) {
  const { answer, ...view } = card;
  if (id === 'color' || id === 'wire') return { ...view, color: answer };
  if (id === 'missing') return { ...view, remaining: card.sequence.filter(value => value !== answer) };
  return view;
}

export const biteChaos = {
  minPlayers: 1, maxPlayers: 8,
  start(room, { minutes = 4 }) {
    check(durations.includes(minutes), 'Elige una duración de 3, 4 o 5 minutos.');
    for (const player of room.players) player.score = 0;
    Object.assign(room, { rounds: minutes * 60_000 / roundMs, round: 0, deck: [], champions: [], challenge: null });
    begin(room, Date.now());
  },
  tick(room, now = Date.now()) {
    if (!room.deadline || now < room.deadline) return false;
    while (room.deadline && now >= room.deadline) {
      if (room.phase === 'play') finishRound(room);
      else if (room.round >= room.rounds) finishMatch(room);
      else begin(room, room.deadline);
    }
    room.rev++;
    return true;
  },
  keepPlayingAfterLeave: true,
  actions: { lock: replay },
  playerView: player => ({ score: player.score }),
  view(room, player) {
    const { id, card, playAt, endAt } = room.challenge;
    return {
      round: room.round, rounds: room.rounds, challenge: id,
      card: publicCard(id, card), playAt, endAt, serverNow: Date.now(),
      submitted: Object.hasOwn(room.results, player.id),
      passed: room.phase === 'play' ? undefined : room.results[player.id]?.passed,
      champions: room.champions
    };
  },
  competitive: room => room.players.length > 1 && room.champions.length > 0,
  winners: room => room.players.length > 1 ? room.champions : []
};
