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

  async function peer(game, account, tournament, language) {
    const socket = connect(url + '/' + game, {
      autoConnect: false, transports: ['websocket'], auth: { profileToken: account?.token, tournament, language }
    });
    socket.on('state', state => { socket.state = state; });
    peers.push(socket);
    const connected = once(socket, 'connect');
    socket.connect();
    await connected;
    return socket;
  }

  return { api, peer, page: path => fetch(url + path), health: async () => (await fetch(url + '/health')).json(), async restart() { await stop(); await launch(); } };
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

async function acceptFriend(f, sender, recipient, code = recipient.id) {
  await f.api('/friends', 'POST', { code }, sender.token, 204);
  const notices = await f.api('/notifications', 'GET', undefined, recipient.token);
  const request = notices.find(notice => notice.type === 'friend_request' && notice.sender === sender.id);
  assert.ok(request);
  await f.api('/friends/requests/' + request.id, 'POST', { accept: true }, recipient.token, 204);
}

test('un servidor conserva salas y datos privados de los juegos tras reiniciar', async t => {
  const f = await fixture(t);
  assert.equal((await f.health()).storage, remoteTestUrl ? 'turso' : 'sqlite');
  const a = await profile(f, 'Ana', '🌙');
  const games = {
    hdp: { events: ['createRoom', 'joinRoom', 'startGame', 'resumeRoom'], phase: 'submit', count: 3 },
    virus: { events: ['create', 'join', 'start', 'resume'], phase: 'play', count: 2 },
    dobble: { events: ['create', 'join', 'start', 'resume'], phase: 'play', count: 2 },
    mind: { events: ['create', 'join', 'start', 'resume'], phase: 'focus', count: 2 },
    stop: { events: ['create', 'join', 'start', 'resume'], phase: 'write', count: 2 },
    spark: { events: ['create', 'join', 'start', 'resume'], phase: 'play', count: 2 },
    clue: { events: ['create', 'join', 'start', 'resume'], phase: 'clue', count: 3 },
    orbit: { events: ['create', 'join', 'start', 'resume'], phase: 'clue', count: 2 },
    'espectro-7': { events: ['create', 'join', 'start', 'resume'], phase: 'deal', count: 2 },
    'bite-party': { events: ['create', 'join', 'start', 'resume'], phase: 'vote', count: 3 },
    'michi-club': { events: ['create', 'join', 'start', 'resume'], phase: 'play', count: 2 },
    'fake-news': { events: ['create', 'join', 'start', 'resume'], phase: 'write', count: 3 }
  };
  const rooms = await Promise.all(Object.entries(games).map(async ([game, { events, phase, count }]) => {
    const [create, join, start] = events;
    const owner = await f.peer(game, a);
    const created = await action(owner, create, { name: 'Ana' });
    for (let i = 1; i < count; i++) {
      const guest = await f.peer(game);
      await action(guest, join, { code: created.code, name: 'Jugador ' + i });
    }
    if (game === 'bite-party') await action(owner, 'configure', {
      mode: 'never', rounds: 3, spicy: false, category: 'any', level: 'chill'
    });
    await action(owner, start, { rev: created.rev ?? 0 });
    const snapshot = await state(owner, s => s.phase === phase);
    assert.equal(snapshot.players[0].avatar, '🌙');
    assert.ok(snapshot.players.every(p => !('token' in p) && !('hand' in p)));
    return { game, created, snapshot, resume: events[3] };
  }));
  await f.restart();
  assert.equal((await f.api('/profile', 'GET', undefined, a.token)).rooms.length, Object.keys(games).length);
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
    if (game === 'bite-party') assert.equal(restored.prompt, snapshot.prompt);
    if (game === 'michi-club') {
      assert.deepEqual(restored.regions, snapshot.regions);
      assert.deepEqual(restored.found, snapshot.found);
      assert.equal(restored.solution, undefined);
      assert.ok(restored.deadline > Date.now());
    }
    if (game === 'fake-news') assert.equal(restored.headline, snapshot.headline);
    if (game === 'stop') assert.ok(restored.deadline > Date.now());
    if (game === 'espectro-7') {
      assert.ok(restored.deadline > snapshot.deadline);
      assert.equal(restored.actor, snapshot.actor);
      assert.deepEqual(restored.wilds, snapshot.wilds);
      assert.deepEqual(restored.rows, snapshot.rows);
      await action(returning, 'decide', { rev: restored.rev, move: 'hit' });
      await state(returning, s => s.remaining === snapshot.remaining - 1);
    }
  }
});

