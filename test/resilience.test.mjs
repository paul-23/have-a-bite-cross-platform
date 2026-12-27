import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { createRoomWriter } from '../platform/room-writer.js';
import { createRoomQueue } from '../platform/room-queue.js';
import { mountRooms } from '../platform/rooms.js';
import { openStore, StorageError } from '../platform/store.js';
import { cacheSessions, isConstraint, transient } from '../platform/storage-resilience.js';
import { action, state } from './support/platform-fixture.mjs';

const outage = () => new StorageError(new DOMException('The operation was aborted due to timeout', 'TimeoutError'));
const saved = { notices: [], removed: [] };

// Un servidor completo de salas sobre un almacén que el test puede cortar.
async function table(t, filename = ':memory:') {
  const store = cacheSessions(await openStore(filename));
  const server = createServer(), io = new Server(server);
  const link = { down: false, writes: 0 }, lost = [], notices = [], peers = [];
  for (const method of ['commitRoom', 'invitation', 'profiles', 'sentInvitation']) {
    const run = store[method].bind(store);
    store[method] = async (...args) => {
      if (link.down) throw outage();
      if (method === 'commitRoom') link.writes++;
      return run(...args);
    };
  }
  const rooms = await mountRooms(io, store, notice => notices.push(notice), { onStorageFailure: error => lost.push(error) });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  let closed = false;
  async function close() {
    if (closed) return;
    closed = true;
    rooms.stop();
    peers.forEach(peer => peer.disconnect());
    await io.close();
    await rooms.drain();
    store.close();
  }
  t.after(close);
  async function peer(game, account) {
    const socket = connect('http://127.0.0.1:' + server.address().port + '/' + game, {
      transports: ['websocket'], forceNew: true, auth: { profileToken: account?.token, adult: true }
    });
    peers.push(socket);
    socket.on('state', view => { socket.state = view; });
    await once(socket, 'connect');
    return socket;
  }
  async function friends() {
    const a = await store.saveProfile(null, { name: 'Ana' }), b = await store.saveProfile(null, { name: 'Pau' });
    await store.requestFriend(a, b.id);
    const request = (await store.inbox(b.id)).find(item => item.type === 'friend_request');
    await store.respondFriend(b.id, request.id, true);
    return [a, b];
  }
  return { store, rooms, link, lost, notices, peer, friends, close, io };
}

test('La base de datos puede caerse en plena partida sin cortar ninguna mesa', { timeout: 10_000 }, async t => {
  const f = await table(t);
  const [a, b, c] = await Promise.all([f.peer('secuencia'), f.peer('secuencia'), f.peer('organos')]);
  const { code } = await action(a, 'create', { name: 'Ana' });
  await action(b, 'join', { code, name: 'Pau' });
  await action(c, 'create', { name: 'Eva' });
  f.link.down = true;
  const started = performance.now();
  await action(a, 'start');
  await action(a, 'ready');
  await action(b, 'ready');
  await state(b, s => s.phase === 'play');
  // Otra persona entra en otra sala durante el corte.
  const d = await f.peer('organos');
  await action(d, 'join', { code: (await state(c, s => s.code)).code, name: 'Roc' });
  assert.ok(performance.now() - started < 1500, 'las jugadas no esperan a la base de datos');
  await delay(350);
  assert.equal(f.rooms.healthy, true);
  assert.ok(f.rooms.delayedSaves > 0);
  assert.deepEqual(f.lost, []);
  assert.ok([a, b, c, d].every(peer => peer.connected));
  f.link.down = false;
  for (let i = 0; i < 100 && f.rooms.delayedSaves; i++) await delay(30);
  const stored = (await f.store.loadRooms()).find(([, room]) => room.code === code)[1];
  assert.equal(stored.phase, 'play');
});

test('Un fallo de lectura al responder a una invitación no reinicia el servidor ni la consume', async t => {
  const f = await table(t);
  const [a, b] = await f.friends();
  const host = await f.peer('secuencia', a);
  await action(host, 'create', { name: 'Ana' });
  await action(host, 'inviteFriend', { friend: b.id });
  for (let i = 0; i < 50 && !f.notices.length; i++) await delay(10);
  const invitation = f.notices.find(notice => notice.type === 'invite');
  f.link.down = true;
  await assert.rejects(f.rooms.respondInvitation(b.id, invitation.id, true));
  assert.deepEqual(f.lost, []);
  f.link.down = false;
  assert.ok((await f.rooms.respondInvitation(b.id, invitation.id, true)).room);
  assert.ok((await f.rooms.respondInvitation(b.id, invitation.id, true)).room);
});

test('Solo perder la propiedad de las salas cierra el servidor', async t => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = await mkdtemp(join(tmpdir(), 'hab-owner-'));
  const filename = join(dir, 'database.sqlite');
  const f = await table(t, filename);
  const other = await openStore(filename);
  t.after(async () => { other.close(); await f.close(); await rm(dir, { recursive: true, force: true }); });
  const a = await f.peer('secuencia');
  await action(a, 'create', { name: 'Ana' });
  await delay(50);
  await other.claimRoomWriter();
  await action(a, 'leave');
  for (let i = 0; i < 50 && !f.lost.length; i++) await delay(10);
  assert.equal(f.lost.length, 1);
  assert.equal(f.lost[0].code, 'ROOM_WRITER_LOST');
  assert.equal(f.rooms.healthy, false);
});

