import { categories, categoryIds, maxHints, roundOptions } from '../../src/frentazo/categories.js';
import { characters } from './frentazo-cards.js';
import { check, normalize, phrase, shuffled } from './rules.js';

// Frentazo: cada persona lleva un personaje «en la frente». Ve los de todos menos el suyo
// y, por turnos, pregunta a la mesa cosas de sí o no hasta adivinar quién es.
const byId = new Map(characters.map(card => [card.id, card]));
const counts = Object.fromEntries(categoryIds.map(id => [id, characters.filter(card => card.cat === id).length]));
const answers = new Set(['yes', 'no', 'maybe']);
const defaults = () => ({ categories: [...categoryIds], rounds: 1 });
const settingsOf = room => room.settings || defaults();
const languageOf = room => ['ca', 'en'].includes(room.language) ? room.language : 'es';

// «Soy Messi», «¿es Shakira?» o «I'm Batman» valen igual que el nombre a secas.
const filler = new Set(['soy', 'sere', 'eres', 'es', 'yo', 'jo', 'soc', 'ets', 'i', 'im', 'am', 'is', 'it', 'a', 'm', 's', 'un', 'una',
  'el', 'la', 'los', 'las', 'l', 'en', 'the']);
const clean = text => normalize(text).split(' ').filter(word => !filler.has(word)).join(' ');

function distance(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    row = next;
  }
  return row[b.length];
}

// Vale cualquier nombre o alias del personaje, en cualquier idioma, y una errata pequeña.
// En personas reales también vale el apellido («Messi», «Swift»).
export function guessMatches(card, text) {
  const guess = clean(text);
  if (!guess) return false;
  const names = [...new Set(Object.values(card.name))];
  const options = new Set([...names, ...(card.aliases || [])].map(clean).filter(Boolean));
  if (categories[card.cat].real) {
    for (const name of names) {
      const last = clean(name).split(' ').at(-1);
      if (last.length >= 4 && clean(name).includes(' ')) options.add(last);
    }
  }
  for (const option of options) {
    if (guess === option) return true;
    const slack = option.length >= 9 ? 2 : option.length >= 5 ? 1 : 0;
    if (slack && distance(guess, option) <= slack) return true;
  }
  return false;
}

function wikiLink(card, language) {
  const query = card.wiki && language === 'es' ? card.wiki : card.name[language];
  return 'https://' + language + '.wikipedia.org/w/index.php?search=' + encodeURIComponent(query);
}

function cardView(id, language) {
  const card = byId.get(id);
  return { id, cat: card.cat, emoji: card.emoji, name: card.name[language], desc: card.desc[language], wiki: wikiLink(card, language) };
}

const actorOf = room => room.order?.[room.turn];
const playing = (room, id) => !room.done[id] && room.players.some(p => p.id === id);

function deal(room) {
  const { categories: chosen } = settingsOf(room);
  const fresh = characters.filter(card => chosen.includes(card.cat) && !room.used.includes(card.id));
  const pool = fresh.length >= room.players.length ? fresh
    : characters.filter(card => chosen.includes(card.cat));
  const picks = shuffled(pool).slice(0, room.players.length);
  room.used = [...(pool === fresh ? room.used : []), ...picks.map(card => card.id)];
  Object.assign(room, {
    phase: 'play', round: room.round + 1, turn: 0, question: null, questionId: room.questionId || 0,
    order: shuffled(room.players.map(p => p.id)), cards: {}, hints: {}, done: {}, asked: {},
    last: { type: 'deal' }
  });
  room.players.forEach((p, index) => { room.cards[p.id] = picks[index].id; });
}

function finishDeal(room) {
  room.question = null;
  room.phase = room.round >= room.deals ? 'finished' : 'result';
}

// Pasa el turno a la siguiente persona que aún no ha adivinado. `from` incluye la posición actual.
function settle(room, from = room.turn) {
  const { length } = room.order;
  for (let step = 0; step < length; step++) {
    const index = (from + step) % length;
    if (playing(room, room.order[index])) {
      room.turn = index;
      return;
    }
  }
  finishDeal(room);
}

function advance(room) {
  room.question = null;
  settle(room, room.turn + 1);
}

function checkActor(room, player) {
  check(room.phase === 'play', 'La ronda ya ha terminado.');
  check(actorOf(room) === player.id, 'Ahora no es tu turno.');
}

function canAsk(room) {
  const question = room.question;
  if (!question) return true;
  const votes = Object.values(question.answers);
  return votes.length > 0 && votes.filter(v => v === 'yes').length > votes.filter(v => v === 'no').length;
}

