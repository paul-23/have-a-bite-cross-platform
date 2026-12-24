import { alphabet, idleLimit, keyFor, maxMisses, raceCountdown, randomModes } from '../../src/ahorcado/letters.js';
import { localCard } from '../language.js';
import { clues } from './decks.js';
import { check, phrase, shuffled } from './rules.js';
import { words } from './words.js';

const languages = ['es', 'ca', 'en'];
const lines = words.split('\n').filter(line => line.includes('~')).map(line => line.split('|'));
const sentence = text => text[0].toUpperCase() + text.slice(1);
const banks = new Map();
export function wordBank(language) {
  const lang = languages.includes(language) ? language : 'es';
  if (!banks.has(lang)) {
    const bank = new Map();
    for (const [card, , hints] of localCard({ language: lang }, clues)) {
      // El teclado solo muestra el apóstrofo recto: «alerta d’spoiler» se juega como «alerta d'spoiler».
      const word = card.replaceAll('’', "'").toUpperCase();
      const safeHints = hints.filter(hint => !keyFor(hint).includes(keyFor(word)));
      if (safeHints.length) bank.set(word, sentence(safeHints.join(', ')));
    }
    for (const line of lines) {
      const [word, hint] = line[languages.indexOf(lang)].split('~');
      bank.set(word.toUpperCase(), hint);
    }
    banks.set(lang, [...bank]);
  }
  return banks.get(lang);
}

const settingsOf = room => ({ random: randomModes[0], ...room.settings });
const ended = room => room.phase === 'result' || room.phase === 'finished';
const mask = (word, used) => [...word].map(c => {
  const key = keyFor(c);
  return !alphabet.includes(key) || used.includes(key) ? c : '_';
}).join('');
const byId = (room, id) => room.players.find(player => player.id === id);

// Palabras nuevas para la partida. Las de las últimas partidas de la sala no se repiten mientras queden otras.
function draw(room, count) {
  const seen = new Set(room.seen);
  const bank = wordBank(room.language), fresh = bank.filter(([word]) => !seen.has(word));
  room.deck = shuffled(fresh.length >= count ? fresh : bank).slice(0, count);
  room.seen = [...room.seen ?? [], ...room.deck.map(([word]) => word)].slice(-240);
}

// En la carrera cada persona tiene su tablero; quien la pone en marcha mira. Sin carrera, el tablero es la propia sala.
function randomWord(room, now, chooser) {
  const [word, hint] = room.deck.pop();
  const race = room.versus && settingsOf(room).random === 'race';
  Object.assign(room, { phase: 'play', word, hint, giver: race && chooser ? chooser.id : null, movedAt: now });
  if (!race) return;
  const boards = Object.fromEntries(room.players.filter(player => player !== chooser).map(player => [player.id, { used: '', misses: 0 }]));
  room.race = { from: now + raceCountdown, boards, winner: null, time: null };
}

function begin(room, now) {
  room.turn = (room.turn + 1) % room.players.length;
  const giver = room.players[room.turn];
  Object.assign(room, { phase: 'choose', round: room.round + 1, giver: giver.id, word: '', hint: '',
    used: '', misses: 0, solved: false, lastPlayer: null, race: null });
  if (room.players.length === 1 || !giver.online) randomWord(room, now);
}

function finishRound(room) {
  room.phase = room.round >= room.rounds ? 'finished' : 'result';
}

function guessLetter(room, board, letter) {
  check(!board.used.includes(letter), 'Esa letra ya está en el tablero.');
  board.used += letter;
  if (![...room.word].some(c => keyFor(c) === letter)) board.misses++;
  return !mask(room.word, board.used).includes('_');
}

const racing = (room, player) => room.race?.boards[player.id]?.misses < maxMisses;
// La carrera sigue mientras alguien conectado pueda acertar.
function settleRace(room) {
  if (!room.players.some(player => player.online && racing(room, player))) finishRound(room);
}

function canChoose(room, player) {
  return room.giver === player.id || !byId(room, room.giver)?.online;
}

// Quien no puede jugar cierra la ronda si los demás se han ido o llevan un rato sin tocar nada.
function canFinish(room, player) {
  return room.phase === 'play' && (room.giver === player.id || !!room.race && room.host === player.id && !racing(room, player));
}
const playing = (room, player) => player.online && (room.race ? racing(room, player) : player.id !== room.giver);

