import { createRoomQueue, roomKey } from './room-queue.js';
import { createRoomWriter } from './room-writer.js';
import stop from './engines/stop/game.js';
import { languageOf } from '../src/i18n/language.js';
import { localizeState, systemText, ui } from './language.js';
import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { restoreDeal } from './party/spectrum-deal.js';
import { activeChallenge, prepareSolo, progress, today } from './michi-club/solo.js';
import { adultGames, createGames, legacyGameIds, legacyTitles, roomCode, titles } from './games.js';
import { maskFields, offensiveCode, requireCleanName } from './moderation.js';
import { createTrail } from './trail.js';
import { agreed, backEvent, castVote, nextGames, playAgain, rememberStart, seat, votesOf } from './rematch.js';
import { createLimiter, deviceKey, socketAddress } from './limits.js';

class ExpiredSession extends Error {}

const endings = new Set(['finished', 'won', 'lost']);
const openingEvents = new Set(['start', 'startGame', 'blind']);
const allowsInvitations = (game, phase) => phase === 'lobby' || (game === 'secuencia' && phase === 'lost');
const pausesWhenEmpty = (game, room) => game === 'bite-escape' || game === 'stop' || game === 'michi-club' || (game === 'espectro-7' && room.mode === 'deal');
const codePattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;

const adultMessage = 'Este contenido es solo para mayores de 18 años. Confirma tu edad para continuar.';
const appBlockedMessage = 'Este contenido no está disponible en la app. Puedes jugarlo desde la web.';
const reportReasons = new Set(['harassment', 'hate', 'sexual', 'cheating', 'spam', 'name', 'photo', 'other']);
// Margen para agrupar jugadas en una escritura. Es lo máximo que podría perder una caída brusca.
const saveMs = 250, rapidSaveMs = 500;
// Tope de cada pantalla que se adjunta a un reporte.
const maxEvidence = 200_000;
const unsavedMessage = 'No se pudo guardar en este momento. Inténtalo de nuevo.';
const clip = (value, length) => typeof value === 'string' ? value.trim().slice(0, length) || null : null;

