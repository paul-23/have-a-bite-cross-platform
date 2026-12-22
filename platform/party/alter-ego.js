import { categories, categoryIds, maxHints, playModes, roundOptions } from '../../src/alter-ego/categories.js';
import { characters } from './alter-ego-cards.js';
import { check, normalize, phrase, shuffled } from './rules.js';

// Alter Ego: cada persona es alguien famoso y no sabe quién. Ve los personajes de todos menos el suyo
// y pregunta a la mesa cosas de sí o no hasta adivinarlo. En línea, la app lleva los turnos y las
// preguntas; en persona, la mesa habla, elige a quién le toca y apunta si ha acertado.
const byId = new Map(characters.map(card => [card.id, card]));
const counts = Object.fromEntries(categoryIds.map(id => [id, characters.filter(card => card.cat === id).length]));
const answers = new Set(['yes', 'no', 'maybe']);
const hintVoteMs = 30_000;
const settingsOf = room => ({ categories: [...categoryIds], rounds: 1, mode: 'online', ...room.settings });
const isLive = room => room.settings?.mode === 'live';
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

// Artículo en el idioma de la sala o, si no existe, en el más cercano.
const wikiOrder = { es: ['es', 'en', 'ca'], ca: ['ca', 'es', 'en'], en: ['en', 'es', 'ca'] };
function wikiLink(card, language) {
  const found = wikiOrder[language].find(code => card.wiki[code]);
  return found ? 'https://' + found + '.wikipedia.org/wiki/' + encodeURIComponent(card.wiki[found].replaceAll(' ', '_')) : null;
}

function cardView(id, language) {
  const card = byId.get(id);
  return { id, cat: card.cat, emoji: card.emoji, name: card.name[language], desc: card.desc[language], wiki: wikiLink(card, language) };
}

const playing = (room, id) => !room.done[id] && room.players.some(p => p.id === id);
export const actorOf = room => room.phase !== 'play' ? null : isLive(room) ? room.current : room.order[room.turn];
// Cada suceso lleva un número: así las pantallas distinguen dos iguales seguidos y animan cada uno una vez.
function log(room, event) { room.last = { ...event, n: (room.last?.n || 0) + 1 }; }

function setTurn(room, { turn = room.turn, current = null }) {
  Object.assign(room, { turn, current, question: null, turnId: room.turnId + 1 });
}

function deal(room) {
  const { categories: chosen } = settingsOf(room);
  const inPlay = characters.filter(card => chosen.includes(card.cat));
  const fresh = inPlay.filter(card => !room.used.includes(card.id));
  const enough = fresh.length >= room.players.length;
  const picks = shuffled(enough ? fresh : inPlay).slice(0, room.players.length);
  // Si se agotan, vuelven a la baraja solo los tipos elegidos.
  const kept = enough ? room.used : room.used.filter(id => !inPlay.some(card => card.id === id));
  room.used = [...kept, ...picks.map(card => card.id)];
  Object.assign(room, {
    phase: 'play', round: room.round + 1, turn: 0, current: null, question: null,
    questionId: room.questionId || 0, turnId: (room.turnId || 0) + 1, voteId: room.voteId || 0,
    order: shuffled(room.players.map(p => p.id)), cards: {}, hints: {}, done: {}, refused: {}
  });
  closeVote(room);
  room.players.forEach((p, index) => { room.cards[p.id] = picks[index].id; });
  log(room, { type: 'deal' });
}

function finishDeal(room) {
  closeVote(room);
  room.question = room.current = null;
  room.phase = room.round >= room.deals ? 'finished' : 'result';
}

// Pasa el turno a la siguiente persona que aún no ha adivinado, empezando por la posición `from`.
// En persona lo decide la mesa, salvo que solo quede alguien.
function settle(room, from) {
  const left = room.order.filter(id => playing(room, id));
  if (!left.length) return finishDeal(room);
  if (isLive(room)) return setTurn(room, { current: left.length === 1 ? left[0] : null });
  const { length } = room.order;
  let turn = from % length;
  while (!playing(room, room.order[turn])) turn = (turn + 1) % length;
  setTurn(room, { turn });
}

const advance = room => settle(room, room.turn + 1);

function checkActor(room, player) {
  check(room.phase === 'play', 'La ronda ya ha terminado.');
  check(actorOf(room) === player.id, 'Ahora no es tu turno.');
}

function canAsk(room) {
  const { question } = room;
  if (!question) return true;
  const votes = Object.values(question.answers);
  return votes.length > 0 && votes.filter(v => v === 'yes').length > votes.filter(v => v === 'no').length;
}