export const ahorcado = {
  minPlayers: 1, maxPlayers: 8,
  acceptsConcurrent: (_room, event) => event === 'finish',
  start(room, _data, now) {
    const count = room.players.length;
    const rounds = count === 1 ? 5 : count * Math.ceil(4 / count);
    // Con la carrera, cada persona suma sus puntos; con el tablero compartido, la mesa gana o pierde junta.
    const versus = count > 1 && settingsOf(room).random === 'race';
    Object.assign(room, { rounds, versus, goal: Math.ceil(rounds / 2), round: 0, points: 0, turn: -1 });
    for (const player of room.players) player.score = 0;
    draw(room, rounds);
    begin(room, now);
  },
  // Las partidas empezadas antes de la carrera siguen con su tablero compartido.
  restore(room) {
    if (room.phase !== 'lobby' && room.versus === undefined) Object.assign(room, { versus: false, race: null, turn: (room.round - 1) % room.players.length });
  },
  leave(room, player, index) {
    if (room.phase === 'finished') return true;
    if (room.players.length < 2) return false;
    if (index <= room.turn) room.turn--;
    if (room.phase === 'choose' && room.giver === player.id) {
      room.round--;
      begin(room, Date.now());
    } else if (room.phase === 'play') {
      if (room.giver === player.id) room.giver = null;
      if (room.race) {
        delete room.race.boards[player.id];
        settleRace(room);
      }
    }
    return true;
  },
  actions: {
    configure(room, player, { random }) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige cómo se juega.');
      check(randomModes.includes(random));
      room.settings = { random };
    },
    choose(room, player, { text, clue, random }, now) {
      check(room.phase === 'choose' && canChoose(room, player));
      if (random === true) return randomWord(room, now, player.id === room.giver ? player : undefined);
      check(player.id === room.giver);
      const word = phrase(text, 48).normalize('NFC').replaceAll('’', "'").toUpperCase();
      check(word.length <= 24 && /^[A-ZÑÇÁÉÍÓÚÀÈÌÒÙÏÜ]+(?:[ '·-][A-ZÑÇÁÉÍÓÚÀÈÌÒÙÏÜ]+)*$/u.test(word)
        && word.replace(/[ '·-]/gu, '').length >= 3, 'Usa al menos tres letras y un máximo de 24 caracteres.');
      const hint = clue ? phrase(clue, 54) : '';
      check(!keyFor(hint).includes(keyFor(word)), 'La pista contiene la respuesta.');
      Object.assign(room, { phase: 'play', word, hint, movedAt: now });
    },
    guess(room, player, { letter }, now) {
      check(room.phase === 'play' && room.giver !== player.id);
      check(typeof letter === 'string' && letter.length === 1 && alphabet.includes(letter));
      const { race } = room;
      if (race) {
        check(racing(room, player) && now >= race.from);
        if (guessLetter(room, race.boards[player.id], letter)) {
          Object.assign(race, { winner: player.id, time: now - race.from });
          player.score++;
          finishRound(room);
        } else settleRace(room);
      } else {
        room.solved = guessLetter(room, room, letter);
        room.lastPlayer = player.id;
        if (room.solved || room.misses === maxMisses) {
          if (room.solved) room.points++;
          // Entre rivales, acertar suma a quienes adivinaban; si nadie acierta, el punto es de quien escribió la palabra.
          if (room.versus) for (const item of room.players) if (room.solved === (item.id !== room.giver)) item.score++;
          finishRound(room);
        }
      }
      room.movedAt = now;
    },
    finish(room, player, _data, now) {
      check(canFinish(room, player));
      check(!room.players.some(item => playing(room, item)) || now - room.movedAt >= idleLimit, 'Todavía hay alguien jugando.');
      finishRound(room);
    },
    next(room, _player, _data, now) {
      check(room.phase === 'result');
      begin(room, now);
    }
  },
  lobbyView: room => ({ settings: settingsOf(room) }),
  playerView: player => ({ score: player.score ?? 0 }),
  view(room, player) {
    const { round, rounds, goal, points, giver, hint, lastPlayer, race, versus, word } = room;
    const board = race ? race.boards[player.id] ?? { used: '', misses: 0 } : room;
    const over = ended(room), author = giver === player.id;
    // Los rivales solo ven cuánto lleva cada uno. Las letras las ve quien mira o, al final, todo el mundo.
    const letters = [...word].filter(c => alphabet.includes(keyFor(c)));
    const racers = race && room.players.filter(item => race.boards[item.id]).map(({ id }) => {
      const { used, misses } = race.boards[id];
      return { id, misses, found: letters.filter(c => used.includes(keyFor(c))).length / letters.length,
        ...(over || author ? { mask: mask(word, used) } : {}) };
    });
    return { round, rounds, goal, points, giver, hint, lastPlayer, versus: !!versus,
      used: board.used, misses: board.misses, solved: race ? race.winner === player.id : room.solved,
      canRandom: room.phase === 'choose' && canChoose(room, player), canFinish: canFinish(room, player),
      mask: mask(word, board.used), ...(over || author ? { answer: word } : {}),
      ...(race ? { race: { racers, elapsed: Date.now() - race.from, winner: race.winner, time: race.time } } : {}) };
  },
  winners(room) {
    if (!room.versus) return room.points >= room.goal ? room.players.map(player => player.id) : [];
    const best = Math.max(...room.players.map(player => player.score));
    return best > 0 ? room.players.filter(player => player.score === best).map(player => player.id) : [];
  }
};
