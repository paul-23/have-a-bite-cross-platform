import { randomUUID } from 'node:crypto';
import { createGames, titles } from './games.js';

const endings = new Set(['finished', 'won', 'lost']);
const openingEvents = new Set(['start', 'startGame', 'blind']);
const codePattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

export function mountRooms(io, store, notify, { retentionMs = 48 * 3_600_000, seatGraceMs = 90_000, tournamentsEnabled = false } = {}) {
  const games = createGames();
  const sockets = new Map();

  function save(gameId, room, options) {
    try {
      return store.commitRoom(gameId, room, options);
    } catch (error) {
      // Reload the last committed version on restart if the disk fails mid-action.
      queueMicrotask(() => { throw error; });
      throw Error('No se pudo guardar la partida.');
    }
  }

  for (const [gameId, room] of store.loadRooms()) {
    const game = games[gameId];
    if (!game) continue;
    if (Date.now() - room.activity >= retentionMs) {
      save(gameId, room, { deleted: true });
      continue;
    }
    game.rooms.set(room.code, room);
    for (const player of room.players) {
      if (player.online) game.disconnect?.(room, player);
      player.online = false;
      player.offlineAt ||= Date.now();
    }
    if (gameId === 'stop' && room.deadline) room.pausedAt ||= Math.min(Date.now(), room.deadline);
    save(gameId, room);
  }

  function emitState(gameId, room) {
    const roster = new Map(room.players.map(p => [p.id, p]));
    const profiles = new Map(room.players.filter(p => p.profile).map(p => [p.id, store.profile(p.profile)]));
    for (const player of room.players) {
      const peer = sockets.get(player.id);
      if (!peer?.connected) continue;
      const state = games[gameId].state(room, player);
      for (const publicPlayer of state.players) {
        const profile = profiles.get(publicPlayer.id);
        if (profile) {
          publicPlayer.profile = profile;
          if (!['initials', 'person'].includes(profile.avatar)) publicPlayer.avatar = profile.avatar;
        }
        const offlineAt = roster.get(publicPlayer.id)?.offlineAt;
        if (offlineAt) publicPlayer.releaseAt = offlineAt + seatGraceMs;
      }
      const winners = endings.has(room.phase) ? games[gameId].winners(room) : [];
      peer.emit('state', { ...state, tournament: tournamentsEnabled ? room.tournament || null : null, match: room.match?.id, won: winners.includes(player.id) });
    }
  }

  function transition(gameId, room, event, previousPhase, player, previousTurn) {
    const notices = [];
    let finish;
    const add = (profile, key, type, text) => notices.push({ profile, key, type, text, game: gameId, room: room.code });
    if (openingEvents.has(event) || gameId === 'dobble' && event === 'restart') {
      room.match = {
        id: randomUUID(),
        participants: Object.fromEntries(room.players.filter(p => p.profile).map(p => [p.id, p.profile])),
        eligible: room.players.filter(p => store.activeMember(p.profile, room.tournament)).map(p => p.profile)
      };
      for (const other of room.players) {
        if (other.profile && other.profile !== player?.profile) {
          add(other.profile, room.match.id + ':start', 'start', 'Ha empezado tu partida de ' + titles[gameId] + '.');
        }
      }
    }
    if (room.match && endings.has(room.phase) && !endings.has(previousPhase)) {
      const winners = new Set(games[gameId].winners(room));
      const results = new Map();
      for (const [id, profile] of Object.entries(room.match.participants)) {
        const won = winners.has(id) || results.get(profile) === true;
        results.set(profile, won);
      }
      finish = { id: room.match.id, tournament: room.tournament, eligible: room.match.eligible, results };
      for (const [profile, won] of results) {
        add(profile, room.match.id + ':finish', 'finish', won
          ? 'Has ganado en ' + titles[gameId] + '.' : 'Ha terminado tu partida de ' + titles[gameId] + '.');
      }
    }
    if (gameId === 'virus' && room.match && room.phase === 'play') {
      const active = room.players[room.turn];
      if (active?.profile && !active.online && active.id !== previousTurn) {
        add(active.profile, room.match.id + ':turn:' + room.seq, 'turn', 'Es tu turno en Virus!');
      }
    }
    return { finish, notices };
  }

  function publish(gameId, room, options) {
    const notices = save(gameId, room, options);
    if (!options?.deleted) emitState(gameId, room);
    notices.forEach(notify);
  }

  function closePeer(game, socket, message) {
    socket.emit(game.closeEvent || 'roomClosed', game.closeMessage ? game.closeMessage(message) : message);
    delete socket.data.room;
    delete socket.data.player;
  }

  function expire(gameId, room) {
    const game = games[gameId];
    game.rooms.delete(room.code);
    save(gameId, room, { deleted: true });
    for (const player of room.players) {
      const peer = sockets.get(player.id);
      if (peer) closePeer(game, peer, 'Sala caducada por inactividad.');
      sockets.delete(player.id);
    }
  }

  for (const [gameId, game] of Object.entries(games)) {
    const namespace = io.of('/' + gameId);
    namespace.on('connection', socket => {
      const profile = store.authenticate(socket.handshake.auth.profileToken);
      const selected = tournamentsEnabled ? socket.handshake.auth.tournament : null;
      const tournament = typeof selected === 'string' && codePattern.test(selected) ? selected : null;
      let windowStart = Date.now(), count = 0;
      const maxActions = { hdp: 45, virus: 45, dobble: 150, mind: 65, stop: 150 }[gameId];
      const events = [game.create, game.join, game.resume, game.leave, 'inviteFriend', 'releaseSeat', ...Object.keys(game.actions)];
      for (const event of events) socket.on(event, (payload, ack) => {
        if (typeof ack !== 'function') return;
        try {
          if (Date.now() - windowStart >= 10_000) {
            windowStart = Date.now();
            count = 0;
          }
          if (++count > maxActions) throw Error('Demasiadas acciones. Inténtalo en unos segundos.');
          const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
          const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
          let { room, player } = socket.data;
          if ([game.create, game.join, game.resume].includes(event)) {
            const authorized = p => (typeof data.token === 'string' && p.token === data.token)
            || (data.byProfile === true && profile && p.profile === profile.id);
          if (player && event === game.resume && room.code === code && authorized(player)) {
              ack({ ok: true, code, token: player.token });
              emitState(gameId, room);
              return;
            }
            if (player) throw Error('Sal primero de la sala.');
            if (event === game.create && game.rooms.size >= 1000) throw Error('Servidor ocupado.');
            if (event !== game.create) {
              room = game.rooms.get(code);
              if (!room || Date.now() - room.activity >= retentionMs) throw Error('Sala no disponible.');
            }
            if (event === game.resume) {
              player = room.players.find(authorized);
              if (!player) throw Error('Sesión caducada.');
            } else {
              if (profile && room?.players.some(p => p.profile === profile.id)) {
                throw Error('Tu perfil ya está en esta sala. Vuelve a abrir la sesión original.');
              }
              if (event === game.create && tournament
                && !store.activeMember(profile?.id, tournament)) {
                throw Error('El torneo seleccionado ya no está disponible. Cámbialo en el lobby.');
              }
              const result = event === game.create ? game.newRoom(data) : game.joinRoom(room, data);
              room = result.r;
              player = result.p;
              if (profile) player.profile = profile.id;
              if (event === game.create && tournament) {
                room.tournament = tournament;
              }
            }
            if (room.pausedAt && room.deadline) {
              room.deadline += Date.now() - room.pausedAt;
              delete room.pausedAt;
            }
            const previous = sockets.get(player.id);
            player.online = true;
            delete player.offlineAt;
            room.activity = Date.now();
            save(gameId, room);
            if (previous && previous !== socket) closePeer(game, previous, 'Sesión abierta en otro dispositivo.');
            sockets.set(player.id, socket);
            Object.assign(socket.data, { room, player });
            ack({ ok: true, code: room.code, token: player.token });
            emitState(gameId, room);
            return;
          }

          if (!player || sockets.get(player.id) !== socket) throw Error('No estás en una sala.');
          if (event === 'inviteFriend') {
            if (room.phase !== 'lobby') throw Error('Envía invitaciones antes de empezar la partida.');
            if (!profile || player.profile !== profile.id || typeof data.friend !== 'string'
              || !store.areFriends(profile.id, data.friend)) throw Error('Elige un amigo de tu lista.');
            const currentProfile = store.profile(profile.id);
            const notice = store.saveNotice({
              profile: data.friend, key: 'invite:' + gameId + ':' + room.code + ':' + profile.id,
              type: 'invite', text: currentProfile.name + ' te invita a ' + titles[gameId] + '.',
              game: gameId, room: room.code
            });
            if (notice) notify(notice);
            ack({ ok: true });
            return;
          }

          let previousPhase = room.phase;
          const previousTurn = gameId === 'virus' ? room.players[room.turn]?.id : null;
          if (event === game.leave) {
            game.remove(room, player);
          } else if (event === 'releaseSeat') {
            const target = room.players.find(p => p.id === data.player);
            if (!target || target.online || Date.now() - target.offlineAt < seatGraceMs) {
              throw Error('Esa plaza todavía está reservada.');
            }
            const host = room.players.find(p => p.id === (room.host ?? room.hostId));
            const actingHost = host?.online || Date.now() - host?.offlineAt < seatGraceMs
              ? host : room.players.find(p => p.online);
            if (actingHost !== player) throw Error('Solo el anfitrión puede liberar una plaza.');
            game.remove(room, target);
          } else {
            if (game.tick?.(room)) {
              publish(gameId, room, transition(gameId, room, 'tick', previousPhase));
              previousPhase = room.phase;
            }
            game.actions[event](room, player, data);
          }
          room.activity = Date.now();
          const options = transition(gameId, room, event, previousPhase, player, previousTurn);
          options.deleted = !game.rooms.has(room.code);
          const notices = save(gameId, room, options);
          if (event === game.leave) {
            sockets.delete(player.id);
            delete socket.data.room;
            delete socket.data.player;
          }
          ack({ ok: true });
          if (!options.deleted) emitState(gameId, room);
          notices.forEach(notify);
        } catch (error) {
          ack({ ok: false, error: error.message });
        }
      });

      socket.on('disconnect', () => {
        const { room, player } = socket.data;
        if (!player || sockets.get(player.id) !== socket) return;
        sockets.delete(player.id);
        player.online = false;
        player.offlineAt = Date.now();
        game.disconnect?.(room, player);
        room.activity = Date.now();
        if (gameId === 'stop' && room.deadline && room.players.every(p => !p.online)) {
          room.pausedAt = Math.min(room.activity, room.deadline);
        }
        publish(gameId, room);
      });
    });
  }

  const clock = setInterval(() => {
    for (const room of games.stop.rooms.values()) {
      const previousPhase = room.phase;
      if (games.stop.tick(room)) {
        room.activity = Date.now();
        publish('stop', room, transition('stop', room, 'tick', previousPhase));
      }
    }
  }, 250).unref();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [gameId, game] of Object.entries(games)) {
      for (const room of game.rooms.values()) {
        if (now - room.activity >= retentionMs) expire(gameId, room);
      }
    }
    store.prune(now);
  }, 60_000).unref();

  return {
    activeRooms(id) {
      return Object.entries(games).flatMap(([gameId, game]) => [...game.rooms.values()].flatMap(room => {
        if (Date.now() - room.activity >= retentionMs) return [];
        const player = codePattern.test(room.code) && room.players.find(p => p.profile === id);
        return player ? [{ game: gameId, code: room.code, phase: room.phase, activity: room.activity }] : [];
      })).sort((a, b) => b.activity - a.activity);
    },
    stop() {
      clearInterval(clock);
      clearInterval(cleanup);
    }
  };
}
