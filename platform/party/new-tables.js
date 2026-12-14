import { spectrumDeal } from './spectrum-deal.js';
import { randomInt } from 'node:crypto';
import { tableCatalog, families, runes, spectrum, prismBonus } from '../../src/table/catalog.js';
import { check, shuffled } from './rules.js';

function competitive(room) {
  const first = room.players[0]?.score ?? 0;
  return room.players.some(player => player.score > 0 || player.score !== first);
}

function setup(name, rounds, begin) {
  const { min, max } = tableCatalog[name];
  return {
    minPlayers: min,
    maxPlayers: max,
    start(room) {
      room.round = 0;
      for (const player of room.players) player.score = 0;
      begin(room, Date.now());
    },
    playerView: player => ({ score: player.score }),
    winners(room) {
      if (room.phase !== 'finished' || !competitive(room)) return [];
      const best = Math.max(...room.players.map(player => player.score));
      return room.players.filter(player => player.score === best).map(player => player.id);
    },
    competitive,
    tick(room, now) {
      if (!room.deadline || now < room.deadline || room.phase === 'finished') return false;
      if (room.phase !== 'result') return false;
      if (room.round >= rounds) {
        room.phase = 'finished';
        room.deadline = null;
      } else begin(room, now);
      room.rev++;
      return true;
    }
  };
}

function endRound(room, now, reveal = 3000) {
  room.phase = 'result';
  room.deadline = now + reveal;
}

const motitaRounds = 4;
const turnTime = 24_000;

function motitaTurn(room, now) {
  room.phase = 'collect';
  room.deadline = now + turnTime;
  room.deck = shuffled(Array.from({ length: 32 }, (_, i) => i % 8 + 1));
  room.drawn = [];
}

function startMotitas(room, now) {
  room.round++;
  room.order = room.players.map((_, i) => room.players[(i + room.round - 1) % room.players.length].id);
  room.turn = 0;
  room.harvest = [];
  motitaTurn(room, now);
}

function motitaPoints(drawn) {
  const familyBonus = new Set(drawn.map(value => value % families.length)).size === families.length ? 5 : 0;
  return drawn.reduce((sum, value) => sum + value, familyBonus);
}

function settleMotitas(room, reason, now) {
  const id = room.order[room.turn];
  const player = room.players.find(item => item.id === id);
  const points = reason === 'repeat' ? 0 : motitaPoints(room.drawn);
  player.score += points;
  room.harvest.push({ id, drawn: room.drawn, points, reason });
  if (++room.turn === room.order.length) endRound(room, now, 3500);
  else motitaTurn(room, now);
}

const motitaGame = setup('motitas', motitaRounds, startMotitas);

export const motitas = {
  ...motitaGame,
  actions: {
    draw(room, player, _data, now) {
      check(room.phase === 'collect' && room.order[room.turn] === player.id && now < room.deadline);
      const value = room.deck.pop();
      const repeat = room.drawn.includes(value);
      room.drawn.push(value);
      if (repeat) settleMotitas(room, 'repeat', now);
    },
    bank(room, player, _data, now) {
      check(room.phase === 'collect' && room.order[room.turn] === player.id && now < room.deadline);
      check(room.drawn.length > 0, 'Roba una carta primero.');
      settleMotitas(room, 'bank', now);
    }
  },
  view(room) {
    return {
      round: room.round, rounds: motitaRounds, actor: room.order[room.turn],
      drawn: room.drawn, available: motitaPoints(room.drawn), harvest: room.harvest,
      deadline: room.deadline, serverNow: Date.now()
    };
  },
  tick(room, now) {
    if (room.phase === 'collect' && now >= room.deadline) {
      settleMotitas(room, 'time', now);
      room.rev++;
      return true;
    }
    return motitaGame.tick(room, now);
  }
};

const totemRounds = 28;
const dropMs = 4800;
const duelMs = 6500;
const photoFinishMs = 110;

