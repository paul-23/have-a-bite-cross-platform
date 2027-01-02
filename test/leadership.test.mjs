import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request as httpRequest } from 'node:http';
import { createServer as tcpServer, connect as tcpConnect } from 'node:net';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { io as connect } from 'socket.io-client';
import { startService } from '../platform/server.js';
import { openLease } from '../platform/lease.js';
import { openStore } from '../platform/store.js';
import { action, state } from './support/platform-fixture.mjs';

const timing = { beatMs: 60, watchMs: 30, idleMs: 400, handoverMs: 400 };
const quiet = { log() {}, warn() {}, error() {} };

async function freePort() {
  const probe = createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  return port;
}
// Reparte conexiones por turnos entre procesos, como el balanceador del hosting.
async function balancer(t) {
  const ports = [];
  let next = 0;
  const server = tcpServer(socket => {
    const port = ports[next++ % ports.length];
    const remote = tcpConnect(port, '127.0.0.1');
    for (const side of [socket, remote]) side.on('error', () => { socket.destroy(); remote.destroy(); });
    socket.pipe(remote).pipe(socket);
    socket.on('close', () => remote.destroy());
    remote.on('close', () => socket.destroy());
  }).listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  return { ports, url: 'http://127.0.0.1:' + server.address().port };
}
async function cluster(t, isolated = false) {
  const dir = await mkdtemp(join(tmpdir(), 'hab-turn-'));
  const filename = join(dir, 'database.sqlite');
  const lb = await balancer(t), running = new Set(), peers = [];
  async function launch(overrides = {}) {
    const port = await freePort();
    const service = await startService({ port, host: '127.0.0.1', filename, databaseUrl: '', databaseToken: '', log: quiet, timing: { ...timing, ...overrides },
      internalNetwork: !isolated, publicOrigin: isolated ? lb.url : undefined });
    const node = { port, url: 'http://127.0.0.1:' + port, async stop() { if (running.delete(node)) await service.close(); } };
    running.add(node);
    lb.ports.push(port);
    return node;
  }
  const health = async node => (await fetch(node.url + '/health')).json();
  async function until(check, message) {
    for (let i = 0; i < 300; i++) {
      if (await check().catch(() => false)) return;
      await delay(20);
    }
    assert.fail(message);
  }
  async function peer(game, account) {
    const socket = connect(lb.url + '/' + game, {
      transports: ['websocket'], forceNew: true, reconnectionDelay: 40, reconnectionDelayMax: 200,
      auth: { profileToken: account?.token, adult: true, foreground: true }
    });
    peers.push(socket);
    socket.on('state', view => { socket.state = view; });
    await once(socket, 'connect');
    return socket;
  }
  async function api(route, method = 'GET', body, token) {
    const response = await fetch(lb.url + '/api' + route, {
      method, headers: { 'Content-Type': 'application/json', Accept: 'application/json; catalog=2', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
      body: body && JSON.stringify(body)
    });
    assert.ok(response.ok, route + ' ' + response.status);
    return response.status === 204 ? null : response.json();
  }
  t.after(async () => {
    peers.forEach(socket => socket.disconnect());
    for (const node of [...running]) await node.stop();
    await rm(dir, { recursive: true, force: true });
  });
  return { lb, launch, health, until, peer, api, filename };
}

test('El lobby responde a la comprobación de arranque antes del relevo de las salas', { timeout: 10000 }, async t => {
  const f = await cluster(t);
  const old = await openLease(f.filename, {});
  t.after(() => old.close());
  // El balanceador no entrega tráfico hasta recibir la portada del nuevo proceso.
  assert.ok(await old.claim(null, { key: 'x'.repeat(48), urls: [], publicUrl: null }));
  const node = await f.launch({ idleMs: 30000 });
  const get = (path, method = 'GET') => fetch(node.url + path, { method, signal: AbortSignal.timeout(2500) });
  const [page, head, asset] = await Promise.all([get('/'), get('/index.html?room=ABC234', 'HEAD'), get('/bridge.js')]);
  for (const response of [page, head, asset]) assert.equal(response.status, 200);
  assert.match(page.headers.get('cache-control'), /no-store/);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.match(asset.headers.get('content-type'), /javascript/);
  await asset.arrayBuffer();
  // Se pueden abrir los juegos sin lanzar reenvíos por cada archivo estático.
  for (const path of ['/ultima/?room=ABC234', '/secuencia/index.html', '/ultima/app.js', '/table/style.css', '/frames/cat.webp']) {
    const file = await get(path);
    assert.equal(file.status, 200, path);
    if (file.headers.get('content-type').includes('html')) assert.match(file.headers.get('cache-control'), /no-store/);
    await file.arrayBuffer();
  }
  const html = await page.text();
  assert.match(html, /<title>.*Have a Bite/i);
  await f.until(async () => (await f.health(node)).stage === 'following', 'debe indicar la espera');
  const status = await f.health(node);
  assert.equal(status.standby, true);
  assert.ok(status.uptime >= 0 && status.unchangedSeconds >= 0);
  assert.ok(!JSON.stringify(status).includes(old.owner));
  assert.ok(await old.renew());
  await old.release();
  await f.until(async () => (await f.health(node)).storage, 'el nuevo servidor debe tomar el turno');
  assert.equal(await (await get('/')).text(), html);
  assert.equal((await get('/api/config')).status, 200);
});

test('Dos servidores con la misma base de datos se comportan como uno solo', { timeout: 20_000 }, async t => {
  const f = await cluster(t);
  const one = await f.launch();
  await f.until(async () => (await f.health(one)).storage, 'el primero debe dirigir');
  const two = await f.launch();
  await f.until(async () => (await f.health(two)).standby, 'el segundo debe esperar');
  // Cada petición y cada jugador caen en un proceso distinto.
  const a = await f.api('/profile', 'POST', { name: 'Ana' }), b = await f.api('/profile', 'POST', { name: 'Pau' });
  await f.api('/friends', 'POST', { code: b.id }, a.token);
  const request = (await f.api('/notifications', 'GET', undefined, b.token)).find(item => item.type === 'friend_request');
  await f.api('/friends/requests/' + request.id, 'POST', { accept: true }, b.token);
  const inbox = await f.peer('platform', b);
  for (const game of ['organos', 'secuencia', 'simbolos', 'stop']) {
    const host = await f.peer(game, a), guest = await f.peer(game, b);
    const { code } = await action(host, 'create', { name: 'Ana' });
    const incoming = once(inbox, 'notification');
    await action(host, 'inviteFriend', { friend: b.id });
    const [notice] = await incoming;
    for (let i = 0; i < 3; i++) {
      assert.deepEqual(await f.api(`/notifications/${notice.id}/respond`, 'POST', { accept: true }, b.token), { game, room: code });
    }
    await action(guest, 'join', { code, name: 'Pau' });
    await action(host, 'start');
    await state(guest, s => s.phase !== 'lobby');
    assert.equal((await f.health(two)).standby, true, 'nadie le quita el turno a nadie');
  }
});

test('Un despliegue releva al servidor sin perder la partida ni las peticiones en curso', { timeout: 20_000 }, async t => {
  const f = await cluster(t);
  const old = await f.launch();
  const host = await f.peer('secuencia'), guest = await f.peer('secuencia');
  const session = await action(host, 'create', { name: 'Ana' });
  const seat = await action(guest, 'join', { code: session.code, name: 'Pau' });
  const fresh = await f.launch();
  await f.until(async () => (await f.health(fresh)).standby, 'el nuevo debe esperar');
  // La última jugada llega justo antes de apagar el servidor anterior.
  await action(host, 'start');
  const back = [once(host, 'connect'), once(guest, 'connect')];
  f.lb.ports.splice(f.lb.ports.indexOf(old.port), 1);
  const leaving = old.stop();
  const pages = Promise.all(Array.from({ length: 10 }, () => fetch(f.lb.url + '/api/config').then(r => r.status)));
  await Promise.all(back);
  await action(host, 'resume', session);
  await action(guest, 'resume', seat);
  assert.equal((await state(guest, s => s.players.every(p => p.online))).phase, 'focus');
  assert.deepEqual([...new Set(await pages)], [200]);
  await leaving;
  assert.ok((await f.health(fresh)).storage);
});

test('Si el hosting aísla los procesos, el tráfico llega al que dirige por el dominio público', { timeout: 20_000 }, async t => {
  const f = await cluster(t, true);
  const one = await f.launch();
  await f.until(async () => (await f.health(one)).storage, 'el primero debe dirigir');
  const two = await f.launch();
  await f.until(async () => (await f.health(two)).standby, 'el segundo debe esperar');
  for (let i = 0; i < 4; i++) {
    const host = await f.peer('organos'), guest = await f.peer('organos');
    const { code } = await action(host, 'create', { name: 'Ana' });
    await action(guest, 'join', { code, name: 'Pau' });
    await f.api('/profile', 'POST', { name: 'Eva ' + i });
  }
});

test('Si el servidor que dirige muere de golpe, otro ocupa su lugar', { timeout: 20_000 }, async t => {
  const f = await cluster(t);
  // Un titular que deja de latir y al que no se puede llegar.
  const store = await openStore(f.filename, {});
  store.close();
  const ghost = await openLease(f.filename, {});
  t.after(() => ghost.close());
  assert.ok(await ghost.claim(null, { key: 'x'.repeat(48), urls: ['http://127.0.0.1:1'], publicUrl: null }));
  const node = await f.launch();
  assert.equal((await f.health(node)).standby, true);
  const waiting = fetch(node.url + '/api/config');
  await f.until(async () => (await f.health(node)).storage, 'debe ocupar el turno');
  assert.equal((await waiting).status, 200);
  assert.equal(await ghost.renew(), false);
});

test('Nadie puede hacerse pasar por otro proceso para falsear su dirección', async t => {
  const f = await cluster(t);
  const node = await f.launch();
  await f.until(async () => (await f.health(node)).storage, 'debe dirigir');
  const status = headers => new Promise((resolve, reject) => {
    httpRequest(node.url + '/api/config', { headers }, response => { response.resume(); resolve(response.statusCode); }).on('error', reject).end();
  });
  assert.equal(await status({ 'x-hab-key': 'falsa', 'x-hab-client': '198.51.100.1' }), 421);
  assert.equal(await status({ 'x-hab-client': '198.51.100.1' }), 200);
});

test('Si el titular sigue vivo pero ya no recibe tráfico, el relevo toma el mando y la partida continúa', { timeout: 20000 }, async t => {
  const f = await cluster(t, true);
  const fast = { probeMs: 60 };
  const old = await f.launch(fast);
  await f.until(async () => !(await f.health(old)).standby, 'el primero no dirige');
  const ana = await f.peer('ultima'), pau = await f.peer('ultima');
  const seats = new Map([[ana, await action(ana, 'create', { name: 'Ana' })]]);
  const { code } = seats.get(ana);
  seats.set(pau, await action(pau, 'join', { name: 'Pau', code }));
  const { rev } = await state(ana, view => view.players.length === 2);
  await action(ana, 'start', { rev });
  for (const socket of seats.keys()) await state(socket, view => view.phase === 'play');
  // Los clientes recuperan su plaza al reconectar, como hace la aplicación.
  for (const [socket, seat] of seats) socket.on('connect', () => socket.emitWithAck('resume', seat).catch(() => {}));
  const next = await f.launch(fast);
  // Mientras el balanceador reparte entre los dos, el titular conserva su turno.
  await delay(600);
  assert.equal((await f.health(old)).standby, undefined);
  assert.equal((await f.health(next)).standby, true);
  // La última jugada, justo antes de que el hosting deje al anterior vivo y sin tráfico.
  const actor = ana.state.actor === ana.state.me ? ana : pau;
  await action(actor, 'draw', { rev: actor.state.rev });
  const { hand } = await state(actor, view => view.last.type === 'draw' || view.actor !== view.me);
  f.lb.ports.splice(f.lb.ports.indexOf(old.port), 1);
  await f.until(async () => !(await f.health(next)).standby, 'nadie toma el mando');
  await f.until(async () => (await f.health(old)).standby, 'el anterior no suelta el turno');
  for (const socket of seats.keys()) socket.state = null;
  for (const socket of seats.keys()) {
    await f.until(async () => socket.state?.phase === 'play' && socket.state.players.every(player => player.online), 'la partida no continúa');
  }
  assert.deepEqual(actor.state.hand, hand);
  // El turno no rebota: quien ya dirigió no lo reclama aunque nadie llegue a él.
  await delay(600);
  assert.equal((await f.health(next)).standby, undefined);
});

test('Un titular que no atiende la petición acaba cediendo el turno', { timeout: 10000 }, async t => {
  const f = await cluster(t, true);
  // Como una versión anterior: late sin fin y nadie llega a sus salas.
  const stuck = await openLease(f.filename, {});
  const beating = setInterval(() => void stuck.renew().catch(() => {}), 60);
  t.after(() => { clearInterval(beating); stuck.close(); });
  assert.ok(await stuck.claim(null, { key: 'x'.repeat(48), urls: [], publicUrl: f.lb.url }));
  const started = Date.now();
  const next = await f.launch({ probeMs: 60, forceMs: 700 });
  await f.until(async () => !(await f.health(next)).standby, 'nadie toma el mando');
  assert.ok(Date.now() - started >= 700, 'antes debe pedirlo');
  assert.equal(await stuck.renew(), false);
});

test('Un corte del dominio público no quita el mando a un titular sano', { timeout: 10000 }, async t => {
  const f = await cluster(t, true);
  const old = await f.launch({ probeMs: 60 });
  await f.until(async () => !(await f.health(old)).standby, 'el primero no dirige');
  const next = await f.launch({ probeMs: 60 });
  const ports = f.lb.ports.splice(0);
  f.lb.ports.push(await freePort());
  await delay(900);
  f.lb.ports.splice(0, 1, ...ports);
  assert.equal((await f.health(old)).standby, undefined);
  assert.equal((await f.health(next)).standby, true);
});
