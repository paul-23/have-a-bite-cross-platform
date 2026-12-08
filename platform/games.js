import { randomInt, randomUUID } from 'node:crypto';
import hdp from '../server/game.js';
import mind from '../servers/mind/game.js';
import stop from '../servers/stop/game.js';
import dobble from '../servers/dobble/game.js';
import virus from '../servers/virus/game.js';

export const gameIds = ['hdp', 'virus', 'dobble', 'mind', 'stop'];
export const titles = { hdp: 'HDP', virus: 'Virus!', dobble: 'Dobble', mind: 'The Mind', stop: 'Alto el Lápiz' };

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function roomCode(existing) {
  let code;
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (existing(code));
  return code;
}

function leading(players) {
  const high = Math.max(...players.map(player => player.score));
  return players.filter(player => player.score === high).map(player => player.id);
}

const standardLifecycle = { create: 'create', join: 'join', resume: 'resume', leave: 'leave' };

function classGame(Game, actions, extra = {}) {
  const game = new Game();
  return {
    ...standardLifecycle,
    rooms: game.rooms,
    newRoom: d => game.create(d.name, d.targetScore, d.categories),
    joinRoom: (room, d) => game.join(room.code, d.name),
    remove: (room, player) => game.leave(room, player),
    state: (room, player) => game.state(room, player),
    actions: Object.fromEntries(Object.entries(actions).map(([event, method]) => [
      event, (room, player, data) => game[method](room, player, data)
    ])),
    ...extra
  };
}

function simpleGame({ maxPlayers, maxName, player, remove, state, actions, winners }) {
  const rooms = new Map();
  function newPlayer(name) {
    if (typeof name !== 'string' || !name.trim()) throw Error('Escribe tu nombre.');
    return player(name.trim().slice(0, maxName));
  }
  return {
    ...standardLifecycle, rooms, closeEvent: 'closed', state, actions, winners,
    newRoom(d) {
      const code = roomCode(code => rooms.has(code));
      const p = newPlayer(d.name);
      const r = { code, host: p.id, players: [p], phase: 'lobby', turn: 0, rev: 0 };
      rooms.set(code, r);
      return { r, p };
    },
    joinRoom(r, d) {
      if (r.phase !== 'lobby' || r.players.length >= maxPlayers) throw Error('Sala llena o partida iniciada.');
      const p = newPlayer(d.name);
      if (r.players.some(q => q.name.toLowerCase() === p.name.toLowerCase())) throw Error('Nombre ocupado.');
      r.players.push(p);
      return { r, p };
    },
    remove(r, p) {
      if (r.players.length === 1) rooms.delete(r.code);
      else remove(r, p);
    }
  };
}

function startDobble(expected) {
  return (room, player) => {
    if (room.host !== player.id || room.phase !== expected) throw Error('Acción no disponible.');
    if (room.players.length < 2 || room.players.some(p => !p.online)) {
      throw Error('Se necesitan al menos dos jugadores conectados.');
    }
    dobble.start(room);
  };
}

function virusAction(room, player, action) {
  const result = action();
  room.lastActor = player.id;
  return result;
}

