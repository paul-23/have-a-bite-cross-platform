// Cada carta conserva su identidad al volver a barajar. Solo se exponen las
// dos caras superiores, las posiciones legales y la mano del propio jugador.
function shuffle(cards) {
  for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  return cards;
}

function deck() {
  const cards = [];
  for (let suit = 0; suit < 4; suit++) {
    for (let pair = 0; pair < 2; pair++) {
      for (const rank of [1,2,3,4,5,6,7,8,'flip','skip','wave']) cards.push({ suit, rank });
    }
    cards.push({ suit: null, rank: 'dawn' });
  }
  return shuffle(cards).map((card, id) => ({ ...card, id }));
}

function draw(r, player, count) {
  const before = player.hand.length;
  for (let i = 0; i < count; i++) {
    if (!r.deck.length) {
      r.deck = shuffle(r.used);
      r.used = [];
    }
    if (!r.deck.length) break;
    player.hand.push(r.deck.pop());
  }
  return player.hand.length - before;
}

function moves(r, card) {
  if (r.drawn !== null && r.drawn !== card.id) return [];
  return [0, 1].filter(lane => (r.bonus === null || r.bonus === lane) &&
    (card.rank === 'dawn' || r.colors[lane] === card.suit || r.tops[lane].rank === card.rank));
}

function checkTurn(r, p) {
  if (r.phase !== 'play' || r.players[r.turn] !== p) throw Error('No es tu turno.');
}

function next(r, steps = 1) {
  r.turn = (r.turn + steps * r.direction + r.players.length) % r.players.length;
  r.bonus = r.drawn = null;
}

function play(r, p, { card: id, lane, color }) {
  checkTurn(r,p);
  const index = p.hand.findIndex(c => c.id === id);
  const card = p.hand[index];
  const options = card && moves(r,card);
  if (!options?.includes(lane) || (card.rank === 'dawn' && ![0,1,2,3].includes(color))) {
    throw Error('Esa carta no encaja en la pila.');
  }
  p.hand.splice(index,1);
  r.used.push(r.tops[lane]);
  r.tops[lane] = card;
  r.colors[lane] = card.suit ?? color;
  r.last = { type:'play', by:p.id, lane };
  if (card.rank === 'flip') r.direction *= -1;
  if (card.rank === 'wave') {
    const victim = r.players[(r.turn + r.direction + r.players.length) % r.players.length];
    r.last.target = victim.id;
    r.last.count = draw(r, victim, 2);
  }
  if (!p.hand.length) {
    r.winner = p.id;
    r.phase = 'finished';
    r.drawn = r.bonus = null;
    return;
  }
  if (typeof card.rank === 'number' && options.length === 2) {
    r.drawn = null;
    r.bonus = 1 - lane;
    if (p.hand.some(other => moves(r,other).length)) return;
  }
  next(r, card.rank === 'skip' ? 2 : 1);
}

export const pulso = {
  minPlayers: 2, maxPlayers: 8,
  start(r) {
    Object.assign(r,{ phase:'play', turn:0, direction:1, winner:null, deck:deck(), used:[],
      drawn:null, bonus:null, last:{type:'deal'} });
    r.tops = [0,1].map(() => r.deck.splice(r.deck.findIndex(c => typeof c.rank === 'number'),1)[0]);
    r.colors = r.tops.map(c => c.suit);
    for (const p of r.players) p.hand = [];
    for (let i = 0; i < 6; i++) for (const p of r.players) draw(r,p,1);
  },
  playerView: p => ({ count:p.hand.length }),
  view(r,p) {
    const active = r.phase === 'play' && r.players[r.turn] === p;
    const available = r.deck.length || r.used.length;
    return {
      actor:r.players[r.turn]?.id, tops:r.tops, colors:r.colors, hand:p.hand,
      stock:r.deck.length, direction:r.direction, last:r.last, bonus:r.bonus, winner:r.winner,
      drawn:active ? r.drawn : null,
      options:active ? Object.fromEntries(p.hand.map(c => [c.id, moves(r,c)])) : {},
      canDraw:active && !!available && r.drawn === null && r.bonus === null,
      canPass:active && (r.drawn !== null || r.bonus !== null || (!available && !p.hand.some(c => moves(r,c).length)))
    };
  },
  actions: {
    play,
    draw(r,p) {
      checkTurn(r,p);
      if (r.bonus !== null || r.drawn !== null || !draw(r,p,1)) throw Error('No puedes robar ahora.');
      const card = p.hand.at(-1);
      r.last = { type:'draw', by:p.id, count:1 };
      r.drawn = card.id;
      if (!moves(r,card).length) next(r);
    },
    pass(r,p) {
      checkTurn(r,p);
      if (r.drawn === null && r.bonus === null && (r.deck.length || r.used.length || p.hand.some(c => moves(r,c).length))) {
        throw Error('Juega una carta o roba del mazo.');
      }
      r.last = { type:'pass', by:p.id };
      next(r);
    }
  },
  winners: r => r.winner ? [r.winner] : []
};
