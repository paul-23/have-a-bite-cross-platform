import { check, shuffled } from './rules.js';

const target = 7;
const deck = [
  ...Array(12).fill('cell'), ...Array(6).fill('core'), ...Array(12).fill('surge'),
  ...Array(4).fill('repair'), ...Array(5).fill('supply')
];
const cardNames = {
  cell: 'Celda', core: 'Núcleo', surge: 'Sobrecarga', repair: 'Reparación', supply: 'Suministros'
};

function refresh(room) {
  if (!room.deck.length) room.deck = shuffled(deck);
}

function active(room, player) {
  check(room.phase === 'play' && room.players[room.turn] === player, 'Espera a tu turno.');
}

function next(room) {
  const survivors = room.players.filter(player => player.hull > 0);
  const winner = room.players.find(player => player.score >= target) || (survivors.length === 1 && survivors[0]);
  if (winner) {
    Object.assign(room, { phase: 'finished', winner: winner.id });
    return;
  }
  do {
    room.turn = (room.turn + 1) % room.players.length;
  } while (!room.players[room.turn].hull);
  Object.assign(room, { charge: 0, revealed: [], shield: false, toolUsed: false, peek: null });
}

export const spark = {
  minPlayers: 2, maxPlayers: 6,
  start(room) {
    for (const player of room.players) Object.assign(player, { hull: 3, tools: 2, score: 0 });
    Object.assign(room, { phase: 'play', deck: shuffled(deck), turn: -1, last: null, winner: null });
    next(room);
  },
  actions: {
    tool(room, player, { kind }) {
      active(room, player);
      check(player.tools > 0 && room.revealed.length < 3 && !room.toolUsed && ['shield', 'scan'].includes(kind), 'Herramienta no disponible.');
      player.tools--;
      room.toolUsed = true;
      if (kind === 'shield') room.shield = true;
      else {
        refresh(room);
        room.peek = room.deck.at(-1);
      }
    },
    explore(room, player) {
      active(room, player);
      check(room.revealed.length < 3, 'Guarda la energía para cerrar el turno.');
      refresh(room);
      const card = room.deck.pop();
      room.peek = null;
      room.revealed.push(card);
      room.last = { card, player: player.name, text: player.name + ' encuentra ' + cardNames[card].toLowerCase() + '.' };
      switch (card) {
        case 'cell': room.charge++; break;
        case 'core': room.charge += 2; break;
        case 'repair': player.hull = Math.min(3, player.hull + 1); break;
        case 'supply': player.tools = Math.min(4, player.tools + 1); break;
        case 'surge':
          if (room.shield) {
            room.shield = false;
            room.last.text = player.name + ' bloquea la sobrecarga con el escudo.';
          } else {
            player.hull--;
            room.charge = 0;
            room.last.text = player.name + (player.hull ? ' pierde un fusible y la carga del turno.' : ' se queda sin fusibles.');
            next(room);
          }
          break;
      }
    },
    bank(room, player) {
      active(room, player);
      check(room.revealed.length > 0, 'Explora al menos un módulo.');
      player.score += room.charge;
      room.last = { player: player.name, text: player.name + ' guarda ' + room.charge + ' de energía.' };
      next(room);
    }
  },
  view(room, player) {
    const turn = room.players[room.turn]?.id;
    return {
      turn, target, last: room.last, winner: room.winner, charge: room.charge,
      revealed: room.revealed, deckSize: room.deck?.length, shield: room.shield,
      peek: turn === player.id ? room.peek : null, toolUsed: room.toolUsed
    };
  },
  playerView: player => ({ hull: player.hull, score: player.score, tools: player.tools }),
  winners: room => room.winner ? [room.winner] : []
};