test('Una sesión ya verificada puede reconectar durante un corte, pero nunca tras cerrar sesión', async t => {
  let down = false;
  const store = { authenticate: async token => { if (down) throw outage(); return token ? { profile: { id: 'A' }, adult: true } : null; } };
  for (const method of ['saveProfile', 'savePhoto', 'confirmAdult', 'resetName', 'rename', 'revokeDevice', 'revokeAllDevices', 'suspend', 'deleteProfile']) store[method] = async () => {};
  cacheSessions(store);
  const token = 'a'.repeat(64);
  await store.authenticate(token);
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 10_000 });
  down = true;
  assert.equal((await store.authenticate(token)).id, 'A');
  await assert.rejects(store.authenticate('b'.repeat(64)));
  await store.revokeDevice('A', token);
  await assert.rejects(store.authenticate(token));
});

test('Un tiempo agotado, con su código numérico, se reintenta y no se confunde con un dato rechazado', async () => {
  assert.equal(typeof outage().code, 'number');
  assert.equal(isConstraint(outage()), false);
  assert.equal(transient(outage()), true);
  assert.equal(isConstraint(new StorageError(Object.assign(Error(), { code: 'SQLITE_CONSTRAINT_NOTNULL' }))), true);
});

test('El guardado agrupa jugadas, conserva el orden y separa las salas', async () => {
  const log = [], gate = Promise.withResolvers();
  const writer = createRoomWriter({ idleMs: 20, commit: async (game, room, options) => {
    log.push([room.code, room.seq, !!options.finish]);
    if (room.code === 'SLOW') await gate.promise;
    return saved;
  } });
  const room = { code: 'AAAAAA', seq: 1 };
  writer.save('g', room);
  room.seq = 2;
  writer.save('g', room);
  room.seq = 3;
  const finish = writer.save('g', room, { finish: { results: new Map() } });
  room.seq = 4;
  writer.save('g', { code: 'SLOW', seq: 1 }, {}, 0);
  await finish;
  writer.save('g', room);
  gate.resolve();
  await writer.drain();
  assert.deepEqual(log.filter(([code]) => code === 'AAAAAA'), [['AAAAAA', 3, true], ['AAAAAA', 4, false]]);
});

test('Un resultado rechazado no pierde la sala y el apagado no espera para siempre', async () => {
  const log = [], events = [];
  const writer = createRoomWriter({ idleMs: 5, report: event => events.push(event), commit: async (game, room, options) => {
    if (options.finish) throw new StorageError(Object.assign(Error('FK'), { code: 'SQLITE_CONSTRAINT' }));
    if (room.code === 'DOWN') throw outage();
    log.push(room.seq);
    return saved;
  } });
  await assert.rejects(writer.save('g', { code: 'AAAAAA', seq: 7 }, { finish: {} }));
  await delay(10);
  assert.deepEqual(log, [7]);
  writer.save('g', { code: 'DOWN', seq: 1 });
  await delay(30);
  const before = performance.now();
  await writer.drain(300);
  assert.ok(performance.now() - before < 2000);
  assert.deepEqual(events, ['rejected', 'delayed', 'abandoned']);
});

test('Una tarea que falla no detiene las siguientes de su sala', async () => {
  const { enqueue, drain } = createRoomQueue();
  const room = {}, done = [];
  await assert.rejects(enqueue(room, () => { throw Error('fallo'); }));
  await enqueue(room, () => done.push(1));
  await drain();
  assert.deepEqual(done, [1]);
});

test('El tiempo que el servidor está parado no consume la ronda', async t => {
  const { mkdtemp, rm } = await import('node:fs/promises');
  const { join } = await import('node:path');
  const { tmpdir } = await import('node:os');
  const dir = await mkdtemp(join(tmpdir(), 'hab-clock-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const filename = join(dir, 'database.sqlite');
  const first = await table(t, filename);
  const a = await first.peer('bite-chaos');
  const session = await action(a, 'create', { name: 'Ana' });
  await action(a, 'start', { rev: a.state?.rev ?? 0, minutes: 3 });
  const before = await state(a, s => s.phase === 'play');
  await first.close();
  const store = await openStore(filename);
  await store.claimRoomWriter();
  const [game, room] = (await store.loadRooms())[0];
  const back = 60_000;
  room.activity -= back; room.deadline -= back; room.challenge.playAt -= back; room.challenge.endAt -= back;
  delete room.pausedAt;
  await store.commitRoom(game, room);
  store.close();
  const second = await table(t, filename);
  const b = await second.peer('bite-chaos');
  await action(b, 'resume', session);
  const after = await state(b, s => s.phase === 'play');
  assert.equal(after.round, before.round);
  assert.ok(after.playAt > Date.now() - 2000);
  t.after(() => second.close());
});