function startDuel(room, now) {
  room.round++;
  const symbols = shuffled(runes.map((_, i) => i)).slice(0, room.players.length);
  if (randomInt(5) !== 0) {
    const [a, b] = shuffled(room.players.map((_, i) => i));
    symbols[b] = symbols[a];
  }
  room.symbols = Object.fromEntries(room.players.map((player, index) => [player.id, symbols[index]]));
  room.dropped = [];
  room.presses = {};
  room.claimed = null;
  room.duelWinners = [];
  room.phase = 'prepare';
  room.deadline = now + dropMs;
}

function revealDuel(room, now) {
  room.dropped = room.players.map(player => player.id);
  room.phase = 'duel';
  room.deadline = room.duelEndsAt = now + duelMs;
}

function settleDuel(room, now) {
  room.duelWinners = room.players.filter(player => room.presses[player.id] === true).map(player => player.id);
  room.claimed = room.duelWinners.length === 1 ? room.duelWinners[0] : null;
  for (const player of room.players) {
    if (room.presses[player.id] === true) player.score += room.duelWinners.length === 1 ? 3 : 2;
  }
  endRound(room, now, 2400);
}

const totemGame = setup('totem-relampago', totemRounds, startDuel);

export const totemRelampago = {
  ...totemGame,
  actions: {
    lock(room, player, { move = 'grab' }, now) {
      check(now < room.deadline);
      if (move === 'drop') {
        check(room.phase === 'prepare');
        room.dropped ??= [];
        check(!room.dropped.includes(player.id), 'Ya has bajado tu carta.');
        room.dropped.push(player.id);
        if (room.dropped.length === room.players.length) revealDuel(room, now);
        return;
      }
      check(move === 'grab' && room.phase === 'duel');
      check(!Object.hasOwn(room.presses, player.id), 'Ya has pulsado en este duelo.');
      const hasTwin = room.players.some(other => other.id !== player.id && room.symbols[other.id] === room.symbols[player.id]);
      if (hasTwin) room.deadline = Math.min(room.deadline, now + photoFinishMs);
      else player.score--;
      room.presses[player.id] = hasTwin;
    }
  },
  view(room, player) {
    return {
      round: room.round, rounds: totemRounds, symbols: room.phase === 'prepare' ? undefined : room.symbols,
      dropped: room.dropped ?? [], pressed: Object.hasOwn(room.presses, player.id),
      pressResult: room.presses[player.id], claimed: room.claimed,
      duelWinners: room.duelWinners ?? (room.claimed ? [room.claimed] : []),
      deadline: room.phase === 'duel' ? room.duelEndsAt ?? room.deadline : room.deadline,
      serverNow: Date.now()
    };
  },
  tick(room, now) {
    if (room.phase === 'finished' || now < room.deadline) return false;
    if (room.phase === 'prepare') revealDuel(room, now);
    else if (room.phase === 'duel') settleDuel(room, now);
    else return totemGame.tick(room, now);
    room.rev++;
    return true;
  }
};

const prismRounds = 9;
const pickMs = 22_000;
const powers = ['life', 'seal', 'triple', 'echo'];

function dealPrism(room) {
  room.deck = shuffled(Array.from({ length: 6 * spectrum.length }, (_, index) => index % spectrum.length));
  const powerDeck = shuffled([...powers, ...powers]);
  room.powers = Object.fromEntries(room.players.map(player => [player.id, powerDeck.pop()]));
  room.hands = Object.fromEntries(room.players.map(player => [player.id, []]));
  room.extra = {};
  for (let turn = 0; turn < 3; turn++) {
    for (const hand of Object.values(room.hands)) {
      const index = room.deck.findLastIndex(color => !hand.includes(color));
      hand.push(room.deck.splice(index, 1)[0]);
    }
  }
}

function startPrism(room, now) {
  if (!room.round) {
    for (const player of room.players) player.colors = [];
    room.highlights = shuffled(spectrum.map((_, i) => i));
  }
  if (!room.highlights.length) room.highlights = shuffled(spectrum.map((_, i) => i));
  room.highlight = room.highlights.pop();
  room.round++;
  if (room.dealt) dealPrism(room);
  room.picks = {};
  room.seals = {};
  room.recap = null;
  room.phase = 'choose';
  room.deadline = now + pickMs;
}

