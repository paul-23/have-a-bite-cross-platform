import { randomInt } from 'node:crypto';

export function check(condition, message = 'Esa acción ya no está disponible.') {
  if (!condition) throw Error(message);
}

export function shuffled(items) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function phrase(value, limit = 100) {
  check(typeof value === 'string' && value.length <= limit, 'Escribe un texto más corto.');
  const result = value.trim().replace(/\s+/gu, ' ');
  check(result.length > 0, 'Escribe algo primero.');
  return result;
}

export function normalize(value) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

export function startCoop(room, deck, begin) {
  Object.assign(room, { round: 0, points: 0, deck: shuffled(deck), turn: -1 });
  nextCoop(room, begin);
}

export function nextCoop(room, begin) {
  room.round++;
  room.turn = (room.turn + 1) % room.players.length;
  room.card = room.deck.pop();
  room.roundPoints = 0;
  room.clues = [];
  delete room.resolution;
  delete room.roundEndedRev;
  begin(room);
}

export function endCoop(room, points) {
  room.roundPoints = points;
  room.points += points;
  room.roundEndedRev = room.rev + 1;
  room.phase = room.round >= 5 ? 'finished' : 'result';
}

export function coopState(room) {
  return {
    giver: room.players[room.turn]?.id, round: room.round,
    points: room.points, roundPoints: room.roundPoints, clues: room.clues
  };
}

export function acceptsInFlightClue(room, revision) {
  return (room.phase === 'result' || room.phase === 'finished') && room.match?.outcome !== 'closed'
    && Number.isInteger(revision) && revision < room.roundEndedRev;
}