function solve(room, player) {
  const left = room.order.filter(id => playing(room, id)).length;
  const points = Math.max(1, left - (room.hints[player.id] || 0));
  const rank = Object.values(room.done).filter(item => !item.gaveUp).length + 1;
  room.done[player.id] = { points, rank };
  player.score = (player.score ?? 0) + points;
  if (room.hintVote?.by === player.id) closeVote(room);
  const card = byId.get(room.cards[player.id]);
  log(room, { type: 'solved', by: player.id, text: card.name[languageOf(room)], emoji: card.emoji, cat: card.cat, points });
}

// Las pistas las da la mesa: hace falta que más de la mitad de los demás diga que sí.
function closeVote(room) { room.hintVote = room.deadline = null; }

function countVote(room, expired = false) {
  const { by, votes } = room.hintVote;
  const voters = room.players.filter(p => p.id !== by && (p.online || Object.hasOwn(votes, p.id))).length;
  const yes = Object.values(votes).filter(Boolean).length, no = Object.keys(votes).length - yes;
  const needed = Math.floor(voters / 2) + 1;
  return { yes, no, voters, needed,
    outcome: yes >= needed || expired && yes > no ? 'yes' : no > voters - needed || expired ? 'no' : null };
}

function resolveVote(room, expired) {
  const { by } = room.hintVote;
  const { outcome } = countVote(room, expired);
  if (!outcome) return;
  if (outcome === 'yes') room.hints[by] = (room.hints[by] || 0) + 1;
  else room.refused[by] = room.turnId;
  closeVote(room);
  log(room, { type: outcome === 'yes' ? 'hint' : 'refused', by });
}

