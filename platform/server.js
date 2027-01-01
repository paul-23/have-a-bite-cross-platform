import { canonicalPage, createRenderRelay, isRenderRelay } from './domain-routing.js';
import { localizedPages } from './seo.js';
import { gameTips, isSitePath, mountSite } from './site.js';
import { contactEmail, siteOrigin } from '../src/origins.js';
import { languageOf } from '../src/i18n/language.js';
import { ui } from './language.js';
import { randomBytes, randomUUID } from 'node:crypto';
import { createServer } from 'node:http';
import { contactOf, createFront } from './front.js';
import { keepTurn, openLease } from './lease.js';
import { setTimeout as sleep } from 'node:timers/promises';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import express from 'express';
import compression from 'compression';
import { cacheSessions, transient } from './storage-resilience.js';
import { Server } from 'socket.io';
import sharp from 'sharp';
import { checkPassword, emailAddress, makePassword, outdatedPassword } from './credentials.js';
import { createAnalytics } from './analytics.js';
import { gameIds, legacyGameIds, titles } from './games.js';
import { noticeIcon, noticeLink, toneIcons } from '../src/notice-icons.js';
import { openStore, avatars, StorageError } from './store.js';
import { createPush, webSubscription } from './push.js';
import { webPushReason } from './web-push.js';
import { createGoogleAuth } from './google-auth.js';
import { createAppleAuth } from './apple-auth.js';
import { giveCookie, readCookie } from './sign-in-check.js';
import { createMailer } from './mailer.js';
import { letter, mountMailArt } from './letters.js';
import { mountRecovery } from './recovery.js';
import { createErrorLog } from './app-errors.js';
import { mountRooms } from './rooms.js';
import { adPages } from './ads.js';
import { createBrandFiles, normalizeLogo, readBrand } from './brand.js';
import { readSeasons } from './season-settings.js';
import { suspensionText } from './moderation.js';
import { gifts } from '../src/rewards.js';
import { commonPassword, createLimiter, createLoginGuard, socketAddress, clientNetwork, networkKey } from './limits.js';
import { createRequire } from 'node:module';

// Clients installed before the rename read games[room.game] directly.
// Keep their API vocabulary until they load the new web bundle.
const oldIds = new Map(Object.entries(legacyGameIds).map(([old, id]) => [id, old]));
function catalogItem(req, item) {
  const legacy = oldIds.get(item.game);
  return legacy && req.get('Accept') !== 'application/json; catalog=2' ? { ...item, game: legacy } : item;
}

const require = createRequire(import.meta.url);
const { CATEGORIES } = require('./engines/stop/game.js');
const { categories } = require('./engines/frases/cards.json');
const root = fileURLToPath(new URL('../', import.meta.url));
const escapeHtml = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const pngSignature = Buffer.from('89504e470d0a1a0a', 'hex');

function isPhoto(input) {
  return input.subarray(0, 8).equals(pngSignature)
    || input[0] === 0xff && input[1] === 0xd8 && input[2] === 0xff
    || input.toString('ascii', 0, 4) === 'RIFF' && input.toString('ascii', 8, 12) === 'WEBP';
}

function createWebApp() {
  const app = express();
  app.disable('x-powered-by');
  if (process.env.HAB_TRUST_PROXY === '1') app.set('trust proxy', 1);

  // Cabeceras de seguridad (AUDITORIA.md S-12). El código no usa scripts en línea ni eval, así que la CSP es estricta.
  const contentSecurityPolicy = [
    "default-src 'self'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:", "connect-src 'self'", "media-src 'self'",
    "worker-src 'self'", "manifest-src 'self'", "frame-src 'self' https://*.wikipedia.org", "frame-ancestors 'self'", "base-uri 'self'",
    "form-action 'self'", "object-src 'none'"
  ].join('; ');
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': contentSecurityPolicy,
      'X-Content-Type-Options': 'nosniff',
      'X-Frame-Options': 'SAMEORIGIN',
      'Referrer-Policy': 'strict-origin-when-cross-origin',
      'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups'
    });
    if (req.secure) res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    next();
  });
  app.use(canonicalPage);
  return app;
}

function mountPublicAssets(app) {
  // Only compress public assets, never private session or OAuth responses.
  app.use(compression({ threshold: 1024, level: 4 }));
  mountMailArt(app);
  app.use(adPages(join(root, 'www'), gameTips));
  mountSite(app);
  app.use(localizedPages(join(root, 'www'), ['/', '/privacidad.html', ...gameIds.map(id => `/${id}/`)]));
  app.use(express.static(join(root, 'www'), { setHeaders(res, filename) {
    if (/\.html$/.test(filename)) res.set('Cache-Control', 'private, no-store');
    else if (/\.(?:woff2?|ttf|webp|svg|png|jpe?g|avif|ico)$/i.test(filename)) {
      const versioned = /^[a-f0-9]{16}$/.test(res.req.query.v || '');
      res.set('Cache-Control', versioned ? 'public, max-age=31536000, immutable'
        : /\.(?:woff2?|ttf)$/i.test(filename) ? 'public, max-age=604800' : 'public, max-age=3600');
    }
    else if (/\.(?:js|css|json)$/.test(filename)) res.set('Cache-Control', 'no-cache, must-revalidate');
  } }));
}

