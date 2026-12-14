import { check, shuffled } from './rules.js';

const target = 200;
const actionNames = { life: 'Vida extra', freeze: 'Bloqueo', triple: 'Roba tres' };
const active = player => !player.out;

function makeDeck() {
  const numbers = [0];
  for (let value = 1; value <= 12; value++) numbers.push(...Array(value).fill(value));
  return shuffled([...numbers, '+2', '+4', '+6', '+8', '+10', '×2', 'eco', 'eco',
    ...Array(3).fill(Object.keys(actionNames)).flat()]);
}

function score(player) {
  const numbers = player.line.filter(Number.isInteger);
  const base = numbers.reduce((sum, n) => sum + n, 0);
  const factor = player.line.includes('×2') ? 2 : 1;
  const bonus = player.line.reduce((sum, card) => {
    if (card === 'eco') return sum + Math.max(0, ...numbers);
    return typeof card === 'string' && card.startsWith('+') ? sum + Number(card.slice(1)) : sum;
  }, 0);
  const rainbow = new Set(numbers).size === 7;
  const points = player.out === 'repeat' ? 0 : base * factor + bonus + (rainbow ? 15 : 0);
  return { base, factor, bonus, rainbow, points };
}

function endRound(room, now) {
  for (const player of room.players) player.score += score(player).points;
  room.phase = 'result';
  room.deadline = now + 6500;
  room.pendingCards = [];
  room.effect = null;
}

function recipients(room, effect) {
  return room.players.filter(player => active(player) && (effect !== 'life' || !player.line.includes('life')));
}

function assign(room, player) {
  const { card } = room.effect;
  room.effect = null;
  if (card === 'triple') room.pendingCards.unshift({ id: player.id, count: 3 });
  else if (card === 'freeze') player.out = 'freeze';
  else player.line.push('life');
  room.message = actionNames[card] + ' para ' + player.name + '.';
}

function take(room, player, count, now) {
  const effects = [];
  for (let i = 0; i < count; i++) {
    if (!room.stock.length) room.stock = shuffled(room.discard.splice(0));
    const card = room.stock.pop();
    room.used.push(card);
    room.message = player.name + ' recibe ' + (actionNames[card] ?? card) + '.';
    if (card === 'life' && !player.line.includes('life')) {
      player.line.push(card);
    } else if (Object.hasOwn(actionNames, card)) {
      effects.push({ id: player.id, card });
    } else if (Number.isInteger(card) && player.line.includes(card)) {
      const life = player.line.indexOf('life');
      if (life < 0) {
        player.line.push(card);
        player.out = 'repeat';
        room.message = player.name + ' repite el ' + card + ' y pierde la ronda.';
        return;
      }
      player.line.splice(life, 1);
      room.message = 'Vida extra salva a ' + player.name + ' del ' + card + ' repetido.';
    } else {
      player.line.push(card);
      if (score(player).rainbow) {
        room.message = player.name + ' completa el espectro y suma 15 puntos extra.';
        endRound(room, now);
        return;
      }
    }
  }
  room.pendingCards.unshift(...effects);
}

// Interleave the initial deal and any chained actions, including a triple within a triple.
function advance(room, now) {
  room.deadline = now + 24000;
  while (room.phase === 'deal' && room.pendingCards.length) {
    const task = room.pendingCards.shift();
    const owner = room.players.find(player => player.id === task.id);
    if (!active(owner)) continue;
    if (task.count) {
      take(room, owner, task.count, now);
      continue;
    }
    const options = recipients(room, task.card);
    if (!options.length) continue;
    room.effect = task;
    if (options.length > 1) return;
    assign(room, options[0]);
  }
  if (room.phase === 'result') return;
  if (!room.players.some(active)) return endRound(room, now);
  while (!active(room.players[room.turn])) room.turn = (room.turn + 1) % room.players.length;
}

function begin(room, now) {
  room.discard.push(...room.used);
  room.used = [];
  room.turn = room.round % room.players.length;
  room.round++;
  room.phase = 'deal';
  room.effect = null;
  for (const player of room.players) Object.assign(player, { line: [], out: null });
  room.pendingCards = room.players.map((_, i) => ({
    id: room.players[(room.turn + i) % room.players.length].id, count: 1
  }));
  advance(room, now);
}

function decide(room, player, { move, targetId }, now) {
  check(room.phase === 'deal' && now < room.deadline);
  if (room.effect) {
    check(room.effect.id === player.id && move === 'target');
    const chosen = recipients(room, room.effect.card).find(item => item.id === targetId);
    check(chosen, 'Elige a alguien que siga en juego.');
    assign(room, chosen);
  } else {
    check(room.players[room.turn] === player && active(player));
    check(move === 'hit' || move === 'stay' && player.line.length, 'Pide una carta primero.');
    if (move === 'stay') {
      player.out = 'stay';
      room.message = player.name + ' se planta con ' + score(player).points + ' puntos.';
    } else room.pendingCards.push({ id: player.id, count: 1 });
    room.turn = (room.turn + 1) % room.players.length;
  }
  advance(room, now);
}

export const spectrumDeal = {
  start(room) {
    Object.assign(room, { round: 0, stock: makeDeck(), discard: [], used: [] });
    for (const player of room.players) player.score = 0;
    begin(room, Date.now());
  },
  decide,
  view(room) {
    return {
      mode: 'deal', round: room.round, target, remaining: room.stock.length, message: room.message,
      actor: room.phase === 'deal' ? room.effect?.id ?? room.players[room.turn].id : null,
      power: room.effect?.card, targets: room.effect ? recipients(room, room.effect.card).map(item => item.id) : [],
      rows: room.players.map(player => ({ id: player.id, line: player.line, out: player.out, ...score(player) })),
      deadline: room.deadline, serverNow: Date.now()
    };
  },
  tick(room, now) {
    if (!room.deadline || now < room.deadline) return false;
    if (room.phase === 'result') {
      if (room.players.some(player => player.score >= target)) {
        room.phase = 'finished';
        room.deadline = null;
      } else begin(room, now);
    } else if (room.phase === 'deal') {
      if (room.effect) {
        const owner = room.players.find(player => player.id === room.effect.id);
        const options = recipients(room, room.effect.card);
        decide(room, owner, { move: 'target', targetId: (options.find(activePlayer => activePlayer === owner) ?? options[0]).id }, room.deadline - 1);
      } else {
        const player = room.players[room.turn];
        decide(room, player, { move: player.line.length ? 'stay' : 'hit' }, room.deadline - 1);
      }
      room.deadline = now + (room.phase === 'result' ? 6500 : 24000);
    } else return false;
    room.rev++;
    return true;
  }
};
