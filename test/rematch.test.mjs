import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { openStore } from '../platform/store.js';
import { mountRooms } from '../platform/rooms.js';
import { createGames, gameIds } from '../platform/games.js';
import { agreed, backEvent, castVote, nextGames, playAgain, rememberStart, seat, votesOf } from '../platform/rematch.js';
import { gameSeo } from '../src/seo.js';
import { action } from './support/platform-fixture.mjs';

const codeOf = id => 'ABCDEFGHJKLMNPQRSTUVWXY'[gameIds.indexOf(id)] + 'AAA22';
const startEvent = id => id === 'frases' ? 'startGame' : 'start';
// Una partida recién acabada de cualquiera de los juegos, sin tener que jugarla entera.
function ended(id, people = Math.max(2, gameSeo[id].min)) {
  const game = createGames()[id], names = ['Lola', 'Pau', 'Marta', 'Nil'].slice(0, people);
  const { r: room, p: host } = game.newRoom({ name: names[0] });
  for (const name of names.slice(1)) game.joinRoom(room, { name });
  const code = codeOf(id);
  game.rooms.delete(room.code);
  room.code = code;
  game.rooms.set(code, room);
  const data = { size: 6, minutes: 5 };
  game.actions[startEvent(id)](room, host, { ...data, rev: room.rev }, Date.now());
  rememberStart(room, data);
  room.phase = id === 'secuencia' ? 'lost' : 'finished';
  room.deadline = null;
  room.activity = Date.now();
  room.match = { id: 'match-' + id, at: Date.now(), participants: {}, eligible: [], outcome: 'completed' };
  return { game, room, host };
}