export const alterEgo = {
  minPlayers: 2, maxPlayers: 10,
  start(room) {
    room.settings = settingsOf(room);
    // Lo que ya ha salido se recuerda entre partidas: en la misma sala no se repite nadie hasta agotar la baraja.
    Object.assign(room, { deals: room.settings.rounds, round: 0, used: room.used ?? [] });
    for (const p of room.players) p.score = 0;
    deal(room);
  },
  // Cada acción comprueba el turno y la votación por sí misma: así varias personas pueden responder a la vez.
  acceptsConcurrent: () => true,
  // Vuelve a la sala de espera la mesa que empezó con las reglas de Frentazo (sin votaciones) o que tiene en juego
  // un personaje que ya no está en la baraja.
  restore(room) {
    if (room.phase !== 'lobby' && (!room.turnId || Object.values(room.cards ?? {}).some(id => !byId.has(id)))) {
      Object.assign(room, { phase: 'lobby', hintVote: null, deadline: null });
    }
  },
  tick(room, now) {
    if (room.phase !== 'play' || !room.hintVote || !room.deadline || now < room.deadline) return false;
    resolveVote(room, true);
    room.rev++;
    return true;
  },
  leave(room, player) {
    if (room.players.length < 2) return false;
    if (room.phase !== 'play') return true;
    const position = room.order.indexOf(player.id);
    const wasActor = actorOf(room) === player.id;
    room.order.splice(position, 1);
    for (const store of [room.cards, room.hints, room.done, room.refused]) delete store[player.id];
    if (room.question) delete room.question.answers[player.id];
    if (position < room.turn) room.turn--;
    if (room.hintVote?.by === player.id) closeVote(room);
    else if (room.hintVote) {
      delete room.hintVote.votes[player.id];
      resolveVote(room);
    }
    if (wasActor || !room.order.some(id => playing(room, id))) settle(room, room.turn);
    return true;
  },
  playerView: player => ({ score: player.score ?? 0 }),
  lobbyView: room => ({ settings: settingsOf(room), counts }),
  view(room, player) {
    const language = languageOf(room);
    const me = player.id;
    const live = room.phase === 'play';
    const mine = byId.get(room.cards[me]);
    const hidden = live && !room.done[me];
    const vote = live && room.hintVote;
    return {
      settings: settingsOf(room), round: room.round, rounds: room.deals, actor: actorOf(room), last: room.last,
      order: room.order, turnId: room.turnId,
      cards: room.players.map(p => ({
        id: p.id, hints: room.hints[p.id] || 0, done: room.done[p.id] || null,
        character: room.cards[p.id] && (p.id !== me || !hidden) ? cardView(room.cards[p.id], language) : null
      })),
      secret: hidden ? {
        cat: mine.cat, hints: mine.hints[language].slice(0, room.hints[me] || 0),
        canHint: (room.hints[me] || 0) < maxHints && !room.hintVote && room.refused[me] !== room.turnId,
        refused: room.refused[me] === room.turnId
      } : null,
      question: live && room.question ? { ...room.question, answers: { ...room.question.answers } } : null,
      canAsk: live && !isLive(room) && actorOf(room) === me && canAsk(room),
      hintVote: vote ? (({ yes, no, needed }) => ({ id: vote.id, by: vote.by, yes, no, needed, mine: vote.votes[me] ?? null }))(countVote(room)) : null,
      deadline: vote ? room.deadline : null, serverNow: vote ? Date.now() : undefined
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
      const { mode = 'online' } = data;
      check(playModes.includes(mode), 'Elige si jugáis en línea o en persona.');
      room.settings = { categories: categoryIds.filter(id => chosen.includes(id)), rounds: data.rounds, mode };
    },
    ask(room, player, { text }) {
      checkActor(room, player);
      check(!isLive(room), 'En persona las preguntas se hacen en voz alta.');
      check(canAsk(room), 'La mesa ha dicho que no: ahora toca adivinar o pasar.');
      const written = typeof text === 'string' && text.trim() ? phrase(text, 90) : '';
      room.question = { id: ++room.questionId, by: player.id, text: written, answers: {} };
      log(room, { type: 'ask', by: player.id });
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
      if (guessMatches(byId.get(room.cards[player.id]), written)) solve(room, player);
      else log(room, { type: 'miss', by: player.id, text: written });
      advance(room);
    },
    // En persona: la mesa elige a quién le toca (o lo deja en el aire con null)…
    choose(room, player, { target }) {
      check(room.phase === 'play' && isLive(room), 'La ronda ya ha terminado.');
      check(target === null || playing(room, target), 'Esa persona ya no está jugando esta ronda.');
      if (target === room.current) return;
      setTurn(room, { current: target });
      if (target) log(room, { type: 'turn', by: target });
    },
    // …y cualquiera de los demás, que sí ve el personaje, apunta si ha acertado.
    mark(room, player, { turn, result }) {
      check(room.phase === 'play' && isLive(room), 'La ronda ya ha terminado.');
      check(['solved', 'miss'].includes(result));
      // Dos personas pueden apuntarlo casi a la vez: la segunda pulsación no cuenta.
      if (turn !== room.turnId || !room.current) return;
      check(player.id !== room.current, 'El resultado lo apunta otra persona.');
      if (result === 'solved') solve(room, room.players.find(p => p.id === room.current));
      else log(room, { type: 'miss', by: room.current, text: '' });
      advance(room);
    },
    hint(room, player, _data, now = Date.now()) {
      check(room.phase === 'play' && playing(room, player.id), 'Ya no puedes pedir pistas.');
      check((room.hints[player.id] || 0) < maxHints, 'Ya has usado todas tus pistas.');
      check(!room.hintVote, 'La mesa ya está votando otra pista.');
      check(room.refused[player.id] !== room.turnId, 'La mesa ha dicho que no. Podrás pedirla otra vez en el próximo turno.');
      room.hintVote = { id: ++room.voteId, by: player.id, votes: {} };
      room.deadline = now + hintVoteMs;
      log(room, { type: 'hintAsk', by: player.id });
    },
    voteHint(room, player, { v, yes }) {
      check(room.phase === 'play' && room.hintVote?.id === v, 'Esa votación ya ha terminado.');
      check(player.id !== room.hintVote.by, 'No puedes votar tu propia pista.');
      check(typeof yes === 'boolean');
      room.hintVote.votes[player.id] = yes;
      resolveVote(room);
    },
    pass(room, player) {
      checkActor(room, player);
      log(room, { type: 'pass', by: player.id });
      advance(room);
    },
    giveUp(room, player) {
      check(room.phase === 'play' && playing(room, player.id), 'Ya no estás jugando esta ronda.');
      const wasActor = actorOf(room) === player.id;
      room.done[player.id] = { points: 0, gaveUp: true };
      if (room.hintVote?.by === player.id) closeVote(room);
      log(room, { type: 'giveup', by: player.id, text: byId.get(room.cards[player.id]).name[languageOf(room)] });
      if (wasActor) advance(room);
      else if (!room.order.some(id => playing(room, id))) finishDeal(room);
    },
    skip(room, player) {
      check(room.phase === 'play' && room.host === player.id, 'Solo quien ha creado la sala puede saltar un turno.');
      check(!isLive(room) && !room.players.find(p => p.id === actorOf(room))?.online, 'Solo se salta el turno de quien se ha desconectado.');
      log(room, { type: 'skip', by: actorOf(room) });
      advance(room);
    },
    next(room, player) {
      check(room.phase === 'result' && room.host === player.id, 'Solo quien ha creado la sala abre la siguiente ronda.');
      deal(room);
    }
  }
};
