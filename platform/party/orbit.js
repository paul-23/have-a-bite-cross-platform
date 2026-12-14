import { localCard } from '../language.js';
import { randomInt } from 'node:crypto';
import { axes } from './decks.js';
import { check, phrase, startCoop, nextCoop, endCoop, coopState, acceptsInFlightClue } from './rules.js';

const goal = 8;
function begin(room) {
  room.phase = 'clue';
  room.target = randomInt(9, 92);
  room.guesses = {};
  delete room.median;
}
function giver(room, player) { return room.players[room.turn] === player; }

export const orbit = {
  minPlayers: 2, maxPlayers: 8,
  start: room => startCoop(room, localCard(room, axes), begin),
  actions: {
    clue(room, player, { text, rev }) {
      check(giver(room, player) && !room.clues.length && (room.phase === 'clue' || acceptsInFlightClue(room, rev)), 'La ronda de pistas ya terminó.');
      const clue = phrase(text, 80);
      check(!/\p{N}/u.test(clue), 'Describe la idea sin indicar una cifra.');
      room.clues = [clue];
      if (room.phase === 'clue') room.phase = 'guess';
    },
    lock(room, player, { value }) {
      check((room.phase === 'clue' || room.phase === 'guess') && !giver(room, player) && room.guesses[player.id] === undefined);
      check(Number.isInteger(value) && value >= 0 && value <= 100, 'Marca una posición válida del dial.');
      room.guesses[player.id] = value;
      const guessers = room.players.filter(item => !giver(room, item));
      if (!guessers.every(item => room.guesses[item.id] !== undefined)) return;
      const sorted = Object.values(room.guesses).sort((a, b) => a - b);
      room.median = (sorted[(sorted.length - 1) >> 1] + sorted[sorted.length >> 1]) / 2;
      const error = Math.abs(room.median - room.target);
      endCoop(room, error <= 7 ? 3 : error <= 15 ? 2 : error <= 24 ? 1 : 0);
    },
    next(room, player) {
      check(room.phase === 'result' && (giver(room, player) || room.host === player.id));
      nextCoop(room, begin);
    }
  },
  view(room, player) {
    const exposed = ['finished', 'result'].includes(room.phase);
    return {
      ...coopState(room), goal, axes: room.card,
      target: (exposed || giver(room, player)) ? room.target : undefined,
      median: exposed ? room.median : undefined,
      committed: Object.keys(room.guesses || {}),
      selection: room.guesses?.[player.id]
    };
  },
  winners: room => room.points >= goal ? room.players.map(player => player.id) : []
};
