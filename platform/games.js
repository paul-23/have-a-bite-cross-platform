import { motitas, totemRelampago, espectro } from './party/new-tables.js';
import { randomInt, randomUUID } from 'node:crypto';
import { offensiveCode } from './moderation.js';
import frases from './engines/frases/game.js';
import secuencia from './engines/secuencia/game.js';
import stop from './engines/stop/game.js';
import simbolos from './engines/simbolos/game.js';
import organos from './engines/organos/game.js';

import { partyCatalog, partyIds } from '../src/party/catalog.js';
import { classicTitles } from '../src/game-titles.js';
import { spark } from './party/spark.js';
import { clue } from './party/clue.js';
import { orbit } from './party/orbit.js';
import { codicia } from './party/codicia.js';
import { escape } from './party/escape.js';
import { ultima } from './party/ultima.js';
import { ahorcado } from './party/ahorcado.js';
import { alterEgo } from './party/alter-ego.js';
import { duermevela } from './party/duermevela.js';
import { guindilla } from './party/guindilla.js';
import { madriguera } from './party/madriguera.js';
import { fakeNews } from './party/fake-news.js';
import { check } from './party/rules.js';
import { biteParty } from './bite-party/game.js';
import { michiClub } from './michi-club/game.js';
import { biteChaos } from './bite-chaos/game.js';

export const gameIds = ['frases', 'organos', 'simbolos', 'secuencia', 'stop', ...partyIds];
// Ids anteriores al renombrado. Se mantienen como alias (rutas, sockets, enlaces y datos guardados).
export const legacyGameIds = Object.freeze({ hdp: 'frases', virus: 'organos', dobble: 'simbolos', mind: 'secuencia', pulso: 'ultima', frentazo: 'alter-ego' });
// Solo para corregir los avisos guardados antes del renombrado. No se muestran en ningún otro sitio.
export const legacyTitles = Object.freeze({ hdp: 'HDP', virus: 'Virus!', dobble: 'Dobble', mind: 'The Mind', pulso: 'Doble Pulso', frentazo: 'Frentazo' });
// Juegos solo para mayores de edad (AUDITORIA.md L-41). Bite Party solo lo es con el tono picante.
export const adultGames = new Set(['frases']);
export const titles = { ...classicTitles, stop: 'Alto el Lápiz',
  ...Object.fromEntries(partyIds.map(id => [id, partyCatalog[id].title])) };

const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function roomCode(existing) {
  let code;
  do {
    code = Array.from({ length: 6 }, () => alphabet[randomInt(alphabet.length)]).join('');
  } while (existing(code) || offensiveCode(code));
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
      event, (room, player, data, receivedAt) => game[method](room, player, data, receivedAt)
    ])),
    ...extra
  };
}