export const frentazo = {
  minPlayers: 2, maxPlayers: 10, keepPlayingAfterLeave: false,
  start(room) {
    const settings = settingsOf(room);
    room.settings = settings;
    room.deals = settings.rounds;
    room.round = 0;
    room.used = [];
    for (const p of room.players) p.score = 0;
    deal(room);
  },
  // Cada acción comprueba el turno y la pregunta por sí misma: así varias personas pueden responder a la vez.
  acceptsConcurrent: () => true,
  leave(room, player) {
    if (room.players.length < 2) return false;
    if (room.phase !== 'play') return true;
    const position = room.order.indexOf(player.id);
    const wasActor = position === room.turn;
    room.order.splice(position, 1);
    for (const store of [room.cards, room.hints, room.done, room.asked]) delete store[player.id];
    if (room.question) delete room.question.answers[player.id];
    if (position < room.turn) room.turn--;
    if (wasActor) room.question = null;
    settle(room, room.turn % room.order.length);
    return true;
  },
  playerView: player => ({ score: player.score ?? 0 }),
  lobbyView: room => ({ settings: settingsOf(room), counts }),
  view(room, player) {
    const language = languageOf(room);
    const me = player.id;
    const live = room.phase === 'play';
    const actor = live ? actorOf(room) : null;
    const mine = byId.get(room.cards[me]);
    const hidden = live && !room.done[me];
    return {
      settings: settingsOf(room), round: room.round, rounds: room.deals, actor, last: room.last,
      order: room.order,
      cards: room.players.map(p => ({
        id: p.id, hints: room.hints[p.id] || 0, asked: room.asked[p.id] || 0, done: room.done[p.id] || null,
        character: room.cards[p.id] && (p.id !== me || !hidden) ? cardView(room.cards[p.id], language) : null
      })),
      secret: hidden ? {
        cat: mine.cat, hints: mine.hints[language].slice(0, room.hints[me] || 0),
        canHint: (room.hints[me] || 0) < maxHints
      } : null,
      question: live && room.question ? { ...room.question, answers: { ...room.question.answers } } : null,
      canAsk: live && actor === me && canAsk(room)
    };
  },
  winners(room) {
    if (room.phase !== 'finished') return [];
    const best = Math.max(...room.players.map(p => p.score ?? 0));
    return best > 0 ? room.players.filter(p => p.score === best).map(p => p.id) : [];
  },
  competitive: () => true,
  actions: {
    configure(room, player, data) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige los personajes.');
      const chosen = Array.isArray(data.categories) ? [...new Set(data.categories)] : [];
      check(chosen.length && chosen.every(id => categoryIds.includes(id)), 'Elige al menos un tipo de personaje.');
      check(roundOptions.includes(data.rounds), 'Elige cuántas rondas queréis jugar.');
      room.settings = { categories: categoryIds.filter(id => chosen.includes(id)), rounds: data.rounds };
    },
    ask(room, player, { text }) {
      checkActor(room, player);
      check(canAsk(room), 'La mesa ha dicho que no: ahora toca adivinar o pasar.');
      const written = typeof text === 'string' && text.trim() ? phrase(text, 90) : '';
      room.question = { id: ++room.questionId, by: player.id, text: written, answers: {} };
      room.asked[player.id] = (room.asked[player.id] || 0) + 1;
      room.last = { type: 'ask', by: player.id };
    },
    answer(room, player, { q, value }) {
      check(room.phase === 'play' && room.question?.id === q, 'Esa pregunta ya no está abierta.');
      check(player.id !== room.question.by, 'No puedes responder a tu propia pregunta.');
      check(answers.has(value), 'Responde sí, no o a veces.');
      room.question.answers[player.id] = value;
    },
    guess(room, player, { text }) {
      checkActor(room, player);
      const written = phrase(text, 60);
      const card = byId.get(room.cards[player.id]);
      if (guessMatches(card, written)) {
        const left = room.order.filter(id => playing(room, id)).length;
        const points = Math.max(1, left - (room.hints[player.id] || 0));
        const rank = Object.values(room.done).filter(item => !item.gaveUp).length + 1;
        room.done[player.id] = { points, rank };
        player.score = (player.score ?? 0) + points;
        room.last = { type: 'solved', by: player.id, text: card.name[languageOf(room)], points };
      } else {
        room.last = { type: 'miss', by: player.id, text: written };
      }
      advance(room);
    },
    hint(room, player) {
      check(room.phase === 'play' && playing(room, player.id), 'Ya no puedes pedir pistas.');
      const used = room.hints[player.id] || 0;
      check(used < maxHints, 'Ya has usado todas tus pistas.');
      room.hints[player.id] = used + 1;
      room.last = { type: 'hint', by: player.id };
    },
    pass(room, player) {
      checkActor(room, player);
      room.last = { type: 'pass', by: player.id };
      advance(room);
    },
    giveUp(room, player) {
      check(room.phase === 'play' && playing(room, player.id), 'Ya no estás jugando esta ronda.');
      const wasActor = actorOf(room) === player.id;
      room.done[player.id] = { points: 0, gaveUp: true };
      room.last = { type: 'giveup', by: player.id, text: byId.get(room.cards[player.id]).name[languageOf(room)] };
      if (wasActor) advance(room);
      else settle(room);
    },
    skip(room, player) {
      check(room.phase === 'play' && room.host === player.id, 'Solo quien ha creado la sala puede saltar un turno.');
      room.last = { type: 'skip', by: actorOf(room) };
      advance(room);
    },
    next(room, player) {
      check(room.phase === 'result' && room.host === player.id, 'Solo quien ha creado la sala abre la siguiente ronda.');
      deal(room);
    }
  }
};