test('una sesión social de Bite Party cuenta como jugada sin victoria ni derrota', async t => {
  const f = await fixture(t);
  const a = await profile(f, 'Alba');
  const host = await f.peer('bite-party', a);
  const guest = await f.peer('bite-party');
  const { code } = await action(host, 'create', { name: 'Alba' });
  await action(guest, 'join', { code, name: 'Bruno' });
  await action(host, 'configure', { mode: 'would', rounds: 3, spicy: false, category: 'any', level: 'chill' });
  await action(host, 'start');
  for (let round = 1; round <= 3; round++) {
    const snapshot = await state(host, s => s.round === round && s.phase === 'vote');
    const context = { match: snapshot.match, round, phase: 'vote' };
    await Promise.all([action(host, 'submit', { ...context, value: 0 }), action(guest, 'submit', { ...context, value: 1 })]);
    if (round < 3) await action(host, 'next', { ...context, phase: 'result' });
  }
  const final = await state(host, s => s.phase === 'finished');
  assert.equal(final.won, false);
  assert.deepEqual((await f.api('/profile', 'GET', undefined, a.token)).stats,
    [{ game: 'bite-party', played: 1, wins: 0, losses: 0, closed: 0 }]);
});

test('amigos reciben invitaciones y un torneo acumula marcadores de juegos diferentes', async t => {
  const f = await fixture(t, { tournamentsEnabled: true });
  const a = await profile(f, 'Alba');
  const b = await profile(f, 'Bruno', '🦊');
  const c = await profile(f, 'Celia', '🌵');
  await acceptFriend(f, a, b);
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

test('usuario único, invitaciones persistentes, limpieza de avisos y cierre de sesión por dispositivo', async t => {
  const f = await fixture(t);
  const a = await f.api('/profile', 'POST', { name: 'Alba', username: 'Alba_23' });
  assert.equal(a.username, 'alba_23');
  const duplicate = await f.api('/profile', 'POST', { name: 'Otra Alba', username: 'ALBA_23' }, undefined, 400);
  assert.match(duplicate.error, /ya está en uso/);
  const b = await f.api('/profile', 'POST', { name: 'Bruno', username: 'bruno_23' });
  assert.equal((await f.api('/friends/search?username=%40BRUNO_23', 'GET', undefined, a.token)).id, b.id);
  await acceptFriend(f, a, b, '@BRUNO_23');
  assert.equal((await f.api('/friends', 'GET', undefined, a.token))[0].username, 'bruno_23');
  const owner = await f.peer('virus', a);
  const room = await action(owner, 'create', { name: a.name });
  await action(owner, 'inviteFriend', { friend: b.id });
  const path = '/notifications';
  const [notice] = await f.api(path, 'GET', undefined, b.token);
  await f.api(path + '/' + notice.id, 'DELETE', undefined, a.token, 204);
  await f.api(path + '/read-all', 'POST', undefined, a.token, 204);
  assert.equal((await f.api(path, 'GET', undefined, b.token))[0].read, 0);
  await f.api(path + '/read-all', 'POST', undefined, b.token, 204);
  assert.equal((await f.api(path, 'GET', undefined, b.token))[0].read, 1);
  await f.api(path, 'DELETE', undefined, b.token, 204);
  await f.restart();
  const resumed = await f.peer('virus', a);
  await action(resumed, 'resume', room);
  assert.deepEqual((await state(resumed, s => s.code === room.code)).invitedFriends, [b.id]);
  await action(resumed, 'inviteFriend', { friend: b.id });
  assert.deepEqual((await f.api(path, 'GET', undefined, b.token)).map(item => item.id), [notice.id]);
  const link = await f.api('/profile/link', 'POST', undefined, a.token);
  const linked = await f.api('/profile/claim', 'POST', { code: link.code });
  assert.equal(linked.username, a.username);
  await f.api('/profile/claim', 'POST', { code: link.code }, undefined, 400);
  const disconnected = once(resumed, 'disconnect');
  await f.api('/profile/logout', 'POST', undefined, a.token, 204);
  await disconnected;
  await f.api('/profile', 'GET', undefined, a.token, 401);
  assert.equal((await f.api('/profile', 'GET', undefined, linked.token)).id, a.id);
});

test('una salida cuenta como partida cerrada y las victorias se registran solo al terminar', async t => {
  const f = await fixture(t, { tournamentsEnabled: true });
  const a = await profile(f, 'Alba');
  const b = await profile(f, 'Bruno');
  const first = await f.peer('dobble', a);
  const second = await f.peer('dobble', b);
  const room = await action(first, 'create', { name: a.name });
  await action(second, 'join', { code: room.code, name: b.name });
  await action(first, 'start');
  second.disconnect();
  await state(first, s => s.players.some(p => !p.online));
  assert.deepEqual((await f.api('/profile', 'GET', undefined, b.token)).stats, []);
  const returning = await f.peer('dobble', b);
  await action(returning, 'resume', { code: room.code, byProfile: true });
  await action(returning, 'leave');
  const finished = await state(first, s => s.phase === 'finished');
  assert.equal(finished.matchClosed, true);
  assert.equal(finished.won, false);
  await f.restart();
  for (const account of [a, b]) {
    assert.deepEqual((await f.api('/profile', 'GET', undefined, account.token)).stats,
      [{ game: 'dobble', played: 1, wins: 0, losses: 0, closed: 1 }]);
  }
});

test('Google valida la devolución, pide nombre de usuario y permite recuperar el mismo perfil', async t => {
  let mockSubject = 'google-account-test';
  const f = await fixture(t, { googleOptions: {
    clientId: 'test-client', clientSecret: 'test-secret', publicOrigin: 'https://test.example',
    async request(url, options) {
      if (url === 'https://oauth2.googleapis.com/token') {
        assert.match(options.body.get('code_verifier'), /^[\w-]{43}$/);
        assert.equal(options.body.get('code'), 'valid-code');
        return Response.json({ access_token: 'test-access' });
      }
      assert.equal(url, 'https://openidconnect.googleapis.com/v1/userinfo');
      assert.equal(options.headers.Authorization, 'Bearer test-access');
      return Response.json({
        sub: mockSubject, name: 'Usuario Google', email: mockSubject + '@example.test', email_verified: true
      });
    }
  } });
  assert.equal((await f.api('/config')).google, true);
  async function googleFlow(token) {
    const data = await f.api('/auth/google/start', 'POST', {}, token);
    const url = new URL(data.url);
    assert.equal(url.searchParams.get('redirect_uri'), 'https://test.example/auth/google/callback');
    assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
    assert.ok(url.searchParams.get('scope').split(' ').includes('email'));
    assert.equal((await f.api('/auth/google/complete', 'POST', { ticket: data.ticket }, token)).status, 'pending');
    const callback = '/auth/google/callback?code=valid-code&state=' + url.searchParams.get('state');
    assert.equal((await f.page(callback)).status, 200);
    assert.equal((await f.page(callback)).status, 400);
    return data.ticket;
  }
  const ticket = await googleFlow();
  assert.deepEqual(await f.api('/auth/google/complete', 'POST', { ticket }), { status: 'username', name: 'Usuario Google' });
  const request = { ticket, username: 'g_test', name: 'Usuario Google' };
  const signedIn = await f.api('/auth/google/complete', 'POST', request);
  assert.equal(signedIn.account.username, 'g_test');
  const googleEmail = 'google-account-test@example.test';
  const registration = { name: 'Duplicado', email: googleEmail, password: 'minueva-pass12' };
  const duplicate = await f.api('/profile', 'POST', registration, undefined, 400);
  assert.match(duplicate.error, /Entra con Google/);
  const googleProfile = await f.api('/profile', 'GET', undefined, signedIn.account.token);
  assert.equal(googleProfile.googleEmail, googleEmail);
  assert.equal(googleProfile.email, null);
  await f.api('/profile/credentials', 'POST', registration, signedIn.account.token);
  const withPassword = await f.api('/profile/login', 'POST', registration);
  assert.equal(withPassword.id, signedIn.account.id);
  await f.api('/auth/google/complete', 'POST', request, undefined, 400);
  await f.restart();
  const another = await googleFlow();
  assert.equal((await f.api('/auth/google/complete', 'POST', { ticket: another })).account.id, signedIn.account.id);
  const local = await profile(f, 'Perfil local');
  mockSubject = 'google-linked-test';
  const linking = await googleFlow(local.token);
  await f.api('/auth/google/complete', 'POST', { ticket: linking }, undefined, 400);
  assert.deepEqual(await f.api('/auth/google/complete', 'POST', { ticket: linking }, local.token), { status: 'linked', google: true });
  assert.equal((await f.api('/profile', 'GET', undefined, local.token)).google, true);
});

test('las solicitudes solo se resuelven desde la cuenta receptora y sobreviven a limpiar la bandeja', async t => {
  const f = await fixture(t);
  const a = await profile(f, 'Aria');
  const b = await profile(f, 'Bea');
  const c = await profile(f, 'Ciro');
  const pending = token => f.api('/notifications', 'GET', undefined, token);
  const recipient = await f.peer('platform', b);
  const live = once(recipient, 'notification');
  await f.api('/friends', 'POST', { code: b.id }, a.token, 204);
  const [notice] = await live;
  assert.equal(notice.type, 'friend_request');
  const url = '/friends/requests/' + notice.id;
  await f.api('/friends', 'POST', { code: b.id }, a.token, 204);
  await f.api('/friends', 'POST', { code: a.id }, b.token, 204);
  assert.equal((await pending(b.token)).length, 1);
  assert.deepEqual(await pending(a.token), []);
  assert.deepEqual(await f.api('/friends', 'GET', undefined, a.token), []);
  await f.api('/notifications/' + notice.id, 'DELETE', undefined, b.token, 204);
  await f.api('/notifications/read-all', 'POST', undefined, b.token, 204);
  await f.api('/notifications', 'DELETE', undefined, b.token, 204);
  await f.api(url, 'POST', { accept: true }, c.token, 404);
  await f.restart();
  assert.equal((await pending(b.token))[0].id, notice.id);
  assert.equal((await pending(b.token))[0].read, 1);
  await f.api(url, 'POST', { accept: false }, b.token, 204);
  assert.deepEqual(await pending(b.token), []);
  assert.deepEqual(await f.api('/friends', 'GET', undefined, b.token), []);
  await acceptFriend(f, a, b);
  assert.equal((await f.api('/friends', 'GET', undefined, a.token))[0].id, b.id);
  assert.equal((await f.api('/friends', 'GET', undefined, b.token))[0].id, a.id);
});

test('las invitaciones sobreviven a limpiar, permiten rechazar y reenviar, y caducan al cerrar la sala', async t => {
  const f = await fixture(t);
  const a = await profile(f, 'Alba');
  const b = await profile(f, 'Bruno');
  const c = await profile(f, 'Celia');
  await acceptFriend(f, a, b);
  const inbox = () => f.api('/notifications', 'GET', undefined, b.token);
  let sender = await f.peer('virus', a);
  let recipient = await f.peer('platform', b);
  const room = await action(sender, 'create', { name: a.name });
  const invite = async () => {
    const incoming = once(recipient, 'notification');
    await action(sender, 'inviteFriend', { friend: b.id });
    const [notice] = await incoming;
    assert.equal(notice.type, 'invite');
    return notice;
  };
  const first = await invite();
  await action(sender, 'inviteFriend', { friend: b.id });
  assert.deepEqual((await inbox()).map(notice => notice.id), [first.id]);
  await f.api(`/notifications/${first.id}`, 'DELETE', undefined, b.token, 204);
  await f.api('/notifications', 'DELETE', undefined, b.token, 204);
  await f.api(`/notifications/${first.id}/respond`, 'POST', { accept: false }, c.token, 404);
  assert.deepEqual((await inbox()).map(notice => notice.id), [first.id]);
  await f.restart();
  assert.deepEqual((await inbox()).map(notice => notice.id), [first.id]);
  sender = await f.peer('virus', a);
  recipient = await f.peer('platform', b);
  await action(sender, 'resume', room);
  await state(sender, s => s.invitedFriends.includes(b.id));
  const rejected = once(recipient, 'notificationRemoved');
  await f.api(`/notifications/${first.id}/respond`, 'POST', { accept: false }, b.token, 204);
  assert.deepEqual(await rejected, [first.id]);
  await state(sender, s => !s.invitedFriends.includes(b.id));
  const second = await invite();
  assert.notEqual(second.id, first.id);
  await f.api(`/notifications/${first.id}/respond`, 'POST', { accept: true }, b.token, 404);
  assert.deepEqual(await f.api(`/notifications/${second.id}/respond`, 'POST', { accept: true }, b.token), { game: 'virus', room: room.code });
  assert.deepEqual(await inbox(), []);
  await action(sender, 'leave');
  await action(sender, 'create', { name: a.name });
  const expiring = await invite();
  const closed = once(recipient, 'notificationRemoved');
  await action(sender, 'leave');
  assert.deepEqual(await closed, [expiring.id]);
  assert.deepEqual(await inbox(), []);
  await f.api(`/notifications/${expiring.id}/respond`, 'POST', { accept: true }, b.token, 404);
});

test('The Mind permite volver a invitar tras perder y empezar con otro jugador', async t => {
  const f = await fixture(t);
  const first = await profile(f, 'Ariadna');
  const friend = await profile(f, 'Berta');
  await acceptFriend(f, first, friend);
  const a = await f.peer('mind', first), b = await f.peer('mind');
  const room = await action(a, 'create', { name: first.name });
  await action(b, 'join', { code: room.code, name: 'Mar' });
  await action(a, 'inviteFriend', { friend: friend.id });
  await action(a, 'start');
  await action(a, 'inviteFriend', { friend: friend.id }, false);

  for (const level of [1, 2]) {
    const focus = await state(a, s => s.phase === 'focus' && s.level === level);
    assert.equal(focus.canInvite, false);
    await action(a, 'ready');
    await action(b, 'ready');
    const [left, right] = await Promise.all([a, b].map(peer => state(peer, s => s.phase === 'play' && s.level === level)));
    const [higher, turn] = left.hand[0] > right.hand[0] ? [a, left] : [b, right];
    await action(higher, 'play', { card: turn.hand[0], epoch: turn.epoch });
    if (level === 1) {
      await state(a, s => s.phase === 'level');
      await action(a, 'next');
    }
  }
  const lost = await state(a, s => s.phase === 'lost');
  assert.equal(lost.canInvite, true);
  assert.deepEqual(lost.invitedFriends, []);
  await action(a, 'inviteFriend', { friend: friend.id });
  const inbox = await f.api('/notifications', 'GET', undefined, friend.token);
  assert.equal(inbox.filter(notice => notice.type === 'invite' && notice.room === room.code).length, 1);
  const c = await f.peer('mind', friend);
  await action(c, 'join', { code: room.code, name: friend.name });
  await action(a, 'start');
  const next = await state(c, s => s.phase === 'focus');
  assert.equal(next.players.length, 3);
  assert.equal(next.lives, 3);
});

test('Órbita completa una partida y guarda el resultado cooperativo tras reiniciar', async t => {
  const f = await fixture(t);
  const a = await profile(f, 'Lúa');
  const b = await profile(f, 'Sol');
  const first = await f.peer('orbit', a), second = await f.peer('orbit', b);
  const room = await action(first, 'create', { name: a.name });
  await action(second, 'join', { code: room.code, name: b.name });
  await action(first, 'start', { rev: 0 });
  for (let round = 1; round <= 5; round++) {
    const giver = round % 2 ? first : second;
    const guesser = round % 2 ? second : first;
    const secret = await state(giver, s => s.round === round && s.phase === 'clue');
    await action(giver, 'clue', { text: 'Una excursión de domingo', rev: secret.rev });
    const waiting = await state(guesser, s => s.round === round && s.phase === 'guess');
    assert.equal(waiting.target, undefined);
    await action(guesser, 'lock', { match: waiting.match, round, value: secret.target });
    const revealed = await state(giver, s => s.round === round && ['result', 'finished'].includes(s.phase));
    assert.equal(revealed.roundPoints, 3);
    if (round < 5) await action(giver, 'next', { rev: revealed.rev });
    else assert.equal(revealed.won, true);
  }
  await f.restart();
  for (const account of [a, b]) {
    const data = await f.api('/profile', 'GET', undefined, account.token);
    assert.deepEqual(data.stats, [{ game: 'orbit', played: 1, wins: 1, losses: 0, closed: 0 }]);
  }
});

test('Clave Cero comparte el mazo de la sala y entrega avisos en el idioma de cada jugador', async t => {
  const f = await fixture(t);
  const a = await f.peer('clue', null, null, 'ca-ES');
  const b = await f.peer('clue', null, null, 'en-US');
  const c = await f.peer('clue', null, null, 'de-DE');
  const { code } = await action(a, 'create', { name: 'Perfil' });
  await action(b, 'join', { code, name: 'Amigos' });
  await action(c, 'join', { code, name: 'Cuenta' });
  await action(a, 'start', { rev: 0 });
  const playing = s => s.phase === 'clue';
  const { rev, round, match, card } = await state(a, playing);
  assert.equal((await state(b, playing)).card, undefined);
  const invalid = await action(a, 'clue', { rev, text: card[2][0] }, false);
  assert.equal(invalid.error, 'La pista inclou una paraula prohibida.');
  await action(b, 'guess', { match, round, text: card[0], attempt: 0 });
  for (const [player, resolution] of [[a, 'Amigos ha trobat la clau.'], [b, 'Amigos found the secret word.'], [c, 'Amigos encontró la clave.']]) {
    const view = await state(player, s => s.phase === 'result');
    assert.equal(view.roomLanguage, 'ca');
    assert.equal(view.resolution, resolution);
    assert.deepEqual(view.card, card);
  }
});

test('Michi Club guarda intentos privados y clasifica niveles y diarios sin aceptar puntuaciones del cliente', async t => {
  const { solutions } = await import('../platform/michi-club/puzzles.js');
  const f = await fixture(t);
  const a = await profile(f, 'Pau'), b = await profile(f, 'Ana');
  let pau = await f.peer('michi-club', a);
  const level = { name: 'Pau', solo: 'level', level: 1, attempt: 44, points: 9999, size: 14 };
  await action(pau, 'create', { ...level, level: 4 }, false);
  await action(pau, 'create', { ...level, solo: 'free', size: 11 }, false);
  const session = await action(pau, 'create', level);
  const first = await state(pau, s => s.phase === 'play');
  assert.equal(first.solo.attempt, 1);
  assert.equal(first.n, 5);
  assert.equal(first.canInvite, false);
  assert.equal(first.deadline, null);
  const other = await f.peer('michi-club', b);
  await action(other, 'join', { name: 'Ana', code: session.code }, false);
  await action(other, 'resume', session, false);
  await action(pau, 'inviteFriend', { friend: b.id }, false);
  await f.restart();
  pau = await f.peer('michi-club', a);
  await action(pau, 'resume', { code: session.code, byProfile: true });
  const saved = await state(pau, s => s.phase === 'play');
  assert.equal(saved.solo.attempt, 1);
  assert.deepEqual(saved.regions, first.regions);
  const secondDevice = await f.peer('michi-club', a);
  const continuation = await action(secondDevice, 'create', level);
  assert.equal(continuation.code, session.code);
  assert.equal((await action(secondDevice, 'progress')).levels[0].attempts, 1);
  pau = secondDevice;
  const guess = (peer, s, cell) => action(peer, 'guess', { cell, match: s.match, round: 1, score: 9999 });
  const wrong = saved.regions.map((_, i) => i).filter(i => !solutions(saved)[0].includes(i));
  for (const i of wrong.slice(0, 3)) await guess(pau, saved, i);
  const lost = await state(pau, s => s.phase === 'finished');
  assert.equal(lost.solution, undefined);
  assert.deepEqual((await action(pau, 'ranking')).rows, []);
  await action(pau, 'reset', { rev: lost.rev }, false);
  await action(pau, 'leave');
  const ana = await f.peer('michi-club', b);
  async function complete(peer, data) {
    const { code } = await action(peer, 'create', data);
    const s = await state(peer, state => state.code === code && state.phase === 'play');
    for (const i of solutions(s)[0]) if (!s.found.includes(i)) await guess(peer, s, i);
    const result = await state(peer, state => state.code === code && state.phase === 'finished');
    assert.equal(result.won, true);
    await action(peer, 'leave');
    return result;
  }
  const retry = await complete(pau, level);
  assert.deepEqual(retry.regions, saved.regions);
  assert.equal(retry.solo.attempt, 2);
  assert.equal((await action(pau, 'progress')).level, 2);
  await action(pau, 'create', level, false);
  await complete(ana, { ...level, name: 'Ana' });
  assert.deepEqual((await action(pau, 'ranking', { level: 1 })).rows.map(r => [r.name, r.attempts, r.mine]),
    [['Ana', 1, 0], ['Pau', 2, 1]]);
  const { daily } = await action(pau, 'progress');
  const challenge = { ...level, solo: 'daily', day: daily.day };
  await action(pau, 'create', { ...challenge, day: '2000-01-01' }, false);
  const special = await complete(pau, challenge);
  assert.equal(special.n, daily.size);
  await action(pau, 'create', challenge, false);
  const guest = await f.peer('michi-club');
  const practice = await complete(guest, challenge);
  assert.deepEqual(practice.regions, special.regions);
  assert.deepEqual(practice.cats, special.cats);
  await complete(ana, { ...level, solo: 'free', size: 10 });
  const entries = (await action(guest, 'ranking', { daily: true })).rows;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].name, 'Pau');
  assert.equal(entries[0].points, (special.n - special.given.length) * 10 + 20);
  assert.equal(entries[0].profile, undefined);
  assert.equal(entries[0].email, undefined);
  await complete(pau, { ...level, level: 2 });
  const ranks = (await action(ana, 'ranking')).rows;
  assert.deepEqual(ranks.map(r => [r.name, r.level, r.attempts, r.daily]),
    [['Pau', 2, 3, 1], ['Ana', 1, 1, 0]]);
});

