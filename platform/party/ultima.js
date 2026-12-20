import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

// Margen para cantar la última carta antes de que los demás puedan pillarte.
export const graceMs = 1000;
const handSize = 7, penalty = 2;
const suits = [0, 1, 2, 3];
const forced = { draw2: 2, wild4: 4 };
// La partida libre añade las reglas de casa más habituales; cada una se puede apagar.
const options = ['multi', 'stack2', 'stack4'];
const defaults = { mode: 'classic', multi: true, stack2: true, stack4: true };
const rulesOf = room => ({ ...defaults, ...room.settings });
const house = (room, option) => rulesOf(room).mode === 'free' && rulesOf(room)[option];
const stacking = room => house(room, 'stack2') || house(room, 'stack4');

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

// Con un +2 o +4 acumulado solo se puede sumar otro. El +2 entra sobre el +4
// si es del color que se pidió con él; el +4 entra sobre cualquiera de los dos.
function stacks(room, card) {
  if (card.rank === 'wild4') return house(room, 'stack4');
  if (card.rank !== 'draw2' || !house(room, 'stack2')) return false;
  return room.top.rank === 'draw2' || card.suit === room.color;
}

const playable = (room, card) => room.stack
  ? room.drawn === null && stacks(room, card)
  : (room.drawn === null || room.drawn === card.id)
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

// Varias cartas del mismo número van juntas (hay ocho de cada uno): la primera encaja con la mesa y la última queda arriba.
function chosen(room, player, { card, cards = [card] }) {
  check(Array.isArray(cards) && cards.length >= 1 && cards.length <= 8 && new Set(cards).size === cards.length,
    'Esa carta no encaja con la mesa.');
  const picked = cards.map(id => player.hand.find(item => item.id === id));
  check(picked.every(Boolean) && playable(room, picked[0]), 'Esa carta no encaja con la mesa.');
  if (picked.length > 1) {
    check(house(room, 'multi'), 'Echa las cartas de una en una.');
    check(room.drawn === null && picked.every(item => typeof item.rank === 'number' && item.rank === picked[0].rank),
      'Solo puedes juntar cartas del mismo número.');
  }
  return picked;
}

function play(room, player, data, now) {
  checkTurn(room, player);
  const picked = chosen(room, player, data), card = picked.at(-1), { color } = data;
  check(card.suit !== null || suits.includes(color), 'Elige un color.');
  check(player.hand.length > 1 || player.alert === 'called', 'Canta «¡Última!» antes de echarla.');

  for (const item of picked) {
    player.hand.splice(player.hand.indexOf(item), 1);
    room.used.push(room.top);
    room.top = item;
  }
  room.color = card.suit ?? color;
  const last = { type: 'play', by: player.id };
  if (picked.length > 1) last.cards = picked.map(item => item.id);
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
  // Al acumular, quien sigue aún puede sumar otra: no roba ni pierde el turno todavía.
  if (card.rank in forced && stacking(room)) {
    room.stack = (room.stack || 0) + forced[card.rank];
    last.target = room.players[ahead(room, 1)].id;
    last.stack = room.stack;
    record(room, last);
    advance(room, 1);
    schedule(room);
    return;
  }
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
      drawn: null, winner: null, deadline: null, beat: 0, turnRev: room.rev + 1, last: { type: 'deal' }, stack: 0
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
  lobbyView: room => ({ settings: rulesOf(room) }),
  view(room, player) {
    const active = room.phase === 'play' && room.players[room.turn] === player;
    const stock = room.deck.length + room.used.length;
    const options = active ? player.hand.filter(card => playable(room, card)).map(card => card.id) : [];
    return {
      actor: room.players[room.turn]?.id, top: room.top, color: room.color, direction: room.direction,
      hand: player.hand, stock: room.deck.length, last: room.last, beat: room.beat, winner: room.winner,
      drawn: active ? room.drawn : null, options, settings: rulesOf(room), stack: room.stack || 0,
      canDraw: active && room.drawn === null && (stock > 0 || room.stack > 0),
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
    configure(room, player, data) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige las reglas.');
      const next = { mode: data.mode === 'free' ? 'free' : 'classic' };
      for (const option of options) next[option] = typeof data[option] === 'boolean' ? data[option] : rulesOf(room)[option];
      room.settings = next;
    },
    play,
    draw(room, player) {
      checkTurn(room, player);
      check(room.drawn === null, 'No puedes robar ahora.');
      // Quien no suma se lleva todo lo acumulado y pierde el turno.
      if (room.stack) {
        const count = deal(room, player, room.stack);
        room.stack = 0;
        record(room, { type: 'draw', by: player.id, count });
        advance(room, 1);
        schedule(room);
        return;
      }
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
