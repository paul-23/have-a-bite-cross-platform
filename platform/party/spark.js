import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

// Tripulación Chispa: quien roba una sobrecarga sin escudo queda fuera. Gana quien siga a bordo.
// Margen para que cualquiera responda con un Negativo antes de que una carta haga efecto.
export const answerMs = 2600;
export const favorMs = 15000;
export const hideMs = 20000;
export const crew = ['robot', 'alien', 'cat', 'octopus', 'duck'];
const actions = ['turbo', 'skip', 'favor', 'shuffle', 'radar'];
const aimed = new Set(['favor', 'pair']);
const handSize = 5;

// Con poca gente el mazo encoge para que la partida no se alargue.
export function newDeck(players) {
  const few = players <= 3, kinds = [];
  const add = (kind, count) => { for (let i = 0; i < count; i++) kinds.push(kind); };
  for (const kind of actions) add(kind, few ? 3 : 4);
  add('radar', 1);
  add('nope', few ? 4 : 5);
  for (const kind of crew) add(kind, few ? 3 : 4);
  return shuffled(kinds).map((kind, id) => ({ id, kind }));
}

const alive = room => room.players.filter(player => !player.out);
const find = (room, id) => room.players.find(player => player.id === id);
const surges = room => room.deck.filter(card => card.kind === 'surge').length;

function record(room, last) {
  room.last = last;
  room.beat++;
}

function schedule(room) {
  const times = [room.pending?.until, room.favor?.until, room.hiding?.until].filter(Boolean);
  room.deadline = times.length ? Math.min(...times) : null;
}

// El mazo cambia de orden: lo visto con el radar deja de valer.
function forget(room) {
  room.radar = null;
  room.hidden = null;
}

function checkTurn(room, player) {
  check(room.phase === 'play' && room.players[room.turn] === player, 'Espera a tu turno.');
  check(!room.pending && !room.favor && !room.hiding, 'Espera a que se resuelva la carta.');
}

function take(player, ids) {
  check(Array.isArray(ids) && ids.length && new Set(ids).size === ids.length, 'Elige una carta.');
  const cards = ids.map(id => player.hand.find(card => card.id === id));
  check(cards.every(Boolean), 'Esa carta ya no está en tu mano.');
  player.hand = player.hand.filter(card => !ids.includes(card.id));
  return cards;
}

function advance(room, turns = 1) {
  const { length } = room.players;
  do room.turn = (room.turn + 1) % length;
  while (room.players[room.turn].out);
  room.turns = turns;
  room.turnRev = room.rev + 1;
}

function endTurn(room) {
  if (--room.turns > 0) room.turnRev = room.rev + 1;
  else advance(room);
}

function finish(room) {
  const left = alive(room);
  if (left.length > 1) return false;
  Object.assign(room, { phase: 'finished', winner: left[0]?.id ?? null, pending: null, favor: null, hiding: null, deadline: null });
  return true;
}

function steal(from, to) {
  if (!from.hand.length) return null;
  const [card] = from.hand.splice(randomInt(from.hand.length), 1);
  to.hand.push(card);
  return card;
}

// Lo que pasa cuando nadie dice Negativo (o los Negativos se anulan entre sí).
function resolve(room, now) {
  const { kind, by, target, nopes } = room.pending;
  room.pending = null;
  const player = find(room, by), victim = find(room, target);
  if (nopes % 2) return record(room, { type: 'cancelled', by, kind });
  switch (kind) {
    case 'skip':
      record(room, { type: 'skip', by });
      endTurn(room);
      break;
    case 'turbo':
      record(room, { type: 'turbo', by, target: room.players[next(room)].id });
      advance(room, 2);
      break;
    case 'shuffle':
      room.deck = shuffled(room.deck);
      forget(room);
      record(room, { type: 'shuffle', by });
      break;
    case 'radar':
      room.radar = { by, cards: room.deck.slice(-3).reverse().map(card => card.id) };
      record(room, { type: 'radar', by });
      break;
    case 'favor':
      if (victim?.hand.length) room.favor = { from: target, to: by, until: now + favorMs };
      record(room, { type: 'favor', by, target, waiting: !!room.favor });
      break;
    case 'pair': {
      const card = victim && player ? steal(victim, player) : null;
      record(room, { type: 'steal', by, target, secret: card?.kind ?? null });
      break;
    }
  }
}

function next(room) {
  let index = room.turn;
  do index = (index + 1) % room.players.length;
  while (room.players[index].out);
  return index;
}

