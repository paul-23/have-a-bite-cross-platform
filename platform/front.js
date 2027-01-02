import { randomBytes } from 'node:crypto';
import http from 'node:http';
import https from 'node:https';
import { networkInterfaces } from 'node:os';
import { realClient } from './limits.js';

const privateHeaders = ['x-hab-key', 'x-hab-client', 'x-hab-hop'];
const hop = new Set(['connection', 'keep-alive', 'proxy-connection', 'transfer-encoding', 'te', 'trailer', 'upgrade']);

// Solo recursos públicos ya compilados. La API y las salas siguen su ruta habitual.
const lobbyPath = /^\/(?!invite)(?:(?:index|privacidad)\.html|(?:app-)?ads\.txt|(?:(?:fonts|frames|icons|party|table)\/)?[a-zA-Z0-9_-]+\.(?:js|css|svg|png|webp|woff2?|webmanifest))?$/;

// Cómo puede llegar hasta este proceso otro que no tenga el turno: primero por
// la red interna y, si el hosting los aísla, por el dominio público.
export function contactOf(port, publicOrigin, internal = true) {
  const local = Object.values(networkInterfaces()).flat()
    .filter(item => item.family === 'IPv4' && !item.internal).map(item => 'http://' + item.address + ':' + port);
  return {
    key: randomBytes(24).toString('hex'), publicUrl: publicOrigin || null,
    urls: internal ? ['http://127.0.0.1:' + port, ...local.slice(0, 4)] : []
  };
}

