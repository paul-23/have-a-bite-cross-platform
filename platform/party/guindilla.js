import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

// Guindilla: una olla que se calienta de 0 a 21. Quien no puede echar nada sin
// que rebose se bebe uno de sus vasos de leche, y sin vasos se está fuera.
export const top = 21, handSize = 10;
export const bombMs = 7000, pauseMs = 9000;
const glassChoices = [3, 5];

// Cuántas cartas hay de cada una en una baraja. Desde cinco personas se juntan dos.
const mix = [
  [0, 6], [1, 6], [2, 7], [3, 8], [4, 8], [5, 8], [6, 6], [7, 5],
  ['more1', 2], ['more2', 2], ['pass', 3], ['skip', 3], ['reverse', 3],
  ['set0', 2], ['set10', 3], ['set21', 3], ['redeal', 1], ['bomb', 2]
];
export const deckSize = players => mix.reduce((sum, [, count]) => sum + count, 0) * (players > 4 ? 2 : 1);

// Cada mano estrena números: si se repitieran, la pantalla tomaría una carta nueva por la que ya tenía dibujada.
function newDeck(players, round) {
  const cards = [];
  for (let copy = 0; copy < (players > 4 ? 2 : 1); copy++) {
    for (const [rank, count] of mix) for (let i = 0; i < count; i++) cards.push(rank);
  }
  return shuffled(cards).map((rank, i) => ({ id: round * 1000 + i, rank }));
}

const settingsOf = room => ({ glasses: glassChoices.includes(room.settings?.glasses) ? room.settings.glasses : 5 });
const alive = room => room.players.filter(player => player.glasses > 0);
const isNumber = card => typeof card.rank === 'number';
const fits = (room, card) => !isNumber(card) || room.total + card.rank <= top;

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
  return dealt;
}

// El asiento que toca tras avanzar `steps` personas, sin contar a quien ya está fuera.
function seatAfter(room, from, steps) {
  const { length } = room.players;
  let seat = from;
  for (let guard = 0; steps > 0 && guard < length * 3; guard++) {
    seat = (seat + room.direction + length) % length;
    if (room.players[seat].glasses > 0) steps--;
  }
  return seat;
}

function record(room, last) {
  room.last = last;
  room.beat++;
}

function turnTo(room, seat) {
  room.turn = seat;
  room.turnRev = room.rev + 1;
}

function sip(room, players) {
  for (const player of players) {
    player.glasses--;
    if (player.glasses > 0) continue;
    room.used.push(...player.hand);
    player.hand = [];
  }
  return players.map(player => player.id);
}

// Con una sola persona en pie se acaba la partida.
function settle(room) {
  const left = alive(room);
  if (left.length > 1) return false;
  Object.assign(room, { phase: 'finished', winner: left[0].id, waiting: [], deadline: null });
  return true;
}

function beginHand(room, starter) {
  Object.assign(room, {
    phase: 'play', deck: newDeck(room.players.length, room.round + 1), used: [], pile: null,
    total: 0, direction: 1, waiting: [], deadline: null, closer: null, round: room.round + 1
  });
  for (const player of room.players) {
    player.hand = [];
    if (player.glasses > 0) deal(room, player, handSize);
  }
  turnTo(room, room.players[starter].glasses > 0 ? starter : seatAfter(room, starter, 1));
  record(room, { type: 'deal' });
}

// Alguien se ha quedado sin cartas: los demás se beben un vaso y se reparte otra vez.
function closeHand(room, player, last, now) {
  const burnt = sip(room, alive(room).filter(other => other !== player));
  record(room, { ...last, closes: true, burnt: [...last.burnt || [], ...burnt] });
  room.closer = player.id;
  room.waiting = [];
  room.starter = seatAfter(room, room.players.indexOf(player), 1);
  if (settle(room)) return;
  room.phase = 'pause';
  room.deadline = now + pauseMs;
}

function redeal(room, player) {
  const players = alive(room), first = room.players.indexOf(player);
  const pot = shuffled(players.flatMap(other => other.hand));
  for (const other of players) other.hand = [];
  const order = [];
  for (let seat = seatAfter(room, first, 1); order.length < players.length; seat = seatAfter(room, seat, 1)) order.push(room.players[seat]);
  pot.forEach((card, i) => order[i % order.length].hand.push(card));
  // Con menos cartas que personas, nadie se queda a cero por el reparto.
  for (const other of order) if (!other.hand.length) deal(room, other, 1);
}

// La olla vuelve a cero cuando ya no queda nadie por contestar a la bomba.
function endBomb(room) {
  room.waiting = [];
  room.deadline = null;
  if (settle(room)) return;
  room.phase = 'play';
  turnTo(room, seatAfter(room, room.players.findIndex(player => player.id === room.bomber), 1));
}

function throwBread(room, player, id, now) {
  const at = player.hand.findIndex(card => card.rank === 0 && (id === undefined || card.id === id));
  check(at >= 0, 'Solo el pan apaga la bomba.');
  const [card] = player.hand.splice(at, 1);
  if (room.pile) room.used.push(room.pile);
  room.pile = card;
  room.waiting = room.waiting.filter(other => other !== player.id);
  const last = { type: 'bread', by: player.id, card };
  if (!player.hand.length) return closeHand(room, player, last, now);
  record(room, last);
  if (!room.waiting.length) endBomb(room);
}