function give(room, card) {
  const from = find(room, room.favor.from), to = find(room, room.favor.to);
  from.hand = from.hand.filter(item => item !== card);
  to.hand.push(card);
  room.favor = null;
  record(room, { type: 'given', by: from.id, target: to.id, secret: card.kind });
}

function hide(room, player, depth) {
  room.deck.splice(room.deck.length - depth, 0, room.hiding.card);
  room.hidden = { by: player.id, id: room.hiding.card.id };
  room.radar = null;
  room.hiding = null;
  record(room, { type: 'hidden', by: player.id });
  endTurn(room);
}

export const spark = {
  minPlayers: 2, maxPlayers: 6,
  start(room) {
    const deck = newDeck(room.players.length);
    let id = deck.length;
    for (const player of room.players) {
      player.out = false;
      player.hand = [...deck.splice(-handSize), { id: id++, kind: 'shield' }];
    }
    const extra = Math.max(1, Math.min(2, 6 - room.players.length));
    for (let i = 0; i < extra; i++) deck.push({ id: id++, kind: 'shield' });
    for (let i = 1; i < room.players.length; i++) deck.push({ id: id++, kind: 'surge' });
    Object.assign(room, {
      phase: 'play', deck: shuffled(deck), used: [], turn: randomInt(room.players.length), turns: 1, winner: null,
      pending: null, favor: null, hiding: null, radar: null, hidden: null, deadline: null, beat: 0,
      turnRev: room.rev + 1, last: { type: 'deal' }
    });
  },
  // La versión anterior del juego usaba otras reglas: esas mesas vuelven a la sala.
  restore(room) {
    if (room.phase === 'lobby' || Array.isArray(room.used)) return;
    for (const key of ['charge', 'revealed', 'shield', 'captured', 'maneuverUsed', 'toolUsed', 'peek', 'scan', 'deck', 'last', 'winner']) delete room[key];
    for (const player of room.players) for (const key of ['hull', 'tools', 'score', 'hand']) delete player[key];
    room.phase = 'lobby';
  },
  playerView: player => ({ count: player.hand?.length ?? 0, out: !!player.out }),
  view(room, player) {
    const now = Date.now(), left = until => Math.max(0, until - now);
    const mine = room.phase === 'play' && room.players[room.turn] === player;
    const free = mine && !room.pending && !room.favor && !room.hiding;
    const { pending, favor, hiding, radar, hidden, last } = room;
    const sees = last && [last.by, last.target].includes(player.id);
    const top = radar?.by === player.id
      ? radar.cards.map(id => room.deck.findLast(card => card.id === id)?.kind).filter(Boolean) : null;
    const spot = hidden?.by === player.id ? room.deck.findLastIndex(card => card.id === hidden.id) : -1;
    return {
      actor: room.players[room.turn]?.id, turns: room.turns, winner: room.winner, beat: room.beat,
      hand: player.hand ?? [], deck: room.deck.length, surges: surges(room), discard: room.used.at(-1)?.kind ?? null,
      last: last && { ...last, secret: sees ? last.secret : undefined },
      pending: pending && { id: pending.id, kind: pending.kind, by: pending.by, target: pending.target, nopes: pending.nopes, latest: pending.latest, left: left(pending.until) },
      favor: favor && { from: favor.from, to: favor.to, left: left(favor.until) },
      hiding: hiding && { by: hiding.by, left: left(hiding.until), size: room.deck.length },
      radar: top, hidden: spot >= 0 ? room.deck.length - 1 - spot : null, canPlay: free, canDraw: free
    };
  },
  acceptsConcurrent(room, event, rev) {
    if (['nope', 'give', 'hide'].includes(event)) return true;
    return ['play', 'draw'].includes(event) && Number.isInteger(rev) && rev >= room.turnRev && rev <= room.rev;
  },
  tick(room, now) {
    if (room.phase !== 'play' || !room.deadline || now < room.deadline) return false;
    if (room.pending?.until <= now) resolve(room, now);
    if (room.favor?.until <= now) {
      const { hand } = find(room, room.favor.from);
      give(room, hand[randomInt(hand.length)]);
    }
    if (room.hiding?.until <= now) hide(room, find(room, room.hiding.by), randomInt(room.deck.length + 1));
    schedule(room);
    room.rev++;
    return true;
  },
  // Quien se va deja sus cartas en el descarte y lo que tenía a medias se anula.
  leave(room, player, index) {
    if (room.phase !== 'play') return false;
    room.used.push(...player.hand ?? []);
    if (room.hiding?.by === player.id) room.deck.splice(randomInt(room.deck.length + 1), 0, room.hiding.card);
    if ([room.pending?.by, room.pending?.target].includes(player.id)) room.pending = null;
    if ([room.favor?.from, room.favor?.to].includes(player.id)) room.favor = null;
    if (room.hiding?.by === player.id) room.hiding = null;
    if (room.radar?.by === player.id) room.radar = null;
    if (room.hidden?.by === player.id) room.hidden = null;
    record(room, { type: 'leave' });
    if (!finish(room)) {
      if (index === room.turn) {
        room.turn = (index + room.players.length - 1) % room.players.length;
        advance(room);
      } else if (index < room.turn) room.turn--;
      room.turnRev = room.rev + 1;
      schedule(room);
    }
    return true;
  },
  actions: {
    play(room, player, { cards, target }, now) {
      checkTurn(room, player);
      check(Array.isArray(cards) && (cards.length === 1 || cards.length === 2), 'Elige una carta.');
      const chosen = cards.map(id => player.hand.find(card => card.id === id));
      check(chosen.every(Boolean), 'Esa carta ya no está en tu mano.');
      const kind = chosen.length === 2 ? 'pair' : chosen[0].kind;
      if (kind === 'pair') check(chosen[0].kind === chosen[1].kind && crew.includes(chosen[0].kind), 'Junta dos tripulantes iguales.');
      else check(actions.includes(kind), crew.includes(kind) ? 'Los tripulantes se juegan por parejas.'
        : kind === 'nope' ? 'El Negativo se usa para frenar la carta de otra persona.' : 'Esa carta se usa sola cuando hace falta.');
      const victim = aimed.has(kind) ? find(room, target) : null;
      if (aimed.has(kind)) check(victim && victim !== player && !victim.out && victim.hand.length, 'Elige a alguien que tenga cartas.');
      room.used.push(...take(player, cards));
      room.pending = { id: room.beat + 1, kind, by: player.id, target: victim?.id ?? null, nopes: 0, latest: player.id, until: now + answerMs };
      record(room, { type: 'play', by: player.id, target: victim?.id, kind, card: chosen[0].kind });
      schedule(room);
    },
    nope(room, player, { pending }, now) {
      check(room.phase === 'play' && !player.out && room.pending?.id === pending, 'Ya no se puede frenar.');
      check(room.pending.latest !== player.id, 'No puedes frenar tu propia carta.');
      const card = player.hand.find(item => item.kind === 'nope');
      check(card, 'No tienes ningún Negativo.');
      room.used.push(...take(player, [card.id]));
      Object.assign(room.pending, { nopes: room.pending.nopes + 1, latest: player.id, until: now + answerMs });
      record(room, { type: 'nope', by: player.id, count: room.pending.nopes });
      schedule(room);
    },
    give(room, player, { card: id }) {
      check(room.phase === 'play' && room.favor?.from === player.id, 'Nadie te ha pedido una carta.');
      const card = player.hand.find(item => item.id === id);
      check(card, 'Esa carta ya no está en tu mano.');
      give(room, card);
      schedule(room);
    },
    draw(room, player, _data, now) {
      checkTurn(room, player);
      const card = room.deck.pop();
      if (room.radar) room.radar.cards = room.radar.cards.filter(id => id !== card.id);
      if (room.hidden?.id === card.id) room.hidden = null;
      if (card.kind !== 'surge') {
        player.hand.push(card);
        record(room, { type: 'draw', by: player.id, secret: card.kind });
        return endTurn(room);
      }
      const shield = player.hand.find(item => item.kind === 'shield');
      if (shield) {
        room.used.push(...take(player, [shield.id]));
        room.hiding = { by: player.id, card, until: now + hideMs };
        record(room, { type: 'shielded', by: player.id });
        return schedule(room);
      }
      player.out = true;
      room.used.push(...player.hand, card);
      player.hand = [];
      if (room.radar?.by === player.id) room.radar = null;
      if (room.hidden?.by === player.id) room.hidden = null;
      record(room, { type: 'out', by: player.id });
      if (!finish(room)) advance(room);
    },
    hide(room, player, { depth }) {
      check(room.phase === 'play' && room.hiding?.by === player.id, 'No tienes ninguna sobrecarga que esconder.');
      const spot = depth === 'random' ? randomInt(room.deck.length + 1) : depth;
      check(Number.isInteger(spot) && spot >= 0 && spot <= room.deck.length, 'Elige dónde esconderla.');
      hide(room, player, spot);
      schedule(room);
    }
  },
  winners: room => room.winner ? [room.winner] : []
};
