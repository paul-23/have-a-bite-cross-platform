import { randomInt } from 'node:crypto';
import { alphabet, keyFor, maxMisses } from '../../src/ahorcado/letters.js';
import { localCard } from '../language.js';
import { clues } from './decks.js';
import { check, phrase, shuffled } from './rules.js';

const packs = {
  es: [
    ['Entre estrellas', 'satélite|luna llena|astronauta|eclipse|gravedad|nebulosa|cometa|agujero negro|órbita|vía láctea|estrella fugaz|cohete|marte|constelación|telescopio|meteorito'],
    ['Mundo animal', 'pingüino|camaleón|araña|mapache|cangrejo|murciélago|tiburón|ardilla|caballito de mar|caracol|medusa|nutria|lechuza|flamenco|perezoso|delfín'],
    ['A la mesa', 'croqueta|tortilla de patatas|limonada|melocotón|chocolate|aguacate|sandía|helado|ensalada|palomitas|churros|macarrones|sopa de letras|bocadillo|paella|algodón de azúcar'],
    ['De vacaciones', 'sombrilla|montaña rusa|castillo de arena|maleta|tienda de campaña|bañador|gafas de sol|pasaporte|brújula|faro|isla desierta|catarata|aeropuerto|albergue|hamaca|protector solar'],
    ['En casa', 'despertador|alfombra|lavadora|espejo|estantería|almohada|mando a distancia|nevera|sartén|cepillo de dientes|chimenea|enchufe|aspiradora|persiana|escalera|llavero']
  ],
  ca: [
    ['Entre estrelles', 'satèl·lit|lluna plena|astronauta|eclipsi|gravetat|nebulosa|cometa|forat negre|òrbita|via làctia|estel fugaç|coet|mart|constel·lació|telescopi|meteorit'],
    ['Món animal', 'pingüí|camaleó|aranya|ós rentador|cranc|ratpenat|tauró|esquirol|cavallet de mar|cargol|medusa|llúdriga|òliba|flamenc|peresós|dofí'],
    ['A taula', 'croqueta|truita de patates|llimonada|préssec|xocolata|alvocat|síndria|gelat|amanida|crispetes|xurros|macarrons|sopa de lletres|entrepà|paella|cotó de sucre'],
    ['De vacances', 'para-sol|muntanya russa|castell de sorra|maleta|tenda de campanya|banyador|ulleres de sol|passaport|brúixola|far|illa deserta|cascada|aeroport|alberg|hamaca|crema solar'],
    ['A casa', 'despertador|catifa|rentadora|mirall|prestatgeria|coixí|comandament|nevera|paella de mànec|raspall de dents|llar de foc|endoll|aspiradora|persiana|escala|clauer']
  ],
  en: [
    ['Outer space', 'satellite|full moon|astronaut|eclipse|gravity|nebula|comet|black hole|orbit|milky way|shooting star|rocket|mars|constellation|telescope|meteorite'],
    ['Animal kingdom', 'penguin|chameleon|spider|raccoon|crab|bat|shark|squirrel|seahorse|snail|jellyfish|otter|barn owl|flamingo|sloth|dolphin'],
    ['Snack break', 'popcorn|pancakes|lemonade|peach|chocolate|avocado|watermelon|ice cream|salad|nachos|doughnut|macaroni|alphabet soup|sandwich|waffle|cotton candy'],
    ['On holiday', 'parasol|roller coaster|sandcastle|suitcase|tent|swimsuit|sunglasses|passport|compass|lighthouse|desert island|waterfall|airport|hostel|hammock|sunscreen'],
    ['Around the house', 'alarm clock|carpet|washing machine|mirror|bookshelf|pillow|remote control|fridge|frying pan|toothbrush|fireplace|socket|vacuum cleaner|blinds|staircase|key ring']
  ]
};

