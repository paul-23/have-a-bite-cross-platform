// Duermevela: quien sueña elige una carta y da una pista; los demás ponen otra que encaje, se mezclan
// y toca adivinar cuál era. La pista perfecta divide a la mesa: ni la aciertan todos ni nadie.
import { check, phrase, shuffled } from './rules.js';
import { cardIds } from '../../src/duermevela/cards.js';
import { clueLimit, dreamModes, handSize, lapOptions, offersFor, points } from '../../src/duermevela/rules.js';

// Quien pierde la conexión tiene un margen para volver, medido en pulsos: así no cuenta el tiempo con la sala vacía.
const minPlayers = 3, pulseMs = 2000, restMs = 60_000, dreamerPulses = 22, awayPulses = 10;
const settingsOf = room => ({ mode: dreamModes.includes(room.settings?.mode) ? room.settings.mode : 'online', laps: lapOptions.includes(room.settings?.laps) ? room.settings.laps : 1 });
const playing = room => ['dream', 'offer', 'vote'].includes(room.phase);
const guessers = room => room.players.filter(player => player.id !== room.dreamer);
const own = (store, id) => Object.hasOwn(store, id);

function draw(room, id) {
  const hand = room.hands[id];
  while (hand.length < handSize) {
    if (!room.deck.length) {
      if (!room.discard.length) return;
      room.deck = shuffled(room.discard);
      room.discard = [];
    }
    hand.push(room.deck.pop());
  }
}
// Las cartas de la mesa van al descarte y cada mano se completa.
function collect(room) {
  room.discard.push(...(room.table ?? []).map(item => item.card));
  if (room.dream && !room.table) room.discard.push(room.dream);
  if (!room.table) for (const cards of Object.values(room.offers)) room.discard.push(...cards);
}

function begin(room, now) {
  const [dreamer] = room.queue;
  if (!dreamer) return finish(room);
  room.queue.shift();
  for (const { id } of room.players) draw(room, id);
  Object.assign(room, { phase: 'dream', round: room.round + 1, dreamer, clue: '', dream: null, offers: {}, votes: {}, table: null, gains: {}, ready: [],
    away: 0, deadline: now + pulseMs });
}
function finish(room) {
  Object.assign(room, { phase: 'finished', deadline: null });
}

function openVote(room, now) {
  room.table = shuffled([{ card: room.dream, owner: room.dreamer },
    ...Object.entries(room.offers).flatMap(([owner, cards]) => cards.map(card => ({ card, owner })))]);
  Object.assign(room, { phase: 'vote', away: 0, deadline: now + pulseMs });
}

// Reparto de puntos. Los votos con luna llena arriesgan más.
export function score({ players, dreamer, votes, table }) {
  const gains = Object.fromEntries(players.map(({ id }) => [id, 0]));
  const add = (id, amount) => { if (own(gains, id)) gains[id] += amount; };
  const real = table.find(item => item.owner === dreamer).card;
  const cast = Object.entries(votes), hits = cast.filter(([, vote]) => vote.card === real).length;
  const faded = hits === 0 || hits === cast.length;
  // Pista redonda: la mesa se parte por la mitad. Con tres votos o menos saldría siempre.
  const neat = !faded && cast.length > 3 && Math.abs(hits - cast.length / 2) < 1;
  if (faded) {
    for (const { id } of players) if (id !== dreamer) add(id, points.faded);
  } else {
    add(dreamer, points.dreamer + (neat ? points.round : 0));
    for (const [id, vote] of cast) {
      if (vote.card === real) add(id, points.guess + (vote.moon ? points.moon : 0));
      else if (vote.moon) add(id, -points.moonMiss);
    }
  }
  const tricks = {};
  for (const [, vote] of cast) {
    const { owner } = table.find(item => item.card === vote.card);
    if (owner !== dreamer) tricks[owner] = (tricks[owner] ?? 0) + 1;
  }
  for (const [id, count] of Object.entries(tricks)) add(id, Math.min(count, points.trickCap));
  return { gains, hits, voters: cast.length, faded, neat };
}

