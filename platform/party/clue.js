import { localCard } from '../language.js';
import { clues } from './decks.js';
import { clueRounds, clueRoundsFor, defaultClueRounds } from '../../src/party/clue-rounds.js';
import { check, phrase, normalize, startCoop, nextCoop, endCoop, coopState, acceptsInFlightClue } from './rules.js';

// La meta escala con las rondas: 8 puntos en una partida de cinco.
const goalFor = rounds => Math.ceil(rounds * 1.6);
const settingsOf = room => room.settings || { rounds: defaultClueRounds };
function begin(room) {
  room.phase = 'clue';
  room.attempts = {};
}
function giver(room, player) { return room.players[room.turn] === player; }
function ready(room, player) {
  check(room.phase === 'clue' && giver(room, player), 'Ahora da la pista otra persona.');
}

export const clue = {
  minPlayers: 3, maxPlayers: 8,
  start: room => startCoop(room, localCard(room, clues), begin, clueRoundsFor(settingsOf(room).rounds, room.players.length)),
  lobbyView: room => ({ settings: settingsOf(room) }),
  actions: {
    configure(room, player, { rounds }) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige las rondas.');
      check(clueRounds.includes(rounds), 'Elige cuántas rondas queréis jugar.');
      room.settings = { rounds };
    },
    clue(room, player, { text, rev }) {
      check(giver(room, player) && (room.phase === 'clue' || acceptsInFlightClue(room, rev)), 'La ronda de pistas ya terminó.');
      check(room.clues.length < 3, 'Ya has usado las tres pistas.');
      const [word, , blocked] = room.card;
      const hint = phrase(text, 80);
      const normalized = normalize(hint);
      check(normalized.length > 0, 'Escribe una pista con letras o números.');
      const words = ' ' + normalized + ' ';
      check(![word, ...blocked].some(item => words.includes(' ' + normalize(item) + ' ')), 'La pista incluye una palabra prohibida.');
      check(!room.clues.some(item => normalize(item) === normalized), 'Esa pista ya está en la mesa.');
      room.clues.push(hint);
    },
    guess(room, player, { text, attempt }) {
      check(room.phase === 'clue' && !giver(room, player));
      const used = room.attempts[player.id] || 0;
      check(attempt === used, 'Ese intento ya se procesó.');
      check(used < 5, 'Has usado tus cinco intentos.');
      const guess = normalize(phrase(text, 60));
      check(guess, 'Escribe una palabra.');
      room.attempts[player.id] = used + 1;
      if (guess === normalize(room.card[0])) {
        room.resolution = player.name + ' encontró la clave.';
        endCoop(room, 4 - Math.max(1, room.clues.length));
      } else if (room.players.every(item => giver(room, item) || room.attempts[item.id] >= 5)) {
        room.resolution = 'El equipo agotó sus intentos.';
        endCoop(room, 0);
      }
    },
    pass(room, player) {
      ready(room, player);
      room.resolution = 'El equipo pasa a la siguiente carta.';
      endCoop(room, 0);
    },
    next(room, player) {
      check(room.phase === 'result' && (giver(room, player) || room.host === player.id));
      nextCoop(room, begin);
    }
  },
  view(room, player) {
    const exposed = ['finished', 'result'].includes(room.phase);
    return {
      ...coopState(room), goal: goalFor(room.rounds ?? 5), resolution: exposed ? room.resolution : undefined,
      card: exposed || giver(room, player) ? room.card : undefined,
      topic: room.card?.[1], attempts: room.attempts?.[player.id] || 0
    };
  },
  winners: room => room.points >= goalFor(room.rounds ?? 5) ? room.players.map(player => player.id) : []
};
