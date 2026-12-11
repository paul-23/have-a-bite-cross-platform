import { randomInt } from 'node:crypto';
import { check } from '../party/rules.js';
import { durations, games, introMs, laneContacts, makeCard, passes, playMs, revealMs, roundMs, shuffle, tower, traceLimits } from '../../src/bite-chaos/microgames.js';

const ids = Object.keys(games);
const timingGraceMs = 650;
const speedAllowanceMs = 180;
const tieWindowMs = 100;
const basePoints = 100;
const placementStep = 10;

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

function rankResults(room) {
  const { id } = room.challenge;
  if (!room.rankBySpeed || room.players.length < 2 || id === 'freeze' || id === 'dodge') return;
  const finishers = room.players.map(player => room.results[player.id])
    .filter(result => result?.passed && Number.isFinite(result.finishedAt))
    .sort((a, b) => a.finishedAt - b.finishedAt);

  let groupStart = 0;
  for (const [index, result] of finishers.entries()) {
    if (result.finishedAt - finishers[groupStart].finishedAt > tieWindowMs) groupStart = index;
    result.place = groupStart + 1;
    result.points = basePoints - groupStart * placementStep;
    if (groupStart !== index) {
      result.tied = true;
      finishers[groupStart].tied = true;
    }
  }
}

function finishRound(room) {
  rankResults(room);
  for (const player of room.players) {
    const result = room.results[player.id] ?? { passed: false };
    room.results[player.id] = result;
    player.streak = result.passed ? (player.streak ?? 0) + 1 : 0;
    player.bestStreak = Math.max(player.bestStreak ?? 0, player.streak);
    result.points ??= result.passed ? basePoints : 0;
    player.score += result.points;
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
  check(Array.isArray(trace) && trace.length <= traceLimits[kind], 'Registro de movimientos no válido.');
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
  if (kind === 'timing' && trace.length) {
    check(elapsed - trace[0].at <= timingGraceMs, 'La pulsación llegó demasiado tarde.');
  }
  const result = { passed: passes(id, card, trace), attempted: true };
  if (kind === 'lanes') {
    const contacts = laneContacts(card, trace);
    result.count = id === 'dodge' ? card.objects.length - contacts.length : contacts.length;
    if (id === 'catch' && result.passed) result.finishedAt = contacts[3].at;
  } else if (result.passed && kind !== 'freeze') {
    // Successful taps shortly before a fixed cue do not finish earlier than the cue.
    const cue = id === 'zero' ? card.target : id === 'pulse' ? card.beats.at(-1) : 0;
    result.finishedAt = Math.max(cue, trace.at(-1).at, elapsed - speedAllowanceMs);
  }
  if (kind === 'stack') result.count = tower(card, trace).levels.length - 1;
  room.results[player.id] = result;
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
    for (const player of room.players) Object.assign(player, { score: 0, streak: 0, bestStreak: 0 });
    Object.assign(room, { rounds: minutes * 60_000 / roundMs, round: 0, deck: [], champions: [], challenge: null, rankBySpeed: true });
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
  playerView: ({ score, streak, bestStreak }) => ({ score, streak, bestStreak }),
  view(room, player) {
    const { id, card, playAt, endAt } = room.challenge;
    const revealed = room.phase !== 'play';
    const result = room.results[player.id];
    const solution = revealed && Object.hasOwn(card, 'answer') ? card.answer : undefined;
    return {
      round: room.round, rounds: room.rounds, challenge: id,
      card: publicCard(id, card), playAt, endAt, serverNow: Date.now(),
      submitted: Object.hasOwn(room.results, player.id),
      passed: revealed ? result?.passed : undefined,
      attempted: revealed ? result?.attempted : undefined,
      count: revealed ? result?.count : undefined,
      points: revealed ? result?.points : undefined,
      place: revealed ? result?.place : undefined,
      tied: revealed ? result?.tied : undefined,
      solution,
      champions: room.champions
    };
  },
  competitive: room => room.players.length > 1 && room.champions.length > 0,
  winners: room => room.players.length > 1 ? room.champions : []
};