export async function mountRooms(io, store, notify, {
  retentionMs = 48 * 3_600_000, seatGraceMs = 90_000, tournamentsEnabled = false, onStorageFailure = () => {},
  onProfileChange = () => {}, onResults = () => {}, removeNotice = () => {}, onReport = () => {}, adultContentInApps = process.env.HAB_APP_ADULT_CONTENT !== '0',
  analytics, allowConnection = () => true, isVisible = () => false, gameEnabled = () => true, gameOrder = () => [], isBarred = () => false
} = {}) {
  // Crear salas sin límite permitiría llenar el servidor (AUDITORIA.md M-01): 10 cada 10 minutos por juego y perfil (o IP).
  const creations = createLimiter({ windowMs: 600_000, max: 10 });
  const invalidRooms = createLimiter({ windowMs: 60_000, max: 20 });
  const socketReports = createLimiter({ windowMs: 3_600_000, max: 20 });
  // Volver a invitar a la misma persona la avisa como mucho una vez cada medio minuto.
  const invitationRings = createLimiter({ windowMs: 30_000, max: 1 });
  const games = createGames();
  const sockets = new Map(), profiles = new Map(), admissions = new Map();
  // Keep the latest public profile while a player is still choosing a room.
  const onlineProfiles = new Map();
  function publicProfile({ id, name, username, avatar, photo, backdrop, frame }) {
    // La foto guardada solo la ven los demás si está elegida como avatar.
    return { id, name, username, avatar, photo: avatar === 'photo' ? photo : null, backdrop, frame };
  }
  const pendingDisconnects = new Map();
  function cancelDisconnect(id) {
    clearTimeout(pendingDisconnects.get(id));
    pendingDisconnects.delete(id);
  }
  // Solo es definitivo que otro proceso reclame las salas. Cualquier otro fallo
  // se queda en la sala donde ocurre y el resto del servidor sigue jugando.
  let failed = false, stopping = false;

  function fail(error) {
    if (failed) return;
    failed = true;
    onStorageFailure(error);
  }
  function report(error) {
    console.error('Fallo aislado en una sala.', error);
  }

  const trail = createTrail();
  const { enqueue, drain } = createRoomQueue();
  const writer = createRoomWriter({
    commit: (gameId, room, options) => store.commitRoom(gameId, room, options),
    onLost: fail, idleMs: saveMs,
    report(event, { game, room }, error) {
      const code = error?.code ?? '';
      if (event === 'recovered') console.warn('Guardado recuperado · ' + game + ' · ' + room.code);
      else if (event === 'delayed') console.warn('La base de datos no responde. Se reintenta el guardado · ' + game + ' · ' + room.code, code);
      else console.error('No se pudo guardar una sala · ' + game + ' · ' + room.code, error);
    }
  });
  // Esperar un guardado sin dejar colgada a la persona si la base de datos tarda.
  async function confirmed(write, ms = 9000) {
    let timer;
    const late = new Promise((_, reject) => { timer = setTimeout(() => reject(Error(unsavedMessage)), ms); });
    try { return await Promise.race([write, late]); }
    finally { clearTimeout(timer); }
  }
  const byProfile = new Map(), members = new WeakMap();
  // Only expose room metadata to the lobby, never private hands.
  function indexRoom(game, room, deleted = false) {
    for (const id of members.get(room) || []) {
      const index = byProfile.get(id);
      index?.delete(room);
      if (!index?.size) byProfile.delete(id);
    }
    members.delete(room);
    // La mesa que ha pasado a otro juego ya se encuentra por su sala nueva.
    if (deleted || room.next || !codePattern.test(room.code)) return;
    const ids = room.players.map(p => p.profile).filter(Boolean);
    members.set(room, ids);
    const summary = { game, code: room.code, phase: room.phase, activity: room.activity,
      ...(room.solo ? { solo: { ...room.solo } } : {}) };
    for (const id of ids) {
      if (!byProfile.has(id)) byProfile.set(id, new Map());
      byProfile.get(id).set(room, summary);
    }
  }

  // Rapid, same-phase input is broadcast in small batches. A transition,
  // participant change or notice always supersedes the pending broadcast.
  const broadcasts = new Map();
  function cancelBroadcast(room) {
    clearTimeout(broadcasts.get(room));
    broadcasts.delete(room);
  }
  function checkpoint(gameId, room) {
    save(gameId, room, {}, rapidSaveMs);
    if (gameId === 'simbolos') return emitState(gameId, room);
    if (broadcasts.has(room)) return;
    broadcasts.set(room, setTimeout(() => {
      try { emitState(gameId, room); }
      catch (error) { report(error); }
    }, 35));
  }

  // La mesa no espera al disco: aquí solo se apunta el guardado. Los avisos
  // y los resultados salen cuando la base de datos los ha confirmado.
  function save(gameId, room, options = {}, delay) {
    if (options.deleted) cancelBroadcast(room);
    indexRoom(gameId, room, options.deleted);
    analytics?.committed(gameId, room, options.deleted);
    const write = writer.save(gameId, room, options, delay);
    if (options.notices?.length || options.finish || options.deleted || options.expireInvitations || options.joinedProfile || options.invitation) {
      write.then(({ notices, removed }) => {
        removed.forEach(removeNotice);
        if (options.finish) for (const id of options.finish.results.keys()) onResults(id);
        notices.forEach(notify);
      }).catch(() => {}); // El guardado ya ha registrado su propio fallo.
    }
    return write;
  }

  function closedMatch(room) {
    if (!room.match || room.match.outcome || endings.has(room.phase) || room.phase === 'lobby') return undefined;
    return {
      id: room.match.id, tournament: room.tournament,
      results: new Map(Object.values(room.match.participants).map(profile => [profile, null]))
    };
  }

  await store.claimRoomWriter(legacyGameIds, legacyTitles, titles);
  const expired = [];
  for (const [gameId, room] of await store.loadRooms()) {
    const game = games[gameId];
    if (!game) continue;
    analytics?.committed(gameId, room, false, true);
    if (Date.now() - room.activity >= retentionMs) {
      const finish = closedMatch(room);
      if (finish) await save(gameId, room, { deleted: true, finish });
      else expired.push([gameId, room.code]);
      continue;
    }
    game.restore?.(room);
    game.rooms.set(room.code, room);
    for (const player of room.players) {
      if (player.online) game.disconnect?.(room, player);
      player.online = false;
      player.offlineAt ||= Date.now();
    }
    if (pausesWhenEmpty(gameId, room) && room.phase === 'review') {
      if (gameId === 'stop' && Object.keys(room.ballots || {}).length) room.reviewAfter ??= Date.now() + 90_000;
      room.deadline = null;
      delete room.pausedAt;
    } else if (room.deadline) {
      // El tiempo que el servidor ha estado parado no cuenta para ninguna ronda.
      room.pausedAt ||= Math.min(room.activity ?? Date.now(), room.deadline);
    }
    if (gameId === 'espectro-7') restoreDeal(room, Date.now());
    indexRoom(gameId, room);
  }
  for (let offset = 0; offset < expired.length; offset += 100) {
    await store.deleteRooms(expired.slice(offset, offset + 100));
  }
  const staleInvitations = (await store.invitedRooms()).filter(({ game, room }) => {
    const active = Object.hasOwn(games, game) && games[game].rooms.get(room);
    return !active || !allowsInvitations(game, active.phase);
  });
  for (let offset = 0; offset < staleInvitations.length; offset += 100) {
    await store.expireInvitedRooms(staleInvitations.slice(offset, offset + 100));
  }

  function resumeClock(room, now) {
    if (!room.pausedAt || !room.deadline) return;
    const elapsed = now - room.pausedAt;
    room.deadline += elapsed;
    if (room.duelEndsAt) room.duelEndsAt += elapsed;
    if (room.challenge?.playAt) {
      room.challenge.playAt += elapsed;
      room.challenge.endAt += elapsed;
    }
    delete room.pausedAt;
  }

  // Devuelve null cuando ya se conocen todos los perfiles de la sala.
  function loadProfiles(room) {
    const missing = [...new Set(room.players.map(p => p.profile).filter(id => id && !profiles.has(id)))];
    if (!missing.length) return null;
    return store.profiles(missing).then(accounts => {
      for (const profile of accounts) {
        // An edit may have arrived while the database was reading this roster.
        if (!profiles.has(profile.id)) profiles.set(profile.id, publicProfile(profile));
      }
    }, () => {});
  }

  // La sala a la que ha pasado esta mesa, mientras siga existiendo.
  const movedTo = room => room.next && games[room.next.game]?.rooms.get(room.next.code);
  function againView(gameId, room) {
    const present = room.players.filter(p => p.online), peers = present.map(p => sockets.get(p.id)).filter(Boolean);
    // Las apps que aún no saben cambiar de juego se quedarían atrás: con alguna en la mesa solo se ofrece la revancha.
    const able = peers.length > 0 && peers.every(peer => peer.data.moves);
    const adult = present.every(p => p.adult) && (adultContentInApps || peers.every(peer => !peer.data.app));
    return { votes: votesOf(room), room: !!backEvent(gameId, games[gameId]),
      games: able ? nextGames(gameId, present.length, { enabled: gameEnabled, order: gameOrder(), adult }) : [] };
  }
  // Quien no estaba mirando cuando la mesa cambió de juego la sigue al volver.
  function follow(room, player, socket) {
    if (movedTo(room)) socket.emit('hab:next', { game: room.next.game, code: room.next.code, token: room.next.seats[player.id] ?? null });
  }

  // Lo que ve una persona de su mesa: es lo que recibe su pantalla y lo que se guarda en un reporte.
  function viewOf(gameId, room, player, language) {
    const roster = new Map(room.players.map(p => [p.id, p]));
    const state = games[gameId].state(room, player);
    localizeState(state, language);
    state.roomLanguage = room.language || 'es';
    if (gameId === 'stop' && room.phase === 'lobby') state.categoryOptions = stop.CATEGORIES.map(ui(room.language));
    for (const publicPlayer of state.players) {
      const profile = profiles.get(roster.get(publicPlayer.id)?.profile);
      if (profile) {
        publicPlayer.profile = profile;
        if (!['photo', 'initials', 'person'].includes(profile.avatar)) publicPlayer.avatar = profile.avatar;
      }
      const offlineAt = roster.get(publicPlayer.id)?.offlineAt;
      if (offlineAt) publicPlayer.releaseAt = offlineAt + seatGraceMs;
    }
    const winners = endings.has(room.phase) && room.match?.outcome !== 'closed' ? games[gameId].winners(room) : [];
    return { ...state, ...(endings.has(room.phase) && !room.solo && !movedTo(room) ? { again: againView(gameId, room) } : {}),
      tournament: tournamentsEnabled ? room.tournament || null : null, match: room.match?.id, invitationWindow: room.invitationWindow,
      canInvite: allowsInvitations(gameId, room.phase), invitedFriends: room.invitations?.[player.profile] || [],
      matchClosed: room.match?.outcome === 'closed', won: winners.includes(player.id) };
  }

  function emitState(gameId, room, recipient) {
    if (!recipient) cancelBroadcast(room);
    for (const player of recipient ? [recipient] : room.players) {
      const peer = sockets.get(player.id);
      if (peer?.connected) peer.emit('state', viewOf(gameId, room, player, peer.data.language));
    }
  }

  // Anfitrión efectivo: el anfitrión, o el primer jugador conectado si lleva demasiado tiempo desconectado.
  function actingHost(room) {
    const host = room.players.find(p => p.id === (room.host ?? room.hostId));
    return host?.online || Date.now() - host?.offlineAt < seatGraceMs ? host : room.players.find(p => p.online);
  }

  function turnPlayer(game, room) {
    if (game === 'motitas' && room.phase === 'collect') return room.players.find(p => p.id === room.order[room.turn]);
    if (game === 'espectro-7' && room.phase === 'deal') {
      return room.effect ? room.players.find(p => p.id === room.effect.id) : room.players[room.turn];
    }
    if ((game === 'organos' || game === 'spark' || game === 'ultima' || game === 'guindilla' || game === 'madriguera') && room.phase === 'play') return room.players[room.turn];
    // En persona la mesa está junta: solo se avisa del turno cuando se juega en línea.
    if (game === 'duermevela' && room.phase === 'dream' && room.settings.mode === 'online') return room.players.find(p => p.id === room.dreamer);
    if (game === 'alter-ego' && room.phase === 'play' && room.settings.mode === 'online') return room.players.find(p => p.id === room.order[room.turn]);
  }

  async function transition(gameId, room, event, previousPhase, player, previousTurn, departed) {
    const notices = [];
    let finish;
    if (allowsInvitations(gameId, room.phase) && room.phase !== previousPhase) {
      room.invitations = {};
      room.invitationWindow = randomUUID();
    }
    const add = (profile, key, type, text) => {
      if (!isVisible(profile)) notices.push({ profile, key, type, text, game: gameId, room: room.code });
    };
    if (openingEvents.has(event) || gameId === 'simbolos' && event === 'restart') {
      const eligible = room.tournament && tournamentsEnabled
        ? (await Promise.all(room.players.map(async p => await store.activeMember(p.profile, room.tournament).catch(() => false) ? p.profile : null))).filter(Boolean)
        : [];
      room.match = {
        id: randomUUID(),
        at: Date.now(),
        participants: Object.fromEntries(room.players.filter(p => p.profile).map(p => [p.id, p.profile])),
        eligible
      };
      for (const other of room.players) {
        if (other.profile && other.profile !== player?.profile) {
          add(other.profile, room.match.id + ':start', 'start', 'Ha empezado tu partida de ' + titles[gameId] + '.');
        }
      }
    }
    if (room.match && !room.match.outcome && previousPhase !== 'lobby' && !endings.has(previousPhase)) {
      const completed = !departed && endings.has(room.phase);
      const closed = departed && (room.phase === 'lobby' || endings.has(room.phase) || !games[gameId].rooms.has(room.code));
      if (completed || closed || departed) {
        const winners = new Set(completed ? games[gameId].winners(room) : []);
        const competitive = completed && (games[gameId].competitive?.(room) ?? true);
        const results = new Map();
        for (const [id, profile] of Object.entries(room.match.participants)) {
          if (completed || closed) results.set(profile, closed ? null : competitive
            ? winners.has(id) || results.get(profile) === true : 'played');
          else if (id === departed.id) results.set(profile, null);
        }
        finish = { id: room.match.id, tournament: room.tournament, eligible: room.match.eligible, results };
        if (completed || closed) {
          room.match.outcome = completed ? 'completed' : 'closed';
          for (const [profile, won] of results) {
            add(profile, room.match.id + ':finish', 'finish', won === null
              ? 'Se ha cerrado tu partida de ' + titles[gameId] + '.'
              : (won === true ? 'Has ganado en ' : 'Ha terminado tu partida de ') + titles[gameId] + '.');
          }
        }
        if (departed) delete room.match.participants[departed.id];
      }
    }
    const active = turnPlayer(gameId, room);
    if (room.match && active?.profile && !active.online && active.id !== previousTurn) {
      add(active.profile, room.match.id + ':turn:' + (room.seq ?? room.rev), 'turn', 'Es tu turno en ' + titles[gameId] + '.');
    }
    return { finish, notices, expireInvitations: allowsInvitations(gameId, previousPhase) && room.phase !== previousPhase };
  }

  function publish(gameId, room, options) {
    save(gameId, room, options);
    if (!options?.deleted) emitState(gameId, room);
  }

  // Una sala recién creada: código limpio y textos en el idioma de quien la abre.
  function prepareRoom(gameId, room, language) {
    const { rooms } = games[gameId];
    if (offensiveCode(room.code)) {
      rooms.delete(room.code);
      room.code = roomCode(code => rooms.has(code));
      rooms.set(room.code, room);
    }
    room.language = language;
    if (gameId === 'stop') room.settings.categories = room.settings.categories.map(ui(language));
  }

  // La mesa cambia de juego: sala nueva con la misma gente y cada pantalla salta sola a la suya.
  function moveTable(gameId, room, target, reserve) {
    const game = games[target], leader = actingHost(room), now = Date.now();
    const here = room.players.filter(p => sockets.get(p.id)?.connected).sort((a, b) => (b === leader) - (a === leader));
    if (!leader || !nextGames(gameId, here.length, { enabled: gameEnabled, adult: true }).includes(target)) throw Error('Ese juego no está disponible para esta mesa.');
    if (game.rooms.size >= 1000) throw Error('Servidor ocupado.');
    if (!creations.take(target + ':' + (leader.profile ?? leader.device ?? leader.id))) throw Error('Has creado muchas salas seguidas. Espera unos minutos.');
    const seats = {};
    let next;
    try {
      for (const player of here) {
        const { r, p } = seat(name => next ? game.joinRoom(next, { name }) : game.newRoom({ name }), player.name);
        if (!next) {
          next = r;
          prepareRoom(target, next, room.language || 'es');
          reserve(next);
        }
        // Su sitio está guardado; cuenta como presente cuando su pantalla llega.
        Object.assign(p, { online: false, offlineAt: now, device: player.device, adult: player.adult });
        if (player.profile) p.profile = player.profile;
        seats[player.id] = p.token;
        trail.add(next, p, next.players.length === 1 ? 'create' : 'join');
      }
    } catch (error) {
      if (next) game.rooms.delete(next.code);
      throw error;
    }
    next.activity = room.activity = now;
    if (room.tournament) next.tournament = room.tournament;
    if (room.kicked) next.kicked = [...room.kicked];
    room.next = { game: target, code: next.code, seats };
    delete room.again;
    save(target, next, {}, 0);
    save(gameId, room, {}, 0);
    for (const player of here) follow(room, player, sockets.get(player.id));
  }

  function closePeer(game, socket, message) {
    message = ui(socket.data.language)(message);
    if (socket.data.player) cancelDisconnect(socket.data.player.id);
    socket.emit(game.closeEvent || 'roomClosed', game.closeMessage ? game.closeMessage(message) : message);
    delete socket.data.room;
    delete socket.data.player;
  }

  // Saca a un jugador de la sala igual que si hubiera pulsado «Salir» (borrado de cuenta, expulsión…).
  // Devuelve el guardado dentro de un objeto para poder esperarlo fuera de la cola de la sala.
  async function depart(gameId, room, player, message) {
    const game = games[gameId];
    const previousPhase = room.phase;
    const previousTurn = turnPlayer(gameId, room)?.id;
    game.remove(room, player);
    room.activity = Date.now();
    const options = await transition(gameId, room, game.leave, previousPhase, null, previousTurn, player);
    options.deleted = !game.rooms.has(room.code);
    const peer = sockets.get(player.id);
    sockets.delete(player.id);
    if (peer) closePeer(game, peer, message);
    const write = save(gameId, room, options);
    if (!options.deleted) emitState(gameId, room);
    return { write };
  }

  function expire(gameId, room) {
    const game = games[gameId];
    save(gameId, room, { deleted: true, finish: closedMatch(room) });
    game.rooms.delete(room.code);
    for (const player of room.players) {
      const peer = sockets.get(player.id);
      if (peer) closePeer(game, peer, 'Sala caducada por inactividad.');
      sockets.delete(player.id);
    }
  }

  for (const [gameId, game] of Object.entries(games)) {
    // El id actual y, durante la transición, los ids anteriores (apps instaladas que aún no se han actualizado).
    const paths = [gameId, ...Object.keys(legacyGameIds).filter(old => legacyGameIds[old] === gameId)];
    for (const namespace of paths.map(path => io.of('/' + path))) {
      namespace.use((socket, next) => {
        if (!allowConnection(socket)) return next(Error('Demasiadas conexiones. Inténtalo en un minuto.'));
        // Read the account and its age confirmation in one database round trip.
        store.authenticate(socket.handshake.auth.profileToken, { includeAdult: true }).then(session => {
          socket.data.profile = session?.profile;
          socket.data.adult = socket.handshake.auth.adult === true || !!session?.adult;
          socket.data.app = ['ios', 'android'].includes(socket.handshake.auth.platform);
          next();
        }).catch(() => next(Error('No se pudo consultar el perfil. Inténtalo de nuevo.')));
      });
      namespace.on('connection', socket => {
        analytics?.watch(socket, gameId);
        const profile = socket.data.profile;
        if (profile) {
          if (!profiles.has(profile.id)) profiles.set(profile.id, publicProfile(profile));
          onlineProfiles.set(profile.id, (onlineProfiles.get(profile.id) || 0) + 1);
          socket.once('disconnect', () => {
            const remaining = onlineProfiles.get(profile.id) - 1;
            if (remaining) onlineProfiles.set(profile.id, remaining);
            else onlineProfiles.delete(profile.id);
          });
        }
        const caller = profile?.id ?? socketAddress(socket);
        const language = languageOf(socket.handshake.auth.language);
        socket.data.language = language;
        socket.data.moves = socket.handshake.auth.moves === true;
        const device = socket.data.device = deviceKey(socket.handshake.auth.device);
        const t = ui(language);
        const selected = tournamentsEnabled ? socket.handshake.auth.tournament : null;
        const tournament = typeof selected === 'string' && codePattern.test(selected) ? selected : null;
        let windowStart = Date.now(), count = 0;
        // El pulso no escribe en disco ni espera a otros turnos. La instantánea sí
        // respeta la cola para que nunca salga un estado sin confirmar.
        let lastSync = 0;
        socket.on('hab:probe', (code, ack) => {
          if (typeof ack !== 'function') return;
          const { room, player } = socket.data;
          ack({ ok: !failed && !stopping });
          if (!code || Date.now() - lastSync < 1000 || failed || stopping) return;
          lastSync = Date.now();
          if (!player) return socket.emit('hab:resync');
          if (code !== room.code) return;
          void enqueue(roomKey(room), () => {
            if (!failed && !stopping && socket.connected && sockets.get(player.id) === socket) {
              emitState(gameId, room, player);
            }
          }).catch(report);
        });
        const maxActions = { frases: 45, organos: 45, simbolos: 150, secuencia: 65, stop: 150, 'bite-escape': 150 }[gameId] ?? 60;
        const events = [game.create, game.join, game.resume, game.leave, 'inviteFriend', 'releaseSeat', 'kickPlayer', 'reportPlayer', 'again', 'playAgain',
          'confirmAdult', ...Object.keys(game.actions)];
        if (gameId === 'michi-club') events.push('progress', 'ranking');
        const adultContentAllowed = () => adultContentInApps || !socket.data.app;
        for (const event of events) socket.on(event, (payload, ack) => {
          if (typeof ack !== 'function') return;
          const receivedAt = Date.now();
          if (receivedAt - windowStart >= 10_000) {
            windowStart = receivedAt;
            count = 0;
          }
          if (++count > maxActions) {
            ack({ ok: false, error: t('Demasiadas acciones. Inténtalo en unos segundos.') });
            return;
          }
          const data = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
          const code = typeof data.code === 'string' ? data.code.trim().toUpperCase() : '';
          const entering = [game.create, game.join, game.resume].includes(event);
          if (admissions.has(socket)) return ack({ ok: false, error: t('Espera un instante.') });
          if (event === game.join && invalidRooms.blocked(caller)) {
            return ack({ ok:false, error:t('Demasiados intentos. Prueba en unos minutos.') });
          }
          const targetRoom = socket.data.room || (entering && event !== game.create && game.rooms.get(code));
          const ranked = gameId === 'michi-club' && event === game.create && profile && ['level','daily'].includes(data.solo);
          const resource = targetRoom ? roomKey(targetRoom) : ranked ? 'solo:' + profile.id : socket;
          const task = enqueue(resource, async reserve => {
            if (!socket.connected || stopping) return;
            try {
              if (failed) throw Error('Vuelve a conectarte para recuperar la partida.');
              let { room, player } = socket.data;
              if (room && room !== targetRoom) throw Error('Esa acción ya no está disponible.');
              if (gameId === 'michi-club' && event === 'progress') {
                ack({ ok: true, ...await progress(store, profile, receivedAt) });
                return;
              }
              if (gameId === 'michi-club' && event === 'ranking') {
                const day = data.daily === true ? today(receivedAt).day : '';
                const stage = !day && Number.isSafeInteger(data.level) && data.level > 0 ? data.level : 0;
                ack({ ok: true, rows: await store.michiRanking(profile?.id, day, stage) });
                return;
              }
              if (entering) {
                const authorized = p => (typeof data.token === 'string' && p.token === data.token)
                || (data.byProfile === true && profile && p.profile === profile.id);
                if (event !== game.resume && adultGames.has(gameId)) {
                  if (!adultContentAllowed()) throw Error(appBlockedMessage);
                  if (!socket.data.adult) throw Error(adultMessage);
                }
                if (player && event === game.resume && room.code === code && authorized(player)) {
                  ack({ ok: true, code, token: player.token });
                  emitState(gameId, room, player);
                  follow(room, player, socket);
                  return;
                }
                if (player) throw Error('Sal primero de la sala.');
                if (isBarred(device, profile?.id)) throw Error('Este dispositivo no puede jugar por incumplir las normas de la comunidad.');
                const activeSolo = gameId === 'michi-club' && event === game.create
                  ? activeChallenge(game.rooms, profile, data, receivedAt, retentionMs) : null;
                if (event === game.create && !gameEnabled(gameId)) throw Error('Este juego está desactivado temporalmente.');
                if (event === game.create && !activeSolo && game.rooms.size >= 1000) throw Error('Servidor ocupado.');
                if (event === game.create && !activeSolo && !creations.take(gameId + ':' + (profile?.id ?? socketAddress(socket)))) {
                  throw Error('Has creado muchas salas seguidas. Espera unos minutos.');
                }
                if (event !== game.create) {
                  room = game.rooms.get(code);
                  if (!room || room !== targetRoom || Date.now() - room.activity >= retentionMs) throw new ExpiredSession('Sala no disponible.');
                }
                // Si la app perdió su almacenamiento local, volver a pegar el código
                // con la misma cuenta recupera la plaza, incluso con la partida empezada.
                const ownSeat = event === game.join && profile && !room.solo
                  ? room.players.find(p => p.profile === profile.id) : null;
                if (ownSeat) {
                  player = ownSeat;
                } else if (activeSolo) {
                  room = activeSolo;
                  player = room.players[0];
                } else if (event === game.resume) {
                  player = room.players.find(authorized);
                  if (!player) throw new ExpiredSession('Sesión caducada.');
                  if (room.solo?.ranked && player.profile !== profile?.id) {
                    ack({ok:false, error:t('Perfil no válido.'), requiresProfile:true});
                    return;
                  }
                } else {
                  requireCleanName(data.name, 'Ese apodo no está permitido. Elige otro.');
                  if (room?.kicked?.some(id => id === profile?.id || id === device)) throw Error('El anfitrión te ha expulsado de esta sala.');
                  if (room && profile && await store.blockedAmong(profile.id, room.players.map(p => p.profile))) {
                    throw Error('No puedes unirte a esta sala.');
                  }
                  if (event === game.create && tournament
                    && !await store.activeMember(profile?.id, tournament)) {
                    throw Error('El torneo seleccionado ya no está disponible. Cámbialo en el lobby.');
                  }
                  if (room?.solo) throw Error('Sala no disponible.');
                  const solo = gameId === 'michi-club' && event === game.create && data.solo
                    ? await prepareSolo(store, profile, data, receivedAt) : null;
                  const result = event === game.create ? game.newRoom(data) : game.joinRoom(room, data);
                  room = result.r;
                  if (event === game.create) prepareRoom(gameId, room, language);
                  player = result.p;
                  if (profile) player.profile = profile.id;
                  if (solo) room.solo = solo;
                  if (event === game.create) reserve(room);
                  if (solo) {
                    game.actions.start(room, player, { rev: room.rev, size: solo.size }, receivedAt);
                    await transition(gameId, room, 'start', 'lobby', player);
                  }
                  if (event === game.create && tournament && !solo) {
                    room.tournament = tournament;
                  }
                }
                resumeClock(room, Date.now());
                const previous = sockets.get(player.id);
                player.adult ||= !!socket.data.adult;
                player.device = device;
                player.online = true;
                delete player.offlineAt;
                if (event === game.join && profile && room.invitations) {
                  // Ya ha entrado: si más tarde sale, se le puede volver a invitar.
                  for (const [sender, friends] of Object.entries(room.invitations)) {
                    room.invitations[sender] = friends.filter(friend => friend !== profile.id);
                  }
                }
                room.activity = Date.now();
                if (event === game.create && room.solo && !activeSolo) {
                  // Un intento clasificado suma en el marcador: solo empieza si ha quedado apuntado.
                  try { await store.commitRoom(gameId, room, { newSolo: true }); }
                  catch (error) {
                    game.rooms.delete(room.code);
                    if (error.code === 'ROOM_WRITER_LOST') fail(error);
                    else save(gameId, room, { deleted: true });
                    throw Error(unsavedMessage);
                  }
                }
                save(gameId, room, { joinedProfile: event === game.join ? profile?.id : null }, 0);
                // Las fotos no retrasan la entrada: si tardan, llegan en el siguiente estado.
                const faces = loadProfiles(room);
                const complete = !faces || await Promise.race([faces.then(() => true), sleep(400, false)]);
                if (previous && previous !== socket) {
                  previous.emit('hab:handoff', room.code);
                  closePeer(game, previous, 'Sesión abierta en otro dispositivo.');
                }
                sockets.set(player.id, socket);
                Object.assign(socket.data, { room, player });
                if (event !== game.resume) trail.add(room, player, event === game.create ? 'create' : 'join');
                ack({ ok: true, code: room.code, token: player.token });
                emitState(gameId, room);
                follow(room, player, socket);
                if (!complete) void faces.then(() => { if (game.rooms.get(room.code) === room) emitState(gameId, room); }).catch(report);
                return;
              }

              if (!player || sockets.get(player.id) !== socket) throw Error('No estás en una sala.');
              if (room.solo && !['guess', game.leave].includes(event)) throw Error('Esa acción ya no está disponible.');
              if (event === 'inviteFriend') {
                if (!allowsInvitations(gameId, room.phase)) throw Error('Puedes invitar a amigos cuando la sala admite jugadores.');
                if (!profile || player.profile !== profile.id || typeof data.friend !== 'string'
                  || !await store.areFriends(profile.id, data.friend)) throw Error('Elige un amigo de tu lista.');
                if (room.players.some(p => p.profile === data.friend)) throw Error('Esa persona ya está en la sala.');
                const currentProfile = profiles.get(profile.id) ?? profile;
                const key = 'invite:' + gameId + ':' + room.code + ':' + profile.id + (room.invitationWindow ? ':' + room.invitationWindow : '');
                const sent = (room.invitations ??= {})[profile.id] ??= [];
                const rings = invitationRings.take(key + ':' + data.friend);
                if (sent.includes(data.friend)) {
                  // Repetir una invitación pendiente vuelve a avisar, sin duplicarla en la bandeja.
                  const pending = await store.sentInvitation(data.friend, key);
                  if (pending || !rings) {
                    ack({ ok: true });
                    if (pending && rings) notify(pending);
                    return;
                  }
                } else sent.push(data.friend);
                save(gameId, room, { notices: [{
                  profile: data.friend, key, type: 'invite', text: currentProfile.name + ' te invita a ' + titles[gameId] + '.',
                  game: gameId, room: room.code
                }] });
                ack({ ok: true });
                emitState(gameId, room);
                return;
              }

              if (event === 'confirmAdult') {
                socket.data.adult = true;
                player.adult = true;
                if (profile) void store.confirmAdult(profile.id).catch(() => {});
                save(gameId, room);
                ack({ ok: true });
                emitState(gameId, room);
                return;
              }
              if (gameId === 'bite-party') {
                const spicy = event === 'configure' ? data.spicy === true : event === 'start' && room.settings?.spicy;
                if (spicy && !adultContentAllowed()) throw Error(appBlockedMessage);
                if (event === 'configure' && spicy && !player.adult) throw Error(adultMessage);
                const pending = event === 'start' && spicy ? room.players.filter(item => !item.adult) : [];
                if (pending.length) {
                  throw Error('Para el tono picante, todas las personas deben confirmar que son mayores de edad: ' + pending.map(item => item.name).join(', ') + '.');
                }
              }
              if (event === 'reportPlayer') {
                const target = room.players.find(p => p.id === data.player);
                if (!target || target === player) throw Error('Elige a otro jugador.');
                const limitMessage = 'Has enviado muchos reportes. Inténtalo más tarde.';
                if (!socketReports.take(caller)) throw Error(limitMessage);
                const reason = reportReasons.has(data.reason) ? data.reason : 'other';
                // Se guarda lo que veían las dos personas y lo último que pasó en la mesa, para que la revisión tenga contexto.
                const [view, targetView] = [player, target].map(person => {
                  const seen = viewOf(gameId, room, person, 'es');
                  return JSON.stringify(seen).length <= maxEvidence ? seen : null;
                });
                const created = await onReport({
                  reporter: profile?.id ?? null, target: target.profile ?? null, game: gameId, room: room.code,
                  player: target.id, device: target.device ?? null, trail: JSON.stringify(trail.of(room)),
                  kind: reason === 'photo' ? 'photo' : 'player', reason, details: clip(data.details, 500),
                  content: JSON.stringify({ name: target.name, reporterName: player.name, view, targetView })
                });
                if (created === null) throw Error(limitMessage);
                ack({ ok: true });
                return;
              }

              if (event === 'again' || event === 'playAgain') {
                if (!endings.has(room.phase) || movedTo(room)) throw Error('Esa acción ya no está disponible.');
                delete room.next;
                const choice = typeof data.game === 'string' ? data.game : null;
                if (choice !== null && choice !== gameId && !againView(gameId, room).games.includes(choice)) {
                  throw Error('Ese juego no está disponible para esta mesa.');
                }
                let chosen = choice;
                if (event === 'again') {
                  castVote(room, player, choice);
                  chosen = agreed(room);
                } else if (actingHost(room) !== player || !choice) throw Error('Solo el anfitrión puede hacerlo.');
                room.activity = Date.now();
                if (chosen && chosen !== gameId) {
                  moveTable(gameId, room, chosen, reserve);
                  ack({ ok: true });
                  return;
                }
                if (!chosen) {
                  save(gameId, room);
                  ack({ ok: true });
                  emitState(gameId, room);
                  return;
                }
                const ended = room.phase;
                const done = playAgain(gameId, game, room, receivedAt);
                delete room.again;
                trail.add(room, player, done, undefined, receivedAt);
                const options = await transition(gameId, room, done, ended, player);
                ack({ ok: true });
                publish(gameId, room, options);
                return;
              }

              let previousPhase = room.phase;
              const previousTurn = turnPlayer(gameId, room)?.id;
              let departed, kicked;
              if (event === game.leave) {
                departed = player;
                game.remove(room, player);
              } else if (event === 'releaseSeat') {
                const target = room.players.find(p => p.id === data.player);
                if (!target || target.online || Date.now() - target.offlineAt < seatGraceMs) {
                  throw Error('Esa plaza todavía está reservada.');
                }
                if (actingHost(room) !== player) throw Error('Solo el anfitrión puede liberar una plaza.');
                departed = target;
                game.remove(room, target);
              } else if (event === 'kickPlayer') {
                const target = room.players.find(p => p.id === data.player);
                if (!target || target === player) throw Error('Elige a otro jugador.');
                if (actingHost(room) !== player) throw Error('Solo el anfitrión puede expulsar jugadores.');
                departed = kicked = target;
                // Quien ha sido expulsado no puede volver a esta sala con su perfil ni, si no tiene, desde su dispositivo.
                const barred = target.profile ?? target.device;
                if (barred) (room.kicked ??= []).push(barred);
                game.remove(room, target);
              } else {
                if (game.tick?.(room, receivedAt)) {
                  publish(gameId, room, await transition(gameId, room, 'tick', previousPhase, null, previousTurn));
                  previousPhase = room.phase;
                }
                // Los textos libres pasan por el filtro de palabras (en los juegos +18 solo se tapa el odio).
                const done = trail.read(room, player, data);
                game.actions[event](room, player, maskFields(data, { adult: adultGames.has(gameId) }), receivedAt);
                if (event === 'start') rememberStart(room, data);
                trail.add(room, player, event, done, receivedAt);
              }
              if (departed) trail.add(room, departed, kicked ? 'kicked' : 'leave');
              room.activity = Date.now();
              const options = await transition(gameId, room, event, previousPhase, player, previousTurn, departed);
              options.deleted = !game.rooms.has(room.code);
              const rapid = (gameId === 'stop' && event === 'answer')
                || (gameId === 'bite-chaos' && event === 'lock')
                || (gameId === 'simbolos' && event === 'hit');
              if (rapid && previousPhase === room.phase && !options.finish && !options.notices.length
                && !options.deleted && !options.expireInvitations) {
                ack({ ok: true });
                checkpoint(gameId, room);
                return;
              }
              const write = save(gameId, room, options);
              // El marcador individual se consulta nada más terminar: debe estar ya apuntado.
              if (room.solo && options.finish) await confirmed(write, 4000).catch(() => {});
              if (event === game.leave) {
                sockets.delete(player.id);
                delete socket.data.room;
                delete socket.data.player;
              }
              if (kicked) {
                const peer = sockets.get(kicked.id);
                sockets.delete(kicked.id);
                if (peer) closePeer(game, peer, 'El anfitrión te ha expulsado de la sala.');
              }
              ack({ ok: true });
              if (!options.deleted) emitState(gameId, room);
            } catch (error) {
              // Solo una sala inexistente o una credencial revocada invalidan la copia local.
              if (event === game.join && error instanceof ExpiredSession) invalidRooms.take(caller);
              const expired = event === game.resume && error instanceof ExpiredSession;
              ack({ ok: false, error: systemText(error.message, t), ...(expired ? { expired: true } : {}) });
            }
          });
          if (entering) {
            admissions.set(socket, task);
            task.finally(() => admissions.delete(socket)).catch(report);
          } else task.catch(report);
        });

        function markOffline() {
          const { room, player } = socket.data;
          if (failed || stopping || !player || sockets.get(player.id) !== socket) return;
          cancelDisconnect(player.id);
          sockets.delete(player.id);
          player.online = false;
          player.offlineAt = Date.now();
          game.disconnect?.(room, player);
          room.activity = Date.now();
          if (pausesWhenEmpty(gameId, room) && room.deadline && room.players.every(p => !p.online)) {
            room.pausedAt = Math.min(room.activity, room.deadline);
          }
          publish(gameId, room);
        }

        socket.on('disconnect', async reason => {
          if (admissions.has(socket)) await admissions.get(socket).catch(() => {});
          if (!socket.data.room) return;
          const key = roomKey(socket.data.room);
          void enqueue(key, () => {
            const { room, player } = socket.data;
            if (failed || stopping || !player || sockets.get(player.id) !== socket) return;
            // Solo una pérdida de transporte durante una partida compartida.
            // No retrasar Salir, Guardar y volver, el cierre de sesión ni la pausa en solitario.
            const briefDrop = ['transport close','transport error'].includes(reason)
              && room.phase !== 'lobby' && !endings.has(room.phase)
              && room.players.some(other => sockets.get(other.id)?.connected);
            if (!briefDrop) return markOffline();
            pendingDisconnects.set(player.id, setTimeout(() => {
              void enqueue(key, markOffline).catch(report);
            }, Math.min(8000, seatGraceMs)).unref());
          }).catch(report);
        });
      });
    }
  }

  const timedGames = Object.entries(games).filter(([, game]) => game.tick);
  const ticking = new Set(), troubled = new WeakMap();
  const clock = setInterval(() => {
    const now = Date.now();
    if (failed) return;
    for (const [gameId, game] of timedGames) {
      for (const room of game.rooms.values()) {
        if (ticking.has(room) || !room.deadline || room.deadline > now || room.pausedAt ||
            !room.players.some(p => p.online) || troubled.get(room) > now) continue;
        ticking.add(room);
        void enqueue(roomKey(room), async () => {
          if (failed || stopping || game.rooms.get(room.code) !== room || room.pausedAt ||
              !room.players.some(p => p.online)) return;
          const previousPhase = room.phase;
          const previousTurn = turnPlayer(gameId, room)?.id;
          if (game.tick(room, now)) {
            room.activity = Date.now();
            publish(gameId, room, await transition(gameId, room, 'tick', previousPhase, null, previousTurn));
          }
        }).catch(error => {
          // Una mesa con un fallo no debe repetirlo cuatro veces por segundo.
          troubled.set(room, Date.now() + 10_000);
          report(error);
        }).finally(() => ticking.delete(room));
      }
    }
  }, 250).unref();

  let maintenance;
  const cleanup = setInterval(() => {
    if (failed || maintenance) return;
    const now = Date.now();
    const stale = room => now - room.activity >= retentionMs ||
      ((room.phase === 'lobby' || room.next) && now - room.activity >= 2 * 3_600_000 && room.players.every(p => !p.online));
    const tasks = [];
    for (const [gameId, game] of Object.entries(games)) {
      for (const room of game.rooms.values()) {
        if (stale(room)) tasks.push(enqueue(roomKey(room), async () => {
          if (!failed && !stopping && game.rooms.get(room.code) === room && stale(room)) expire(gameId, room);
        }));
      }
    }
    maintenance = Promise.allSettled(tasks).then(async () => {
      const present = new Set(onlineProfiles.keys());
      for (const game of Object.values(games)) {
        for (const room of game.rooms.values()) for (const player of room.players) present.add(player.profile);
      }
      for (const id of profiles.keys()) if (!present.has(id)) profiles.delete(id);
      if (!failed) await store.prune(now);
    }).catch(() => console.warn('Se aplazó la limpieza de la base de datos.')).finally(() => { maintenance = null; });
  }, 60_000).unref();

  return {
    get healthy() { return !failed; },
    get delayedSaves() { return writer.delayed; },
    // Salas en memoria y jugadores sentados, para el estado del servidor en la administración.
    get loaded() {
      let rooms = 0, seats = 0;
      for (const game of Object.values(games)) {
        rooms += game.rooms.size;
        for (const room of game.rooms.values()) seats += room.players.length;
      }
      return { rooms, seats };
    },
    async respondInvitation(profile, id, accept) {
      if (!/^[\da-f-]{36}$/u.test(id)) return null;
      const invitation = await store.invitation(profile, id);
      if (!invitation || !Object.hasOwn(games, invitation.game)) return null;
      const gameId = invitation.game;
      const target = games[gameId].rooms.get(invitation.room);
      const answer = await enqueue(target ? roomKey(target) : invitation, async () => {
        if (failed || stopping) return null;
        const pending = await store.invitation(profile, id);
        if (!pending) return null;
        const room = games[gameId].rooms.get(pending.room);
        if (!room || room !== target || !allowsInvitations(gameId, room.phase)) {
          (await store.removeInvitation(profile, id)).forEach(removeNotice);
          return null;
        }
        if (Date.now() - room.activity >= retentionMs) {
          expire(gameId, room);
          return null;
        }
        // Aceptar no gasta la invitación: se retira al ocupar la plaza. Así un
        // corte entre medias permite volver a intentarlo desde los avisos.
        if (accept) return { room };
        // Stored invitation keys have always included the inviting profile as the fourth field.
        const sender = pending.key.split(':')[3];
        const sent = room.invitations?.[sender];
        if (sent) room.invitations[sender] = sent.filter(friend => friend !== profile);
        const write = save(gameId, room, { invitation: pending });
        emitState(gameId, room);
        return { room, write };
      });
      if (!answer) return null;
      if (answer.write) await confirmed(answer.write);
      else void store.readNotice(profile, id).catch(() => {});
      return { game: gameId, room: answer.room.code };
    },
    // Borrado, suspensión o expulsión: la persona sale de todas sus salas y desaparece de las invitaciones pendientes.
    async removeProfile(id, message = 'Tu cuenta se ha eliminado.') {
      profiles.delete(id);
      await Promise.all([...admissions].filter(([s]) => s.data.profile?.id === id).map(([, task]) => task));
      const tasks = [], writes = [];
      for (const [gameId, game] of Object.entries(games)) {
        for (const room of game.rooms.values()) tasks.push(enqueue(roomKey(room), async () => {
          if (failed || stopping || game.rooms.get(room.code) !== room) return;
          let changed = false;
          if (room.invitations) {
            changed = Object.hasOwn(room.invitations, id);
            delete room.invitations[id];
            for (const sender of Object.keys(room.invitations)) {
              const kept = room.invitations[sender].filter(friend => friend !== id);
              changed ||= kept.length !== room.invitations[sender].length;
              room.invitations[sender] = kept;
            }
          }
          const players = room.players.filter(item => item.profile === id);
          for (const player of players) {
            if (game.rooms.has(room.code)) writes.push((await depart(gameId, room, player, message)).write);
          }
          if (changed && !players.length && game.rooms.has(room.code)) {
            writes.push(save(gameId, room, {}, 0));
            emitState(gameId, room);
          }
        }));
      }
      await Promise.all(tasks);
      await confirmed(Promise.all(writes));
    },
    // Moderación de quien juega sin cuenta: solo se le puede encontrar por su plaza o por su dispositivo.
    async moderatePlayer(gameId, code, id, action) {
      const game = games[gameId], room = game?.rooms.get(code);
      if (!room) return false;
      return enqueue(roomKey(room), async () => {
        const player = room.players.find(item => item.id === id);
        if (failed || stopping || game.rooms.get(code) !== room || !player) return false;
        if (action === 'kick') {
          const barred = player.profile ?? player.device;
          if (barred) (room.kicked ??= []).push(barred);
          trail.add(room, player, 'kicked');
          await depart(gameId, room, player, 'La moderación te ha sacado de esta sala.');
        } else {
          const taken = new Set(room.players.map(item => item.name));
          for (let n = 1; ; n++) if (!taken.has('Jugador ' + n)) { player.name = 'Jugador ' + n; break; }
          save(gameId, room, {}, 0);
          emitState(gameId, room);
        }
        return true;
      });
    },
    async removeDevice(device) {
      const tasks = [];
      for (const [gameId, game] of Object.entries(games)) {
        for (const room of game.rooms.values()) {
          if (room.players.some(item => item.device === device)) tasks.push(enqueue(roomKey(room), async () => {
            for (const player of room.players.filter(item => item.device === device)) {
              if (!failed && !stopping && game.rooms.get(room.code) === room) await depart(gameId, room, player, 'Este dispositivo no puede jugar por incumplir las normas de la comunidad.');
            }
          }));
        }
      }
      await Promise.all(tasks);
    },
    updateProfile(profile) {
      const view = publicProfile(profile);
      profiles.set(view.id, view);
      onProfileChange(view);
      // A visual change must not replay a round, clear drafts or advance game timers.
      const notified = new Set();
      for (const peer of sockets.values()) {
        const { room } = peer.data;
        if (!room || notified.has(room)) continue;
        notified.add(room);
        if (!room.players.some(p => p.profile === view.id)) continue;
        for (const member of room.players) sockets.get(member.id)?.emit('hab:appearance', view);
      }
    },
    async drain() {
      await maintenance;
      await drain();
      for (const room of [...broadcasts.keys()]) cancelBroadcast(room);
      await writer.drain();
    },
    // De qué juego es un código, para entrar desde el lobby sin saberlo. Comparte el límite de intentos con la entrada a las salas.
    findRoom(code, caller) {
      if (invalidRooms.blocked(caller)) throw Error('Demasiados intentos. Prueba en unos minutos.');
      const found = Object.entries(games).find(([, game]) => game.rooms.has(code));
      if (!found) invalidRooms.take(caller);
      return found?.[0] ?? null;
    },
    // De las partidas que un dispositivo recuerda, cuáles ya no tienen su sitio. Hace falta la llave de la plaza: sin ella
    // la respuesta es la misma exista o no la sala, así que no sirve para buscar códigos.
    goneRooms(list) {
      if (failed || stopping) return [];
      const now = Date.now();
      return list.filter(({ game, code, token }) => {
        const room = Object.hasOwn(games, game) && games[game].rooms.get(code);
        return !room || now - room.activity >= retentionMs || !room.players.some(player => player.token === token);
      }).map(({ game, code }) => ({ game, code }));
    },
    async activeRooms(id) {
      const now = Date.now();
      return Array.from(byProfile.get(id)?.values() || [])
        .filter(room => now - room.activity < retentionMs)
        .sort((a, b) => b.activity - a.activity);
    },
    stop() {
      stopping = true;
      creations.stop();
      socketReports.stop();
      invalidRooms.stop();
      invitationRings.stop();
      for (const id of pendingDisconnects.keys()) cancelDisconnect(id);
      clearInterval(clock);
      clearInterval(cleanup);
    }
  };
}