function simpleGame({ maxPlayers, maxName, player, remove, state, actions, winners, competitive, tick, restore }) {
  const rooms = new Map();
  function newPlayer(name) {
    if (typeof name !== 'string' || !name.trim()) throw Error('Escribe tu nombre.');
    return player(name.trim().slice(0, maxName));
  }
  return {
    ...standardLifecycle, rooms, closeEvent: 'closed', state, actions, winners, competitive, tick, restore,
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

function partyGame(rules) {
  function run(action, event) {
    const simultaneous = event === 'guess' || event === 'lock' || event === 'transmit';
    return (room, player, data, receivedAt = Date.now()) => {
      const currentRound = data.match === room.match?.id && data.round === room.round;
      const current = simultaneous ? currentRound : data.rev === room.rev ||
        (currentRound && (event === 'clue' || rules.acceptsConcurrent?.(room,event,data.rev)));
      check(current, 'La mesa ha cambiado. Inténtalo de nuevo.');
      action(room, player, data, receivedAt);
      room.rev++;
    };
  }
  return simpleGame({
    maxPlayers: rules.maxPlayers,
    maxName: 24,
    player: name => ({ id: randomUUID(), token: randomUUID(), name, online: true }),
    remove(room, player) {
      const index = room.players.indexOf(player);
      room.players.splice(index, 1);
      if (room.host === player.id) room.host = (room.players.find(item => item.online) || room.players[0]).id;
      if (room.phase !== 'lobby' && !rules.keepPlayingAfterLeave && !rules.leave?.(room, player, index)) {
        room.phase = 'finished';
        if (rules.tick) room.deadline = null;
      }
      room.rev++;
    },
    state(room, player) {
      return {
        code: room.code, host: room.host, me: player.id, phase: room.phase, rev: room.rev,
        players: room.players.map(item => ({
          id: item.id, name: item.name, online: item.online,
          ...(room.phase === 'lobby' ? {} : rules.playerView?.(item))
        })),
        ...(room.phase === 'lobby' ? rules.lobbyView?.(room) : rules.view(room, player))
      };
    },
    winners: rules.winners,
    competitive: rules.competitive,
    tick: rules.tick,
    restore: rules.restore,
    actions: {
      start: run((room, player, data, now) => {
        check(room.phase === 'lobby' && room.host === player.id);
        check(room.players.length >= rules.minPlayers && room.players.every(item => item.online),
          'Necesitáis al menos ' + rules.minPlayers + ' jugadores conectados.');
        rules.start(room, data, now);
      }),
      reset: run((room, player) => {
        check(room.phase === 'finished' && room.host === player.id);
        room.phase = 'lobby';
      }),
      ...Object.fromEntries(Object.entries(rules.actions).map(([event, action]) => [event, run(action, event)]))
    }
  });
}

function startSymbols(expected) {
  return (room, player) => {
    if (room.host !== player.id || room.phase !== expected) throw Error('Acción no disponible.');
    if (room.players.length < 2 || room.players.some(p => !p.online)) {
      throw Error('Se necesitan al menos dos jugadores conectados.');
    }
    simbolos.start(room);
  };
}

function organAction(room, player, action) {
  const result = action();
  room.lastActor = player.id;
  return result;
}

export function createGames() {
  const frasesGame = classGame(frases.Game, {
    configureRoom: 'configure', addCustomCard: 'custom', removeCustomCard: 'removeCustom',
    startGame: 'start', submitCard: 'submit', exchangeCards: 'exchange', vote: 'vote', nextRound: 'next', restartGame: 'restart'
  }, {
    create: 'createRoom', join: 'joinRoom', resume: 'resumeRoom', leave: 'leaveRoom',
    closeMessage: message => ({ message }),
    winners: room => room.players.some(p => p.score >= room.settings.targetScore) ? leading(room.players) : []
  });

  return {
    frases: frasesGame,
    spark: partyGame(spark), clue: partyGame(clue), orbit: partyGame(orbit), codicia: partyGame(codicia),
    'bite-chaos': partyGame(biteChaos),
    'bite-party': biteParty(simpleGame),
    'alter-ego': partyGame(alterEgo),
    duermevela: partyGame(duermevela),
    'fake-news': partyGame(fakeNews),
    'michi-club': partyGame(michiClub),
    ultima: partyGame(ultima), guindilla: partyGame(guindilla), madriguera: partyGame(madriguera),
    ahorcado: partyGame(ahorcado), 'bite-escape': partyGame(escape),
    motitas: partyGame(motitas), 'totem-relampago': partyGame(totemRelampago), 'espectro-7': partyGame(espectro),
    secuencia: classGame(secuencia.Game, {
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
      configure: 'configure', start: 'start', answer: 'answer', stop: 'stop', vote: 'vote', closeReview: 'closeReview',
      next: 'next', restart: 'restart'
    }, {
      tick(room, now = Date.now()) {
        return !room.pausedAt && room.players.some(p => p.online) && stop.Game.prototype.tick(room, now - stop.GRACE_MS);
      },
      winners: room => leading(room.players)
    }),
    simbolos: simpleGame({
      maxPlayers: 8, maxName: 24, player: simbolos.player,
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
      actions: { start: startSymbols('lobby'), restart: startSymbols('finished'), hit: simbolos.hit },
      winners: room => room.winner ? [room.winner] : []
    }),
    organos: simpleGame({
      maxPlayers: 6, maxName: 20,
      player: name => ({ id: randomUUID(), token: randomUUID(), name, online: true, hand: [], body: [] }),
      state(r, p) {
        return {
          code: r.code, host: r.host, me: p.id, phase: r.phase, turn: r.players[r.turn]?.id,
          players: r.players.map(q => ({
            id: q.id, name: q.name, online: q.online, body: q.body, count: q.hand.length, healthy: organos.healthy(q)
          })),
          hand: p.hand,
          options: r.phase === 'play' && r.players[r.turn] === p
            ? Object.fromEntries(p.hand.map(c => [c.id, organos.targets(r, p, c)])) : {},
          deck: r.deck?.length || 0, discard: r.discard?.length || 0, winners: r.winners || [],
          log: r.log, seq: r.seq, actor: r.lastActor, last: r.last ?? null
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
        if (!next.hand.length) organos.draw(r, next);
      },
      actions: {
        start(d, p) {
          if (d.host !== p.id || !['lobby', 'finished'].includes(d.phase)) throw Error('No autorizado.');
          if (d.players.some(q => !q.online)) throw Error('Se necesitan todos los jugadores conectados.');
          organos.start(d);
          d.lastActor = null;
        },
        play: (r, p, d) => organAction(r, p, () => organos.play(r, p, d.id, d.index)),
        discard: (r, p, d) => organAction(r, p, () => organos.discard(r, p, d.ids))
      },
      winners: room => room.winners || []
    })
  };
}