export async function createPlatform({
  filename = process.env.HAB_DB || join(root, 'data/have-a-bite.sqlite'),
  databaseUrl = process.env.TURSO_DATABASE_URL, databaseToken = process.env.TURSO_AUTH_TOKEN,
  retentionMs, seatGraceMs, tournamentsEnabled = false, onStorageFailure, googleOptions, appleOptions, mailOptions, inactiveAfterDays, adminProfiles
} = {}) {
  const app = createWebApp();
  const server = createServer(app);
  const nativeOrigins = new Set(['capacitor://localhost', 'https://localhost', 'http://localhost']);
  // The engine protects the first handshake (including /lobby); namespace
  // limits also cover repeated joins on an already-open transport.
  const handshakes = createLimiter({ windowMs: 60_000, max: 360 });
  let proxyWarned = process.env.HAB_TRUST_PROXY === '1';
  function warnUntrustedProxy(req) {
    if (proxyWarned || !req.headers['x-forwarded-for']) return;
    proxyWarned = true;
    console.warn('Falta HAB_TRUST_PROXY=1: detrás de un proxy todas las personas comparten el mismo límite de conexiones.');
  }
  const io = new Server(server, {
    allowRequest(req, done) {
      warnUntrustedProxy(req);
      done(null, handshakes.take(clientNetwork(req.headers, req.socket.remoteAddress)));
    },
    // El latido frecuente mantiene abierta la conexión en proxies y redes móviles,
    // y detecta en 40 s la que se ha quedado colgada.
    maxHttpBufferSize: 32_768, pingInterval: 15_000, pingTimeout: 25_000,
    cors: { origin: [...nativeOrigins] }
  });
  const store = cacheSessions(await openStore(filename, { databaseUrl, databaseToken }));
  const analytics = createAnalytics(store);
  let rooms, push, google, apple;
  const mailer = createMailer(store, mailOptions);
  await mailer.load();
  const connections = createLimiter({ windowMs: 60_000, max: 600 });
  const allowConnection = socket => connections.take(socketAddress(socket));

  io.of('/lobby').use((socket, next) => allowConnection(socket) ? next() : next(Error('Demasiadas conexiones.')));
  io.of('/lobby').on('connection', socket => analytics.watch(socket, 'lobby'));
  const platform = io.of('/platform');
  platform.use((socket, next) => {
    if (!allowConnection(socket)) return next(Error('Demasiadas conexiones. Inténtalo en un minuto.'));
    Promise.resolve(store.authenticate(socket.handshake.auth.profileToken)).then(profile => {
      if (!profile) return next(Error('Perfil no válido.'));
      socket.data.profile = profile.id;
      next();
    }, () => next(Error('No se pudo consultar el perfil. Inténtalo de nuevo.')));
  });
  // A connected socket may belong to a hidden tab or a suspended WebView.
  // Socket.IO removes each session from both rooms on disconnect.
  const visibleRoom = profile => 'visible:' + profile;
  const isVisible = profile => platform.adapter.rooms.has(visibleRoom(profile));
  platform.on('connection', socket => {
    const profile = socket.data.profile;
    socket.join(profile);
    const visibility = (active, ack) => {
      if (active === true) socket.join(visibleRoom(profile));
      else socket.leave(visibleRoom(profile));
      if (typeof ack === 'function') ack({ ok: true });
    };
    visibility(socket.handshake.auth.foreground);
    socket.on('foreground', visibility);
  });
  function notify(notice) {
    const { profile, ...view } = notice;
    platform.to(profile).emit('notification', view);
    if (!isVisible(profile)) void push.deliver(notice, () => isVisible(profile)).catch(() => console.warn('Se aplazó el aviso push.'));
  }

  // Lo que la administración decide para toda la app: orden y juegos ocultos del lobby, aviso general, logotipo y temporadas.
  const appConfig = { lobby: { order: [], hidden: [], today: null }, notice: null, brand: readBrand(null) };
  try {
    const { order = [], hidden = [], today = null } = await store.setting('lobby') ?? {};
    // Un juego renombrado conserva su sitio y su visibilidad.
    const current = ids => [...new Set(ids.map(id => legacyGameIds[id] ?? id))];
    appConfig.lobby = { order: current(order), hidden: current(hidden), today: today && { ...today, game: current([today.game])[0] } };
    appConfig.notice = await store.setting('notice');
    appConfig.brand = readBrand(await store.setting('brand'));
  } catch { console.warn('No se pudieron leer los ajustes de la app; se usa el orden por defecto.'); }
  const activeNotice = () => appConfig.notice && (!appConfig.notice.until || appConfig.notice.until > Date.now()) ? appConfig.notice : null;
  const gameEnabled = id => !appConfig.lobby.hidden.includes(id);
  const publicConfig = () => ({ lobby: appConfig.lobby, notice: activeNotice(), brand: appConfig.brand, seasons: store.seasons().filter(season => season.active) });
  // Cada lobby abierto aplica el cambio al momento: web, apps y pestañas en segundo plano.
  const announceConfig = () => io.of('/lobby').emit('hab:config', publicConfig());

  // Moderación: los perfiles administradores (HAB_ADMIN_PROFILES, separados por comas) revisan los reportes.
  const admins = new Set(String(adminProfiles ?? process.env.HAB_ADMIN_PROFILES ?? '').split(',').map(id => id.trim().toUpperCase()).filter(Boolean));
  // Dispositivos bloqueados: es la única forma de frenar a quien juega sin cuenta. Hasta cuándo, o null si es para siempre.
  const bars = new Map((await store.bans()).map(({ device, until }) => [device, until]));
  const isBarred = (device, profile) => bars.has(device) && (bars.get(device) ?? Infinity) > Date.now() && !admins.has(profile);
  try {
    push = createPush(store);
    google = createGoogleAuth(store, googleOptions);
    apple = createAppleAuth(store, appleOptions);
    rooms = await mountRooms(io, store, notify, { analytics, retentionMs, seatGraceMs, tournamentsEnabled, onStorageFailure, allowConnection, isVisible, gameEnabled, gameOrder: () => appConfig.lobby.order, isBarred,
      onProfileChange: view => platform.to(view.id).emit('profileChanged', view),
      onResults: id => platform.to(id).emit('resultsChanged'),
      removeNotice: ({ id, profile }) => platform.to(profile).emit('notificationRemoved', id),
      onReport: report => submitReport(report)
    });
  } catch (error) {
    await analytics.close();
    store.close();
    throw error;
  }
  async function submitReport(report) {
    const created = await store.createReport(report);
    if (!created) return null;
    for (const admin of admins) {
      const notice = await store.addNotice({
        profile: admin, key: 'report:' + created.id, type: 'report', text: 'Hay un reporte nuevo pendiente de revisar.', game: '', room: ''
      }).catch(() => null);
      if (notice) notify(notice);
    }
    return created;
  }
  const build = (() => {
    try { return JSON.parse(readFileSync(join(root, 'www', 'web-version.json'), 'utf8')).version; } catch { return null; }
  })();
  const errors = createErrorLog(store, { build, maps: join(root, 'maps'), games: gameIds, async onRepeated({ id }) {
    for (const admin of admins) {
      const notice = await store.addNotice({ profile: admin, key: 'error:' + id, type: 'admin', text: 'Un fallo de la app se está repitiendo. Lo tienes en Administración, al final de Juegos.', game: '', room: '' }).catch(() => null);
      if (notice) notify(notice);
    }
  } });
  const asynchronous = action => (req, res, next) => void action(req, res, next).catch(next);
  const api = express.Router();
  const limits = new Map(), accountRequests = new Map(), pushTests = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const map of [limits, accountRequests, pushTests]) {
      for (const [ip, entry] of map) if (now >= entry.until) map.delete(ip);
    }
  }, 60_000).unref();
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    if (nativeOrigins.has(req.get('Origin'))) {
      res.vary('Origin');
      res.set('Access-Control-Allow-Origin', req.get('Origin'));
      res.set('Access-Control-Allow-Headers', 'Authorization, Content-Type');
      res.set('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    }
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    const now = Date.now();
    const key = networkKey(req.ip);
    let entry = limits.get(key);
    if (!entry || now >= entry.until) {
      entry = { until: now + 60_000, count: 0 };
      limits.set(key, entry);
    }
    if (++entry.count > 720) return res.status(429).json({ error: 'Demasiadas solicitudes. Inténtalo en un minuto.' });
    next();
  });
  const normalJson = express.json({ limit: '8kb' });
  const imageJson = express.json({ limit: '132kb' }), logoJson = express.json({ limit: '1400kb' });
  const parsers = { '/profile/photo': imageJson, '/admin/brand/image': logoJson };
  api.use((req, res, next) => (parsers[req.path] || normalJson)(req, res, next));
  api.get('/brand/:version/:name', asynchronous(createBrandFiles(store, join(root, 'www/manifest.webmanifest'))));
  api.get('/photo/:id/:version', asynchronous(async (req, res) => {
    const photo = await store.photo(req.params.id);
    if (!photo || photo.version !== req.params.version) return res.sendStatus(404);
    res.set({ 'Cache-Control': 'public, max-age=86400', 'X-Content-Type-Options': 'nosniff' });
    res.type('image/webp').send(Buffer.from(photo.contents));
  }));
  const webVersion = join(root, 'www/web-version.json');
  api.get('/web-version', (_req, res) => res.sendFile(webVersion));
  api.get('/config', (_req, res) => res.json({ avatars, push: push.config, google: !!google, apple: !!apple, mail: mailer.ready, ...publicConfig() }));
  api.get('/rooms/:code', (req, res) => {
    const code = req.params.code.toUpperCase();
    let game;
    try { game = /^[A-HJ-NP-Z2-9]{6}$/.test(code) ? rooms.findRoom(code, networkKey(req.ip)) : null; } catch (error) { return res.status(429).json({ error: error.message }); }
    if (!game) return res.status(404).json({ error: 'No hay ninguna mesa con ese código. Compruébalo con quien la creó.' });
    res.json({ game, code });
  });
  api.post('/rooms/gone', (req, res) => {
    const list = Array.isArray(req.body?.rooms) ? req.body.rooms.slice(0, 40) : [];
    if (!list.every(room => room && [room.game, room.code, room.token].every(value => typeof value === 'string'))) return res.status(400).json({ error: 'Solicitud no válida.' });
    res.json({ gone: rooms.goneRooms(list) });
  });
  // Sin sesión: quien ha olvidado la contraseña, quien borra su cuenta desde la web y los fallos que manda la app.
  api.post('/errors', errors.receive);
  const recovery = mountRecovery(api, { store, mailer, asynchronous, deleteAccount, onReset({ profile, email }) {
    logins.succeed(email);
    disconnectProfile(profile);
  } });
  api.use(asynchronous(async (req, res, next) => {
    const token = req.get('Authorization')?.match(/^Bearer (.+)$/)?.[1];
    res.vary('Accept').set('Cache-Control', 'private, no-store');
    req.profile = await store.authenticate(token);
    req.profileToken = token;
    if (req.profile && !limiters.api.take(req.profile.id)) return res.status(429).json({error:tooMany});
    if (!req.profile && !(req.method === 'POST' && ['/profile', '/profile/claim', '/profile/login', '/auth/google/start', '/auth/google/complete', '/auth/apple/start', '/auth/apple/complete'].includes(req.path) && !token)) {
      return res.status(401).json({ error: 'Necesitas un perfil válido.' });
    }
    if (req.body !== null && (Array.isArray(req.body) || typeof req.body !== 'object')) req.body = {};
    next();
  }));
  // Límites por perfil (y por IP si no hay perfil) para las acciones que se pueden abusar (AUDITORIA.md S-10).
  const perProfile = (limiter, message) => (req, res, next) =>
    limiter.take(req.profile?.id ?? networkKey(req.ip)) ? next() : res.status(429).json({ error: message });
  const limiters = {
    api: createLimiter({windowMs:60_000,max:180}), edits: createLimiter({windowMs:60_000,max:30}),
    photo: createLimiter({ windowMs: 3_600_000, max: 10 }), friends: createLimiter({ windowMs: 3_600_000, max: 30 }),
    search: createLimiter({ windowMs: 3_600_000, max: 120 }), subscriptions: createLimiter({ windowMs: 3_600_000, max: 30 })
  };
  const tooMany = 'Has hecho demasiadas solicitudes. Inténtalo más tarde.';
  const logins = createLoginGuard();
  const limitAccount = (req, res, next) => {
    const now = Date.now(), key = req.profile?.id ?? networkKey(req.ip);
    let limit = accountRequests.get(key);
    if (!limit || now >= limit.until) {
      limit = { count: 0, until: now + 15 * 60_000 };
      accountRequests.set(key, limit);
    }
    if (++limit.count > 16) return res.status(429).json({ error: 'Demasiados intentos. Prueba en unos minutos.' });
    next();
  };
  function beginSignIn(res, provider, { browser, ...flow }) {
    if (browser) giveCookie(res, provider, browser);
    res.json(flow);
  }
  api.post('/auth/google/start', limitAccount, asynchronous(async (req, res) => {
    if (!google) return res.status(503).json({ error: 'Google aún no está configurado en este servidor.' });
    beginSignIn(res, 'google', await google.start(req.profile?.id, req.body?.native === true, req.body?.confirm === true));
  }));
  api.post('/auth/google/complete', asynchronous(async (req, res) => {
    if (!google) return res.status(503).json({ error: 'Google aún no está configurado en este servidor.' });
    res.json(await google.complete(req.body || {}, req.profile?.id));
  }));
  // Página de vuelta de Google o Apple. En la app abre Have a Bite por su enlace propio; en la web cierra la
  // pestaña y, si el navegador no lo permite (Safari en el móvil, o tras las cabeceras COOP de Google),
  // vuelve sola al lobby, que termina el acceso. El botón hace lo mismo por si el script no llega a actuar.
  function providerPage(req, res, ok, message, native = false) {
    const code = ok?.code ?? null;
    const nonce = randomBytes(18).toString('base64');
    const t = ui(req.get('Accept-Language'));
    // No OAuth code, ticket or user data crosses the app link, only the short code that proves who came back. The
    // initiating device still has to claim its original ticket over HTTPS.
    // Un enlace de vuelta caducado o manipulado no abre la app ni ejecuta nada: solo ofrece ir al lobby.
    const target = !ok ? '/' : native ? 'haveabite://open/auth/google' + (code ? '?code=' + code : '') : code ? '/' : '/?auth=return';
    const script = native
      ? `location.replace(${JSON.stringify(target)});`
      : `const back=document.getElementById('back');const go=()=>{window.close();setTimeout(()=>location.replace(back.href),300);};
        back.addEventListener('click',event=>{event.preventDefault();go();});go();`;
    res.status(ok ? 200 : 400).set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': `default-src 'none'; script-src 'nonce-${nonce}'; style-src 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'` }).type('html').send(
      `<!doctype html><html lang="${languageOf(req.get('Accept-Language'))}"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
      <meta name="color-scheme" content="dark"><title>Have a Bite</title>
      <style>body{margin:0;min-height:100vh;min-height:100dvh;display:grid;place-items:center;background:#151322;color:#faf7ff;font:17px/1.5 system-ui,sans-serif}
      main{box-sizing:border-box;width:100%;max-width:30rem;padding:32px 24px;text-align:center}h1{margin:0 0 10px;font-size:1.6rem;line-height:1.2}
      p{margin:0 0 26px;color:#c9c5d8}.code{font-size:2.6rem;line-height:1;font-weight:800;letter-spacing:.06em;color:#fff;user-select:all}.mark{display:inline-grid;place-items:center;width:64px;height:64px;margin-bottom:20px;border-radius:50%;
      background:${ok ? '#d8fa6524;color:#d8fa65' : '#ff8c8c24;color:#ffb0b0'};font-size:30px;font-weight:800}
      a{display:block;padding:15px 20px;border-radius:16px;background:#d8fa65;color:#1c230a;font-weight:800;text-decoration:none}</style>
      <main><div class="mark" aria-hidden="true">${ok ? '✓' : '!'}</div><h1>${escapeHtml(t(message))}</h1>
      ${code ? `<p>${escapeHtml(t('Para terminar, escribe este código donde has pulsado el botón:'))}</p><p class="code">${code.slice(0, 3)} ${code.slice(3)}</p><p>${escapeHtml(t('Si no has sido tú quien ha empezado, cierra esta página y no le des el código a nadie.'))}</p>`
        : `<p>${escapeHtml(ok ? t('Volviendo a Have a Bite…') : t('Vuelve a Have a Bite e inténtalo de nuevo.'))}</p>`}
      <a id="back" href="${target}">${escapeHtml(t('Volver a Have a Bite'))}</a></main>
      ${ok && (native || !code) ? `<script nonce="${nonce}">history.replaceState(null,'',location.pathname);${script}</script>` : ''}</html>`);
  }
  app.get('/auth/google/callback', asynchronous(async (req, res) => {
    const ok = google && await google.callback(req.query, readCookie(req, 'google'));
    providerPage(req, res, ok, ok ? 'Google ha confirmado tu identidad.' : 'No se pudo completar el acceso con Google.',
      String(req.query.state ?? '').startsWith('app.'));
  }));
  // Apple devuelve el resultado con un POST de formulario (response_mode=form_post).
  app.post('/auth/apple/callback', express.urlencoded({ extended: false, limit: '16kb' }), asynchronous(async (req, res) => {
    const ok = apple && await apple.callback(req.body, readCookie(req, 'apple'));
    providerPage(req, res, ok, ok ? 'Apple ha confirmado tu identidad.' : 'No se pudo completar el acceso con Apple.');
  }));
  api.post('/auth/apple/start', limitAccount, asynchronous(async (req, res) => {
    if (!apple) return res.status(503).json({ error: 'Apple aún no está configurado en este servidor.' });
    beginSignIn(res, 'apple', await apple.start(req.profile?.id, req.body?.native === true, req.body?.confirm === true));
  }));
  api.post('/auth/apple/complete', asynchronous(async (req, res) => {
    if (!apple) return res.status(503).json({ error: 'Apple aún no está configurado en este servidor.' });
    res.json(await apple.complete(req.body || {}, req.profile?.id));
  }));
  const credentials = async body => {
    const email = emailAddress(body.email);
    if (typeof body.password === 'string' && commonPassword(body.password, email)) {
      throw Error('Esa contraseña es demasiado fácil de adivinar. Elige otra.');
    }
    return { email, password: await makePassword(body.password) };
  };
  const editProfile = perProfile(limiters.edits, tooMany);
  api.post('/profile', (req, res, next) => (req.profile ? editProfile : limitAccount)(req, res, next), asynchronous(async (req, res) => {
    const body = req.body || {};
    // Un alta nueva (con o sin correo) exige aceptar los términos y confirmar la edad mínima.
    const login = !req.profile && (body.email || body.password) ? await credentials(body) : undefined;
    const profile = await store.saveProfile(req.profile?.id, body, login);
    rooms.updateProfile(profile);
    res.json(login ? { ...profile, email: login.email } : profile);
  }));
  api.post('/profile/credentials', limitAccount, asynchronous(async (req, res) => {
    const login = await credentials(req.body || {});
    await store.saveCredentials(req.profile.id, login);
    res.json({ email: login.email });
  }));
  api.post('/profile/login', limitAccount, asynchronous(async (req, res) => {
    if (req.profile) return res.status(409).json({ error: 'Cierra la sesión actual antes de iniciar otra.' });
    const address = emailAddress(req.body?.email);
    // Fuerza bruta contra una cuenta desde muchas IP: espera creciente por correo (AUDITORIA.md S-11).
    const wait = logins.lockedFor(address);
    if (wait) return res.status(429).json({ error: 'Demasiados intentos con este correo. Prueba de nuevo en ' + Math.ceil(wait / 60_000) + ' min.' });
    const login = await store.credentials(address);
    if (!await checkPassword(req.body?.password, login?.password)) {
      logins.fail(address);
      return res.status(401).json({ error: 'Correo o contraseña incorrectos.' });
    }
    logins.succeed(address);
    if (outdatedPassword(login.password)) void makePassword(req.body.password).then(password => store.renewPassword(login.profile, login.password, password)).catch(() => {});
    const suspension = await store.suspended(login.profile);
    if (suspension) return res.status(403).json({ error: suspensionText(suspension) });
    const [account, email] = await Promise.all([store.issueDevice(login.profile), store.profileEmail(login.profile)]);
    res.json({ ...account, email });
  }));
  api.post('/profile/logout', asynchronous(async (req, res) => {
    await store.revokeDevice(req.profile.id, req.profileToken);
    disconnectProfile(req.profile.id, req.profileToken);
    res.sendStatus(204);
  }));
  api.post('/profile/photo', perProfile(limiters.photo, tooMany), asynchronous(async (req, res) => {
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
    const profile = await store.savePhoto(req.profile.id, contents);
    rooms.updateProfile(profile);
    res.json(profile);
  }));
  api.delete('/profile/photo', asynchronous(async (req, res) => {
    const profile = await store.savePhoto(req.profile.id, null);
    rooms.updateProfile(profile);
    res.json(profile);
  }));
  api.post('/profile/link', asynchronous(async (req, res) => res.json(await store.makeProfileLink(req.profile.id))));
  api.post('/profile/claim', limitAccount, asynchronous(async (req, res) => {
    if (req.profile) return res.status(409).json({ error: 'Este dispositivo ya tiene un perfil.' });
    res.json(await store.claimProfileLink(req.body?.code));
  }));
  api.get('/profile', asynchronous(async (req, res) => {
    const { id } = req.profile;
    const [profile, active] = await Promise.all([store.accountOverview(id), rooms.activeRooms(id)]);
    res.json({
      ...profile, admin: admins.has(id), stats: profile.stats.map(item => catalogItem(req, item)), rooms: active.map(item => catalogItem(req, item))
    });
  }));
  // Confirmación de mayoría de edad para los juegos +18 (AUDITORIA.md L-41).
  api.post('/profile/adult', asynchronous(async (req, res) => {
    await store.confirmAdult(req.profile.id);
    res.sendStatus(204);
  }));
  api.get('/profile/export', asynchronous(async (req, res) => {
    const data = await store.exportProfile(req.profile.id);
    res.set('Content-Disposition', 'attachment; filename="have-a-bite-mis-datos.json"');
    res.json(data);
  }));
  function disconnectProfile(id, token) {
    for (const namespace of ['platform', ...gameIds, ...Object.keys(legacyGameIds)]) {
      for (const socket of io.of('/' + namespace).sockets.values()) {
        const owner = typeof socket.data.profile === 'string' ? socket.data.profile : socket.data.profile?.id;
        if (token ? socket.handshake.auth.profileToken === token : owner === id) socket.disconnect();
      }
    }
  }
  async function deleteAccount(id) {
    // Apple exige revocar el acceso de Sign in with Apple al borrar la cuenta (guideline 5.1.1(v)).
    const appleLinked = apple && await store.profileApple(id);
    if (appleLinked?.refreshToken) await apple.revoke(appleLinked.refreshToken);
    await rooms.removeProfile(id);
    const { removedInvitations } = await store.deleteProfile(id);
    for (const { id: notice, profile } of removedInvitations) platform.to(profile).emit('notificationRemoved', notice);
    disconnectProfile(id);
  }
  api.delete('/profile', limitAccount, asynchronous(async (req, res) => {
    const { id, username, name } = req.profile;
    const expected = String(username || name).trim().toLowerCase();
    const typed = typeof req.body?.confirm === 'string' ? req.body.confirm.trim().replace(/^@/, '').toLowerCase() : '';
    if (!typed || typed !== expected) {
      return res.status(400).json({ error: 'Escribe tu nombre de usuario para confirmar el borrado.' });
    }
    await deleteAccount(id);
    res.sendStatus(204);
  }));
  api.post('/profile/logout-all', asynchronous(async (req, res) => {
    await store.revokeAllDevices(req.profile.id);
    disconnectProfile(req.profile.id);
    res.sendStatus(204);
  }));
  api.get('/friends', asynchronous(async (req, res) => res.json(await store.friends(req.profile.id))));
  api.get('/friends/search', perProfile(limiters.search, tooMany), asynchronous(async (req, res) => {
    const friend = await store.findFriend(req.query.username);
    if (!friend || friend.id === req.profile.id || await store.blockedBy(req.profile.id, friend.id)) {
      return res.status(404).json({ error: 'No encontramos ese perfil.' });
    }
    res.json({ ...friend, friendship: await store.friendship(req.profile.id, friend.id) });
  }));
  api.post('/friends', perProfile(limiters.friends, tooMany), asynchronous(async (req, res) => {
    const notice = await store.requestFriend(req.profile, req.body?.code);
    if (notice) notify(notice);
    res.sendStatus(204);
  }));
  api.post('/friends/requests/:id', asynchronous(async (req, res) => {
    const accept = req.body?.accept;
    if (typeof accept !== 'boolean') return res.status(400).json({ error: 'Elige aceptar o rechazar.' });
    if (!await store.respondFriend(req.profile.id, req.params.id, accept)) {
      return res.status(404).json({ error: 'La solicitud ya no está disponible.' });
    }
    res.sendStatus(204);
  }));
  api.delete('/friends/:id', asynchronous(async (req, res) => {
    await store.removeFriend(req.profile.id, req.params.id);
    res.sendStatus(204);
  }));
  // Bloqueos y reportes desde el lobby (AUDITORIA.md L-40).
  api.get('/blocks', asynchronous(async (req, res) => res.json(await store.blocks(req.profile.id))));
  api.post('/blocks', asynchronous(async (req, res) => {
    const other = typeof req.body?.profile === 'string' ? req.body.profile.toUpperCase() : '';
    const removed = await store.block(req.profile.id, other);
    for (const { id, profile } of removed) platform.to(profile).emit('notificationRemoved', id);
    res.sendStatus(204);
  }));
  api.delete('/blocks/:id', asynchronous(async (req, res) => {
    await store.unblock(req.profile.id, req.params.id.toUpperCase());
    res.sendStatus(204);
  }));
  const reasons = ['harassment', 'hate', 'sexual', 'cheating', 'spam', 'name', 'photo', 'other'];
  api.post('/reports', asynchronous(async (req, res) => {
    const { profile: target, reason, details } = req.body || {};
    const reported = typeof target === 'string' && await store.profile(target.toUpperCase());
    if (!reported || reported.id === req.profile.id) return res.status(400).json({ error: 'Elige el perfil de otra persona.' });
    if (!reasons.includes(reason)) return res.status(400).json({ error: 'Elige un motivo.' });
    const created = await submitReport({
      reporter: req.profile.id, target: reported.id, kind: reason === 'photo' ? 'photo' : 'profile', reason,
      details: typeof details === 'string' ? details.trim().slice(0, 500) || null : null,
      content: JSON.stringify({ name: reported.name, username: reported.username ?? null, photo: reported.photo ?? null })
    });
    if (!created) return res.status(429).json({ error: 'Has enviado muchos reportes. Inténtalo más tarde.' });
    res.sendStatus(204);
  }));
  const requireAdmin = (req, res, next) => admins.has(req.profile.id) ? next() : res.status(403).json({ error: 'Solo para moderación.' });
  // Si no se puede anotar, la acción ya está hecha: el registro no debe romperla.
  const audit = (req, action, target, detail) => store.logAdmin(req.profile.id, action, target, detail)
    .catch(() => console.warn('No se pudo anotar la acción de administración.'));
  api.get('/admin/estadisticas/directo', requireAdmin, (_req, res) => {
    res.json({...analytics.live(), titles:{lobby:'Lobby',...titles}});
  });
  const historyLimit = createLimiter({windowMs:60000,max:30});
  api.get('/admin/estadisticas', requireAdmin, perProfile(historyLimit,tooMany), asynchronous(async (req,res) => {
    const {from,to,game = ''} = req.query;
    const history = typeof game === 'string' && await analytics.history(from,to,game);
    if (!history) return res.status(400).json({error:'Selecciona un juego y un intervalo válido de hasta 366 días.'});
    res.json(history);
  }));
  api.get('/admin/overview', requireAdmin, asynchronous(async (_req, res) => {
    res.json({ live: analytics.live(), counts: await store.adminCounts(), admins: admins.size,
      titles: { lobby: 'Lobby', ...titles }, games: gameIds, lobby: appConfig.lobby, notice: appConfig.notice });
  }));
  // Estado del servidor, de las notificaciones y lo último que ha hecho la administración.
  const startedAt = Date.now();
  api.get('/admin/system', requireAdmin, asynchronous(async (_req, res) => {
    const memory = process.memoryUsage();
    res.json({
      build, node: process.version, startedAt, now: Date.now(), storage: store.backend,
      healthy: rooms.healthy, delayedSaves: rooms.delayedSaves, loaded: rooms.loaded,
      connections: io.engine?.clientsCount ?? null, memory: { rss: memory.rss, heap: memory.heapUsed },
      mail: mailer.status(),
      push: { web: push.config.web, android: push.config.android, ios: push.config.ios, devices: await store.subscriptionCounts() },
      admins: admins.size, log: await store.adminLog()
    });
  }));
  // Conectar el buzón de Zoho: la administración da el permiso en la página de Zoho y vuelve aquí.
  api.post('/admin/mail/connect', requireAdmin, asynchronous(async (req, res) => {
    const url = mailer.connect();
    void audit(req, 'mail');
    res.json({ url });
  }));
  api.post('/admin/mail/test', requireAdmin, asynchronous(async (_req, res) => {
    try {
      await mailer.send({ to: contactEmail, subject: 'Prueba de Have a Bite', html: letter(text => text, 'es', {
        poster: 'test', greeting: 'Todo en orden.', lines: ['Desde este buzón saldrán los enlaces para recuperar la contraseña y para borrar la cuenta.'],
        foot: 'Si este correo ha llegado a la carpeta de no deseados, márcalo como «No es spam».'
      }) });
    } catch (error) { return res.status(502).json({ error: error.message }); }
    res.sendStatus(204);
  }));
  app.get('/auth/zoho/callback', asynchronous(async (req, res) => {
    const ok = await mailer.callback(req.query);
    providerPage(req, res, ok, ok ? 'El correo está conectado.' : 'No se pudo conectar el correo.');
  }));
  api.get('/admin/errors', requireAdmin, asynchronous(async (_req, res) => {
    await errors.flush();
    res.json({ build, errors: (await store.errors()).map(({ platforms, ...item }) => ({ ...item, platforms: parsed(platforms) ?? {} })) });
  }));
  api.post('/admin/errors/:id', requireAdmin, asynchronous(async (req, res) => {
    if (!await store.closeError(req.params.id)) return res.status(404).json({ error: 'Ese fallo ya no está en la lista.' });
    res.sendStatus(204);
  }));
  api.put('/admin/lobby', requireAdmin, asynchronous(async (req, res) => {
    const { order, hidden, today = appConfig.lobby.today } = req.body || {};
    const valid = list => Array.isArray(list) && list.every(id => gameIds.includes(id)) && new Set(list).size === list.length;
    if (!valid(order) || !valid(hidden)) return res.status(400).json({ error: 'Lista de juegos no válida.' });
    // «El de hoy»: un juego elegido a mano, hasta una hora o hasta que se cambie. Con null rota solo y con false no sale.
    if (today !== null && today !== false && !(gameIds.includes(today?.game) && (today.until === null || Number.isSafeInteger(today.until)))) return res.status(400).json({ error: 'Elige un juego para hoy.' });
    const next = { order, hidden, today: today && { game: today.game, until: today.until } };
    await store.saveSetting('lobby', next);
    appConfig.lobby = next;
    announceConfig();
    void audit(req, 'lobby', null, next.hidden.length ? 'ocultos: ' + next.hidden.join(', ') : null);
    res.json(next);
  }));
  api.put('/admin/notice', requireAdmin, asynchronous(async (req, res) => {
    const { text, hours, icon, link } = req.body || {};
    const tone = Object.hasOwn(toneIcons, req.body?.tone ?? '') ? req.body.tone : 'info';
    const clean = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ').slice(0, 280) : '';
    const message = clean(text);
    // El castellano va siempre en `text`, que es lo que leen las apps sin actualizar. Los demás idiomas son opcionales.
    const texts = Object.fromEntries(['ca', 'en'].map(id => [id, clean(req.body?.texts?.[id])]).filter(([, value]) => value));
    const next = message ? {
      id: Date.now().toString(36), text: message, ...(Object.keys(texts).length ? { texts } : {}), tone, icon: noticeIcon(icon, tone, gameIds), link: noticeLink(link, gameIds),
      until: Number.isFinite(hours) && hours > 0 ? Date.now() + Math.min(hours, 24 * 30) * 3_600_000 : null
    } : null;
    await store.saveSetting('notice', next);
    appConfig.notice = next;
    announceConfig();
    void audit(req, next ? 'notice' : 'notice-removed', null, next?.text ?? null);
    res.json({ notice: next });
  }));
  // Temporadas y retos: se guardan todas juntas para poder comprobar que no se pisan.
  const seasonSettings = async () => ({ seasons: store.seasons(), counts: await store.seasonCounts() });
  api.get('/admin/seasons', requireAdmin, asynchronous(async (_req, res) => res.json(await seasonSettings())));
  api.put('/admin/seasons', requireAdmin, asynchronous(async (req, res) => {
    const next = readSeasons(req.body?.seasons);
    await store.saveSeasons(next);
    announceConfig();
    void audit(req, 'seasons', null, next.filter(season => season.active).map(season => season.name).join(', '));
    res.json(await seasonSettings());
  }));
  async function saveBrand(req, next) {
    appConfig.brand = readBrand({ ...appConfig.brand, ...next });
    await store.saveSetting('brand', appConfig.brand);
    announceConfig();
    void audit(req, 'brand');
    return appConfig.brand;
  }
  api.get('/admin/brand', requireAdmin, (_req, res) => res.json(appConfig.brand));
  api.put('/admin/brand', requireAdmin, asynchronous(async (req, res) => {
    const { web, mobile } = req.body || {};
    const next = readBrand({ web, mobile, image: appConfig.brand.image });
    if (next.web !== web || next.mobile !== mobile) return res.status(400).json({ error: 'Elige un logotipo de la lista.' });
    res.json(await saveBrand(req, next));
  }));
  api.post('/admin/brand/image', requireAdmin, asynchronous(async (req, res) => {
    const image = await store.saveBrandImage(await normalizeLogo(req.body?.image));
    const brand = await saveBrand(req, { image });
    await store.pruneBrandImages(image);
    res.json(brand);
  }));
  api.delete('/admin/brand/image', requireAdmin, asynchronous(async (req, res) => {
    const brand = await saveBrand(req, { image: null });
    await store.pruneBrandImages(null);
    res.json(brand);
  }));

  // Quién está ahora mismo y dónde. Una pantalla del lobby no lleva cuenta: se reconoce por la conexión que comparte con sus avisos.
  function whoIsOnline() {
    const owners = new Map([...platform.sockets.values()].map(socket => [socket.conn, socket.data.profile]));
    const people = new Map();
    let visitors = 0;
    for (const { socket, game, room, doing, device, since } of analytics.screens()) {
      const { player, profile } = socket.data, id = profile?.id ?? owners.get(socket.conn) ?? null;
      const seat = { id, game, doing, device, since, room: room?.code ?? null, player: player?.id ?? null, name: player?.name ?? null };
      if (!id && !player) visitors++;
      // Con varias pantallas a la vez cuenta la que está en una sala.
      else if (!people.has(id ?? player) || seat.room && !people.get(id ?? player).room) people.set(id ?? player, seat);
    }
    return { people: [...people.values()], visitors };
  }
  // Quien juega sin cuenta solo existe en su sala: ahí se le puede cambiar el apodo o sacar.
  api.post('/admin/online', requireAdmin, asynchronous(async (req, res) => {
    const { game, room, player, action, name } = req.body || {};
    if (!['kick', 'rename'].includes(action)) return res.status(400).json({ error: 'Acción no válida.' });
    if (!gameIds.includes(game) || !await rooms.moderatePlayer(game, String(room), String(player), action)) {
      return res.status(409).json({ error: 'Esa persona ya no está en la sala.' });
    }
    void audit(req, action, null, String(name ?? '').slice(0, 36) || null);
    res.sendStatus(204);
  }));
  const profileCard = online => item => ({ ...item, admin: admins.has(item.id), suspended: !!item.suspended, online: online.get(item.id) ?? null });
  const onlineByProfile = () => new Map(whoIsOnline().people.filter(seat => seat.id).map(seat => [seat.id, seat]));
  api.get('/admin/online', requireAdmin, asynchronous(async (_req, res) => {
    const { people, visitors } = whoIsOnline(), online = new Map(people.filter(seat => seat.id).map(seat => [seat.id, seat]));
    const accounts = (await store.adminProfiles('', { ids: [...online.keys()].slice(0, 300) })).map(profileCard(online));
    const order = { play: 0, wait: 1, end: 2, menu: 3 };
    res.json({ visitors, guests: people.filter(seat => !seat.id), accounts: accounts.sort((a, b) => order[a.online.doing] - order[b.online.doing] || a.name.localeCompare(b.name)) });
  }));
  api.get('/admin/profiles', requireAdmin, asynchronous(async (req, res) => {
    const view = ['recent', 'new', 'suspended'].includes(req.query.view) ? req.query.view : 'recent';
    const offset = Math.max(0, Math.min(10_000, Number.parseInt(req.query.offset, 10) || 0));
    res.json((await store.adminProfiles(req.query.q, { view, offset })).map(profileCard(onlineByProfile())));
  }));
  api.get('/admin/profiles/:id', requireAdmin, asynchronous(async (req, res) => {
    const id = String(req.params.id).toUpperCase();
    const profile = /^[A-F0-9]{12}$/.test(id) && await store.adminProfile(id);
    if (!profile) return res.status(404).json({ error: 'Perfil no encontrado.' });
    res.json({ ...profileCard(onlineByProfile())(profile), rooms: await rooms.activeRooms(id) });
  }));
  // Medidas sobre una cuenta. Las usan la ficha de cada perfil y los reportes. Devuelven lo que se anota en el registro.
  const suspensionHours = [24, 24 * 7, 24 * 30, 0];
  const sanctions = {
    async 'remove-photo'(id) { rooms.updateProfile(await store.savePhoto(id, null)); },
    async 'reset-name'(id) { rooms.updateProfile(await store.resetName(id)); },
    async suspend(id, { hours = 0, reason } = {}) {
      if (!suspensionHours.includes(hours)) throw Error('Elige cuánto dura la suspensión.');
      const cause = reasons.includes(reason) ? reason : null, until = hours ? Date.now() + hours * 3_600_000 : null;
      await store.suspend(id, true, { until, reason: cause });
      await rooms.removeProfile(id, suspensionText({ until }));
      disconnectProfile(id);
      return hours ? hours / 24 + ' d' : null;
    },
    async unsuspend(id) { await store.suspend(id, false); }
  };
  // Lo que solo se hace desde la ficha.
  const accountActions = {
    ...sanctions,
    async rename(id, { name }) {
      const profile = await store.rename(id, name);
      rooms.updateProfile(profile);
      return profile.name;
    },
    async kick(id) { await rooms.removeProfile(id, 'La moderación te ha sacado de esta sala.'); },
    async logout(id) {
      await store.revokeAllDevices(id);
      disconnectProfile(id);
    },
    async message(id, { text }) {
      const message = typeof text === 'string' ? text.trim().replace(/\s+/g, ' ').slice(0, 280) : '';
      if (!message) throw Error('Escribe el mensaje.');
      const notice = await store.addNotice({ profile: id, key: 'admin:' + randomUUID(), type: 'admin', text: message, game: '', room: '' });
      if (notice) notify(notice);
      return message;
    },
    async gift(id, { gift }) {
      if (!Object.hasOwn(gifts, gift ?? '')) throw Error('Elige el premio de la temporada.');
      await store.grantGift(id, gift);
      platform.to(id).emit('resultsChanged');
      return gifts[gift].name;
    },
    async delete(id, { confirm }, profile) {
      const typed = typeof confirm === 'string' ? confirm.trim().replace(/^@/, '').toLowerCase() : '';
      if (!typed || typed !== String(profile.username || profile.name).trim().toLowerCase()) throw Error('Escribe su nombre de usuario para confirmar el borrado.');
      await deleteAccount(id);
    }
  };
  api.post('/admin/profiles/:id', requireAdmin, asynchronous(async (req, res) => {
    const target = String(req.params.id).toUpperCase();
    const { action, ...options } = req.body || {};
    if (!Object.hasOwn(accountActions, action ?? '')) return res.status(400).json({ error: 'Acción no válida.' });
    if (admins.has(target) && action === 'suspend') return res.status(400).json({ error: 'No se puede suspender a otra persona administradora.' });
    if (admins.has(target) && action === 'delete') return res.status(400).json({ error: 'No se puede eliminar a otra persona administradora.' });
    const profile = /^[A-F0-9]{12}$/.test(target) && await store.profile(target);
    if (!profile) return res.status(404).json({ error: 'Perfil no encontrado.' });
    const detail = await accountActions[action](target, options, profile);
    void audit(req, action, action === 'delete' ? null : target, detail ?? null);
    res.sendStatus(204);
  }));

  // Bloqueo por dispositivo, para quien juega sin cuenta o vuelve sin ella después de una suspensión.
  const barHours = [24, 24 * 7, 24 * 30, 0];
  async function barDevice(device, { hours, name, reason }) {
    const until = hours ? Date.now() + hours * 3_600_000 : null;
    await store.barDevice(device, { name, reason, until });
    bars.set(device, until);
    await rooms.removeDevice(device);
  }
  async function unbarDevice(device) {
    await store.unbarDevice(device);
    bars.delete(device);
  }
  api.get('/admin/devices', requireAdmin, asynchronous(async (_req, res) => {
    res.json((await store.bans()).filter(item => !item.until || item.until > Date.now()));
  }));
  api.delete('/admin/devices/:id', requireAdmin, asynchronous(async (req, res) => {
    await unbarDevice(req.params.id);
    void audit(req, 'unblock-device', null, req.params.id);
    res.sendStatus(204);
  }));

  // El nombre está al principio del contenido, que puede llegar recortado.
  const reportedName = head => { try { return JSON.parse(/^\{"name":("(?:[^"\\]|\\.)*")/.exec(head)[1]); } catch { return null; } };
  const reporterOf = head => { try { return JSON.parse(/"reporterName":("(?:[^"\\]|\\.)*")/.exec(head)[1]); } catch { return null; } };
  const parsed = text => { try { return JSON.parse(text); } catch { return null; } };
  api.get('/admin/reports', requireAdmin, asynchronous(async (req, res) => {
    const status = ['open', 'resolved', 'dismissed'].includes(req.query.status) ? req.query.status : 'open';
    const list = await store.reports(status);
    res.json(list.map(({ head, trail, ...report }) => ({
      ...report, hasContent: !!head, targetName: report.targetName ?? reportedName(head), reporterName: report.reporterName ?? reporterOf(head),
      doing: (parsed(trail) ?? []).filter(item => item.id === report.player).slice(-4)
    })));
  }));
  api.get('/admin/reports/:id', requireAdmin, asynchronous(async (req, res) => {
    const report = await store.report(req.params.id);
    if (!report) return res.status(404).json({ error: 'Reporte no encontrado.' });
    const { id, game, room, player, created, content } = report;
    res.json({ id, game, room, player, created, content, trail: parsed(report.trail) ?? [] });
  }));
  api.post('/admin/reports/:id', requireAdmin, asynchronous(async (req, res) => {
    const report = await store.report(req.params.id);
    if (!report) return res.status(404).json({ error: 'Reporte no encontrado.' });
    const { action, note, hours } = req.body || {};
    const { target, device, player } = report;
    // Medidas inmediatas sobre la plaza: el reporte sigue abierto para poder tomar otra después.
    if (action === 'kick' || action === 'rename') {
      if (!player || !await rooms.moderatePlayer(report.game, report.room, player, action)) {
        return res.status(409).json({ error: 'Esa persona ya no está en la sala.' });
      }
      void audit(req, 'report-' + action, target, report.reason);
      return res.sendStatus(204);
    }
    if (Object.hasOwn(sanctions, action ?? '')) {
      if (!target) return res.status(400).json({ error: 'Este reporte no tiene una cuenta asociada.' });
      if (action === 'suspend' && admins.has(target)) return res.status(400).json({ error: 'No se puede suspender a otra persona administradora.' });
      await sanctions[action](target, { hours, reason: report.reason });
    } else if (action === 'block-device' || action === 'unblock-device') {
      if (!device) return res.status(400).json({ error: 'Este reporte no guarda el dispositivo.' });
      if (action === 'unblock-device') await unbarDevice(device);
      else if (!barHours.includes(hours)) return res.status(400).json({ error: 'Elige cuánto dura el bloqueo.' });
      else if (admins.has(target)) return res.status(400).json({ error: 'No se puede bloquear a otra persona administradora.' });
      else await barDevice(device, { hours, name: reportedName(report.content), reason: report.reason });
    } else if (!['dismiss', 'resolve'].includes(action)) return res.status(400).json({ error: 'Acción no válida.' });
    await store.resolveReport(report.id, action === 'dismiss' ? 'dismissed' : 'resolved',
      [action, typeof note === 'string' ? note.trim().slice(0, 500) : ''].filter(Boolean).join(': '));
    void audit(req, 'report-' + action, target, report.reason);
    res.sendStatus(204);
  }));

  if (tournamentsEnabled) {
    api.get('/tournaments', asynchronous(async (req, res) => res.json(await store.tournaments(req.profile.id))));
    api.post('/tournaments', asynchronous(async (req, res) => res.json(await store.createTournament(req.profile.id, req.body?.name))));
    api.post('/tournaments/join', asynchronous(async (req, res) => res.json(await store.joinTournament(req.profile.id, req.body?.code))));
    api.get('/tournaments/:code', asynchronous(async (req, res) => res.json(await store.tournamentBoard(req.profile.id, req.params.code))));
    api.post('/tournaments/:code/finish', asynchronous(async (req, res) => {
      await store.finishTournament(req.profile.id, req.params.code);
      res.sendStatus(204);
    }));
  }
  api.get('/notifications', asynchronous(async (req, res) => {
    const inbox = await store.inbox(req.profile.id);
    res.json(inbox.map(item => catalogItem(req, item)));
  }));
  api.post('/notifications/:id/respond', asynchronous(async (req, res) => {
    const accept = req.body?.accept;
    if (typeof accept !== 'boolean') return res.status(400).json({ error: 'Elige aceptar o rechazar.' });
    const invitation = await rooms.respondInvitation(req.profile.id, req.params.id, accept);
    if (!invitation) return res.status(404).json({ error: 'Esta invitación ya no está disponible.' });
    return accept ? res.json(catalogItem(req, invitation)) : res.sendStatus(204);
  }));
  api.post('/notifications/:id/read', asynchronous(async (req, res) => {
    await store.readNotice(req.profile.id, req.params.id);
    res.sendStatus(204);
  }));
  api.post('/notifications/read-all', asynchronous(async (req, res) => {
    await store.readAll(req.profile.id);
    res.sendStatus(204);
  }));
  api.delete('/notifications', asynchronous(async (req, res) => {
    await store.clearInbox(req.profile.id);
    res.sendStatus(204);
  }));
  api.delete('/notifications/:id', asynchronous(async (req, res) => {
    await store.deleteNotice(req.profile.id, req.params.id);
    res.sendStatus(204);
  }));
  api.post('/subscriptions', perProfile(limiters.subscriptions, tooMany), asynchronous(async (req, res) => {
    const { kind, token, subscription } = req.body || {};
    if (!Object.hasOwn(push.config, kind) || kind === 'vapidKey' || !push.config[kind]) {
      throw Error('Las notificaciones de este dispositivo no están disponibles.');
    }
    if (kind === 'web') {
      const data = webSubscription(subscription);
      await store.subscribe(req.profile.id, kind, data.endpoint, { ...data, language: languageOf(req.body.language) });
    } else {
      const pattern = kind === 'ios' ? /^[a-fA-F0-9]{64}$/ : /^[a-zA-Z0-9_:-]{20,4096}$/;
      if (typeof token !== 'string' || !pattern.test(token)) throw Error('Registro del dispositivo no válido.');
      await store.subscribe(req.profile.id, kind, token, { language: languageOf(req.body.language) });
    }
    res.sendStatus(204);
  }));
  api.delete('/subscriptions', asynchronous(async (req, res) => {
    const { kind, endpoint } = req.body || {};
    if (typeof kind !== 'string' || typeof endpoint !== 'string') throw Error('Suscripción no válida.');
    await store.unsubscribe(kind, endpoint, req.profile.id);
    res.sendStatus(204);
  }));
  api.post('/subscriptions/test', asynchronous(async (req, res) => {
    const { kind, endpoint } = req.body || {};
    if (!['web', 'android', 'ios'].includes(kind) || typeof endpoint !== 'string' || endpoint.length > 4096) {
      return res.status(400).json({ error: 'Activa los avisos en este dispositivo.' });
    }
    const profile = req.profile.id;
    const now = Date.now();
    const previous = pushTests.get(profile);
    // Allow one immediate test after replacing a subscription bound to another VAPID key.
    const renewing = kind === 'web' && previous?.until > now && previous.replace && previous.replace !== endpoint;
    if (previous?.until > now && !renewing) {
      return res.status(429).json({ error: 'Espera unos segundos antes de repetir la prueba.' });
    }
    const attempt = { until: now + 20_000 };
    pushTests.set(profile, attempt);
    try {
      if (!await push.test(profile, { kind, endpoint })) {
        return res.status(409).json({ error: 'La suscripción ya no está disponible. Vuelve a activar los avisos en este dispositivo.' });
      }
      res.sendStatus(204);
    } catch (error) {
      if (error instanceof StorageError) throw error;
      const reason = kind === 'web' && webPushReason(error);
      if (reason) {
        console.warn('Prueba Web Push rechazada', { status: 403, reason });
        if (reason === 'VapidPkHashMismatch') {
          if (!renewing) attempt.replace = endpoint;
          return res.status(409).json({ reason, error: 'La suscripción usa otra clave. Desactiva los avisos y vuelve a activarlos.' });
        }
        return res.status(502).json({ reason, error: 'El servicio push rechazó la firma del servidor (403). Conserva los permisos de notificación.' });
      }
      const code = Number.isInteger(error.statusCode) ? ` (${error.statusCode})` : '';
      res.status(502).json({ error: 'El servicio de notificaciones no aceptó el aviso' + code + '.' });
    }
  }));
  api.use((_req, res) => res.status(404).json({ error: 'Recurso no disponible.' }));
  api.use((error, _req, res, _next) => {
    if (error instanceof StorageError) {
      console.error('Error de almacenamiento de Have a Bite.', error.code);
      return res.status(503).json({ error: 'No se pudieron guardar los cambios.' });
    }
    if (error.type) return res.status(400).json({ error: 'Solicitud no válida.' });
    // Los mensajes para el usuario se lanzan como Error simple; cualquier otro tipo es un fallo interno.
    if (error.constructor !== Error) {
      console.error('Error inesperado en la API.', error);
      errors.record({ message: error.name + ': ' + error.message, stack: error.stack?.replaceAll(root, ''), platform: 'server', build: null });
      return res.status(500).json({ error: 'No se pudo completar la solicitud.' });
    }
    res.status(400).json({ error: error.message });
  });

  app.use('/api', api);
  app.get(['/link-device.html', '/add-friend.html'], (_req, res) => res.set({ 'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer' })
    .sendFile(join(root, 'www', 'index.html')));
  // La administración vive en el lobby (web y apps). Las direcciones antiguas abren esa misma sección.
  app.get(['/admin', '/admin/estadisticas', '/admin/reportes'], (req, res) => res.set({
    'Cache-Control': 'no-store', 'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex'
  }).redirect(302, '/?admin=' + (req.path.endsWith('reportes') ? 'reports' : 'stats')));
  app.get('/health', (_req, res) =>
    // Un guardado aplazado no es motivo para reiniciar: la partida sigue en memoria.
    res.status(rooms.healthy ? 200 : 503).json({ ok: rooms.healthy, games: gameIds, storage: store.backend, delayedSaves: rooms.delayedSaves }));
  app.get('/frases/categories', (_req, res) => res.json(categories));
  app.get('/stop/categories', (_req, res) => res.json(CATEGORIES));
  const associated = join(root, 'link-site/.well-known');
  for (const file of ['assetlinks.json', 'apple-app-site-association']) {
    app.get('/.well-known/' + file, (_req, res) => {
      const source = join(associated, file);
      if (!existsSync(source)) return res.sendStatus(404);
      res.type('application/json').sendFile(source, { dotfiles: 'allow' });
    });
  }
  // Rutas anteriores al renombrado: redirección permanente conservando la consulta (?room=…).
  // Generic links predate the per-game invitations. Give them the correct
  // share image too, without accepting ambiguous game or room parameters.
  app.get('/invite.html', (req, res, next) => {
    const params = new URLSearchParams(req.url.slice(req.path.length));
    const requested = params.get('game');
    const game = Object.hasOwn(legacyGameIds, requested) ? legacyGameIds[requested] : requested;
    const room = params.get('room')?.toUpperCase();
    if (!gameIds.includes(game) || params.getAll('game').length !== 1 ||
        params.getAll('room').length !== 1 || !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room)) return next();
    params.delete('game');
    params.set('room', room);
    res.redirect(302, '/invite-' + game + '.html?' + params);
  });
  // Los lectores sociales pueden usar la URL canónica al reenviar el enlace.
  // Las plantillas son estáticas. Solo interpolamos un código de sala validado.
  for (const id of gameIds) {
    const path = '/invite-' + id + '.html';
    const file = join(root, 'www', path);
    if (!existsSync(file)) continue;
    const template = readFileSync(file, 'utf8');
    app.get(path, (req, res, next) => {
      const params = new URLSearchParams(req.url.slice(req.path.length));
      const room = params.get('room')?.toUpperCase();
      if (params.has('game') || params.getAll('room').length !== 1 ||
          !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room)) return next();
      // El navegador va directamente al juego. Los lectores de enlaces
      // conservan la portada y la URL de la invitación con su sala.
      res.vary('Sec-Fetch-Mode').set('Cache-Control', 'no-store');
      if (req.get('Sec-Fetch-Mode') === 'navigate') {
        return res.redirect(302, '/' + id + '/?room=' + room);
      }
      const page = template.replace(/<link rel="canonical" href="(https:\/\/[^/"]+)\/[^"]*">/, (_, origin) => {
        const url = origin + path + '?room=' + room;
        return `<link rel="canonical" href="${url}">\n<meta property="og:url" content="${url}">`;
      });
      res.send(page);
    });
  }
  const legacy = Object.keys(legacyGameIds).join('|');
  const legacyRoute = new RegExp('^/(?:(' + legacy + ')(/.*)?|invite-(' + legacy + ')\\.html|previews/(' + legacy + ')\\.png)$');
  app.use((req, res, next) => {
    const match = (req.method === 'GET' || req.method === 'HEAD') && req.path.match(legacyRoute);
    if (!match) return next();
    const [, folder, rest, invite, preview] = match;
    const query = req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    const target = folder ? '/' + legacyGameIds[folder] + (rest || '/')
      : invite ? '/invite-' + legacyGameIds[invite] + '.html' : '/previews/' + legacyGameIds[preview] + '.png';
    res.redirect(301, target + query);
  });
  app.use('/mobile-updates', express.static(join(root, 'mobile-updates'), { index: false, redirect: false,
    setHeaders(res, filename) {
      res.set('Access-Control-Allow-Origin', '*');
      res.set('Cache-Control', filename.endsWith('.zip') ? 'public, max-age=31536000, immutable' : 'no-store');
    }
  }));
  // Los lectores que quitan la consulta de la imagen también ven la versión nueva.
  // Los enlaces antiguos sin huella siguen sirviendo la portada vigente.
  app.get(/^\/previews\/([a-z0-9-]+)\.[a-f0-9]{12}\.png$/, (req, res) => {
    res.sendFile(join(root, 'www/previews', req.params[0] + '.png'), { maxAge: '1d' });
  });
  mountPublicAssets(app);
  app.get('/invite-config.js', (_req, res) => res.sendFile(join(root, 'www', 'config.js')));

  // Purga opcional de cuentas sin actividad (HAB_INACTIVE_DAYS, desactivada por defecto). Ver AUDITORIA.md, L-22.
  const inactiveDays = Number(inactiveAfterDays ?? process.env.HAB_INACTIVE_DAYS) || 0;
  let purging = false;
  async function purgeInactive() {
    if (purging || inactiveDays <= 0 || !rooms.healthy) return;
    purging = true;
    try {
      for (const { id } of await store.inactiveProfiles(Date.now() - inactiveDays * 86_400_000)) await deleteAccount(id);
    } catch {
      console.warn('Se aplazó la purga de cuentas inactivas.');
    } finally {
      purging = false;
    }
  }
  const purge = setInterval(() => void purgeInactive(), 3_600_000).unref();

  let closing;
  function close() {
    closing ??= (async () => {
      rooms.stop();
      historyLimit.stop();
      clearInterval(cleanup);
      clearInterval(purge);
      recovery.stop();
      for (const limiter of [handshakes, connections, logins, ...Object.values(limiters)]) limiter.stop();
      try {
        await io.close();
        await rooms.drain();
      } finally {
        await analytics.close();
        await errors.stop();
        push.close();
        store.close();
      }
    })();
    return closing;
  }
  return { app, server, io, close, purgeInactive };
}

// Arranca el servicio completo. Durante un despliegue, o si el hosting mantiene
// varias copias, solo una dirige las salas; las demás le pasan todo su tráfico.
export async function startService({
  port, host = '0.0.0.0', filename = process.env.HAB_DB || join(root, 'data/have-a-bite.sqlite'),
  databaseUrl = process.env.TURSO_DATABASE_URL, databaseToken = process.env.TURSO_AUTH_TOKEN,
  publicOrigin = process.env.HAB_PUBLIC_ORIGIN, internalNetwork = true, log = console, timing, ...options
}) {
  const database = { databaseUrl, databaseToken };
  // Enzonic comprueba GET / antes de dar tráfico a una instancia. El lobby y
  // sus recursos ya están compilados, incluso si otra instancia lleva las salas.
  const lobby = createWebApp();
  mountPublicAssets(lobby);
  const contact = contactOf(port, publicOrigin || (databaseUrl ? siteOrigin : null), internalNetwork);
  let turn;
  const front = createFront({ contact, lobby, publicGames: new Set(gameIds), publicPage: isSitePath, log, standbyStatus: () => turn?.status() ?? { stage: 'opening' } });
  await new Promise((resolve, reject) => front.server.once('error', reject).listen(port, host, resolve));
  let lease;
  for (let attempt = 1; !lease; attempt++) {
    try { lease = await openLease(filename, database); }
    catch (error) {
      if (!transient(error) || attempt >= 8) {
        await front.close();
        throw new StorageError(error);
      }
      log.warn('La base de datos no responde al arrancar. Se reintenta.', error.code || '');
      await sleep(Math.min(8000, 500 * 2 ** attempt));
    }
  }
  turn = keepTurn(lease, {
    contact, log, ...timing,
    follow: front.follow, reachable: front.reachable, findable: front.findable,
    async lead(lost) {
      const platform = await createPlatform({ ...options, filename, ...database, onStorageFailure: lost });
      // Este servidor interno nunca abre un puerto propio: recibe las peticiones de la entrada.
      platform.server.close = done => { done?.(); return platform.server; };
      front.lead(platform.server);
      log.log('Este servidor dirige las salas.');
      return { close() { front.pause(); return platform.close(); } };
    }
  });
  let closing;
  return {
    server: front.server,
    failed: turn.finished,
    // Guardar, ceder el turno y solo entonces dejar de atender: el relevo ya está escuchando.
    close() {
      front.retire();
      return closing ??= turn.stop().finally(() => front.close());
    }
  };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const port = Number(process.env.PORT) || 3000;
  try {
    let service;
    if (isRenderRelay(process.env)) {
      service = createRenderRelay();
      service.server.listen(port, '0.0.0.0');
    } else service = await startService({ port });
    const { close } = service;
    console.log('Have a Bite · ' + port);
    const finish = code => {
      process.exitCode = code;
      setTimeout(() => process.exit(code), 15_000).unref();
      return close().then(() => process.exit(code), () => process.exit(1));
    };
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { void finish(0); });
    // Un fallo inesperado se registra y el proceso se cierra ordenadamente para que el hosting lo reinicie (S-14).
    let crashing = false;
    const crash = kind => error => {
      console.error('Error no controlado (' + kind + ').', error);
      if (crashing) return;
      crashing = true;
      void finish(1);
    };
    process.on('unhandledRejection', crash('promesa'));
    process.on('uncaughtException', crash('excepción'));
    service.failed?.catch(crash('salas'));
  } catch (error) {
    if (error instanceof StorageError) {
      console.error('Have a Bite no pudo abrir la base de datos. Comprueba los ajustes de conexión.', error.code || '');
    } else {
      console.error(error.message);
    }
    process.exitCode = 1;
  }
}
