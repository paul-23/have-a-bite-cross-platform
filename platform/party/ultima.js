import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

// Margen para cantar la última carta antes de que los demás puedan pillarte.
export const graceMs = 1000;
const handSize = 7, penalty = 2;
const suits = [0, 1, 2, 3];
const forced = { draw2: 2, wild4: 4 };

// Cada carta conserva su identidad al volver a barajar.
function newDeck() {
  const cards = [];
  for (const suit of suits) {
    cards.push({ suit, rank: 0 });
    for (const rank of [1, 2, 3, 4, 5, 6, 7, 8, 9, 'skip', 'reverse', 'draw2']) {
      cards.push({ suit, rank }, { suit, rank });
    }
  }
  for (let i = 0; i < 4; i++) cards.push({ suit: null, rank: 'wild' }, { suit: null, rank: 'wild4' });
  return shuffled(cards).map((card, id) => ({ ...card, id }));
}

function deal(room, player, count) {
  let dealt = 0;
  for (; dealt < count; dealt++) {
    if (!room.deck.length) {
      room.deck = shuffled(room.used);
      room.used = [];
    }
    if (!room.deck.length) break;
    player.hand.push(room.deck.pop());
  }
  // Con más de una carta ya no hay nada que cantar.
  if (player.hand.length > 1) player.alert = null;
  return dealt;
}

const playable = (room, card) => (room.drawn === null || room.drawn === card.id)
  && (card.suit === null || card.suit === room.color || card.rank === room.top.rank);

const ahead = (room, steps) => {
  const { length } = room.players;
  return (((room.turn + steps * room.direction) % length) + length) % length;
};

function checkTurn(room, player) {
  check(room.phase === 'play' && room.players[room.turn] === player, 'No es tu turno.');
}

function record(room, last) {
  room.last = last;
  room.beat++;
}

// Cantar o pillar no cambia la jugada pendiente: quien tiene el turno
// puede seguir con lo que estaba haciendo.
function advance(room, steps) {
  room.turn = ahead(room, steps);
  room.drawn = null;
  room.turnRev = room.rev + 1;
}

function schedule(room) {
  const pending = room.players.filter(player => player.alert === 'grace').map(player => player.graceUntil);
  room.deadline = pending.length ? Math.min(...pending) : null;
}

function play(room, player, { card: id, color }, now) {
  checkTurn(room, player);
  const card = player.hand.find(item => item.id === id);
  check(card && playable(room, card), 'Esa carta no encaja con la mesa.');
  check(card.suit !== null || suits.includes(color), 'Elige un color.');
  check(player.hand.length > 1 || player.alert === 'called', 'Canta «¡Última!» antes de echarla.');

  player.hand.splice(player.hand.indexOf(card), 1);
  room.used.push(room.top);
  room.top = card;
  room.color = card.suit ?? color;
  const last = { type: 'play', by: player.id };
  if (!player.hand.length) {
    player.alert = null;
    record(room, last);
    Object.assign(room, { phase: 'finished', winner: player.id, drawn: null, deadline: null });
    return;
  }
  if (player.hand.length === 1) {
    player.alert = 'grace';
    player.graceUntil = now + graceMs;
  }
  if (card.rank === 'reverse') room.direction *= -1;
  // Entre dos, la reversa devuelve el turno igual que el prohibido.
  const skips = card.rank === 'skip' || card.rank in forced || card.rank === 'reverse' && room.players.length === 2;
  if (skips) {
    const target = room.players[ahead(room, 1)];
    last.target = target.id;
    if (card.rank in forced) last.count = deal(room, target, forced[card.rank]);
  }
  record(room, last);
  advance(room, skips ? 2 : 1);
  schedule(room);
}

