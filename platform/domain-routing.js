import { createServer } from 'node:http';
import { createProxyServer } from 'http-proxy-3';
import { previousOrigins, siteOrigin } from '../src/origins.js';

const aliases = new Set(previousOrigins.map(origin => new URL(origin).hostname));
const documents = /^\/(?:$|[a-z0-9-]+(?:\.html|\/(?:index\.html)?)?$|admin\/(?:reportes|estadisticas)$)/i;

// Una app web instalada solo puede ocultar la barra de Chrome dentro del
// origen donde se instaló. El arranque de un WebAPK puede enviar el mismo
// User-Agent que Chrome. Estos indicios solo deciden la navegación, nunca el acceso.
function keepAndroidOrigin({ headers }) {
  return /\bAndroid\b/i.test(headers['user-agent'] || '')
    || headers['sec-ch-ua-platform'] === '"Android"'
    || headers['x-requested-with'] === 'com.haveabite.games'
    || headers.referer?.startsWith('android-app://');
}

// Keep paths and queries intact. Browsers also carry the original fragment across
// the redirect, including the single-use code in link-device.html#device=…
export function canonicalPage(req, res, next) {
  const host = req.headers.host?.toLowerCase().replace(/:443$/, '');
  if (!aliases.has(host) || !['GET', 'HEAD'].includes(req.method)
    || keepAndroidOrigin(req) || !documents.test(req.path) || ['/health', '/socket.io/'].includes(req.path)) return next();
  res.set('Cache-Control', 'no-store').redirect(302, siteOrigin + req.originalUrl);
}

export function isRenderRelay(env) {
  // Never start a second room manager against the same Turso database: two of
  // them would keep taking the rooms from each other and disconnecting everyone.
  return env.RENDER === 'true' && previousOrigins.some(origin => origin.endsWith('.onrender.com')
    && (env.RENDER_EXTERNAL_HOSTNAME === new URL(origin).hostname || env.RENDER_EXTERNAL_URL === origin));
}

// Older Capacitor builds cannot follow a redirect for either the signed update
// manifest or their WebSocket. Use one fixed upstream, never a request-supplied host.
export function createRenderRelay(target = siteOrigin) {
  const proxy = createProxyServer({ target, changeOrigin: true, secure: true, proxyTimeout: 45000 });
  proxy.on('error', (_error, _req, res) => {
    if (res?.writeHead && !res.headersSent) res.writeHead(502, { 'Cache-Control': 'no-store' }).end();
    else res?.destroy();
  });
  const clean = req => {
    if (req.headers['x-hab-relay'] || !/^\/(?![\/\\])/.test(req.url)) return false;
    for (const name of Object.keys(req.headers)) {
      if (/^(forwarded$|x-forwarded-|cf-|x-real-ip$|cookie$|proxy-authorization$)/i.test(name)) delete req.headers[name];
    }
    req.headers['x-hab-relay'] = 'render';
    return true;
  };
  const server = createServer((req, res) => {
    if (!clean(req)) return res.writeHead(400).end();
    const path = req.url.split('?')[0];
    if (path === '/health') {
      return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ ok: true, relay: true }));
    }
    // Para Android servir el mismo HTML a través del proxy. Las rutas
    // relativas, localStorage y el service worker siguen en el origen instalado.
    if (documents.test(path) && ['GET', 'HEAD'].includes(req.method) && !keepAndroidOrigin(req)) {
      return res.writeHead(302, { Location: siteOrigin + req.url, 'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer' }).end();
    }
    proxy.web(req, res);
  });
  const sockets = new Set();
  server.on('upgrade', (req, socket, head) => {
    if (!clean(req) || req.url.split('?')[0] !== '/socket.io/') return socket.destroy();
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    proxy.ws(req, socket, head);
  });
  const close = () => new Promise(resolve => {
    for (const socket of sockets) socket.destroy();
    server.close(resolve);
  });
  return { server, close };
}
