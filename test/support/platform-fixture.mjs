import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { once } from 'node:events';
import { io as connect } from 'socket.io-client';
import { createPlatform } from '../../platform/server.js';

export const remoteTestUrl = process.env.HAB_TEST_LIBSQL_HTTP;
if (remoteTestUrl && !/^http:\/\/127\.0\.0\.1:\d+\/?$/.test(remoteTestUrl)) {
  throw Error('Usa un servidor libSQL de pruebas en localhost.');
}

export async function fixture(t, options) {
  const dir = await mkdtemp(join(tmpdir(), 'hab-platform-'));
  const filename = join(dir, 'database.sqlite');
  // Como un navegador: lo que el servidor deja al empezar un acceso vuelve con la página siguiente.
  let cookie = '';
  const peers = [];
  let server, url, current = options;

  async function launch() {
    server = await createPlatform({
      filename, databaseUrl: remoteTestUrl ?? '', databaseToken: remoteTestUrl ? 'local-test' : '', ...current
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
    const headers = { Accept: 'application/json; catalog=2' };
    if (token) headers.Authorization = 'Bearer ' + token;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await fetch(url + '/api' + route, {
      method, headers, body: body === undefined ? undefined : JSON.stringify(body)
    });
    assert.equal(response.status, expected);
    cookie = response.headers.get('set-cookie')?.split(';')[0] ?? cookie;
    if (response.status !== 204) return response.json();
  }

  // Los jugadores de prueba confirman su mayoría de edad salvo que se indique otra cosa en `auth`.
  async function peer(game, account, tournament, language, auth = {}) {
    const socket = connect(url + '/' + game, {
      autoConnect: false, transports: ['websocket'], auth: { profileToken: account?.token, tournament, language, adult: true, ...auth }
    });
    socket.on('state', state => { socket.state = state; });
    peers.push(socket);
    const connected = once(socket, 'connect');
    socket.connect();
    await connected;
    return socket;
  }

  return {
    api, peer, filename, page: (path, { headers, ...init } = {}) => fetch(url + path, { ...init, headers: { ...headers, cookie } }), get url() { return url; },
    health: async () => (await fetch(url + '/health')).json(),
    purgeInactive: () => server.purgeInactive(),
    async restart(between) { await stop(); await between?.(); await launch(); },
    async restartWith(more) { await stop(); current = { ...current, ...more }; await launch(); }
  };
}

export async function action(socket, event, data = {}, ok = true) {
  const result = await socket.timeout(2500).emitWithAck(event, data);
  assert.equal(result.ok, ok, result.error);
  return result;
}
export async function state(socket, check) {
  for (let i = 0; i < 80; i++) {
    if (socket.state && check(socket.state)) return socket.state;
    await delay(15);
  }
  assert.fail('No llegó el estado esperado para ' + socket.nsp);
}
export const profile = (f, name, avatar = '🍋') => f.api('/profile', 'POST', { name, avatar });

export async function acceptFriend(f, sender, recipient, code = recipient.id) {
  await f.api('/friends', 'POST', { code }, sender.token, 204);
  const notices = await f.api('/notifications', 'GET', undefined, recipient.token);
  const request = notices.find(notice => notice.type === 'friend_request' && notice.sender === sender.id);
  assert.ok(request);
  await f.api('/friends/requests/' + request.id, 'POST', { accept: true }, recipient.token, 204);
}

