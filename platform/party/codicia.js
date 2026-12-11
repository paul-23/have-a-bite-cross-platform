import { randomInt } from 'node:crypto';
import { codiciaPayout } from '../../src/party/codicia-score.js';
import { check, shuffled } from './rules.js';

const lootSizes = [2, 3, 4, 5, 6, 7];

function nextRound(room) {
  room.round++;
  room.loot = room.players.length * room.lootSizes.pop() + randomInt(room.players.length);
  room.claims = {};
  room.recap = null;
  room.phase = 'claim';
}

export const codicia = {
  minPlayers: 3,
  maxPlayers: 8,
  start(room) {
    for (const player of room.players) player.score = 0;
    Object.assign(room, { round: 0, lootSizes: shuffled(lootSizes), winners: [] });
    nextRound(room);
  },
  playerView: player => ({ score: player.score }),
  view(room, player) {
    return {
      round: room.round, rounds: lootSizes.length, loot: room.loot, quota: Math.floor(room.loot / room.players.length),
      committed: Object.keys(room.claims), selection: room.claims[player.id],
      recap: room.recap, winners: room.winners
    };
  },
  actions: {
    lock(room, player, { value }) {
      check(room.phase === 'claim');
      check(!Object.hasOwn(room.claims, player.id), 'Ya has sellado tu elección.');
      check(Number.isInteger(value) && value >= 0 && value <= room.loot,
        'Elige una cantidad entera entre 0 y ' + room.loot + '.');
      room.claims[player.id] = value;
      if (Object.keys(room.claims).length < room.players.length) return;

      const total = Object.values(room.claims).reduce((sum, amount) => sum + amount, 0);
      const bust = total > room.loot;
      const quota = Math.floor(room.loot / room.players.length);
      const claims = room.players.map(p => {
        const amount = room.claims[p.id];
        const payout = codiciaPayout(amount, quota, bust);
        p.score += payout.net;
        return { id: p.id, name: p.name, amount, ...payout };
      });
      room.recap = { total, bust, quota, claims };
      if (room.round < lootSizes.length) {
        room.phase = 'result';
        return;
      }

      const high = Math.max(...room.players.map(p => p.score));
      room.winners = high > 0 ? room.players.filter(p => p.score === high).map(p => p.id) : [];
      room.phase = 'finished';
    },
    next(room, player) {
      check(room.phase === 'result' && room.host === player.id);
      nextRound(room);
    }
  },
  winners: room => room.winners,
  competitive: room => room.winners.length > 0
};