test('Los avisos automáticos esperan a que no quede ninguna ventana visible, pero las solicitudes se conservan', async t => {
  const { default: webPush } = await import('web-push');
  const keys = webPush.generateVAPIDKeys();
  const env = { VAPID_PUBLIC_KEY: keys.publicKey, VAPID_PRIVATE_KEY: keys.privateKey, VAPID_SUBJECT: 'mailto:avisos@example.com' };
  const sent = [];
  t.mock.method(webPush, 'sendNotification', async (_, json) => { sent.push(JSON.parse(json)); });
  for (const [k,v] of Object.entries(env)) {
    const old = process.env[k];
    process.env[k] = v;
    t.after(() => { if (old === undefined) delete process.env[k]; else process.env[k] = old; });
  }
  const f = await fixture(t);
  const a = await profile(f, 'Pau'), b = await profile(f, 'Eva');
  const endpoint = 'https://web.push.apple.com/foreground';
  await f.api('/subscriptions', 'POST', { kind: 'web', subscription: {
    endpoint, keys: { p256dh: 'a'.repeat(87), auth: 'b'.repeat(22) }
  } }, b.token, 204);
  const one = await f.peer('platform', b);
  const two = await f.peer('platform', b);
  await action(one, 'foreground', true);
  await action(two, 'foreground', true);
  await action(one, 'foreground', false);
  await acceptFriend(f, a, b);
  const host = await f.peer('michi-club', a);
  const friend = await f.peer('michi-club', b);
  const room = await action(host, 'create', { name: a.name });
  await action(host, 'inviteFriend', { friend: b.id });
  const inbox = () => f.api('/notifications', 'GET', undefined, b.token);
  assert.deepEqual((await inbox()).map(n => n.type), ['invite']);
  await action(friend, 'join', { name: b.name, code: room.code });
  await action(host, 'start', { rev: 0 });
  assert.deepEqual(await inbox(), []);
  assert.equal(sent.length, 0);
  // A deliberate diagnostic is still available from the settings panel.
  await f.api('/subscriptions/test', 'POST', { kind: 'web', endpoint }, b.token, 204);
  assert.equal(sent.length, 1);
  await action(two, 'foreground', false);
  await action(host, 'leave');
  for (let i = 0; i < 50 && sent.length < 2; i++) await delay(10);
  assert.equal(sent.length, 2);
  assert.equal((await inbox())[0].type, 'finish');
  await action(one, 'foreground', true);
  one.disconnect();
  const other = await profile(f, 'Roc');
  await f.api('/friends', 'POST', { code: b.id }, other.token, 204);
  for (let i = 0; i < 50 && sent.length < 3; i++) await delay(10);
  assert.equal(sent.length, 3);
});