function reveal(room, now) {
  const { gains, hits, voters, faded, neat } = score(room);
  for (const player of room.players) {
    const before = player.score;
    player.score = Math.max(0, before + gains[player.id]);
    gains[player.id] = player.score - before;
    // Si el sueño se desvanece nadie arriesgó de verdad: la luna vuelve a su dueño.
    if (room.votes[player.id]?.moon && !faded) player.moon = false;
  }
  const name = id => room.players.find(player => player.id === id)?.name ?? '';
  Object.assign(room, { phase: 'result', gains, hits, voters, faded, neat, ready: [], deadline: now + restMs });
  room.album.push({ card: room.dream, clue: room.clue, by: name(room.dreamer), hits, voters });
  for (const { card, owner } of room.table) {
    const count = Object.values(room.votes).filter(vote => vote.card === card).length;
    if (owner !== room.dreamer && count > (room.trick?.count ?? 1)) room.trick = { card, clue: room.clue, by: name(owner), count };
  }
}

const offered = (room, player) => own(room.offers, player.id);
const missing = room => guessers(room).filter(player => !own(room.phase === 'offer' ? room.offers : room.votes, player.id));
// Solo falta gente sin conexión.
function stalled(room) {
  const pending = room.phase === 'dream' ? room.players.filter(player => player.id === room.dreamer) : missing(room);
  return pending.length > 0 && pending.every(player => !player.online);
}
// Pasa a la fase siguiente cuando ya no hay que esperar a nadie. Devuelve si ha avanzado.
function settle(room, now, force = false) {
  const waiting = () => missing(room).length > 0 && !(stalled(room) && room.away >= awayPulses);
  if (room.phase === 'offer' && Object.keys(room.offers).length >= 2 && (force || !waiting())) openVote(room, now);
  else if (room.phase === 'vote' && Object.keys(room.votes).length && (force || !waiting())) reveal(room, now);
  else return false;
  return true;
}
function next(room, now) {
  collect(room);
  begin(room, now);
}