function resolvePrism(room, now) {
  const choices = Object.values(room.picks);
  const sealedColors = Object.values(room.seals ?? {});
  room.recap = room.players.map(player => {
    const color = room.picks[player.id] ?? null;
    const sealed = Object.hasOwn(room.seals ?? {}, player.id);
    const protectedPick = sealed && sealedColors.filter(choice => choice === color).length === 1;
    const collision = color !== null && !protectedPick && choices.filter(choice => choice === color).length > 1;
    let points = 0;
    let complete = false;
    if (color !== null && !collision) {
      player.colors.push(color);
      complete = player.colors.length === spectrum.length;
      points = color + 1 + prismBonus(color, room.highlight, room.powers?.[player.id]) + (complete ? 16 : 0);
      if (complete) player.colors = [];
      player.score += points;
    }
    const extra = room.extra?.[player.id];
    return { id: player.id, color, collision, points, complete, sealed, bust: extra?.bust, saved: extra?.saved };
  });
  endRound(room, now, 3800);
}

function drawPrism(room, player, hand, count) {
  check(hand && !Object.hasOwn(room.extra, player.id), 'Solo puedes robar una vez por ronda.');
  check(room.deck.length >= count, 'No quedan suficientes cartas en el mazo.');
  const extra = { drawn: [], bust: false, saved: false };
  for (let i = 0; i < count; i++) {
    const color = room.deck.pop();
    extra.drawn.push(color);
    if (!hand.includes(color)) {
      hand.push(color);
    } else if (room.powers?.[player.id] === 'life' && !extra.saved) {
      extra.saved = true;
    } else {
      extra.bust = true;
      room.picks[player.id] = null;
      break;
    }
  }
  extra.color = extra.drawn.at(-1);
  room.extra[player.id] = extra;
}

const prismGame = setup('espectro-7', prismRounds, startPrism);

export const espectro = {
  ...prismGame,
  start(room, data) {
    room.mode = data.mode === 'colors' ? 'colors' : 'deal';
    if (room.mode === 'deal') return spectrumDeal.start(room);
    room.dealt = true;
    prismGame.start(room, data);
  },
  playerView: player => ({ score: player.score, collected: player.colors?.length }),
  actions: {
    decide(room, player, data, now) {
      check(room.mode === 'deal');
      spectrumDeal.decide(room, player, data, now);
    },
    lock(room, player, { color, move }, now) {
      check(room.phase === 'choose' && now < room.deadline);
      check(!Object.hasOwn(room.picks, player.id), 'Ya has sellado tu elección.');
      const hand = room.dealt ? room.hands[player.id] : undefined;
      if (move === 'draw' || move === 'triple') {
        if (move === 'triple') check(room.powers?.[player.id] === 'triple', 'No tienes la carta Roba tres.');
        drawPrism(room, player, hand, move === 'triple' ? 3 : 1);
      } else {
        check(move === undefined || move === 'seal');
        check(color === null || Number.isInteger(color) && color >= 0 && color < spectrum.length
          && !player.colors.includes(color) && (!hand || hand.includes(color)), 'Elige un color de tu mano que todavía no tengas.');
        if (move === 'seal') {
          check(color !== null && room.powers?.[player.id] === 'seal', 'Necesitas la carta Bloqueo y un color para proteger.');
          room.seals[player.id] = color;
        }
        room.picks[player.id] = color;
      }
      if (Object.keys(room.picks).length === room.players.length) resolvePrism(room, now);
    }
  },
  view(room, player) {
    if (room.mode === 'deal') return spectrumDeal.view(room, player);
    return {
      round: room.round, rounds: prismRounds, colors: player.colors,
      highlight: room.highlight, selection: room.picks[player.id],
      hand: room.dealt ? room.hands[player.id] : undefined,
      extra: room.dealt ? room.extra[player.id] : undefined,
      power: room.powers?.[player.id],
      committed: Object.keys(room.picks).length, recap: room.recap,
      deadline: room.deadline, serverNow: Date.now()
    };
  },
  tick(room, now) {
    if (room.mode === 'deal') return spectrumDeal.tick(room, now);
    if (room.phase === 'choose' && now >= room.deadline) {
      resolvePrism(room, now);
      room.rev++;
      return true;
    }
    return prismGame.tick(room, now);
  }
};