export const ultima = {
  minPlayers: 2, maxPlayers: 8,
  start(room) {
    Object.assign(room, {
      phase: 'play', deck: newDeck(), used: [], direction: 1, turn: randomInt(room.players.length),
      drawn: null, winner: null, deadline: null, beat: 0, turnRev: room.rev + 1, last: { type: 'deal' }
    });
    const first = room.deck.findLastIndex(card => typeof card.rank === 'number');
    [room.top] = room.deck.splice(first, 1);
    room.color = room.top.suit;
    for (const player of room.players) {
      player.hand = [];
      deal(room, player, handSize);
    }
  },
  // Doble Pulso ocupaba esta plaza con otras reglas: su mesa vuelve a la sala de espera.
  restore(room) {
    if (room.phase === 'lobby' || room.top) return;
    for (const key of ['tops', 'colors', 'bonus', 'match', 'last', 'winner']) delete room[key];
    room.phase = 'lobby';
  },
  playerView: player => ({ count: player.hand.length, alert: player.alert || null }),
  view(room, player) {
    const active = room.phase === 'play' && room.players[room.turn] === player;
    const stock = room.deck.length + room.used.length;
    const options = active ? player.hand.filter(card => playable(room, card)).map(card => card.id) : [];
    return {
      actor: room.players[room.turn]?.id, top: room.top, color: room.color, direction: room.direction,
      hand: player.hand, stock: room.deck.length, last: room.last, beat: room.beat, winner: room.winner,
      drawn: active ? room.drawn : null, options,
      canDraw: active && stock > 0 && room.drawn === null,
      canPass: active && (room.drawn !== null || stock === 0 && !options.length)
    };
  },
  acceptsConcurrent(room, event, rev) {
    if (event === 'call' || event === 'catch') return true;
    return ['play', 'draw', 'pass'].includes(event) && Number.isInteger(rev) && rev >= room.turnRev && rev <= room.rev;
  },
  tick(room, now) {
    if (room.phase !== 'play' || !room.deadline || now < room.deadline) return false;
    for (const player of room.players) {
      if (player.alert === 'grace' && player.graceUntil <= now) player.alert = 'open';
    }
    schedule(room);
    room.rev++;
    return true;
  },
  // Si alguien se va, sus cartas vuelven al descarte y la mesa sigue con los demás.
  leave(room, player, index) {
    if (room.phase !== 'play' || room.players.length < 2) return false;
    room.used.push(...player.hand);
    if (index === room.turn) {
      const { length } = room.players;
      room.turn = room.direction === 1 ? index % length : (index + length - 1) % length;
      room.drawn = null;
    } else if (index < room.turn) room.turn--;
    room.turnRev = room.rev + 1;
    record(room, { type: 'leave' });
    schedule(room);
    return true;
  },
  actions: {
    play,
    draw(room, player) {
      checkTurn(room, player);
      check(room.drawn === null, 'No puedes robar ahora.');
      check(deal(room, player, 1), 'No puedes robar ahora.');
      const card = player.hand.at(-1);
      record(room, { type: 'draw', by: player.id, count: 1 });
      if (playable(room, card)) {
        room.drawn = card.id;
        room.turnRev = room.rev + 1;
      } else advance(room, 1);
      schedule(room);
    },
    pass(room, player) {
      checkTurn(room, player);
      check(room.drawn !== null || !room.deck.length && !room.used.length && !player.hand.some(card => playable(room, card)),
        'Juega una carta o roba del mazo.');
      record(room, { type: 'pass', by: player.id });
      advance(room, 1);
    },
    call(room, player) {
      check(room.phase === 'play' && ['grace', 'open'].includes(player.alert), 'Ya no hace falta cantarla.');
      player.alert = 'called';
      record(room, { type: 'call', by: player.id });
      schedule(room);
    },
    catch(room, player, { player: id }) {
      const target = room.players.find(item => item.id === id);
      check(room.phase === 'play' && target && target !== player && target.alert === 'open', 'Se te han adelantado.');
      const count = deal(room, target, penalty);
      if (target.alert) target.alert = 'called'; // No quedaba ninguna carta que robar.
      record(room, { type: 'caught', by: player.id, target: target.id, count });
      schedule(room);
    }
  },
  winners: room => room.winner ? [room.winner] : []
};