export const duermevela = {
  minPlayers, maxPlayers: 8,
  acceptsConcurrent: (_room, event) => !['start', 'reset', 'configure'].includes(event),
  start(room, _data, now) {
    room.settings = settingsOf(room);
    const order = shuffled(room.players.map(player => player.id));
    Object.assign(room, { deck: shuffled(cardIds), discard: [], hands: Object.fromEntries(order.map(id => [id, []])), round: 0,
      queue: Array.from({ length: room.settings.laps }, () => order).flat(), album: [], trick: null, table: null, dream: null, offers: {} });
    for (const player of room.players) Object.assign(player, { score: 0, moon: true });
    begin(room, now);
  },
  tick(room, now) {
    if (!room.deadline || now < room.deadline) return false;
    if (room.phase === 'result') next(room, now);
    else if (!playing(room)) return false;
    else {
      room.deadline = now + pulseMs;
      room.away = stalled(room) ? room.away + 1 : 0;
      // Si quien sueña no vuelve, pierde el turno y la partida sigue.
      if (room.phase === 'dream' && room.away >= dreamerPulses) next(room, now);
      else if (!settle(room, now)) return false;
    }
    room.rev++;
    return true;
  },
  leave(room, player) {
    if (room.phase === 'finished') return true;
    if (room.players.length < minPlayers) return false;
    const now = Date.now();
    room.queue = room.queue.filter(id => id !== player.id);
    room.discard.push(...room.hands[player.id]);
    delete room.hands[player.id];
    if (room.phase === 'result') {
      room.ready = room.ready.filter(id => id !== player.id);
      return true;
    }
    if (room.dreamer === player.id) {
      next(room, now);
      return true;
    }
    if (room.phase === 'offer' && room.offers[player.id]) {
      room.discard.push(...room.offers[player.id]);
      delete room.offers[player.id];
    }
    delete room.votes[player.id];
    settle(room, now);
    return true;
  },
  playerView: player => ({ score: player.score ?? 0, moon: !!player.moon }),
  lobbyView: room => ({ settings: settingsOf(room) }),
  view(room, player) {
    const { phase, round, dreamer, clue, votes, table, deadline } = room, me = player.id, now = Date.now();
    const state = { settings: settingsOf(room), round, rounds: round + room.queue.length, dreamer, clue };
    if (phase === 'finished') return { ...state, album: room.album, trick: room.trick };
    const mine = dreamer === me ? [room.dream].filter(Boolean) : room.offers[me] ?? [];
    const shown = { ...state, hand: room.hands[me], mine, offers: offersFor(room.players.length) };
    if (phase === 'dream') return shown;
    if (phase === 'offer') return { ...shown, done: Object.keys(room.offers) };
    if (phase === 'vote') return { ...shown, done: Object.keys(votes), table: table.map(item => item.card), vote: votes[me] ?? null };
    return {
      ...shown, dream: room.dream, gains: room.gains, faded: room.faded, neat: room.neat, hits: room.hits, voters: room.voters, ready: room.ready, left: Math.max(0, deadline - now), wait: restMs,
      table: table.map(({ card, owner }) => ({ card, owner, votes: Object.entries(votes).filter(([, vote]) => vote.card === card).map(([id, vote]) => ({ id, moon: vote.moon })) }))
    };
  },
  winners(room) {
    if (room.phase !== 'finished' || !room.album?.length) return [];
    const best = Math.max(...room.players.map(player => player.score ?? 0));
    return best > 0 ? room.players.filter(player => player.score === best).map(player => player.id) : [];
  },
  competitive: () => true,
  actions: {
    configure(room, player, { mode, laps }) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige cómo se juega.');
      check(dreamModes.includes(mode), 'Elige si jugáis en línea o en persona.');
      check(lapOptions.includes(laps), 'Elige cuántas vueltas queréis jugar.');
      room.settings = { mode, laps };
    },
    dream(room, player, { card, text = '' }, now) {
      check(room.phase === 'dream');
      check(room.dreamer === player.id, 'Ahora sueña otra persona.');
      const hand = room.hands[player.id];
      check(hand.includes(card), 'Elige una carta de tu mano.');
      // En persona la pista se dice en voz alta; escribirla es opcional y sirve para el álbum.
      room.clue = room.settings.mode === 'live' && text === '' ? '' : phrase(text, clueLimit);
      room.dream = card;
      hand.splice(hand.indexOf(card), 1);
      Object.assign(room, { phase: 'offer', away: 0, deadline: now + pulseMs });
    },
    offer(room, player, { cards }, now) {
      check(room.phase === 'offer', 'Las cartas ya están sobre la mesa.');
      check(room.dreamer !== player.id && !offered(room, player));
      const hand = room.hands[player.id];
      check(Array.isArray(cards) && cards.length === offersFor(room.players.length) && new Set(cards).size === cards.length
        && cards.every(card => hand.includes(card)), 'Elige cartas de tu mano.');
      room.offers[player.id] = cards;
      room.hands[player.id] = hand.filter(card => !cards.includes(card));
      settle(room, now);
    },
    takeBack(room, player) {
      check(room.phase === 'offer' && offered(room, player), 'Las cartas ya están sobre la mesa.');
      room.hands[player.id].push(...room.offers[player.id]);
      delete room.offers[player.id];
    },
    vote(room, player, { card, moon }, now) {
      check(room.phase === 'vote', 'La votación ya ha terminado.');
      check(room.dreamer !== player.id);
      const choice = room.table.find(item => item.card === card);
      check(choice, 'Elige una carta de la mesa.');
      check(choice.owner !== player.id, 'No puedes votar tu propia carta.');
      check(!moon || player.moon, 'Ya has usado tu luna llena.');
      room.votes[player.id] = { card, moon: moon === true };
      settle(room, now);
    },
    hurry(room, player, _data, now) {
      check(room.host === player.id && settle(room, now, true), 'Aún faltan jugadas para poder seguir.');
    },
    ready(room, player, _data, now) {
      check(room.phase === 'result');
      if (!room.ready.includes(player.id)) room.ready.push(player.id);
      if (room.players.every(item => !item.online || room.ready.includes(item.id))) next(room, now);
    },
    go(room, player, _data, now) {
      check(room.phase === 'result' && room.host === player.id);
      next(room, now);
    }
  }
};
