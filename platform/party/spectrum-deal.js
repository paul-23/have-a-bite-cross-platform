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

const turnMs = 24_000;
const rescueMs = 12_000;
const recapMs = 6500;

function endRound(room, now) {
  for (const player of room.players) player.score += score(player).points;
  room.phase = 'result';
  room.deadline = now + recapMs;
  room.effect = null;
}

function advance(room, now) {
  if (room.phase !== 'deal') return;
  if (room.effect) {
    room.deadline = now + rescueMs;
    return;
  }
  if (!room.players.some(active)) return endRound(room, now);
  while (!active(room.players[room.turn])) room.turn = (room.turn + 1) % room.players.length;
  room.deadline = now + turnMs;
}

function repeat(room, player, number) {
  player.line.push(number);
  player.out = 'repeat';
  room.message = player.name + ' repite el ' + number + ' y pierde la ronda.';
}

function take(room, player, count, now) {
  const values = [];
  for (let i = 0; i < count; i++) {
    if (!room.stock.length) room.stock = shuffled(room.discard.splice(0));
    const card = room.stock.pop();
    if (Object.hasOwn(actionNames, card)) {
      // A held card stays out of the discard pile until it is spent.
      player.wilds.push(card);
      values.push('comodín');
      continue;
    }
    room.used.push(card);
    if (Number.isInteger(card) && player.line.includes(card)) {
      const life = player.line.indexOf('life');
      if (life >= 0) {
        player.line.splice(life, 1);
        values.push(card + ' (vida usada)');
      } else if (player.wilds.includes('life')) {
        room.effect = { id: player.id, number: card, remaining: count - i - 1 };
        room.message = player.name + ' ha repetido el ' + card + '.';
        return;
      } else {
        repeat(room, player, card);
        return;
      }
    } else {
      player.line.push(card);
      values.push(card === 'eco' ? 'Eco' : card);
      if (score(player).rainbow) {
        room.message = player.name + ' completa el espectro y suma 15 puntos extra.';
        endRound(room, now);
        return;
      }
    }
  }
  room.message = player.name + ' recibe ' + values.join(' · ') + '.';
}

function begin(room, now) {
  room.discard.push(...room.used);
  room.used = [];
  room.turn = room.round % room.players.length;
  room.round++;
  room.phase = 'deal';
  room.effect = null;
  room.delivery = null;
  for (const player of room.players) Object.assign(player, { line: [], out: null });
  for (let i = 0; i < room.players.length; i++) {
    take(room, room.players[(room.turn + i) % room.players.length], 1, now);
  }
  room.message = 'Reparto inicial · Una carta por persona';
  advance(room, now);
}

function spend(room, player, card) {
  const index = player.wilds.indexOf(card);
  check(index !== -1, 'Ese comodín ya no está en tu mano.');
  player.wilds.splice(index, 1);
  room.used.push(card);
}

function resolveRepeat(room, player, save, now) {
  const { number, remaining } = room.effect;
  if (save) spend(room, player, 'life');
  room.effect = null;
  room.delivery = null;
  if (!save) repeat(room, player, number);
  else if (remaining) take(room, player, remaining, now);
  else room.message = player.name + ' usa Vida extra y descarta el ' + number + '.';
  advance(room, now);
}

function playWild(room, player, card, targetId, now) {
  check(typeof card === 'string' && Object.hasOwn(actionNames, card));
  const recipient = room.players.find(other => other.id === targetId);
  check(recipient && active(recipient), 'Elige a alguien que siga en juego.');
  check(card !== 'life' || !recipient.line.includes('life'), 'Ya tiene una vida activa.');
  spend(room, player, card);
  room.delivery = { from: player.id, to: targetId, card, at: now };
  room.message = player.name + ' entrega ' + actionNames[card] + ' a ' + recipient.name + '.';
  if (card === 'triple') take(room, recipient, 3, now);
  else if (card === 'freeze') recipient.out = 'freeze';
  else recipient.line.push('life');
}

function decide(room, player, { move, card, targetId }, now) {
  check(room.phase === 'deal' && now < room.deadline && active(player));
  if (room.effect) {
    check(room.effect.id === player.id && (move === 'save' || move === 'decline'), 'Hay un repetido por resolver.');
    return resolveRepeat(room, player, move === 'save', now);
  }
  const actor = room.players[room.turn];
  if (move === 'play') {
    playWild(room, player, card, targetId, now);
    // An interruption by another player must not restart the active player's clock.
    if (room.phase === 'deal' && player !== actor && active(actor) && !room.effect) return;
  } else {
    check(player === actor, 'Espera a tu turno para pedir cartas.');
    check(move === 'hit' || move === 'stay');
    room.delivery = null;
    if (move === 'stay') {
      player.out = 'stay';
      room.message = player.name + ' se planta con ' + score(player).points + ' puntos.';
    } else take(room, player, 1, now);
  }
  advance(room, now);
}

// Migrate saved games paused during the automatic distribution of action cards.
export function restoreDeal(room, now) {
  if (room.mode !== 'deal' || !room.pendingCards) return;
  for (const player of room.players) player.wilds = [];
  const tasks = [room.effect, ...room.pendingCards].filter(Boolean);
  delete room.pendingCards;
  room.effect = null;
  for (const task of tasks) {
    const owner = room.players.find(player => player.id === task.id);
    if (!owner || !active(owner)) continue;
    if (task.count) take(room, owner, task.count, now);
    else {
      const index = room.used.indexOf(task.card);
      if (index < 0) continue;
      room.used.splice(index, 1);
      owner.wilds.push(task.card);
    }
  }
  if (tasks.length) {
    if (room.pausedAt) room.pausedAt = now;
    room.message = 'Reparto reanudado · Los comodines están en tu mano.';
    advance(room, now);
  }
}

export const spectrumDeal = {
  start(room) {
    Object.assign(room, { round: 0, stock: makeDeck(), discard: [], used: [] });
    for (const player of room.players) Object.assign(player, { score: 0, wilds: [] });
    begin(room, Date.now());
  },
  decide,
  view(room, player) {
    return {
      mode: 'deal', round: room.round, target, remaining: room.stock.length, message: room.message,
      actor: room.phase === 'deal' ? room.effect?.id ?? room.players[room.turn].id : null,
      wilds: player.wilds, rescue: room.effect, delivery: room.delivery,
      rows: room.players.map(item => ({ id: item.id, line: item.line, out: item.out, ...score(item) })),
      deadline: room.deadline, serverNow: Date.now()
    };
  },
  tick(room, now) {
    if (room.pausedAt || !room.deadline || now < room.deadline) return false;
    if (room.phase === 'result') {
      if (room.players.some(player => player.score >= target)) {
        room.phase = 'finished';
        room.deadline = null;
      } else begin(room, now);
    } else if (room.phase === 'deal') {
      if (room.effect) {
        const owner = room.players.find(player => player.id === room.effect.id);
        resolveRepeat(room, owner, false, now);
      } else {
        const player = room.players[room.turn];
        player.out = 'stay';
        room.message = 'Tiempo agotado · ' + player.name + ' se planta.';
        advance(room, now);
      }
    } else return false;
    room.rev++;
    return true;
  }
};