const decks = new Map();
export function wordBank(language = 'es') {
  if (!decks.has(language)) {
    const words = (packs[language] || packs.es).flatMap(([hint, list]) => list.split('|').map(word => [word, [hint]]));
    for (const [card, , hints] of localCard({ language }, clues)) {
      // El teclado solo muestra el apóstrofo recto: «alerta d’spoiler» se juega como «alerta d'spoiler».
      const word = card.replaceAll('’', "'");
      const safeHints = hints.filter(hint => !keyFor(hint).includes(keyFor(word)));
      if (safeHints.length) words.push([word, safeHints]);
    }
    decks.set(language, [...new Map(words.map(([word, hints]) => [word.toUpperCase(), hints])).entries()]);
  }
  return decks.get(language);
}

function randomWord(room) {
  const [word, hints] = room.deck.pop();
  Object.assign(room, { phase: 'play', word, hint: hints[randomInt(hints.length)], giver: null });
}

function begin(room) {
  const giver = room.players[room.round % room.players.length];
  Object.assign(room, { phase: 'choose', round: room.round + 1, giver: giver.id, word: '', hint: '',
    used: '', misses: 0, solved: false, lastPlayer: null });
  if (room.players.length === 1 || !giver.online) randomWord(room);
}

function puzzle(room) {
  return [...room.word].map(c => {
    const key = keyFor(c);
    return !alphabet.includes(key) || room.used.includes(key) ? c : '_';
  }).join('');
}

function canChoose(room, player) {
  return room.giver === player.id || !room.players.some(p => p.id === room.giver && p.online);
}

export const ahorcado = {
  minPlayers: 1, maxPlayers: 8,
  start(room) {
    const count = room.players.length;
    const rounds = count === 1 ? 5 : count * Math.ceil(4 / count);
    room.rounds = rounds;
    room.goal = Math.ceil(rounds / 2);
    room.round = room.points = 0;
    room.deck = shuffled(wordBank(room.language)).slice(0, rounds);
    begin(room);
  },
  actions: {
    choose(room, player, { text, clue, random }) {
      check(room.phase === 'choose' && canChoose(room, player));
      if (random === true) return randomWord(room);
      check(player.id === room.giver);
      const word = phrase(text, 48).normalize('NFC').replaceAll('’', "'").toUpperCase();
      check(word.length <= 24 && /^[A-ZÑÇÁÉÍÓÚÀÈÌÒÙÏÜ]+(?:[ '·-][A-ZÑÇÁÉÍÓÚÀÈÌÒÙÏÜ]+)*$/u.test(word)
        && word.replace(/[ '·-]/gu, '').length >= 3, 'Usa al menos tres letras y un máximo de 24 caracteres.');
      const hint = clue ? phrase(clue, 54) : '';
      check(!keyFor(hint).includes(keyFor(word)), 'La pista contiene la respuesta.');
      Object.assign(room, { phase: 'play', word, hint });
    },
    guess(room, player, { letter }) {
      check(room.phase === 'play' && room.giver !== player.id);
      check(typeof letter === 'string' && letter.length === 1 && alphabet.includes(letter));
      check(!room.used.includes(letter), 'Esa letra ya está en el tablero.');
      room.used += letter;
      room.lastPlayer = player.id;
      if (![...room.word].some(c => keyFor(c) === letter)) room.misses++;
      room.solved = !puzzle(room).includes('_');
      if (room.solved || room.misses === maxMisses) {
        if (room.solved) room.points++;
        room.phase = room.round === room.rounds ? 'finished' : 'result';
      }
    },
    next(room) {
      check(room.phase === 'result');
      begin(room);
    }
  },
  view(room, player) {
    const { round, rounds, goal, points, giver, hint, used, misses, solved, lastPlayer } = room;
    const reveal = room.phase === 'result' || room.phase === 'finished' || giver === player.id;
    return { round, rounds, goal, points, giver, hint, used, misses, solved, lastPlayer,
      canRandom: room.phase === 'choose' && canChoose(room, player),
      mask: puzzle(room), ...(reveal ? { answer: room.word } : {}) };
  },
  winners: room => room.points >= room.goal ? room.players.map(p => p.id) : []
};