export function createGames() {
  const hdpGame = classGame(hdp.Game, {
    configureRoom: 'configure', addCustomCard: 'custom', removeCustomCard: 'removeCustom',
    startGame: 'start', submitCard: 'submit', exchangeCards: 'exchange', vote: 'vote', nextRound: 'next', restartGame: 'restart'
  }, {
    create: 'createRoom', join: 'joinRoom', resume: 'resumeRoom', leave: 'leaveRoom',
    closeMessage: message => ({ message }),
    winners: room => room.players.some(p => p.score >= room.settings.targetScore) ? leading(room.players) : []
  });

  return {
    hdp: hdpGame,
    mind: classGame(mind.Game, {
      start: 'start', ready: 'ready', play: 'play', pause: 'pause', star: 'star', vote: 'vote',
      next: 'next', blind: 'blind'
    }, {
      disconnect(room, player) {
        if (['play', 'star'].includes(room.phase)) {
          room.phase = 'focus';
          room.ready.clear();
          room.votes.clear();
          room.message = 'Esperando la reconexión del equipo.';
          delete room.effect;
          room.epoch++;
        } else {
          room.ready.delete(player.id);
        }
      },
      winners: room => room.phase === 'won' ? room.players.map(p => p.id) : []
    }),
    stop: classGame(stop.Game, {
      configure: 'configure', start: 'start', answer: 'answer', stop: 'stop', vote: 'vote',
      next: 'next', restart: 'restart'
    }, {
      tick(room) {
        return !room.pausedAt && room.players.some(p => p.online) && stop.Game.prototype.tick(room);
      },
      winners: room => leading(room.players)
    }),
    dobble: simpleGame({
      maxPlayers: 8, maxName: 24, player: dobble.player,
      state(r, p) {
        return {
          code: r.code, host: r.host, me: p.id, phase: r.phase, rev: r.rev, central: r.central,
          mine: p.cards[0] || null,
          players: r.players.map(x => ({ id: x.id, name: x.name, online: x.online, score: x.score, left: x.cards.length })),
          last: r.last, winner: r.winner
        };
      },
      remove(r, p) {
        r.players = r.players.filter(x => x !== p);
        if (r.host === p.id) r.host = r.players[0].id;
        if (r.phase !== 'play') return;
        if (r.players.length < 2) {
          r.phase = 'finished';
          r.winner = r.players[0].id;
          return;
        }
        p.cards.forEach((card, index) => r.players[index % r.players.length].cards.push(card));
        r.rev++;
      },
      actions: { start: startDobble('lobby'), restart: startDobble('finished'), hit: (r, p, d) => dobble.hit(r, p, d) },
      winners: room => room.winner ? [room.winner] : []
    }),
    virus: simpleGame({
      maxPlayers: 6, maxName: 20,
      player: name => ({ id: randomUUID(), token: randomUUID(), name, online: true, hand: [], body: [] }),
      state(r, p) {
        return {
          code: r.code, host: r.host, me: p.id, phase: r.phase, turn: r.players[r.turn]?.id,
          players: r.players.map(q => ({
            id: q.id, name: q.name, online: q.online, body: q.body, count: q.hand.length, healthy: virus.healthy(q)
          })),
          hand: p.hand,
          options: r.phase === 'play' && r.players[r.turn] === p
            ? Object.fromEntries(p.hand.map(c => [c.id, virus.targets(r, p, c)])) : {},
          deck: r.deck?.length || 0, discard: r.discard?.length || 0, winners: r.winners || [],
          log: r.log, seq: r.seq, actor: r.lastActor
        };
      },
      remove(r, p) {
        const current = r.players[r.turn];
        const index = r.players.indexOf(p);
        if (r.discard) {
          r.discard.push(...p.hand);
          for (const { layers, ...base } of p.body) r.discard.push(base, ...layers);
        }
        r.players.splice(index, 1);
        if (r.host === p.id) r.host = r.players[0].id;
        if (r.phase !== 'play') return;
        if (r.players.length < 2) {
          r.phase = 'finished';
          r.winners = r.players.map(q => q.id);
          return;
        }
        r.turn = current === p ? index % r.players.length : r.players.indexOf(current);
        const next = r.players[r.turn];
        if (!next.hand.length) virus.draw(r, next);
      },
      actions: {
        start(d, p) {
          if (d.host !== p.id || !['lobby', 'finished'].includes(d.phase)) throw Error('No autorizado.');
          virus.start(d);
          d.lastActor = null;
        },
        play: (r, p, d) => virusAction(r, p, () => virus.play(r, p, d.id, d.index)),
        discard: (r, p, d) => virusAction(r, p, () => virus.discard(r, p, d.ids))
      },
      winners: room => room.winners || []
    })
  };
}