function play(room, player, { card: id }, now) {
  check(room.phase === 'play' && room.players[room.turn] === player, 'No es tu turno.');
  const card = player.hand.find(item => item.id === id);
  check(card && fits(room, card), 'Con esa carta la olla rebosa.');
  player.hand.splice(player.hand.indexOf(card), 1);
  if (room.pile) room.used.push(room.pile);
  room.pile = card;

  const { rank } = card, others = alive(room).filter(other => other !== player);
  const last = { type: 'play', by: player.id, card, from: room.total };
  if (isNumber(card)) room.total += rank;
  if (rank === 'set0' || rank === 'redeal' || rank === 'bomb') room.total = 0;
  if (rank === 'set10') room.total = 10;
  if (rank === 'set21') room.total = top;
  if (!player.hand.length) return closeHand(room, player, last, now);

  if (rank === 'more1' || rank === 'more2') {
    last.count = rank === 'more2' ? 2 : 1;
    for (const other of others) deal(room, other, last.count);
  }
  if (rank === 'redeal') redeal(room, player);
  if (rank === 'bomb') {
    const holders = others.filter(other => other.hand.some(item => item.rank === 0));
    room.bomber = player.id;
    last.burnt = sip(room, others.filter(other => !holders.includes(other)));
    room.waiting = holders.map(other => other.id);
    record(room, last);
    if (!holders.length) return endBomb(room);
    Object.assign(room, { phase: 'bomb', deadline: now + bombMs, turnRev: room.rev + 1 });
    return;
  }
  if (rank === 'reverse') room.direction *= -1;
  const next = seatAfter(room, room.turn, 1);
  if (rank === 'skip') last.target = room.players[next].id;
  record(room, last);
  turnTo(room, rank === 'skip' ? seatAfter(room, next, 1) : next);
}

export const guindilla = {
  minPlayers: 2, maxPlayers: 8,
  start(room) {
    const { glasses } = settingsOf(room);
    Object.assign(room, { round: 0, beat: 0, winner: null, starter: randomInt(room.players.length) });
    for (const player of room.players) player.glasses = glasses;
    beginHand(room, room.starter);
  },
  playerView: player => ({ count: player.hand.length, glasses: player.glasses }),
  lobbyView: room => ({ settings: settingsOf(room) }),
  view(room, player) {
    const mine = room.phase === 'play' && room.players[room.turn] === player;
    const called = room.phase === 'bomb' && room.waiting.includes(player.id);
    const options = mine ? player.hand.filter(card => fits(room, card))
      : called ? player.hand.filter(card => card.rank === 0) : [];
    return {
      round: room.round, total: room.total, direction: room.direction, pile: room.pile,
      actor: room.phase === 'play' ? room.players[room.turn]?.id : null,
      hand: player.hand, options: options.map(card => card.id), mustSip: mine && !options.length,
      waiting: room.waiting, bomber: room.phase === 'bomb' ? room.bomber : null, closer: room.closer,
      stock: room.deck.length, last: room.last, beat: room.beat, winner: room.winner, settings: settingsOf(room),
      remaining: room.deadline ? Math.max(0, room.deadline - Date.now()) : null
    };
  },
  // Contestar a la bomba no espera a que contesten los demás.
  acceptsConcurrent: (room, event, rev) => ['play', 'sip', 'bread'].includes(event)
    && Number.isInteger(rev) && rev >= room.turnRev && rev <= room.rev,
  tick(room, now) {
    if (!room.deadline || now < room.deadline) return false;
    if (room.phase === 'pause') beginHand(room, room.starter);
    else if (room.phase === 'bomb') {
      // A quien no contesta a tiempo se le echa el pan solo: tenerlo ya le salva.
      const player = room.players.find(other => other.id === room.waiting[0]);
      if (player) throwBread(room, player, undefined, now);
      else endBomb(room);
    } else return false;
    room.rev++;
    return true;
  },
  leave(room, player, index) {
    if (room.phase === 'finished') return false;
    if (alive(room).length < 2) return false;
    room.used.push(...player.hand);
    player.hand = [];
    const shift = seat => seat > index ? seat - 1 : seat;
    // El turno de quien se va pasa a la siguiente persona, según el sentido.
    const { length } = room.players;
    const heir = seat => {
      let at = room.direction === 1 ? index % length : (index + length - 1) % length;
      for (let i = 0; i < length && room.players[at].glasses === 0; i++) at = (at + room.direction + length) % length;
      return seat === index ? at : shift(seat);
    };
    const wasBomber = room.bomber === player.id;
    room.turn = heir(room.turn);
    room.starter = heir(room.starter);
    room.waiting = room.waiting.filter(id => id !== player.id);
    room.turnRev = room.rev + 1;
    record(room, { type: 'leave' });
    if (room.phase !== 'bomb') return true;
    // Sin quien la echó, el turno sigue por donde estaba su sitio.
    if (wasBomber) room.bomber = room.players[(heir(index) - room.direction + length) % length].id;
    if (!room.waiting.length) endBomb(room);
    return true;
  },
  actions: {
    configure(room, player, data) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige las reglas.');
      check(glassChoices.includes(data.glasses));
      room.settings = { glasses: data.glasses };
    },
    play,
    sip(room, player) {
      check(room.phase === 'play' && room.players[room.turn] === player, 'No es tu turno.');
      check(!player.hand.some(card => fits(room, card)), 'Aún puedes echar una carta.');
      const from = room.total;
      sip(room, [player]);
      room.total = 0;
      record(room, { type: 'sip', by: player.id, from, burnt: [player.id] });
      if (!settle(room)) turnTo(room, seatAfter(room, room.turn, 1));
    },
    bread(room, player, { card }, now) {
      check(room.phase === 'bomb' && room.waiting.includes(player.id));
      throwBread(room, player, card, now);
    },
    // Quien crea la sala puede saltarse la espera entre manos.
    next(room, player) {
      check(room.phase === 'pause' && room.host === player.id);
      beginHand(room, room.starter);
    }
  },
  winners: room => room.winner ? [room.winner] : []
};