async function table(t, list, options = {}) {
  const store = await openStore(':memory:'), server = createServer(), io = new Server(server);
  await store.claimRoomWriter({}, {}, {});
  for (const [id, room] of list) await store.commitRoom(id, room);
  const rooms = await mountRooms(io, store, () => {}, { seatGraceMs: 60_000, ...options });
  const peers = [];
  t.after(async () => {
    rooms.stop();
    peers.forEach(peer => peer.disconnect());
    await io.close();
    await rooms.drain();
    store.close();
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return { store, rooms, async sit(id, credentials, auth = {}) {
    const peer = connect('http://127.0.0.1:' + server.address().port + '/' + id, { transports: ['websocket'], forceNew: true, auth: { moves: true, adult: true, ...auth } });
    peers.push(peer);
    peer.on('state', value => { peer.state = value; });
    peer.on('hab:next', value => { peer.next = value; });
    await once(peer, 'connect');
    if (credentials) await action(peer, id === 'frases' ? 'resumeRoom' : 'resume', credentials);
    return peer;
  } };
}
const settle = async check => {
  for (let i = 0; i < 100; i++) { if (check()) return; await new Promise(resolve => setTimeout(resolve, 20)); }
  assert.fail('No ha llegado: ' + check);
};

test('La revancha empieza de verdad y con los mismos ajustes en todos los juegos', { timeout: 30_000 }, async t => {
  const finished = gameIds.map(id => [id, ended(id).room]);
  const { sit } = await table(t, finished);
  for (const [id, room] of finished) {
    const peers = await Promise.all(room.players.map(player => sit(id, { code: room.code, token: player.token })));
    await settle(() => peers.every(peer => peer.state?.players.every(player => player.online) && peer.state.again));
    const last = peers[0].state.phase;
    await assert.rejects(action(peers[1], 'playAgain', { game: id }), /anfitrión/, id);
    await action(peers[0], 'playAgain', { game: id });
    await settle(() => peers.every(peer => peer.state.phase !== last && peer.state.phase !== 'lobby'));
    for (const peer of peers) {
      assert.equal(peer.state.again, undefined, id);
      assert.equal(peer.state.code, room.code);
      assert.notEqual(peer.state.match, 'match-' + id, id);
    }
    if (id === 'michi-club') assert.equal(peers[0].state.n ?? peers[0].state.size, 6);
    peers.forEach(peer => peer.disconnect());
  }
});

test('Si toda la mesa vota lo mismo, empieza sin esperar al anfitrión', async t => {
  const { room } = ended('ultima', 3);
  const { sit } = await table(t, [['ultima', room]]);
  const [a, b, c] = await Promise.all(room.players.map(({ token }) => sit('ultima', { code: room.code, token })));
  await settle(() => c.state?.players.every(player => player.online));
  await action(b, 'again', { game: 'ultima' });
  await settle(() => a.state.again?.votes[room.players[1].id] === 'ultima');
  await action(c, 'again', { game: 'ultima' });
  await action(b, 'again', { game: null });
  await settle(() => !a.state.again.votes[room.players[1].id]);
  assert.equal(a.state.phase, 'finished');
  await action(b, 'again', { game: 'ultima' });
  await action(a, 'again', { game: 'ultima' });
  await settle(() => [a, b, c].every(peer => peer.state.phase === 'play'));
});

test('La mesa pasa a otro juego: misma gente, sitio guardado y quien se había ido la sigue al volver', async t => {
  const { room } = ended('ultima', 3);
  const { sit, rooms } = await table(t, [['ultima', room]]);
  const [first, second, third] = room.players;
  const a = await sit('ultima', { code: room.code, token: first.token });
  const b = await sit('ultima', { code: room.code, token: second.token });
  await settle(() => a.state?.again.games.includes('guindilla') && b.state);
  assert.ok(!a.state.again.games.includes('clue'), 'con dos conectados no se ofrecen juegos de tres');
  assert.ok(!a.state.again.games.includes('ultima'));
  await assert.rejects(action(a, 'playAgain', { game: 'clue' }), /no está disponible/);
  await assert.rejects(action(b, 'playAgain', { game: 'guindilla' }), /anfitrión/);
  await action(b, 'again', { game: 'guindilla' });
  await action(a, 'playAgain', { game: 'guindilla' });
  await settle(() => a.next && b.next);
  assert.equal(a.next.game, 'guindilla');
  assert.equal(a.next.code, b.next.code);
  assert.notEqual(a.next.token, b.next.token);
  assert.deepEqual(rooms.goneRooms([{ game: 'guindilla', code: a.next.code, token: a.next.token }, { game: 'guindilla', code: a.next.code, token: 'otra' }]),
    [{ game: 'guindilla', code: a.next.code }]);
  const [na, nb] = await Promise.all([a, b].map(peer => sit('guindilla', { code: peer.next.code, token: peer.next.token })));
  await settle(() => na.state?.players.every(player => player.online));
  assert.deepEqual(na.state.players.map(player => player.name), ['Lola', 'Pau']);
  assert.equal(na.state.host, na.state.me);
  assert.equal(na.state.phase, 'lobby');
  await action(na, 'start', { rev: na.state.rev });
  await settle(() => nb.state.phase !== 'lobby');
  // Quien tenía el móvil bloqueado vuelve a la sala de antes: se le lleva a la nueva, sin plaza porque no estaba.
  const late = await sit('ultima', { code: room.code, token: third.token });
  await settle(() => late.next);
  assert.deepEqual(late.next, { game: 'guindilla', code: a.next.code, token: null });
  assert.equal(late.state.again, undefined);
  // Y quien perdió el salto recupera su sitio.
  const lost = await sit('ultima', { code: room.code, token: second.token });
  await settle(() => lost.next);
  assert.equal(lost.next.token, b.next.token);
});

test('Una app sin actualizar en la mesa solo deja repetir y las expulsiones se conservan', async t => {
  const { room } = ended('ultima', 2);
  const { sit } = await table(t, [['ultima', room]]);
  const a = await sit('ultima', { code: room.code, token: room.players[0].token });
  await settle(() => a.state?.again.games.length > 0);
  await sit('ultima', { code: room.code, token: room.players[1].token }, { moves: false });
  await settle(() => a.state.again.games.length === 0);
  await assert.rejects(action(a, 'playAgain', { game: 'orbit' }), /no está disponible/);
  await action(a, 'playAgain', { game: 'ultima' });
  await settle(() => a.state.phase === 'play');
});

test('Lengua Suelta solo se propone si toda la mesa ha confirmado su edad', () => {
  const options = { enabled: () => true, order: ['orbit', 'stop'] };
  assert.ok(!nextGames('stop', 4, { ...options, adult: false }).includes('frases'));
  assert.ok(nextGames('stop', 4, { ...options, adult: true }).includes('frases'));
  assert.deepEqual(nextGames('stop', 4, { ...options, adult: true })[0], 'orbit');
  assert.ok(!nextGames('stop', 4, { ...options, adult: true }).includes('stop'));
  assert.deepEqual(nextGames('orbit', 4, { enabled: id => id === 'clue', adult: true }), ['clue']);
});

test('Los votos caducan con la partida y si falta alguien la mesa espera en su sala', () => {
  const { game, room } = ended('ultima', 2), [a, b] = room.players;
  castVote(room, a, 'orbit');
  assert.equal(agreed(room), null);
  b.online = false;
  assert.equal(agreed(room), 'orbit');
  assert.deepEqual(votesOf(room), { [a.id]: 'orbit' });
  room.match = { id: 'otra' };
  assert.deepEqual(votesOf(room), {});
  assert.equal(playAgain('ultima', game, room, Date.now()), 'reset');
  assert.equal(room.phase, 'lobby');
  const cards = ended('organos', 2);
  assert.equal(backEvent('organos', cards.game), null);
  cards.room.players[1].online = false;
  assert.throws(() => playAgain('organos', cards.game, cards.room, Date.now()), /conectados/);
  assert.equal(cards.room.phase, 'finished');
});

test('Dos nombres que chocan al recortarse se numeran', () => {
  const taken = new Set(), join = name => {
    const short = name.slice(0, 18);
    if (taken.has(short)) throw Error('Nombre en uso.');
    taken.add(short);
    return short;
  };
  assert.equal(seat(join, 'Maria del Carmen Uno'), 'Maria del Carmen U');
  assert.equal(seat(join, 'Maria del Carmen Uf'), 'Maria del Carmen U'.slice(0, 15) + ' 2');
});
