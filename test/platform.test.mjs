import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createPlatform } from '../platform/server.js';
import { openStore } from '../platform/store.js';

const remoteTestUrl = process.env.HAB_TEST_LIBSQL_HTTP;
if (remoteTestUrl && !/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(remoteTestUrl)) {
  throw Error('Usa un servidor libSQL de pruebas en localhost.');
}

async function fixture(t, options) {
  const dir = await mkdtemp(join(tmpdir(), 'hab-platform-'));
  const filename = join(dir, 'database.sqlite');
  const peers = [];
  let server, url;

  async function launch() {
    server = await createPlatform({
      filename, databaseUrl: remoteTestUrl ?? '', databaseToken: remoteTestUrl ? 'local-test' : '', ...options
    });
    server.server.listen(0, '127.0.0.1');
    await once(server.server, 'listening');
    url = 'http://127.0.0.1:' + server.server.address().port;
  }
  async function stop() {
    for (const peer of peers.splice(0)) peer.disconnect();
    await server.close();
    server = null;
  }

  await launch();
  t.after(async () => {
    if (server) await stop();
    await rm(dir, { recursive: true, force: true });
  });

  async function api(route, method = 'GET', body, token, expected = 200) {
    const headers = token ? { Authorization: 'Bearer ' + token } : {};
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(url + '/api' + route, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
    assert.equal(response.status, expected);
    if (response.status !== 204) return response.json();
  }

  async function peer(game, account, tournament) {
    const socket = connect(url + '/' + game, {
      autoConnect: false, transports: ['websocket'], auth: { profileToken: account?.token, tournament }
    });
    socket.on('state', state => { socket.state = state; });
    peers.push(socket);
    const connected = once(socket, 'connect');
    socket.connect();
    await connected;
    return socket;
  }

  return { api, peer, health: async () => (await fetch(url + '/health')).json(), async restart() { await stop(); await launch(); } };
}

async function action(socket, event, data = {}, ok = true) {
  const result = await socket.timeout(2500).emitWithAck(event, data);
  assert.equal(result.ok, ok, result.error);
  return result;
}
async function state(socket, check) {
  for (let i = 0; i < 80; i++) {
    if (socket.state && check(socket.state)) return socket.state;
    await delay(15);
  }
  assert.fail('No llegó el estado esperado para ' + socket.nsp);
}
const profile = (f, name, avatar = '🍋') => f.api('/profile', 'POST', { name, avatar });

test('un servidor conserva salas y datos privados de los cinco juegos tras reiniciar', async t => {
  const f = await fixture(t);
  assert.equal((await f.health()).storage, remoteTestUrl ? 'turso' : 'sqlite');
  const a = await profile(f, 'Ana', '🌙');
  const games = {
    hdp: { events: ['createRoom', 'joinRoom', 'startGame', 'resumeRoom'], phase: 'submit', count: 3 },
    virus: { events: ['create', 'join', 'start', 'resume'], phase: 'play', count: 2 },
    dobble: { events: ['create', 'join', 'start', 'resume'], phase: 'play', count: 2 },
    mind: { events: ['create', 'join', 'start', 'resume'], phase: 'focus', count: 2 },
    stop: { events: ['create', 'join', 'start', 'resume'], phase: 'write', count: 2 }
  };
  const rooms = await Promise.all(Object.entries(games).map(async ([game, { events, phase, count }]) => {
    const [create, join, start] = events;
    const owner = await f.peer(game, a);
    const created = await action(owner, create, { name: 'Ana' });
    for (let i = 1; i < count; i++) {
      const guest = await f.peer(game);
      await action(guest, join, { code: created.code, name: 'Jugador ' + i });
    }
    await action(owner, start);
    const snapshot = await state(owner, s => s.phase === phase);
    assert.equal(snapshot.players[0].avatar, '🌙');
    assert.ok(snapshot.players.every(p => !('token' in p) && !('hand' in p)));
    return { game, created, snapshot, resume: events[3] };
  }));
  await f.restart();
  assert.equal((await f.api('/profile', 'GET', undefined, a.token)).rooms.length, 5);
  for (const { game, created, snapshot, resume } of rooms) {
    const other = await f.peer(game);
    await action(other, resume, { code: created.code, token: 'wrong' }, false);
    const returning = await f.peer(game, a);
    await action(returning, resume, created);
    await action(returning, resume, created);
    const restored = await state(returning, s => s.phase === snapshot.phase);
    assert.equal(restored.code, snapshot.code);
    assert.equal(restored.match, snapshot.match);
    assert.equal(restored.players.filter(p => p.online).length, 1);
    if (snapshot.hand) assert.deepEqual(restored.hand, snapshot.hand);
    if (snapshot.mine) assert.deepEqual(restored.mine, snapshot.mine);
    if (snapshot.private) assert.deepEqual(restored.private, snapshot.private);
    if (game === 'stop') assert.ok(restored.deadline > Date.now());
  }
});

test('amigos reciben invitaciones y un torneo acumula marcadores de juegos diferentes', async t => {
  const f = await fixture(t, { tournamentsEnabled: true });
  const a = await profile(f, 'Alba');
  const b = await profile(f, 'Bruno', '🦊');
  const c = await profile(f, 'Celia', '🌵');
  await f.api('/friends', 'POST', { code: b.id }, a.token, 204);
  assert.equal((await f.api('/friends', 'GET', undefined, b.token))[0].id, a.id);
  const tournament = await f.api('/tournaments', 'POST', { name: 'Juegos de invierno' }, a.token);
  await f.api('/tournaments/join', 'POST', { code: tournament.code }, b.token);
  const notices = await f.peer('platform', b);

  const first = await f.peer('dobble', a, tournament.code);
  const second = await f.peer('dobble', b);
  const room = await action(first, 'create', { name: a.name });
  const noFriends = await action(first, 'inviteFriend', { friend: c.id }, false);
  assert.match(noFriends.error, /amigo/);
  const incoming = once(notices, 'notification');
  await action(first, 'inviteFriend', { friend: b.id });
  const [notice] = await incoming;
  assert.equal(notice.room, room.code);
  await action(first, 'inviteFriend', { friend: b.id });
  assert.equal((await f.api('/notifications', 'GET', undefined, b.token)).length, 1);
  await f.api('/notifications/' + notice.id + '/read', 'POST', undefined, b.token, 204);
  assert.equal((await f.api('/notifications', 'GET', undefined, b.token))[0].read, 1);

  await action(second, 'join', { code: room.code, name: b.name });
  await action(first, 'start');
  let s = await state(first, value => value.phase === 'play');
  while (s.phase === 'play') {
    const symbol = s.mine.symbols.find(item => s.central.symbols.some(other => other.symbol === item.symbol)).symbol;
    await action(first, 'hit', { rev: s.rev, card: s.mine.id, symbol });
    const rev = s.rev;
    s = await state(first, value => value.rev > rev);
  }
  assert.equal(s.won, true);

  const stopOwner = await f.peer('stop', a, tournament.code);
  const stopOther = await f.peer('stop', b);
  const stopRoom = await action(stopOwner, 'create', { name: a.name });
  await action(stopOther, 'join', { code: stopRoom.code, name: b.name });
  await action(stopOwner, 'configure', { rounds: 1 });
  await action(stopOwner, 'start');
  const round = await state(stopOwner, s => s.phase === 'write');
  for (const [index] of round.settings.categories.entries()) {
    await action(stopOther, 'answer', { index, text: round.letter + 'era', round: round.round });
  }
  await action(stopOther, 'stop', { round: round.round });
  const review = await state(stopOwner, s => s.phase === 'review');
  await action(stopOwner, 'vote', { round: review.round, reject: [] });
  await action(stopOther, 'vote', { round: review.round, reject: [] });
  assert.equal((await state(stopOther, s => s.phase === 'finished')).won, true);

  await f.restart();
  const board = await f.api('/tournaments/' + tournament.code, 'GET', undefined, a.token);
  assert.deepEqual(board.map(row => [row.name, row.played, row.points]), [['Alba', 2, 4], ['Bruno', 2, 4]]);
  const stats = (await f.api('/profile', 'GET', undefined, b.token)).stats;
  assert.deepEqual(stats.map(stat => [stat.game, stat.played, stat.wins]), [['dobble', 1, 0], ['stop', 1, 1]]);
  await f.api('/tournaments/' + tournament.code + '/finish', 'POST', undefined, b.token, 400);
  await f.api('/tournaments/' + tournament.code + '/finish', 'POST', undefined, a.token, 204);
  await f.api('/tournaments/join', 'POST', { code: tournament.code }, c.token, 400);
});

test('un perfil vinculado recupera su propia plaza y puede cederla al anfitrión tras desconectarse', async t => {
  const f = await fixture(t, { seatGraceMs: 120 });
  const a = await profile(f, 'Alba');
  const b = await profile(f, 'Bernardo');
  const owner = await f.peer('virus', a);
  const original = await f.peer('virus', b);
  const room = await action(owner, 'create', { name: a.name });
  await action(original, 'join', { code: room.code, name: b.name });
  const initial = await state(owner, s => s.players.length === 2);
  const person = initial.players.find(p => p.name === b.name);
  const candidate = await f.peer('virus');
  await action(candidate, 'resume', { code: room.code, byProfile: true }, false);
  await action(owner, 'releaseSeat', { player: person.id }, false);

  const link = await f.api('/profile/link', 'POST', undefined, b.token);
  const linked = await f.api('/profile/claim', 'POST', { code: link.code });
  assert.equal(linked.id, b.id);
  assert.notEqual(linked.token, b.token);
  await f.api('/profile/claim', 'POST', { code: link.code }, undefined, 400);

  const secondDevice = await f.peer('virus', linked);
  const replacement = once(original, 'closed');
  await action(secondDevice, 'resume', { code: room.code, byProfile: true });
  assert.match((await replacement)[0], /otro dispositivo/);
  secondDevice.disconnect();
  const reserved = await state(owner, s => s.players.some(p => p.id === person.id && !p.online));
  const until = reserved.players.find(p => p.id === person.id).releaseAt;
  await delay(Math.max(0, until - Date.now() + 10));
  await action(owner, 'releaseSeat', { player: person.id });
  await state(owner, s => s.players.length === 1);
  const moved = await f.peer('virus', linked);
  await action(moved, 'resume', { code: room.code, byProfile: true }, false);
});

test('el perfil con correo puede iniciar sesión, guardar foto y revocar un solo dispositivo', async t => {
  const f = await fixture(t);
  const email = 'ana-' + Date.now() + '@example.test';
  const a = await f.api('/profile', 'POST', {
    name: 'Ana Martín', email: '  ' + email.toUpperCase() + ' ', password: 'passphrase de prueba'
  });
  assert.equal(a.avatar, 'initials');
  await f.api('/profile/login', 'POST', { email, password: 'incorrecta' }, undefined, 401);
  const login = await f.api('/profile/login', 'POST', { email: email.toUpperCase(), password: 'passphrase de prueba' });
  assert.equal(login.id, a.id);
  assert.notEqual(login.token, a.token);
  const sharp = (await import('sharp')).default;
  const image = await sharp({ create: { width: 10, height: 10, channels: 3, background: '#604088' } }).png().toBuffer();
  const updated = await f.api('/profile/photo', 'POST', { image: image.toString('base64') }, login.token);
  assert.ok(updated.photo);
  assert.equal((await f.api('/profile', 'GET', undefined, a.token)).photo, updated.photo);
  await f.api('/profile/photo', 'POST', { image: 'abcdefghijkl' }, a.token, 400);
  await f.api('/profile/logout', 'POST', undefined, login.token, 204);
  await f.api('/profile', 'GET', undefined, login.token, 401);
  await f.api('/profile', 'GET', undefined, a.token);
  await f.api('/tournaments', 'GET', undefined, a.token, 404);
});

test('un despliegue nuevo impide que el proceso anterior sobrescriba partidas', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'hab-writer-'));
  const filename = join(dir, 'database.sqlite');
  const options = remoteTestUrl ? { databaseUrl: remoteTestUrl, databaseToken: 'local-test' } : {};
  const first = await openStore(filename, options);
  const second = await openStore(filename, options);
  const game = 'writer-test', code = 'TEST23';
  t.after(async () => {
    try { await second.deleteRooms([[game, code]]); } finally {
      first.close();
      second.close();
      await rm(dir, { recursive: true, force: true });
    }
  });

  await first.claimRoomWriter();
  await first.commitRoom(game, { code, seq: 1 });
  await second.claimRoomWriter();
  await second.commitRoom(game, { code, seq: 2 });
  await assert.rejects(first.commitRoom(game, { code, seq: 3 }), /base de datos/i);
  const saved = (await second.loadRooms()).find(([id]) => id === game);
  assert.equal(saved[1].seq, 2);
});

test('la URL y el token de Turso deben configurarse juntos', async () => {
  await assert.rejects(openStore(':memory:', { databaseUrl: 'libsql://example.turso.io' }), /juntos/);
  await assert.rejects(openStore(':memory:', { databaseToken: 'solo-para-prueba' }), /juntos/);
});
