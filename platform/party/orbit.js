// Órbita: una persona ve el punto secreto de un eje y da una pista; el resto mueve el dial hasta donde cree que está.
import { randomInt } from 'node:crypto';
import { localCard } from '../language.js';
import { axes } from './decks.js';
import { acceptsInFlightClue, check, phrase, shuffled } from './rules.js';
import { clueGain, clueLimit, goalFor, modeFor, orbitModes, pointsFor, roundOptions, roundsFor } from '../../src/orbit/rules.js';

const settingsOf = room => ({ rounds: roundOptions[0], ...room.settings });
const ended = room => room.phase === 'result' || room.phase === 'finished';
const giverOf = room => room.players[room.turn];
const locked = (room, player) => Object.hasOwn(room.guesses, player.id);
const average = values => values.reduce((sum, value) => sum + value, 0) / values.length;

// Reparte un eje que no haya salido en la sala. Se guarda su número para mostrarlo en el idioma de la mesa.
function deal(room) {
  if (!room.deck.length) room.deck = shuffled([...axes.keys()].filter(index => index !== room.axis));
  room.axis = room.deck.pop();
  room.target = randomInt(9, 92);
}
function begin(room) {
  Object.assign(room, { phase: 'clue', round: room.round + 1, turn: (room.turn + 1) % room.players.length, clues: [], guesses: {}, swapped: false, recap: null });
  deal(room);
}
function reveal(room) {
  const giver = giverOf(room);
  const guesses = room.players.filter(player => locked(room, player)).map(({ id, name }) => {
    const value = room.guesses[id], distance = Math.abs(value - room.target);
    return { id, name, value, distance, points: pointsFor(distance) };
  }).sort((a, b) => a.distance - b.distance);
  const mean = average(guesses.map(guess => guess.points)), points = Math.round(mean);
  // A quien da la pista siempre le conviene que se entienda.
  const gain = clueGain(points, room.players.length - 1);
  if (room.mode === 'solo') {
    for (const player of room.players) player.score += player === giver ? gain : guesses.find(guess => guess.id === player.id)?.points ?? 0;
  } else room.points += points;
  room.recap = { guesses, mean, points, gain };
  room.history.push({ axis: room.axis, target: room.target, clue: room.clues[0] ?? '', by: giver.name, points, guesses: guesses.map(({ name, value }) => ({ name, value })) });
  room.roundEndedRev = room.rev + 1;
  room.phase = room.round >= room.rounds ? 'finished' : 'result';
}
function settle(room) {
  const guessers = room.players.filter(player => player !== giverOf(room));
  if (guessers.length && guessers.every(player => locked(room, player))) reveal(room);
}
const pairOf = (room, axis) => localCard(room, axes[axis]);

export const orbit = {
  minPlayers: 2, maxPlayers: 8,
  // Cada acción comprueba la fase y a quién le toca: así varias personas pueden tocar a la vez.
  acceptsConcurrent: (_room, event) => ['unlock', 'reveal', 'next'].includes(event),
  start(room) {
    room.settings = settingsOf(room);
    const { mode, rounds } = room.settings, { length } = room.players;
    Object.assign(room, { mode: modeFor(mode, length), rounds: roundsFor(mode, rounds, length), round: 0, points: 0, turn: -1, history: [], deck: room.deck ?? [] });
    for (const player of room.players) player.score = 0;
    begin(room);
  },
  // Las mesas empezadas con las reglas anteriores vuelven a la sala de espera.
  restore(room) {
    if (room.phase !== 'lobby' && !room.history || !room.history && room.deck) Object.assign(room, { phase: 'lobby', deck: [] });
  },
  leave(room, player, index) {
    if (room.phase === 'finished') return true;
    if (room.players.length < 2) return false;
    const giving = index === room.turn;
    if (index <= room.turn) room.turn--;
    delete room.guesses[player.id];
    // Si se va quien daba la pista, la ronda se repite con la siguiente persona.
    if (giving && !ended(room)) {
      room.round--;
      begin(room);
    } else if (!ended(room)) settle(room);
    return true;
  },
  lobbyView: room => ({ settings: settingsOf(room) }),
  playerView: player => ({ score: player.score ?? 0 }),
  view(room, player) {
    const giving = giverOf(room) === player, shown = ended(room);
    return {
      mode: room.mode, round: room.round, rounds: room.rounds, points: room.points, goal: goalFor(room.rounds),
      giver: giverOf(room)?.id, axes: pairOf(room, room.axis), clue: room.clues[0] ?? '', canSwap: giving && canSwap(room),
      committed: Object.keys(room.guesses), selection: room.guesses[player.id],
      target: shown || giving ? room.target : undefined, recap: shown ? room.recap : undefined,
      history: room.phase === 'finished' ? room.history.map(({ axis, ...round }) => ({ ...round, axes: pairOf(room, axis) })) : undefined
    };
  },
  winners(room) {
    if (room.mode !== 'solo') return room.points >= goalFor(room.rounds) ? room.players.map(player => player.id) : [];
    const best = Math.max(...room.players.map(player => player.score));
    return best > 0 ? room.players.filter(player => player.score === best).map(player => player.id) : [];
  },
  actions: {
    configure(room, player, { mode, rounds }) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige cómo se juega.');
      check(mode === undefined || orbitModes.includes(mode), 'Elige cómo queréis puntuar.');
      check(roundOptions.includes(rounds), 'Elige cuántas rondas queréis jugar.');
      room.settings = { mode, rounds };
    },
    clue(room, player, { text, rev }) {
      check(giverOf(room) === player && !room.clues.length && (room.phase === 'clue' || acceptsInFlightClue(room, rev)), 'La ronda de pistas ya terminó.');
      const clue = phrase(text, clueLimit);
      check(!/\p{N}/u.test(clue), 'Describe la idea sin indicar una cifra.');
      room.clues = [clue];
      if (room.phase === 'clue') room.phase = 'guess';
      else room.history.at(-1).clue = clue;
    },
    swap(room, player) {
      check(giverOf(room) === player && canSwap(room), 'Ya no puedes cambiar de tema en esta ronda.');
      room.swapped = true;
      deal(room);
    },
    lock(room, player, { value }) {
      check((room.phase === 'clue' || room.phase === 'guess') && giverOf(room) !== player && !locked(room, player));
      check(Number.isInteger(value) && value >= 0 && value <= 100, 'Marca una posición válida del dial.');
      room.guesses[player.id] = value;
      settle(room);
    },
    unlock(room, player) {
      check(!ended(room) && locked(room, player), 'La ronda ya se ha revelado.');
      delete room.guesses[player.id];
    },
    // Si alguien no contesta, se puede seguir con quienes ya han elegido; si no hay nadie, se repite el turno.
    reveal(room, player) {
      check(!ended(room) && (room.host === player.id || giverOf(room) === player));
      if (Object.keys(room.guesses).length) return reveal(room);
      check(!giverOf(room).online, 'Todavía no ha elegido nadie.');
      room.round--;
      begin(room);
    },
    next(room, player) {
      check(room.phase === 'result' && (giverOf(room) === player || room.host === player.id));
      begin(room);
    }
  }
};
function canSwap(room) { return room.phase === 'clue' && !room.swapped && !Object.keys(room.guesses).length; }