// La puerta de entrada: siempre abierta, dirija las salas este proceso u otro.
export function createFront({ contact, lobby, publicGames, publicPage, standbyStatus, bodyLimit = 256 * 1024, holdMs = 15_000, log = console }) {
  let local = null, leader = null, route = null, closed = false, retiring = false;
  const waiting = new Set(), tunnels = new Set();
  const changed = () => { for (const wake of [...waiting]) wake(); };

  // Tanto el relevo como el cierre del cliente interrumpen la espera.
  function waitForChange(client, ms) {
    return new Promise(resolve => {
      const done = () => {
        clearTimeout(timer);
        client.off('close', done);
        waiting.delete(done);
        resolve();
      };
      const timer = setTimeout(done, ms);
      waiting.add(done);
      client.once('close', done);
    });
  }

  // Una sola búsqueda de ruta por titular, incluso si llega una ráfaga de peticiones.
  let discovery, nextRouteWarning = 0;
  async function destination(until, client) {
    while (!closed && !client.destroyed) {
      if (local) return local;
      if (Date.now() >= until) {
        if (leader && Date.now() >= nextRouteWarning) {
          nextRouteWarning = Date.now() + 30_000;
          log.warn('No se pudo llegar al servidor que dirige las salas durante el plazo de reenvío.');
        }
        return null;
      }
      if (route) return route;
      if (leader) {
        const target = leader;
        discovery ??= findRoute(target).finally(() => {
          if (leader === target) discovery = null;
        });
        const found = await discovery;
        if (leader !== target || closed || client.destroyed) continue;
        if (found) {
          route = found;
          return route;
        }
      }
      const left = until - Date.now();
      if (left > 0) await waitForChange(client, Math.min(left, 500));
    }
    return null;
  }

  // Tras dos intentos fallidos se duplica la espera, con variación para que
  // los clientes no vuelvan a intentar el reenvío todos a la vez.
  async function backoff(client, to, attempt, until) {
    if (client.destroyed || route !== to || closed) return;
    if (attempt % to.tries === 0) route = null;
    const left = until - Date.now();
    const step = Math.min(Math.floor((attempt - 1) / 2), 6);
    const ms = Math.min(1000, 25 * 2 ** step);
    if (left > 0) await waitForChange(client, Math.min(left, ms * (0.8 + Math.random() * 0.4)));
  }

  function call(base, options) {
    const url = new URL(base);
    return (url.protocol === 'https:' ? https : http).request({
      host: url.hostname, port: url.port || undefined, servername: url.protocol === 'https:' ? url.hostname : undefined,
      agent: options.direct ? undefined : false, ...options
    });
  }

  // 204: es el titular. 421: ha respondido otro proceso. 0: no ha contestado nadie.
  function ask(target, base, ms) {
    return new Promise(resolve => {
      const request = call(base, { method: 'GET', path: '/hab-turn', timeout: ms, headers: { 'x-hab-key': target.contact.key, host: new URL(base).host } });
      request.on('response', response => { response.resume(); resolve(response.statusCode); });
      request.on('timeout', () => request.destroy());
      request.on('error', () => resolve(0));
      request.end();
    });
  }
  const probe = async (target, base) => await ask(target, base, 1200) === 204;

  async function findRoute(target) {
    const { urls, publicUrl, key } = target.contact;
    const found = await Promise.all(urls.map(async base => await probe(target, base) && base));
    if (target !== leader) return null;
    const base = found.find(Boolean);
    if (base) return { base, key, tries: 2 };
    // El dominio público reparte entre procesos: se insiste hasta dar con el titular.
    return publicUrl ? { base: publicUrl, key, tries: 10, shared: true } : null;
  }

  function headersFor(req, to) {
    const headers = {};
    for (const [name, value] of Object.entries(req.headers)) if (!hop.has(name) && !privateHeaders.includes(name)) headers[name] = value;
    const forwarded = String(req.headers['x-forwarded-for'] || '').split(',').at(-1).trim();
    headers['x-hab-key'] = to.key;
    headers['x-hab-client'] = forwarded || req.socket.remoteAddress || '';
    if (to.shared) headers.host = new URL(to.base).host;
    return headers;
  }

  // Quien trae la clave del turno es otro proceso nuestro: su palabra vale para la IP real.
  function admit(req) {
    const trusted = req.headers['x-hab-key'] === contact.key;
    const client = req.headers['x-hab-client'];
    const relayed = !!req.headers['x-hab-key'];
    for (const name of privateHeaders) delete req.headers[name];
    if (trusted && client) req.headers['x-forwarded-for'] = client;
    else if (process.env.HAB_TRUST_PROXY === '1' && req.headers['x-forwarded-for']) {
      req.headers['x-forwarded-for'] = realClient(String(req.headers['x-forwarded-for']).split(',').at(-1).trim(), req.headers);
    }
    // Ya se ha usado: un reenvío entre procesos nuestros no debe volver a mirarla.
    delete req.headers['cf-connecting-ip'];
    return { trusted, relayed };
  }

  async function readBody(req) {
    if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return null;
    const parts = [];
    let size = 0;
    for await (const part of req) {
      size += part.length;
      if (size > bodyLimit) throw Object.assign(Error('Cuerpo demasiado grande.'), { status: 413 });
      parts.push(part);
    }
    return Buffer.concat(parts);
  }

  function refuse(res, status) {
    if (res.headersSent) return res.destroy();
    res.writeHead(status, { 'Cache-Control': 'no-store', 'Retry-After': '1', 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'Estamos preparando la mesa. Inténtalo de nuevo en unos segundos.' }));
  }

  function forward(req, res, to, body) {
    return new Promise((resolve, reject) => {
      const headers = headersFor(req, to);
      if (body) headers['content-length'] = String(body.length);
      const request = call(to.base, { method: req.method, path: req.url, headers, timeout: 45_000 });
      // El listener pertenece a este intento. Tras un 421 o error se debe
      // soltar antes de reintentar; en caso de éxito protege todo el stream.
      const cancel = () => { if (!res.writableFinished) request.destroy(); };
      const detach = () => res.off('close', cancel);
      res.once('close', cancel);
      request.once('close', detach);
      let sent = false;
      request.on('finish', () => { sent = true; });
      request.on('timeout', () => request.destroy());
      request.on('error', error => {
        detach();
        if (res.destroyed) return resolve(true);
        if (res.headersSent) { res.destroy(); return resolve(true); }
        reject(Object.assign(error, { repeatable: error.code === 'ECONNREFUSED' || !sent || ['GET', 'HEAD'].includes(req.method) }));
      });
      request.on('response', response => {
        // Ha respondido un proceso que tampoco dirige las salas.
        if (response.statusCode === 421) {
          detach();
          response.resume();
          return resolve(false);
        }
        const out = {};
        for (const [name, value] of Object.entries(response.headers)) if (!hop.has(name)) out[name] = value;
        res.writeHead(response.statusCode, out);
        response.pipe(res);
        response.on('error', () => res.destroy());
        resolve(true);
      });
      request.end(body ?? undefined);
    });
  }

  const server = http.createServer((req, res) => void handle(req, res).catch(error => {
    if (res.destroyed) return;
    if (!error.status) log.warn('No se pudo reenviar una petición.', error.code || error.message);
    refuse(res, error.status || 503);
  }));

  async function handle(req, res) {
    const path = req.url.split('?')[0];
    const { trusted, relayed } = admit(req);
    if (path === '/hab-turn') return res.writeHead(local && trusted ? 204 : 421).end();
    if (relayed && !(local && trusted)) return res.writeHead(421).end();
    if (local) return void local.emit('request', req, res);
    // No reenviar la prueba de arranque al dominio público: el balanceador
    // todavía puede estar esperando nuestra respuesta para habilitarlo.
    const asset = /^\/([a-z0-9-]+)(?:\/(?:index\.html|[a-zA-Z0-9_-]+\.(?:js|css|svg|png|webp))?)?$/.exec(path);
    const gameAsset = asset && publicGames?.has(asset[1]);
    if (lobby && (req.method === 'GET' || req.method === 'HEAD') && (lobbyPath.test(path) || gameAsset || publicPage?.(path))) {
      return lobby(req, res);
    }
    if (path === '/health') {
      // Estar en espera es un estado sano: así el hosting puede retirar al anterior.
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      return void res.end(JSON.stringify({ ok: true, standby: true, uptime: Math.floor(process.uptime()), ...standbyStatus?.() }));
    }
    const body = await readBody(req);
    const until = Date.now() + holdMs;
    for (let attempt = 0; !res.destroyed; attempt++) {
      const to = await destination(until, res);
      if (res.destroyed) return;
      if (!to) return refuse(res, 503);
      if (to === local) {
        if (body) replay(req, body);
        return void local.emit('request', req, res);
      }
      try {
        if (await forward(req, res, to, body)) return;
      } catch (error) {
        if (!error.repeatable) throw error;
      }
      await backoff(res, to, attempt + 1, until);
    }
  }

  // El turno ha llegado mientras la petición esperaba, con su cuerpo ya leído.
  function replay(req, body) {
    req.body = parseBody(req, body);
    req._body = true; // body-parser no vuelve a leer un cuerpo ya interpretado.
  }
  function parseBody(req, body) {
    const type = req.headers['content-type'] || '';
    try {
      if (type.includes('json')) return body.length ? JSON.parse(body) : {};
      if (type.includes('urlencoded')) return Object.fromEntries(new URLSearchParams(body.toString()));
    } catch {}
    return {};
  }

  server.on('upgrade', (req, socket, head) => {
    socket.on('error', () => socket.destroy());
    void upgrade(req, socket, head).catch(() => socket.destroy());
  });

  async function upgrade(req, socket, head) {
    const { trusted, relayed } = admit(req);
    if (relayed && !(local && trusted)) return socket.end('HTTP/1.1 421 Misdirected Request\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
    // Quien se está yendo no acepta partidas nuevas: el cliente reintenta enseguida.
    if (retiring && !local) return socket.destroy();
    const until = Date.now() + holdMs;
    for (let attempt = 0; !socket.destroyed; attempt++) {
      const to = await destination(until, socket);
      if (socket.destroyed) return;
      if (!to) return socket.end('HTTP/1.1 503 Service Unavailable\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
      if (to === local) return void local.emit('upgrade', req, socket, head);
      if (await tunnel(req, socket, head, to).catch(() => false)) return;
      await backoff(socket, to, attempt + 1, until);
    }
  }

  function tunnel(req, socket, head, to) {
    return new Promise((resolve, reject) => {
      const headers = { ...headersFor(req, to), connection: 'Upgrade', upgrade: req.headers.upgrade };
      const request = call(to.base, { method: 'GET', path: req.url, headers, timeout: 8000 });
      request.on('timeout', () => request.destroy());
      request.on('error', reject);
      request.on('response', response => {
        response.resume();
        if (response.statusCode === 421) return resolve(false);
        socket.end('HTTP/1.1 ' + response.statusCode + ' ' + http.STATUS_CODES[response.statusCode] + '\r\nConnection: close\r\nContent-Length: 0\r\n\r\n');
        resolve(true);
      });
      request.on('upgrade', (response, remote, first) => {
        remote.setTimeout(0);
        for (const side of [socket, remote]) side.setNoDelay(true);
        let reply = 'HTTP/1.1 101 Switching Protocols\r\n';
        for (let i = 0; i < response.rawHeaders.length; i += 2) reply += response.rawHeaders[i] + ': ' + response.rawHeaders[i + 1] + '\r\n';
        socket.write(reply + '\r\n');
        if (first.length) socket.write(first);
        if (head.length) remote.write(head);
        const pair = { close() { socket.destroy(); remote.destroy(); } };
        tunnels.add(pair);
        for (const side of [socket, remote]) {
          side.on('error', pair.close);
          side.on('close', () => { tunnels.delete(pair); pair.close(); });
        }
        remote.pipe(socket).pipe(remote);
        resolve(true);
      });
      request.end();
    });
  }

  const reachable = async target => (await Promise.all(target.contact.urls.map(base => probe(target, base)))).some(Boolean);
  const dropTunnels = () => { for (const pair of [...tunnels]) pair.close(); };
  return {
    server,
    reachable,
    // Solo se da por perdido si el dominio público contesta siempre desde otros
    // procesos. Un corte de red o del propio dominio no prueba nada.
    async findable(target) {
      const { publicUrl } = target.contact;
      if (!publicUrl || await reachable(target)) return true;
      for (let attempt = 0; attempt < 6; attempt++) if (await ask(target, publicUrl, 3000) !== 421) return true;
      return false;
    },
    // Los clientes de un titular que ya no lo es se reconectan con el nuevo.
    follow(target) {
      if (leader?.owner === target.owner && leader.contact.key === target.contact.key && !local) return;
      local = null;
      leader = target;
      discovery = route = null;
      dropTunnels();
      changed();
    },
    lead(platform) {
      discovery = leader = route = null;
      local = platform;
      dropTunnels();
      changed();
    },
    pause() { local = null; },
    retire() { retiring = true; },
    async close() {
      closed = true;
      dropTunnels();
      changed();
      await new Promise(resolve => {
        server.close(resolve);
        server.closeIdleConnections();
        setTimeout(() => server.closeAllConnections(), 1500).unref();
      });
    }
  };
}
