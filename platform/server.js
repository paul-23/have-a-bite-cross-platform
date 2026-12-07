import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import express from 'express';
import { Server } from 'socket.io';
import sharp from 'sharp';
import { checkPassword, emailAddress, makePassword } from './credentials.js';
import { gameIds } from './games.js';
import { openStore, avatars } from './store.js';
import { createPush, webSubscription } from './push.js';
import { mountRooms } from './rooms.js';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { CATEGORIES } = require('../servers/stop/game.js');
const { categories } = require('../server/cards.json');
const root = fileURLToPath(new URL('../', import.meta.url));
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function isPhoto(input) {
  return input.subarray(0, 8).equals(pngSignature)
    || input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff
    || input.toString('ascii', 0, 4) === 'RIFF' && input.toString('ascii', 8, 12) === 'WEBP';
}

export function createPlatform({ filename = process.env.HAB_DB || join(root, 'data/have-a-bite.sqlite'), retentionMs, seatGraceMs, tournamentsEnabled = false } = {}) {
  const app = express();
  const server = createServer(app);
  const io = new Server(server, { maxHttpBufferSize: 32_768 });
  const store = openStore(filename);
  const push = createPush(store);
  app.disable('x-powered-by');
  if (process.env.HAB_TRUST_PROXY === '1') app.set('trust proxy', 1);

  io.of('/lobby');
  const platform = io.of('/platform');
  platform.use((socket, next) => {
    const profile = store.authenticate(socket.handshake.auth.profileToken);
    if (!profile) return next(Error('Perfil no válido.'));
    socket.data.profile = profile.id;
    next();
  });
  platform.on('connection', socket => socket.join(socket.data.profile));
  function notify(notice) {
    const { profile, ...view } = notice;
    platform.to(profile).emit('notification', view);
    push.deliver(notice);
  }

  const rooms = mountRooms(io, store, notify, { retentionMs, seatGraceMs, tournamentsEnabled });
  const api = express.Router();
  const nativeOrigins = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);
  const limits = new Map(), accountRequests = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const map of [limits, accountRequests]) {
      for (const [ip, entry] of map) if (now >= entry.until) map.delete(ip);
    }
  }, 60_000).unref();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (nativeOrigins.has(req.get('Origin'))) {
      res.vary('Origin');
      res.set('Access-Control-Allow-Origin', req.get('Origin'));
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    const now = Date.now();
    const key = req.ip;
    let entry = limits.get(key);
    if (!entry || now >= entry.until) {
      entry = { until: now + 60_000, count: 0 };
      limits.set(key, entry);
    }
    if (++entry.count > 180) return res.status(429).json({ error: 'Demasiadas solicitudes. Inténtalo en un minuto.' });
    next();
  });
  const normalJson = express.json({ limit: '8kb' });
  const imageJson = express.json({ limit: '132kb' });
  api.use((req, res, next) => (req.path === '/profile/photo' ? imageJson : normalJson)(req, res, next));
  api.get('/photo/:id/:version', (req, res) => {
    const photo = store.photo(req.params.id);
    if (!photo || photo.version !== req.params.version) return res.sendStatus(404);
    res.set({ 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.type('image/webp').send(Buffer.from(photo.contents));
  });
  api.get('/config', (_req, res) => res.json({ avatars, push: push.config }));
  api.use((req, res, next) => {
    const token = req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    req.profile = store.authenticate(token);
    req.profileToken = token;
    if (!req.profile && !(req.method === 'POST' && ['/profile', '/profile/claim', '/profile/login'].includes(req.path) && !token)) {
      return res.status(401).json({ error: 'Necesitas un perfil válido.' });
    }
    if (req.body !== null && (Array.isArray(req.body) || typeof req.body !== 'object')) req.body = {};
    next();
  });
  const limitAccount = (req, res, next) => {
    const now = Date.now(), key = req.ip;
    let limit = accountRequests.get(key);
    if (!limit || now >= limit.until) {
      limit = { count: 0, until: now + 15 * 60_000 };
      accountRequests.set(key, limit);
    }
    if (++limit.count > 16) return res.status(429).json({ error: 'Demasiados intentos. Prueba en unos minutos.' });
    next();
  };
  const asynchronous = action => (req, res, next) => void action(req, res).catch(next);
  const credentials = async body => ({ email: emailAddress(body.email), password: await makePassword(body.password) });
  api.post('/profile', limitAccount, asynchronous(async (req, res) => {
    const body = req.body || {};
    const login = !req.profile && (body.email || body.password) ? await credentials(body) : undefined;
    res.json(store.saveProfile(req.profile?.id, body, login));
  }));
  api.post('/profile/credentials', limitAccount, asynchronous(async (req, res) => {
    const login = await credentials(req.body || {});
    store.saveCredentials(req.profile.id, login);
    res.json({ email: login.email });
  }));
  api.post('/profile/login', limitAccount, asynchronous(async (req, res) => {
    if (req.profile) return res.status(409).json({ error: 'Cierra la sesión actual antes de iniciar otra.' });
    const login = store.credentials(emailAddress(req.body?.email));
    if (!await checkPassword(req.body?.password, login?.password)) {
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    res.json({ ...store.issueDevice(login.profile), email: store.profileEmail(login.profile) });
  }));
  api.post('/profile/logout', (req, res) => {
    if (!store.profileEmail(req.profile.id)) throw Error('Vincula un correo antes de cerrar sesión.');
    store.revokeDevice(req.profile.id, req.profileToken);
    res.sendStatus(204);
  });
  api.post('/profile/photo', asynchronous(async (req, res) => {
    const image = req.body?.image;
    if (typeof image !== 'string' || image.length > 128_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) {
      throw Error('Elige una imagen JPG, PNG o WebP.');
    }
    const input = Buffer.from(image, 'base64');
    if (!isPhoto(input)) throw Error('Elige una imagen JPG, PNG o WebP.');
    let contents;
    try {
      contents = await sharp(input, { limitInputPixels: 4_000_000, animated: false })
        .rotate().resize(192, 192, { fit: 'cover' }).webp({ quality: 84 }).toBuffer();
    } catch { throw Error('La imagen no es válida. Prueba con otra foto.'); }
    res.json(store.savePhoto(req.profile.id, contents));
  }));
  api.delete('/profile/photo', (req, res) => res.json(store.savePhoto(req.profile.id, null)));
  api.post('/profile/link', (req, res) => res.json(store.makeProfileLink(req.profile.id)));
  api.post('/profile/claim', (req, res) => {
    if (req.profile) return res.status(409).json({ error: 'Este dispositivo ya tiene un perfil.' });
    res.json(store.claimProfileLink(req.body?.code));
  });
  api.get('/profile', (req, res) => res.json({
    ...store.profile(req.profile.id), email: store.profileEmail(req.profile.id), stats: store.stats(req.profile.id), rooms: rooms.activeRooms(req.profile.id)
  }));
  api.get('/friends', (req, res) => res.json(store.friends(req.profile.id)));
  api.post('/friends', (req, res) => {
    store.addFriend(req.profile.id, req.body?.code);
    res.sendStatus(204);
  });
  api.delete('/friends/:id', (req, res) => {
    store.removeFriend(req.profile.id, req.params.id);
    res.sendStatus(204);
  });
  if (tournamentsEnabled) {
    api.get('/tournaments', (req, res) => res.json(store.tournaments(req.profile.id)));
    api.post('/tournaments', (req, res) => res.json(store.createTournament(req.profile.id, req.body?.name)));
    api.post('/tournaments/join', (req, res) => res.json(store.joinTournament(req.profile.id, req.body?.code)));
    api.get('/tournaments/:code', (req, res) => res.json(store.tournamentBoard(req.profile.id, req.params.code)));
    api.post('/tournaments/:code/finish', (req, res) => {
      store.finishTournament(req.profile.id, req.params.code);
      res.sendStatus(204);
    });
  }
  api.get('/notifications', (req, res) => res.json(store.inbox(req.profile.id)));
  api.post('/notifications/:id/read', (req, res) => {
    store.readNotice(req.profile.id, req.params.id);
    res.sendStatus(204);
  });
  api.post('/subscriptions', (req, res) => {
    const { kind, token, subscription } = req.body || {};
    if (!Object.hasOwn(push.config, kind) || kind === 'vapidKey' || !push.config[kind]) {
      throw Error('Las notificaciones de este dispositivo no están disponibles.');
    }
    if (kind === 'web') {
      const data = webSubscription(subscription);
      store.subscribe(req.profile.id, kind, data.endpoint, data);
    } else {
      const pattern = kind === 'ios' ? /^[a-fA-F0-9]{64}$/ : /^[a-zA-Z0-9_:-]{20,4096}$/;
      if (typeof token !== 'string' || !pattern.test(token)) throw Error('Registro del dispositivo no válido.');
      store.subscribe(req.profile.id, kind, token, {});
    }
    res.sendStatus(204);
  });
  api.delete('/subscriptions', (req, res) => {
    const { kind, endpoint } = req.body || {};
    if (typeof kind !== 'string' || typeof endpoint !== 'string') throw Error('Suscripción no válida.');
    store.unsubscribe(kind, endpoint, req.profile.id);
    res.sendStatus(204);
  });
  api.use((_req, res) => res.status(404).json({ error: 'Recurso no disponible.' }));
  api.use((error, _req, res, _next) => {
    if (error.code?.startsWith('ERR_SQLITE')) {
      console.error('Error de almacenamiento de Have a Bite.', error.code);
      return res.status(503).json({ error: 'No se pudieron guardar los cambios.' });
    }
    res.status(400).json({ error: error.type ? 'Solicitud no válida.' : error.message });
  });

  app.use('/api', api);
  app.get('/health', (_req, res) => res.json({ ok: true, games: gameIds }));
  app.get('/hdp/categories', (_req, res) => res.json(categories));
  app.get('/stop/categories', (_req, res) => res.json(CATEGORIES));
  const associated = join(root, 'link-site/.well-known');
  for (const file of ['assetlinks.json', 'apple-app-site-association']) {
    app.get('/.well-known/' + file, (_req, res) => {
      const source = join(associated, file);
      if (!existsSync(source)) return res.sendStatus(404);
      res.type('application/json').sendFile(source);
    });
  }
  app.use(express.static(join(root, 'www'), { setHeaders(res, filename) {
    if (/\/(?:config\.js|sw\.js)$/.test(filename)) res.set('Cache-Control', 'no-cache');
  } }));
  for (const route of ['/invite.html', ...gameIds.map(game => '/invite-' + game + '.html')]) {
    app.get(route, (_req, res) => res.sendFile(join(root, 'link-site', route.slice(1))));
  }
  app.get('/invite-config.js', (_req, res) => res.sendFile(join(root, 'www', 'config.js')));
  for (const asset of ['invite.js', 'invite.css']) {
    app.get('/' + asset, (_req, res) => res.sendFile(join(root, 'link-site', asset)));
  }

  return {
    app, server, io,
    async close() {
      rooms.stop();
      clearInterval(cleanup);
      await io.close();
      store.close();
    }
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const { server, close } = createPlatform();
  const port = Number(process.env.PORT) || 3000;
  server.listen(port, '0.0.0.0', () => console.log('Have a Bite · ' + port));
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => { void close().catch(() => { process.exitCode = 1; }); });
  }
}
