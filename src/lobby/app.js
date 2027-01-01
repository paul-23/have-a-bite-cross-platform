import { seasonalLobby } from '../seasons.js';
import { isRecent } from '../platform-client.js';
import { collection, paintBanner, wardrobe } from './wardrobe.js';
import { celebrate } from '../medals.js';
import { canonicalOrigin } from '../origins.js';
import { tr } from '../mobile-utils.js';
import { usesSystemSwitch } from '../web-haptics.js';
import { noticeText } from '../i18n/notice.js';
import { gameIcon } from '../game-icons.js';
import { noticeBody } from '../notice-icons.js';
import { qrImage } from '../qr.js';
import { createPanelMotion } from './panel-motion.js';
import { partyCatalog } from '../party/catalog.js';
import { classicTitles } from '../game-titles.js';
import { createAdmin } from '../admin/index.js';
import { createMenu } from './menu.js';
import { createCodeEntry } from './code.js';
import { createFlip } from './flip.js';
import { arrive } from './arrive.js';
import { greet } from './hello.js';
import { createVersionFooter } from './version.js';

const mobile = window.mobile;
const client = mobile.platform;
const shareLobby = document.getElementById('share-lobby');
const shareLobbyStatus = document.getElementById('share-lobby-status');
let shareLobbyTimer;
function showShareStatus(text = '') {
  clearTimeout(shareLobbyTimer);
  shareLobbyStatus.textContent = text;
  shareLobbyStatus.hidden = !text;
  if (text) shareLobbyTimer = setTimeout(() => showShareStatus(), 4000);
}
shareLobby.addEventListener('click', async () => {
  showShareStatus();
  shareLobby.disabled = true;
  try {
    const origin = mobile.isNative ? window.HAB_SERVER_ORIGIN || window.HAB_INVITE_ORIGIN : location.origin;
    if (await mobile.shareLink(new URL('/', canonicalOrigin(origin)).href, tr('Have a Bite · Juegos entre amigos')) === 'copied') {
      showShareStatus(tr('Enlace del lobby copiado.'));
    }
  } catch (error) {
    if (error?.name === 'AbortError' || /cancel/i.test(error?.message || '')) return;
    showShareStatus(tr('No se pudo compartir el enlace.'));
  } finally {
    shareLobby.disabled = false;
  }
});

// Arranque en frío del servidor (AUDITORIA.md R-01): aviso mientras las lecturas se reintentan.
const serverWaking = document.getElementById('server-waking');
addEventListener('hab-waking', () => { serverWaking.hidden = false; });
addEventListener('hab-awake', () => { serverWaking.hidden = true; });

// Decisión D-2: en las apps se puede ocultar el contenido +18 (window.HAB_APP_ADULT_CONTENT = false).
if (mobile.adultAllowed?.() === false) document.querySelector('article.game.frases')?.remove();

// El lobby nativo y la caché de navegación conservan el documento. Mantener el
// catálogo inicial independiente de la lista de salas y restaurar sus mismos
// nodos al volver, conservando el foco, los listeners y el orden de las tarjetas.
const catalog = document.querySelector('.games');
const cards = [...catalog.querySelectorAll(':scope > article.game')];
function restoreCatalog() {
  let place = catalog.firstElementChild;
  for (const card of cards) {
    // El hueco del anuncio conserva su sitio entre las tarjetas.
    while (place && !place.matches('article.game')) place = place.nextElementSibling;
    if (place === card) place = card.nextElementSibling;
    else catalog.insertBefore(card, place);
    if (card.hidden) card.hidden = false;
  }
}
// La administración puede reordenar el lobby y ocultar juegos; se aplica en cuanto se conoce.
const allCards = [...cards];
const cardGame = card => card.querySelector('[data-game]')?.dataset.game;
function arrangeCatalog({ order = [], hidden = [], today } = {}, animate = false) {
  // Un cambio en directo se anima: cada tarjeta se desliza a su nuevo sitio en vez de saltar.
  const motion = animate && !matchMedia('(prefers-reduced-motion: reduce)').matches;
  const before = motion ? new Map(cards.map(card => [card, card.getBoundingClientRect()])) : null;
  const rank = card => {
    const index = order.indexOf(cardGame(card));
    return index < 0 ? order.length + allCards.indexOf(card) : index;
  };
  const shown = allCards.filter(card => !hidden.includes(cardGame(card))).sort((a, b) => rank(a) - rank(b));
  for (const card of allCards) if (!shown.includes(card)) card.remove();
  cards.splice(0, cards.length, ...shown);
  flip.reset();
  restoreCatalog();
  menu.show(cards, today);
  if (!before) return;
  for (const card of cards) {
    const from = before.get(card);
    if (!from) {
      card.animate([{ opacity: 0, transform: 'scale(.96)' }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'ease-out' });
      continue;
    }
    const to = card.getBoundingClientRect();
    const dx = from.left - to.left, dy = from.top - to.top;
    if (dx || dy) card.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration: 460, easing: 'cubic-bezier(.2, .8, .2, 1)' });
  }
}

// La ficha elegida y la portada del juego comparten nombre: el navegador las une al cambiar de página, a la ida y a la vuelta.
function travel(card) {
  for (const other of catalog.querySelectorAll('.game')) other.style.viewTransitionName = other === card ? 'hab-game' : '';
}
const cardOf = id => cards.find(card => cardGame(card) === id);
addEventListener('pagereveal', event => {
  const from = event.viewTransition && window.navigation?.activation?.from?.url;
  const card = from && cardOf(new URL(from).pathname.split('/')[1]);
  if (card) travel(card);
});
function openGame(card) {
  const link = card.querySelector('.play');
  // Se apunta a qué altura estaba la ficha, para volver al mismo sitio si no se llega a jugar.
  try {
    sessionStorage.removeItem('hab:played');
    sessionStorage.setItem('hab:spot', JSON.stringify({ game: link.dataset.game, top: Math.round(card.getBoundingClientRect().top) }));
  } catch { /* Se volverá arriba. */ }
  travel(card);
  mobile.feedback?.('bite');
  // Con una partida a medias también se entra a empezar otra: a la de antes se vuelve desde «Sigue donde lo dejaste».
  const waiting = mobile.savedRooms?.().some(room => room.game === link.dataset.game);
  mobile.navigate(link.href + (waiting ? '?new=1' : ''));
}
for (const card of allCards) {
  const link = card.querySelector('.play');
  link.href = './' + link.dataset.game + '/index.html';
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    openGame(card);
  });
}
const flip = createFlip({ mobile, tr, open: openGame });
for (const card of allCards) flip.add(card);
const page = () => mobile.isNative ? document.querySelector('main') : document.scrollingElement;
// Quien entra a mirar un juego y vuelve sigue donde estaba; quien ha jugado empieza por arriba.
function returnToSpot() {
  let spot, played;
  try {
    spot = JSON.parse(sessionStorage.getItem('hab:spot'));
    played = sessionStorage.getItem('hab:played');
    for (const key of ['hab:spot', 'hab:played']) sessionStorage.removeItem(key);
  } catch { /* Sin memoria de la visita. */ }
  const card = spot && cardOf(spot.game);
  if (!card) return;
  if (played) page().scrollTo({ top: 0, behavior: 'instant' });
  else if (card.checkVisibility?.() !== false) page().scrollBy({ top: card.getBoundingClientRect().top - spot.top, behavior: 'instant' });
}
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
const menu = createMenu({ mobile, tr, open: openGame });
if (!client) menu.show(cards);
const hello = greet({ mobile, client, tr });
for (const name of ['hab-resume', 'pageshow']) window.addEventListener(name, event => {
  flip.reset();
  restoreCatalog();
  returnToSpot();
  // Volver al lobby también cuenta como entrar: toca otra frase.
  if (name === 'hab-resume' || event.persisted) hello.next();
});
if (client) {
  const $ = id => document.getElementById(id);
  const games = {
    frases: [classicTitles.frases], organos: [classicTitles.organos], simbolos: [classicTitles.simbolos],
    secuencia: [classicTitles.secuencia], stop: ['Alto el Lápiz'],
    ...Object.fromEntries(Object.entries(partyCatalog).map(([id, game]) => [id, [game.title]]))
  };
  const refreshSeason = seasonalLobby(client, id => games[id]?.[0] ?? id);
  const dialog = $('platform-dialog'), content = $('platform-content');
  const scroller = dialog.querySelector('.account-scroll');
  const syncDivider = () => dialog.classList.toggle('has-scroll', scroller.scrollTop > 1);
  scroller.addEventListener('scroll', syncDivider, { passive: true });
  const tabs = $('platform-tabs'), tabFrame = $('platform-tab-frame');
  const panes = new Map(), scrollPositions = new WeakMap();
  const titles = { profile: tr('Perfil'), notifications: tr('Notificaciones') };
  const sections = {
    profile: { activity: tr('Actividad'), friends: tr('Amigos'), account: tr('Cuenta'), preferences: tr('Ajustes') }
  };
  let currentTab, view, socket, inbox = [], accountRooms = [];
  let inboxRevision = 0, inboxRequest = 0;
  let renderId = 0, panelToken, panelName, tabKey, marker;
  let tabDrag;
  let account = client.get('profile');
  // Las salas de la última visita salen ya en su sitio; el servidor las confirma al momento.
  const lastRooms = client.get('lastRooms');
  if (account && lastRooms?.id === account.id) accountRooms = lastRooms.rooms.filter(room => Object.hasOwn(games, room.game));
  let deviceCode, googleFlow;
  const setup = client.api('/config').catch(() => null);
  // Orden del lobby y aviso global: se guardan para el siguiente arranque y se aplican al recibirse,
  // también en directo cuando la administración los cambia.
  let appConfig = client.get('appConfig') || {}, configAt = Date.now(), noticeTimer, noticeShown;
  function applyConfig(next, animate = true) {
    if (!next) return;
    const seasons = JSON.stringify(appConfig.seasons);
    appConfig = { ...appConfig, ...Object.fromEntries(['lobby', 'notice', 'brand', 'seasons'].filter(key => key in next).map(key => [key, next[key]])) };
    client.set('appConfig', appConfig);
    mobile.icons?.refresh();
    refreshSeason();
    // Con cuenta, el avance de los retos lo lleva el servidor.
    if (account?.token && seasons && seasons !== JSON.stringify(appConfig.seasons)) void loadProfile().catch(() => {});
    arrangeCatalog(appConfig.lobby, animate);
    showNotice(appConfig.notice);
  }
  function refreshConfig(force = false) {
    if (!force && Date.now() - configAt < 15_000) return;
    configAt = Date.now();
    void client.api('/config').then(applyConfig).catch(() => {});
  }
  function showNotice(notice) {
    // Al llegar la configuración casi siempre es el que ya está puesto: rehacerlo lo haría parpadear.
    const same = JSON.stringify([notice, appConfig.lobby?.hidden]);
    if (notice && document.getElementById('lobby-notice') && same === noticeShown) return;
    noticeShown = same;
    clearTimeout(noticeTimer);
    document.getElementById('lobby-notice')?.remove();
    if (!notice || client.get('noticeSeen') === notice.id) return;
    const left = notice.until ? notice.until - Date.now() : Infinity;
    if (left <= 0) return;
    if (left < 2 ** 31) noticeTimer = setTimeout(() => showNotice(null), left);
    const box = document.createElement('aside');
    box.id = 'lobby-notice';
    box.className = 'lobby-notice ' + notice.tone;
    box.setAttribute('role', 'status');
    const close = document.createElement('button');
    close.type = 'button';
    close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
    close.setAttribute('aria-label', tr('Cerrar aviso'));
    close.onclick = () => {
      client.set('noticeSeen', notice.id);
      box.remove();
    };
    // Un juego oculto no admite salas: su aviso se lee, pero no lleva a él.
    const open = Object.keys(games).filter(id => !appConfig.lobby?.hidden?.includes(id));
    box.append(...noticeBody({ ...notice, link: open.includes(notice.link) ? notice.link : null }, {
      games: Object.keys(games), title: id => games[id][0], tr, locale: window.habLocale?.locale, open: href => mobile.navigate(href)
    }), close);
    catalog.before(box);
  }
  arrangeCatalog(appConfig.lobby);
  showNotice(appConfig.notice);
  void setup.then(config => applyConfig(config));
  addEventListener('hab-config', event => applyConfig(event.detail));
  addEventListener('hab-config-stale', () => refreshConfig(true));
  addEventListener('hab-resume', () => refreshConfig());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refreshConfig(); });
  const pushSetup = setup.then(config => config?.push);
  const friendCode = new URL(location.href).searchParams.get('friend');
  let pendingFriend = /^[A-Fa-f0-9]{12}$/.test(friendCode || '') ? friendCode : null;

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, action, className) {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', () => run(action));
    return node;
  }
  const iconPaths = {
    person: 'M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0',
    bell: 'M18 8a6 6 0 0 0-12 0c0 6-2 7-2 9h16c0-2-2-3-2-9 M10 21h4',
    close: 'm6 6 12 12M18 6 6 18',
    check: 'm5 12 4 4L19 6',
    trash: 'M3 6h18M9 6V3h6v3m4 0-1 15H6L5 6m5 4v7m4-7v7',
    arrow: 'm9 6 6 6-6 6',
    mail: 'M4 5.5h16a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-11a1 1 0 0 1 1-1Zm-.5 1.5 8.5 6 8.5-6',
    phone: 'M8 2.5h8a2 2 0 0 1 2 2v15a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-15a2 2 0 0 1 2-2Zm3 16h2',
    download: 'M12 4v11m-4-4 4 4 4-4M5 20h14',
    exit: 'M11 5H5v14h6m-1-7h11m-4-4 4 4-4 4',
    camera: 'M4 8h3.5L9 5.5h6L16.5 8H20a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Zm8 8.5a3.3 3.3 0 1 0 0-6.6 3.3 3.3 0 0 0 0 6.6',
    share: 'M12 15V3.5m-4 4 4-4 4 4M7 11H5v9.5h14V11h-2',
    shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z m-3 9 2 2 4-4',
    play: 'm6 5 12 7-12 7z',
    flag: 'M5.5 21V4m0 .5c4-2 7 2 13 0v9c-6 2-9-2-13 0',
    megaphone: 'M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1m12-2a5 5 0 0 1 0 8m2.5-10.5a9 9 0 0 1 0 13',
    more: 'M5.5 12h.01M12 12h.01M18.5 12h.01',
    repeat: 'M20 5v5h-5M4 19v-5h5M19.3 10a7.8 7.8 0 0 0-13.8-2.2M4.7 14a7.8 7.8 0 0 0 13.8 2.2'
  };
  function icon(name) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('aria-hidden', 'true');
    const path = document.createElementNS(svg.namespaceURI, 'path');
    path.setAttribute('d', iconPaths[name]);
    svg.append(path);
    return svg;
  }
  function iconButton(label, glyph, action, className = '') {
    const control = button(undefined, action, 'account-icon-button ' + className);
    control.setAttribute('aria-label', label);
    control.title = label;
    control.append(icon(glyph));
    return control;
  }
  const admin = createAdmin({ client, mobile, games, applyConfig, beforeOpen: () => closePanel() });
  const { open: openPanel, close: closePanel } = createPanelMotion(dialog, {
    scroller, tabs, grip: $('platform-grip'), step: moveTab, dragTabs: dragProfileTabs, endTabDrag
  });
  // Lo que está en curso y los errores se quedan hasta la siguiente acción.
  // Una confirmación se retira sola: ya no describe nada pendiente.
  let statusTimer;
  function status(text = '', brief = false) {
    clearTimeout(statusTimer);
    const box = $('platform-status');
    box.hidden = !text;
    box.textContent = text;
    box.classList.toggle('is-brief', brief);
    if (brief) statusTimer = setTimeout(() => status(), 4000);
  }
  const done = text => status(text, true);
  async function run(action) {
    try {
      status();
      await action();
    } catch (error) {
      if (error.name !== 'AbortError') status(error.message || tr('No se pudo completar la acción.'));
    }
  }
  function field(text, name, { value = '', maxLength = 36, type = 'text', autocomplete, minLength } = {}) {
    const label = element('label', text);
    const input = element('input');
    input.type = type;
    input.name = name;
    input.value = value;
    input.maxLength = maxLength;
    input.required = true;
    if (autocomplete) input.autocomplete = autocomplete;
    if (minLength) input.minLength = minLength;
    label.append(input);
    return label;
  }
  function form(text, fields, action) {
    const node = element('form', undefined, 'platform-form');
    const submit = element('button', text, 'profile-primary');
    node.append(...fields, submit);
    node.addEventListener('submit', event => {
      event.preventDefault();
      submit.disabled = true;
      void run(async () => {
        try { await action(Object.fromEntries(new FormData(node))); }
        finally { submit.disabled = false; }
      });
    });
    return node;
  }
  function details(text, ...children) {
    const node = element('details', undefined, 'profile-details');
    node.append(element('summary', text), ...children);
    return node;
  }
  const nameField = value => field(tr('Nombre'), 'name', { value, autocomplete: 'name' });
  const handleField = value => {
    const label = field(tr('Nombre de usuario'), 'username', { value, maxLength: 24, minLength: 3, autocomplete: 'username' });
    const input = label.querySelector('input');
    input.pattern = '[A-Za-z0-9_]{3,24}';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.placeholder = tr('ej. nombre_23');
    return label;
  };
  const emailField = value => field(tr('Correo electrónico'), 'email', { value, type: 'email', maxLength: 254, autocomplete: 'email' });
  const passwordField = (creating = false) => field(tr('Contraseña'), 'password', {
    type: 'password', maxLength: 128, autocomplete: creating ? 'new-password' : 'current-password', minLength: creating ? 10 : undefined
  });

  function showRecovery() {
    const local = mobile.savedRooms();
    const keys = new Set(local.map(room => room.game + ':' + room.code));
    // A las pocas horas sin jugar deja de estar a medias.
    const rooms = [...local, ...accountRooms.filter(room => isRecent(room) && !keys.has(room.game + ':' + room.code))];
    rooms.sort((a, b) => b.activity - a.activity);
    $('recovery').hidden = !rooms.length;
    // Mantener una entrada por juego a la vista, incluso con muchas salas del mismo título.
    const visible = new Set();
    const extra = [];
    const listed = rooms.filter(room => {
      if (visible.has(room.game)) { extra.push(room); return false; }
      visible.add(room.game);
      return true;
    });
    const list = $('recovery-list');
    const key = rooms.map(room => room.game + ':' + room.code).join(' ');
    if (list.dataset.rooms === key) return;
    list.dataset.rooms = key;
    const makeCard = room => {
      const row = button(undefined, () => mobile.openRoom(room.game, room.code, !!account), 'recovery-card');
      const detail = element('span', undefined, 'recovery-detail');
      const label = room.solo ? room.solo.mode === 'daily' ? tr('Reto diario')
        : room.solo.level ? tr('Nivel') + ' ' + room.solo.level : tr('Partida libre') : room.code;
      detail.append(element('strong', games[room.game][0]), element('small', label));
      const play = element('span', undefined, 'recovery-play');
      play.setAttribute('aria-hidden', 'true');
      play.append(icon('play'));
      row.setAttribute('aria-label', tr('Reanudar ') + games[room.game][0] + ' · ' + label);
      row.append(gameIcon(room.game), detail, play);
      return row;
    };
    const expanded = list.querySelector('details')?.open;
    list.replaceChildren(...listed.map(makeCard));
    if (extra.length) {
      const other = element('div', undefined, 'recovery-grid');
      other.append(...extra.map(makeCard));
      const more = details(tr('Otras salas') + ' · ' + extra.length, other);
      more.open = !!expanded;
      list.append(more);
    }
  }
  function updateHeader() {
    mobile.icons?.refresh();
    refreshSeason();
    $('profile-face').replaceChildren(mobile.avatar(account));
    $('profile-name').textContent = account ? account.name : tr('Entrar');
    $('open-profile').classList.toggle('is-guest', !account);
    showRecovery();
  }
  function showCount() {
    const count = inbox.filter(notice => !notice.read).length;
    $('notice-count').hidden = !count;
    $('notice-count').textContent = count > 9 ? '9+' : count;
    $('open-notifications').setAttribute('aria-label', count ? tr('Notificaciones, ') + count + tr(' sin leer') : tr('Notificaciones'));
  }
  // Quiénes son amigos, para que una sala no ofrezca añadir a quien ya lo es.
  const knowFriends = friends => client.set('friendIds', friends.map(friend => friend.id));
  const refreshFriends = () => { if (account?.token) void client.api('/friends').then(knowFriends).catch(() => {}); };
  let welcomeMode = 'login';
  const accountEditors = new WeakMap();
  let profileRequest, appearanceRevision = 0;
  function loadProfile() {
    const token = account?.token;
    if (!token) return Promise.resolve(null);
    if (profileRequest?.token === token) return profileRequest.promise;
    const request = profileRequest = { token };
    request.promise = readProfile(token).finally(() => {
      if (profileRequest === request) profileRequest = null;
    });
    return request.promise;
  }
  async function readProfile(token) {
    const revision = appearanceRevision;
    const profile = await client.api('/profile');
    if (account?.token !== token) return null;
    accountRooms = profile.rooms.filter(room => Object.hasOwn(games, room.game));
    client.set('lastRooms', { id: profile.id, rooms: accountRooms.map(({ game, code, activity, solo }) => ({ game, code, activity, solo })) });
    const { rooms, stats, adultConfirmed, ...summary } = profile;
    // A GET started before a save must not restore the previous frame or photo.
    if (revision === appearanceRevision) remember(summary);
    celebrate(client, profile);
    client.set('wins', stats.reduce((sum, game) => sum + (game.wins || 0), 0));
    return profile;
  }
  async function loadInbox() {
    const token = account?.token;
    if (!token) return;
    const revision = inboxRevision;
    const request = ++inboxRequest;
    const requestedAt = Date.now();
    const result = await client.api('/notifications');
    if (account?.token !== token || request !== inboxRequest) return;
    if (revision !== inboxRevision) return loadInbox();
    inbox = result;
    showCount();
    mobile.dismissResolvedInvitations(inbox.filter(notice => notice.type === 'invite').map(notice => notice.id), requestedAt);
  }
  const isActionable = notice => notice.type === 'invite' || notice.type === 'friend_request';

  function refreshVisibleInbox() {
    if (dialog.open && view?.dataset.tab === 'inbox' && !content.inert) showInbox(view);
  }
  function disconnectInbox() {
    if (!socket) return;
    socket.disconnect();
    socket.removeAllListeners();
    socket = null;
  }
  function connectInbox() {
    disconnectInbox();
    socket = mobile.platformSocket();
    socket.on('connect', () => {
      void loadProfile().catch(() => {});
      refreshFriends();
      void loadInbox().then(refreshVisibleInbox).catch(() => {});
    });
    socket.on('profileChanged', profile => {
      if (account?.id === profile.id) remember(profile);
    });
    socket.on('resultsChanged', () => {
      discardPane('activity');
      if (currentTab !== 'account') discardPane('account');
      // Si una lectura empezó antes del resultado hay que volver a consultar.
      const refresh = () => loadProfile().catch(() => {});
      if (profileRequest) void profileRequest.promise.then(refresh, refresh);
      else void refresh();
    });
    socket.on('notificationRemoved', id => {
      inboxRevision++;
      inbox = inbox.filter(notice => notice.id !== id);
      mobile.dismissInvitationNotice(id);
      showCount();
      refreshVisibleInbox();
    });
    socket.on('notification', notice => {
      inboxRevision++;
      const others = inbox.filter(item => item.id !== notice.id);
      if (!isActionable(notice)) {
        const ordinary = others.filter(item => !isActionable(item));
        if (ordinary.length >= 50) others.splice(others.indexOf(ordinary.at(-1)), 1);
      }
      inbox = [notice, ...others];
      showCount();
      refreshVisibleInbox();
      if (notice.type === 'finish') discardPane('activity');
      if (notice.type === 'friend_request') discardPane('friends');
    });
    socket.connect();
  }
  function remember(data, persist = true) {
    const changed = ['name','username','frame','backdrop','avatar','photo'].some(
      key => key in data && data[key] !== account?.[key]
    );
    if ('admin' in data && data.admin !== account?.admin) discardPane('preferences');
    account = { ...account, ...data };
    if (persist) client.set('profile', account);
    if (changed) {
      appearanceRevision++;
      // Leave unsaved edits alone. Rebuild cached panes on the next visit.
      discardPane('account');
      discardPane('activity');
      if (dialog.open && !content.inert) accountEditors.get(view)?.();
      if (view?.dataset.tab === 'activity') {
        const hero = view.querySelector('.profile-identity');
        if (hero) {
          paintBanner(hero, account.backdrop);
          hero.querySelector('.hab-avatar')?.replaceWith(mobile.avatar(account));
          hero.querySelector('h3').textContent = account.name;
          paintHandle(hero.querySelector('p'));
        }
      }
    }
    updateHeader();
  }
  async function entered(data) {
    remember(data);
    connectInbox();
    await (pendingFriend ? render('profile', 'friends') : render('profile', 'activity'));
  }
  // Acceso con Google o con Apple (AUDITORIA.md T-10): el mismo flujo con ticket para los dos proveedores.
  const providerLabels = {
    google: { name: 'Google', start: tr('Continuar con Google'), link: tr('Vincular Google'), open: tr('Abrir Google'), done: tr('Google vinculado.'), mark: 'G' },
    apple: { name: 'Apple', start: tr('Continuar con Apple'), link: tr('Vincular Apple'), open: tr('Abrir Apple'), done: tr('Apple vinculado.'), mark: '' }
  };
  function waitForProvider() {
    return new Promise(resolve => {
      const wake = () => {
        clearTimeout(timer);
        window.removeEventListener('hab-auth-return', wake);
        window.removeEventListener('focus', wake);
        window.removeEventListener('storage', stored);
        document.removeEventListener('visibilitychange', visible);
        resolve();
      };
      const visible = () => { if (!document.hidden) wake(); };
      const stored = event => { if (event.key?.endsWith(':' + pendingProvider)) wake(); };
      const timer = setTimeout(wake, 2200);
      window.addEventListener('hab-auth-return', wake);
      window.addEventListener('focus', wake);
      window.addEventListener('storage', stored);
      document.addEventListener('visibilitychange', visible);
    });
  }
  // En el móvil, Safari abre Google en otra pestaña y a veces no deja cerrarla: la página de vuelta trae a la
  // persona al lobby en esa pestaña. La solicitud pendiente se guarda para que la termine la primera pestaña
  // que la reclame; la otra se entera por el almacenamiento compartido y no repite el ticket.
  const pendingProvider = 'authFlow';
  // En la app, el código que demuestra quién vuelve de Google llega con su enlace.
  let returnCode = null;
  window.addEventListener('hab-auth-return', event => { returnCode = event.code ?? null; });
  const finishProvider = (provider, ticket) => client.api('/auth/' + provider + '/complete', 'POST', { ticket, ...(returnCode ? { code: returnCode } : {}) });
  const tabId = Math.random().toString(36).slice(2);
  function claimProvider(ticket) {
    const saved = client.get(pendingProvider);
    if (saved?.ticket !== ticket || (saved.claim && saved.claim !== tabId && Date.now() - saved.claimed < 15_000)) return false;
    client.set(pendingProvider, { ...saved, claim: tabId, claimed: Date.now() });
    return client.get(pendingProvider)?.claim === tabId;
  }
  function releaseProvider(ticket) {
    if (client.get(pendingProvider)?.ticket === ticket) client.set(pendingProvider, null);
  }
  async function settleProvider(provider, ticket, result, pane) {
    releaseProvider(ticket);
    if (result.status === 'linked') {
      remember({ [provider]: true });
      await render('profile', 'account');
      done(providerLabels[provider].done);
    } else if (result.status === 'signed-in') await entered(result.account);
    else if (result.status === 'confirm') {
      // Ha vuelto por una ventana que no comparte nada con esta: el código que enseña prueba que es la misma persona.
      const check = element('div', undefined, 'profile-google-registration'), accessPane = pane();
      const code = field(tr('Código de 6 cifras'), 'code', { autocomplete: 'one-time-code', maxLength: 7 });
      code.querySelector('input').inputMode = 'numeric';
      check.append(element('h3', tr('Escribe el código')), element('p', tr('Está en la ventana donde has elegido tu cuenta de {provider}.').replace('{provider}', providerLabels[provider].name)),
        form(tr('Continuar'), [code], async data => {
          const next = await client.api('/auth/' + provider + '/complete', 'POST', { ticket, code: data.code });
          // El hueco es el mismo: lo que había dentro ya no está para buscarlo desde ahí.
          await settleProvider(provider, ticket, next, () => accessPane);
        }));
      if (accessPane?.isConnected) accessPane.replaceChildren(check);
      check.querySelector('input')?.focus();
    } else {
      const registration = element('div', undefined, 'profile-google-registration');
      registration.append(element('h3', tr('Elige tu nombre de usuario')), form(tr('Terminar registro'),
        [nameField(result.name || ''), handleField('')], async data => {
          const complete = await client.api('/auth/' + provider + '/complete', 'POST', { ...data, ticket });
          await entered(complete.account);
        }));
      const accessPane = pane();
      if (accessPane?.isConnected) accessPane.replaceChildren(registration);
    }
  }
  // La pestaña a la que vuelve la página de Google (?auth=return) termina el acceso aquí mismo.
  async function resumeProvider() {
    const saved = client.get(pendingProvider);
    if (!saved || !providerLabels[saved.provider] || Date.now() - saved.at > 600_000) return client.set(pendingProvider, null);
    if (!claimProvider(saved.ticket)) return;
    if (!dialog.open) openPanel();
    await render('profile', saved.linking ? 'account' : 'activity');
    const result = await finishProvider(saved.provider, saved.ticket);
    if (result.status === 'pending') {
      client.set(pendingProvider, { ...saved, claim: null });
      return status(tr('Esperando la confirmación de Google…'));
    }
    await settleProvider(saved.provider, saved.ticket, result, () => content.querySelector('.account-view'));
  }
  const googleButton = (parent, linking = false) => providerButton(parent, 'google', linking);
  async function providerButton(parent, provider, linking = false) {
    const labels = providerLabels[provider];
    if (!(await setup)?.[provider] || !parent.isConnected) return;
    const start = button(linking ? labels.link : labels.start, async () => {
      const popup = mobile.isNative ? null : window.open('', '_blank', 'popup,width=500,height=680');
      if (popup) popup.opener = null;
      start.disabled = true;
      let flow;
      try {
        flow = await client.api('/auth/' + provider + '/start', 'POST', { native: !!mobile.isNative, confirm: true });
        returnCode = null;
        googleFlow = flow;
        client.set(pendingProvider, { provider, ticket: flow.ticket, linking, at: Date.now() });
        if (mobile.isNative) await mobile.open(flow.url);
        else if (popup) popup.location.replace(flow.url);
        else {
          const link = element('a', labels.open, 'profile-google-link');
          link.href = flow.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          start.after(link);
        }
        status(provider === 'apple' ? tr('Completa el acceso en Apple y vuelve aquí.') : tr('Esperando la confirmación de Google…'));
        const deadline = Date.now() + 590_000;
        while (dialog.open && googleFlow === flow && Date.now() < deadline) {
          await waitForProvider();
          if (!dialog.open || googleFlow !== flow) return;
          // Otra pestaña (la de vuelta de Google) ya lo ha terminado: el perfil llega por el almacenamiento compartido.
          if (client.get(pendingProvider)?.ticket !== flow.ticket) {
            status();
            return;
          }
          if (!claimProvider(flow.ticket)) continue;
          // Al volver del navegador, la red del móvil puede tardar en despertar.
          const result = await finishProvider(provider, flow.ticket)
            .catch(error => { if (error.unreachable) return { status: 'pending' }; throw error; });
          if (result.status === 'pending') {
            const saved = client.get(pendingProvider);
            if (saved?.claim === tabId) client.set(pendingProvider, { ...saved, claim: null });
            continue;
          }
          if (googleFlow !== flow) return;
          status();
          if (mobile.isNative) void mobile.closeLogin();
          else popup?.close();
          await settleProvider(provider, flow.ticket, result, () => parent.closest('.account-view'));
          return;
        }
        if (googleFlow === flow && dialog.open) status(tr('La solicitud ha caducado. Vuelve a intentarlo.'));
      } finally {
        if (flow && googleFlow === flow) googleFlow = null;
        const saved = flow && client.get(pendingProvider);
        // Si esta pestaña lo dejó a medias (caducado o cancelado), nadie más debe reclamarlo.
        if (saved?.ticket === flow.ticket && (!saved.claim || saved.claim === tabId)) releaseProvider(flow.ticket);
        popup?.close();
        start.disabled = false;
      }
    }, 'profile-google profile-' + provider);
    const mark = element('span', labels.mark);
    mark.setAttribute('aria-hidden', 'true');
    start.prepend(mark);
    parent.append(start);
  }
  function showWelcome(parent) {
    let mode = welcomeMode, typedEmail = '';
    welcomeMode = 'login';
    const intro = element('div', undefined, 'profile-welcome');
    const badge = element('span', undefined, 'empty-mark');
    badge.append(icon('person'));
    const title = element('h3');
    const caption = element('p');
    intro.append(badge, title, caption);
    const providers = element('div', undefined, 'profile-providers');
    const fields = element('div', undefined, 'profile-access-fields');
    const footer = element('div', undefined, 'profile-access-footer');
    const modes = {
      login: [tr('Tu sitio en la mesa'), tr('Entra para recuperar tus partidas y amigos.'),
        () => {
          const node = form(tr('Iniciar sesión'), [emailField(typedEmail), passwordField()], data => enteredFrom('/profile/login', data));
          const forgot = button(tr('¿Has olvidado la contraseña?'), () => {
            typedEmail = node.elements.email.value;
            change('forgot');
          }, 'account-text-button account-forgot');
          // Solo si el servidor puede enviar el correo.
          forgot.hidden = true;
          void setup.then(config => { forgot.hidden = !config?.mail; });
          node.querySelector('[name=password]').closest('label').after(forgot);
          return node;
        }],
      forgot: [tr('Recuperar la contraseña'), tr('Te enviamos un enlace al correo de tu cuenta para elegir otra.'),
        () => form(tr('Enviarme el enlace'), [emailField(typedEmail)], async data => {
          await client.api('/recover', 'POST', { ...data, lang: document.documentElement.lang });
          typedEmail = data.email;
          title.textContent = tr('Mira tu correo');
          caption.textContent = tr('Si esa dirección tiene una cuenta, te llegará un enlace en un par de minutos. Caduca en 30 minutos.');
          fields.replaceChildren();
        })],
      register: [tr('Crea tu cuenta'), tr('Elige cómo te encontrarán tus amigos.'),
        () => form(tr('Crear cuenta'), [nameField(''), handleField(''), emailField(), passwordField(true)],
          data => enteredFrom('/profile', data))],
      local: [tr('Crea tu perfil'), tr('Podrás vincular un correo más adelante.'),
        () => form(tr('Crear perfil'), [nameField(''), handleField('')], data => enteredFrom('/profile', data))],
      link: [tr('Vincula tu perfil'), tr('Introduce el código que generaste en tu otro dispositivo.'),
        () => form(tr('Vincular perfil'), [field(tr('Código de vinculación'), 'code', { maxLength: 32 })], data => enteredFrom('/profile/claim', data))]
    };
    function change(next) {
      status();
      mode = next;
      const [heading, description, createForm] = modes[next];
      title.textContent = heading;
      caption.textContent = description;
      fields.replaceChildren(createForm());
      providers.hidden = !['login', 'register'].includes(next);
      footer.replaceChildren(
        button(mode === 'login' ? tr('Crear una cuenta') : tr('Volver a iniciar sesión'),
          () => change(mode === 'login' ? 'register' : 'login'), 'account-text-button'),
        ...((mode === 'login' || mode === 'register') ? [
          button(tr('Crear perfil sin correo'), () => change('local'), 'account-text-button'),
          button(tr('Tengo un código de vinculación'), () => change('link'), 'account-text-button')
        ] : []));
    }
    parent.classList.add('profile-access');
    parent.append(intro, providers, fields, footer);
    change(mode);
    void providerButton(providers, 'apple').then(() => googleButton(providers));
  }
  async function enteredFrom(path, data) {
    await entered(await client.api(path, 'POST', data));
  }

  function paintHandle(node) {
    node.textContent = account.username ? '@' + account.username : tr('Elige tu nombre de usuario en Cuenta');
    node.classList.toggle('is-handle', !!account.username);
    return node;
  }
  function showActivity(parent, stats) {
    const hero = element('div', undefined, 'profile-identity is-summary');
    const identity = element('div');
    identity.append(element('h3', account.name), paintHandle(element('p')));
    // En los móviles más estrechos solo cabe «Editar»; el nombre completo queda para los lectores de pantalla.
    const edit = button(undefined, () => render('profile', 'account'));
    edit.setAttribute('aria-label', tr('Editar perfil'));
    edit.append(element('span', tr('Editar perfil'), 'is-long'), element('span', tr('Editar'), 'is-short'));
    hero.append(mobile.avatar(account), identity, edit);
    const totals = stats.reduce((total, game) => {
      for (const key of Object.keys(total)) total[key] += game[key] || 0;
      return total;
    }, { played: 0, wins: 0, losses: 0, closed: 0 });
    const summary = element('dl', undefined, 'profile-metrics');
    for (const [label, value] of [[tr('Jugadas'), totals.played], [tr('Ganadas'), totals.wins], [tr('Perdidas'), totals.losses], [tr('Cerradas'), totals.closed]]) {
      const tile = element('div');
      tile.append(element('dt', label), element('dd', value));
      summary.append(tile);
    }
    paintBanner(hero, account.backdrop);
    parent.append(hero, summary, collection(stats, element));
    if (!stats.length) {
      parent.append(element('p', tr('Tus partidas aparecerán aquí.'), 'profile-empty'));
      return;
    }
    parent.append(element('h3', tr('Por juego')));
    const list = element('ul', undefined, 'profile-game-list');
    for (const [id, [name]] of Object.entries(games)) {
      const game = stats.find(item => item.game === id);
      if (!game) continue;
      const row = element('li');
      const mark = gameIcon(id);
      const detail = element('div');
      const counts = [game.played + tr(' jugadas'), game.losses + tr(' perdidas')];
      if (game.closed) counts.push(game.closed + tr(' cerradas'));
      detail.append(element('strong', name), element('small', counts.join(' · ')));
      row.append(mark, detail, element('span', game.wins + ' ' + tr(game.wins === 1 ? 'ganada' : 'ganadas'), 'profile-win'));
      list.append(row);
    }
    parent.append(list);
  }

  async function photoPayload(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12_000_000) {
      throw Error(tr('Elige una imagen JPG, PNG o WebP de hasta 12 MB.'));
    }
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const context = canvas.getContext('2d');
      context.fillStyle = '#1a1921';
      context.fillRect(0, 0, 256, 256);
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      return canvas.toDataURL('image/jpeg', .88).split(',')[1];
    } finally { URL.revokeObjectURL(source); }
  }
  function profileEditor(stats) {
    const profile = element('div', undefined, 'profile-identity');
    profile.append(mobile.avatar(account));
    const photoTools = element('div', undefined, 'photo-tools');
    const upload = element('input');
    upload.type = 'file';
    upload.accept = 'image/jpeg,image/png,image/webp';
    upload.hidden = true;
    const pickPhoto = button(tr(account.photo ? 'Cambiar foto' : 'Subir foto'), () => upload.click());
    pickPhoto.prepend(icon('camera'));
    photoTools.append(pickPhoto, upload);
    if (account.photo) {
      photoTools.append(button(tr('Eliminar foto'), async () => {
        if (!await mobile.ask({
          title: tr('¿Eliminar tu foto?'),
          message: tr('Si la eliminas, tendrás que volver a subirla.'),
          accept: tr('Eliminar foto'), cancel: tr('Cancelar'), danger: true
        })) return;
        remember(await client.api('/profile/photo', 'DELETE'));
        await render('profile', 'account');
      }));
    }
    upload.onchange = () => void run(async () => {
      const file = upload.files[0];
      if (!file) return;
      remember(await client.api('/profile/photo', 'POST', { image: await photoPayload(file) }));
      await render('profile', 'account');
      done(tr('Foto actualizada.'));
    });
    profile.append(photoTools);
    const style = details(tr('Avatar, marco y fondo'), wardrobe(account, stats, profile, mobile, element));
    style.className = 'set-more';
    const editor = form(tr('Guardar cambios'), [nameField(account.name), handleField(account.username || ''), style], async data => {
      remember(await client.api('/profile', 'POST', data));
      await render('profile', 'account');
      done(tr('Perfil actualizado.'));
    });
    // Hasta que no cambia algo, no hay nada que guardar.
    const save = editor.querySelector('.profile-primary');
    save.disabled = true;
    const markEdited = () => { editor.dataset.edited = 'true'; save.disabled = false; };
    editor.addEventListener('input', markEdited);
    style.addEventListener('click', event => { if (event.target.closest('button')) markEdited(); });
    return [profile, editor];
  }
  function showAccount(parent, stats) {
    let fields = profileEditor(stats);
    parent.append(...fields);
    // Refresh only the appearance controls, leaving credentials and other forms intact.
    accountEditors.set(parent, () => {
      const [, editor] = fields;
      if (editor.dataset.edited || editor.contains(document.activeElement) || editor.querySelector(':disabled')) return;
      const next = profileEditor(stats);
      fields.forEach((element, index) => element.replaceWith(next[index]));
      fields = next;
    });
    const pairing = element('div', undefined, 'profile-pairing');
    parent.append(group(tr('Cómo entras'),
      accessRow('google', account.google && (account.googleEmail || tr('Vinculado'))),
      accessRow('apple', account.apple && (account.appleEmail || tr('Vinculado'))),
      account.email ? setting('mail', tr('Correo'), account.email)
        : unfold('mail', account.google ? tr('Añadir contraseña') : tr('Vincular un correo'),
          form(tr('Guardar acceso'), [emailField(account.googleEmail || ''), passwordField(true)], async data => {
            remember(await client.api('/profile/credentials', 'POST', data));
            await render('profile', 'account');
            done(tr('Correo vinculado.'));
          })),
      unfold('phone', tr('Vincular otro dispositivo'), element('p', tr('Genera un QR y escanéalo con la cámara del otro dispositivo.')), button(tr('Generar QR'), async () => {
        const { code } = await client.api('/profile/link', 'POST');
        const url = new URL('/link-device.html#device=' + code, canonicalOrigin(client.endpoint)).href;
        const image = element('img');
        image.alt = tr('QR para vincular otro dispositivo');
        image.src = qrImage(url, image.alt);
        image.width = image.height = 192;
        pairing.replaceChildren(image, element('p', tr('Escanéalo con la cámara del otro dispositivo. Caduca en 10 minutos y se puede usar una vez.')),
          element('code', code), button(tr('Copiar enlace de acceso'), async () => {
            if (!await mobile.copy(url)) throw Error(tr('No se pudo copiar el enlace de acceso.'));
            done(tr('Enlace de acceso copiado.'));
          }));
      }), pairing)));
    showDataControls(parent);
    parent.append(group('', action('exit', tr('Cerrar sesión'), async () => {
      if (!account.email && !account.google && !account.apple && !await mobile.ask({
        title: tr('¿Cerrar sesión?'),
        message: tr('Este perfil solo se puede recuperar desde otro dispositivo vinculado.'),
        accept: tr('Cerrar sesión'), cancel: tr('Cancelar'), danger: true
      })) return;
      if (client.get('push')) await mobile.disableNotices().catch(() => {});
      await client.api('/profile/logout', 'POST');
      await forgetAccount();
    })));
  }
  // Filas de Cuenta y Ajustes: icono, nombre, valor y, a la derecha, lo que se puede hacer.
  function group(title, ...rows) {
    const section = element('section', undefined, 'set-group'), list = element('div', undefined, 'set-list');
    if (title) section.append(element('h3', title));
    list.append(...rows.filter(Boolean));
    section.append(list);
    return section;
  }
  function setting(glyph, label, value, ...controls) {
    const row = element('div', undefined, 'set-row'), text = element('span', undefined, 'set-text');
    if (glyph) row.append(icon(glyph));
    text.append(element('strong', label));
    if (value) text.append(element('small', value));
    row.append(text, ...controls);
    return row;
  }
  function action(glyph, label, callback, className = '') {
    const row = button(undefined, callback, 'set-row set-action ' + className);
    row.append(icon(glyph), element('span', label, 'set-text'), icon('arrow'));
    return row;
  }
  function unfold(glyph, label, ...children) {
    const node = element('details', undefined, 'set-unfold'), summary = element('summary', undefined, 'set-row'), body = element('div', undefined, 'set-body');
    summary.append(icon(glyph), element('span', label, 'set-text'), icon('arrow'));
    body.append(...children);
    node.append(summary, body);
    return node;
  }
  function accessRow(provider, linked) {
    const slot = element('span', undefined, 'set-slot'), row = setting(null, providerLabels[provider].name, linked, slot);
    row.prepend(element('i', providerLabels[provider].mark, 'set-mark set-' + provider));
    // Solo aparece si este servidor ofrece ese acceso.
    row.hidden = !linked;
    if (!linked) void providerButton(slot, provider, true).then(() => { row.hidden = !slot.childElementCount; });
    return row;
  }
  function segmented(label, options, value, choose) {
    const box = element('div', undefined, 'segmented');
    box.setAttribute('role', 'radiogroup');
    box.setAttribute('aria-label', label);
    const mark = selected => { for (const item of box.children) { item.setAttribute('aria-checked', String(item.dataset.value === selected)); item.tabIndex = item.dataset.value === selected ? 0 : -1; } };
    for (const [key, text] of options) {
      const item = button(text, () => { if (choose(key) !== false) mark(key); });
      item.dataset.value = key;
      item.setAttribute('role', 'radio');
      box.append(item);
    }
    box.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key], all = [...box.children];
      if (!step) return;
      event.preventDefault();
      all.at((all.indexOf(document.activeElement) + step) % all.length).focus();
    });
    mark(value);
    return box;
  }
  function toggle(label, hint, checked, change) {
    const row = element('label', undefined, 'set-row'), text = element('span', undefined, 'set-text'), input = element('input');
    text.append(element('strong', label), element('small', hint));
    input.type = 'checkbox';
    input.setAttribute('role', 'switch');
    input.setAttribute('aria-label', label);
    input.checked = checked;
    input.addEventListener('change', () => change(input));
    row.append(text, input);
    return row;
  }
  // Limpia la sesión local tras cerrar sesión o eliminar la cuenta.
  async function forgetAccount(message) {
    disconnectInbox();
    for (const id of Object.keys(games)) client.forgetProfileRooms(id, account.id);
    account = null; inbox = []; accountRooms = [];
    client.set('lastRooms', null);
    client.set('profile', null);
    client.set('push', null);
    updateHeader();
    showCount();
    if (deviceCode) await claimDevice();
    else await render('profile', 'activity');
    if (message) done(message);
  }
  // Derechos RGPD: copia de los datos, cierre de sesión global y borrado de la cuenta (AUDITORIA.md L-20, L-21, L-23).
  function showDataControls(parent) {
    const handle = account.username ? '@' + account.username : account.name;
    const confirmField = field(tr('Escribe tu nombre de usuario para confirmar'), 'confirm', { maxLength: 40, autocomplete: 'off' });
    confirmField.querySelector('input').placeholder = handle;
    const removal = form(tr('Eliminar mi cuenta'), [
      element('p', tr('Se borrarán tu perfil, tu foto, tus amigos, tu historial, tus avisos y tus sesiones. Saldrás de las salas en las que estés. No se puede deshacer.')),
      confirmField
    ], async data => {
      if (!await mobile.ask({
        title: tr('¿Eliminar tu cuenta para siempre?'), message: tr('Esta acción no se puede deshacer.'),
        accept: tr('Eliminar cuenta'), cancel: tr('Cancelar'), danger: true
      })) return;
      if (client.get('push')) await mobile.disableNotices().catch(() => {});
      await client.api('/profile', 'DELETE', { confirm: data.confirm });
      await forgetAccount(tr('Tu cuenta se ha eliminado.'));
    });
    removal.classList.add('profile-delete-form');
    removal.querySelector('.profile-primary').classList.add('profile-danger');
    const remove = unfold('trash', tr('Eliminar cuenta'), removal);
    remove.classList.add('is-danger');
    parent.append(group(tr('Tus datos'), action('download', tr('Descargar mis datos'), async () => {
      const data = await client.api('/profile/export');
      await mobile.saveFile('have-a-bite-mis-datos.json', JSON.stringify(data, null, 2));
      done(tr('Copia de tus datos preparada.'));
    }), action('exit', tr('Cerrar sesión en todos los dispositivos'), async () => {
      if (!await mobile.ask({
        title: tr('¿Cerrar sesión en todos los dispositivos?'),
        message: tr('Tendrás que volver a entrar en cada uno. Si tu perfil no tiene correo ni Google, no podrás recuperarlo.'),
        accept: tr('Cerrar todas'), cancel: tr('Cancelar'), danger: true
      })) return;
      if (client.get('push')) await mobile.disableNotices().catch(() => {});
      await client.api('/profile/logout-all', 'POST');
      await forgetAccount(tr('Se ha cerrado la sesión en todos los dispositivos.'));
    }), remove));
  }

  function friendEntry(friend, action, callback, extra = []) {
    const row = element('li');
    const detail = element('div');
    detail.append(element('strong', friend.name));
    if (friend.username) detail.append(element('small', '@' + friend.username));
    row.append(mobile.avatar(friend), detail, ...extra, button(action, callback));
    return row;
  }
  // Reportar o bloquear a otra cuenta desde el lobby (AUDITORIA.md L-40).
  function moderationButton(friend) {
    const options = iconButton(tr('Opciones para ') + friend.name, 'more', () => mobile.moderate({
      name: friend.name, profile: friend.id, face: friend, onBlocked: () => void render('profile', 'friends').catch(() => {}),
      onRemove: async () => {
        await client.api('/friends/' + friend.id, 'DELETE');
        await render('profile', 'friends');
      }
    }));
    // Give the nested dialog a neutral return target on touch and mouse.
    // Keyboard users return to their own Options button.
    options.addEventListener('click', event => {
      if (event.detail > 0) $('platform-title').focus({ preventScroll: true });
    }, { capture: true });
    return options;
  }

  function clearFriendLink() {
    pendingFriend = null;
    const url = new URL(location.href);
    url.searchParams.delete('friend');
    history.replaceState(history.state, '', url);
  }

  function showFriends(parent, friends) {
    const row = element('div', undefined, 'profile-friend-code'), mine = element('div');
    mine.append(element('strong', account.username ? '@' + account.username : account.name), element('small', tr('Pásales tu enlace y te añaden al momento.')));
    row.append(mobile.avatar(account), mine,
      button(tr('Compartir mi enlace'), async () => {
        const url = new URL('/add-friend.html?friend=' + account.id, canonicalOrigin(client.endpoint));
        if (await mobile.shareLink(url.href, tr('Añádeme en Have a Bite')) === 'copied') done(tr('Enlace de amistad copiado.'));
      }, 'profile-primary'));
    const found = element('ul', undefined, 'profile-game-list profile-friend-result');
    const search = async code => {
      if (code === account.id) {
        clearFriendLink();
        return;
      }
      const friend = await client.api('/friends/search?username=' + encodeURIComponent(code));
      if (friends.some(item => item.id === friend.id)) {
        if (pendingFriend) clearFriendLink();
        status(tr('Ya tienes a esta persona entre tus amigos.'));
        return;
      }
      if (friend.friendship === 'received') {
        found.replaceChildren(friendEntry(friend, tr('Responder'), () => render('notifications', 'inbox')));
      } else if (friend.friendship === 'blocked') {
        found.replaceChildren(friendEntry(friend, tr('Desbloquear'), async () => {
          await client.api('/blocks/' + friend.id, 'DELETE');
          await search(friend.id);
        }));
      } else if (friend.friendship === 'sent') {
        const row = friendEntry(friend, tr('Pendiente'), () => {});
        row.querySelector('button').disabled = true;
        found.replaceChildren(row);
      } else {
        const row = friendEntry(friend, tr('Enviar solicitud'), async () => {
          const send = row.querySelector('button');
          send.disabled = true;
          try {
            await client.api('/friends', 'POST', { code: friend.id });
            if (pendingFriend) clearFriendLink();
            send.textContent = tr('Pendiente');
            done(tr('Solicitud enviada.'));
          } catch (error) {
            send.disabled = false;
            throw error;
          }
        });
        found.replaceChildren(row);
      }
      if (pendingFriend) {
        const dismiss = element('li');
        dismiss.append(button(tr('Ignorar enlace'), () => {
          clearFriendLink();
          found.replaceChildren();
        }));
        found.append(dismiss);
      }
    };
    parent.append(row, form(tr('Buscar'), [field(tr('Usuario o código de amigo'), 'code', { maxLength: 25 })], async data => {
      found.replaceChildren();
      await search(data.code);
    }), found);
    if (!friends.length) parent.append(element('p', tr('Envía una solicitud a alguien para empezar tu lista de amigos.'), 'profile-empty'));
    const list = element('ul', undefined, 'profile-game-list');
    knowFriends(friends);
    for (const friend of friends) {
      const entry = friendEntry(friend, tr('Opciones'), () => {});
      entry.lastElementChild.replaceWith(moderationButton(friend));
      list.append(entry);
    }
    if (friends.length) parent.append(element('h3', tr('Tus amigos') + ' · ' + friends.length));
    parent.append(list);
    const blocked = element('ul', undefined, 'profile-game-list profile-blocked-list');
    const blockedSection = details(tr('Personas bloqueadas'), blocked);
    blockedSection.addEventListener('toggle', () => {
      if (!blockedSection.open) return;
      void run(async () => {
        const people = await client.api('/blocks');
        blocked.replaceChildren(...(people.length ? people.map(person => friendEntry(person, tr('Desbloquear'), async () => {
          await client.api('/blocks/' + person.id, 'DELETE');
          blocked.querySelector('li')?.remove();
          blockedSection.open = false;
          done(tr('Has desbloqueado a esta persona.'));
        })) : [element('li', tr('No has bloqueado a nadie.'), 'profile-empty')]));
      });
    });
    parent.append(blockedSection);
    return pendingFriend ? search(pendingFriend) : undefined;
  }

  function syncIconPicker() {
    const picker = dialog.querySelector('.icon-picker');
    if (!picker) return;
    const { id, automatic } = mobile.icons.current;
    picker.querySelector('input').checked = automatic;
    for (const tile of picker.querySelectorAll('[data-icon]')) {
      tile.setAttribute('aria-pressed', String(tile.dataset.icon === id));
    }
  }
  document.addEventListener('hab-icon-change', syncIconPicker);

  function showIconPicker(parent) {
    const { icons } = mobile;
    if (!icons || !account?.id || !account.token) return;
    const picker = element('section', undefined, 'icon-picker set-group');
    const header = element('div', undefined, 'icon-picker-head');
    const label = element('label', tr('Automático'), 'icon-picker-auto');
    const toggle = element('input');
    toggle.type = 'checkbox';
    toggle.setAttribute('role', 'switch');
    async function select(value) {
      status();
      try {
        const selected = await icons.select(value);
        if (selected && mobile.isNative && !icons.hasLauncher) {
          status(tr('Para cambiar también el icono de inicio, instala la nueva versión de la app.'));
        }
      } catch {
        status(tr('No se pudo cambiar el icono. Vuelve a intentarlo.'));
      } finally {
        syncIconPicker();
      }
    }
    toggle.onchange = () => select(toggle.checked ? 'auto' : icons.current.id);
    label.append(toggle);
    const title = tr('Icono de la app');
    header.append(element('h3', title), label);
    const grid = element('div', undefined, 'icon-picker-grid');
    grid.setAttribute('role', 'group');
    grid.setAttribute('aria-label', title);
    for (const [id, item] of Object.entries(icons.choices)) {
      const tile = button(undefined, () => select(id));
      tile.dataset.icon = id;
      const preview = element('span', undefined, 'icon-preview');
      const image = element('img');
      image.src = icons.paths(id).small;
      image.alt = '';
      image.width = image.height = 60;
      preview.append(image);
      tile.append(preview, element('span', tr(item.label)));
      grid.append(tile);
    }
    const note = element('p', tr('En automático, el logo cambia con la temporada.'));
    picker.append(header, grid, note);
    parent.append(picker);
    syncIconPicker();
  }

  function showPreferences(parent) {
    if (account?.admin) {
      const entry = action('shield', tr('Panel de administrador'), () => admin.open(), 'admin-entry');
      entry.querySelector('.set-text').replaceChildren(element('strong', tr('Panel de administrador')), element('small', tr('Estadísticas, reportes, usuarios y todo lo del lobby.')));
      parent.append(group(null, entry));
    }
    const { names, selected, locale, change } = window.habLocale;
    const language = group(tr('Idioma'), segmented(tr('Idioma'), [['auto', tr('Auto')], ...Object.entries(names)], selected, value => {
      try { change(value); }
      catch {
        status(tr('No se pudo guardar el idioma en este dispositivo.'));
        return false;
      }
    }));
    for (const item of language.querySelectorAll('[data-value]')) if (item.dataset.value !== 'auto') item.lang = item.dataset.value;
    language.append(element('p', selected === 'auto' ? tr('Ahora: {language}. Las salas que crees usarán este idioma para las cartas.').replace('{language}', names[locale]) : tr('Las salas que crees usarán este idioma para las cartas.'), 'set-note'));
    const looks = group(tr('Aspecto'), segmented(tr('Aspecto'), [['auto', tr('Auto')], ['light', tr('Claro')], ['dark', tr('Oscuro')]], document.documentElement.dataset.look || 'auto', value => {
      if (value === 'auto') delete document.documentElement.dataset.look;
      else document.documentElement.dataset.look = value;
      try {
        if (value === 'auto') localStorage.removeItem('hab:look');
        else localStorage.setItem('hab:look', value);
      } catch { /* Dura hasta cerrar la página. */ }
    }));
    parent.append(looks, language);
    showIconPicker(parent);
    const systemSwitch = usesSystemSwitch(mobile.isNative);
    const save = key => input => client.set(key, input.checked);
    const rows = [
      toggle(tr('Sonidos'), tr('Cartas, victorias y avisos dentro de la app.'), client.get('sound', true), save('sound')),
      toggle(tr('Vibración'), tr('Respuesta táctil en dispositivos compatibles.'), client.get('haptics', true), input => {
        save('haptics')(input);
        const test = parent.querySelector('.haptic-test input');
        if (test) test.disabled = !input.checked;
      })
    ];
    if (systemSwitch) {
      const test = element('label', undefined, 'set-row haptic-test'), info = element('span', undefined, 'set-text'), input = element('input');
      info.append(element('strong', tr('Probar vibración')),
        element('small', tr('Toca este interruptor para probar el pulso del sistema. Safari no permite vibraciones programadas.')));
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.setAttribute('aria-label', tr('Probar vibración'));
      input.disabled = !client.get('haptics', true);
      test.append(info, input);
      rows.push(test);
    }
    rows.push(toggle(tr('Eventos de temporada'), tr('Retos y efectos de verano, Halloween y Navidad.'), client.get('events', true), input => {
      save('events')(input);
      refreshSeason();
    }));
    const registered = client.get('push');
    if (account) rows.push(toggle(tr('Avisos en este dispositivo'), tr('Invitaciones y solicitudes de amistad aunque la app esté cerrada.'), !!registered, input => {
      input.disabled = true;
      void run(async () => {
        try {
          if (registered) await mobile.disableNotices();
          else await mobile.enableNotices(pushSetup);
        } catch (error) {
          input.checked = !!registered;
          input.disabled = false;
          throw error;
        }
        await render('profile', 'preferences');
      });
    }));
    const options = group(tr('Sonidos y avisos'), ...rows);
    if (account && !mobile.isNative && registered && window.Notification?.permission !== 'granted') {
      options.append(element('p', tr('Los avisos están bloqueados. Permite las notificaciones de este sitio en el navegador y pulsa Probar aviso.'), 'set-note'));
    }
    const actions = element('div', undefined, 'preferences-actions');
    actions.append(button(tr('Probar sonido'), () => {
      if (!client.get('sound', true)) throw Error(tr('Activa los sonidos para escucharlos.'));
      mobile.feedback('notice');
    }));
    if (!systemSwitch) actions.append(button(tr('Probar vibración'), async () => {
      if (!client.get('haptics', true)) throw Error(tr('Activa la vibración para probarla.'));
      if (!await mobile.feedback('test-haptics')) {
        status(tr('Este navegador o dispositivo no admite la vibración o la tiene bloqueada.'));
      }
    }));
    if (account && registered) actions.append(button(tr('Probar aviso'), async () => {
      try {
        await mobile.testNotices(pushSetup);
        done(tr('Aviso de prueba enviado a este dispositivo.'));
      } catch (error) {
        if (!['BadJwtToken', 'BadAuthorizationHeader', 'BadVapidPublicKey'].includes(error.reason)) throw error;
        status(error.message + ' (' + error.reason + ')');
      }
    }));
    options.append(actions);
    parent.append(options, createVersionFooter({ mobile, element, button, icon, run }));
  }

  const noticeTime = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });
  const ago = new Intl.RelativeTimeFormat(document.documentElement.lang, { style: 'narrow', numeric: 'always' });
  const clock = new Intl.DateTimeFormat(document.documentElement.lang, { timeStyle: 'short' }), dayMonth = new Intl.DateTimeFormat(document.documentElement.lang, { day: 'numeric', month: 'short' });
  // Cuanto más reciente, más concreto: minutos, la hora de hoy, ayer o el día.
  function noticeWhen(created) {
    const minutes = Math.floor((Date.now() - created) / 60_000), midnight = new Date().setHours(0, 0, 0, 0);
    if (minutes < 1) return tr('Ahora');
    if (minutes < 60) return ago.format(-minutes, 'minute');
    if (created >= midnight) return clock.format(created);
    if (created >= midnight - 86_400_000) return tr('Ayer');
    return dayMonth.format(created);
  }
  function inboxEmpty(parent, title, text) {
    const empty = element('div', undefined, 'inbox-empty'), mark = element('span', undefined, 'empty-mark');
    mark.append(icon('bell'));
    empty.append(mark, element('h3', title), element('p', text));
    parent.append(empty);
    return empty;
  }
  function showInbox(parent) {
    parent.replaceChildren();
    if (!account) {
      inboxEmpty(parent, tr('Tus avisos, en un sitio'), tr('Entra en tu perfil para recibir invitaciones de tus amigos.'))
        .append(button(tr('Abrir perfil'), () => render('profile', 'activity'), 'profile-primary'));
      return;
    }
    const ordinary = inbox.filter(notice => !isActionable(notice));
    const tools = element('div', undefined, 'inbox-tools');
    const unread = inbox.filter(notice => !notice.read).length;
    tools.append(element('span', unread ? unread + tr(' sin leer') : tr('Estás al día'), 'inbox-count'));
    const controls = element('div', undefined, 'inbox-actions');
    function bulk(label, text, glyph, action, className) {
      const control = iconButton(label, glyph, action, className);
      control.append(element('span', text));
      controls.append(control);
    }
    if (unread) bulk(tr('Marcar todo como leído'), tr('Leer todo'), 'check', async () => {
      await client.api('/notifications/read-all', 'POST');
      await loadInbox();
      showInbox(parent);
    });
    if (ordinary.length) bulk(tr('Limpiar notificaciones'), tr('Limpiar'), 'trash', async () => {
      await client.api('/notifications', 'DELETE');
      await loadInbox();
      showInbox(parent);
      done(tr('Avisos eliminados.'));
    }, 'notice-delete');
    tools.append(controls);
    if (inbox.length) parent.append(tools);
    else inboxEmpty(parent, tr('Todo al día'), tr('Las invitaciones y los avisos de tus partidas aparecerán aquí.'));

    // Cada aviso es una ficha: de qué es, qué ha pasado y cuándo. Lo que se puede abrir se abre tocándola; el resto, en los tres puntos.
    function noticeRow(notice) {
      const isRequest = notice.type === 'friend_request', game = games[notice.game]?.[0];
      const row = element('li', undefined, 'notice-row' + (notice.read ? '' : ' notice-unread'));
      const kind = { friend_request: ['person', tr('Solicitud de amistad')], report: ['flag', tr('Reporte')], admin: ['megaphone', 'Have a Bite'] }[notice.type] ?? ['bell', tr('Aviso')];
      const badge = game ? gameIcon(notice.game) : element('span', undefined, 'notice-mark is-' + kind[0]);
      if (!game) badge.append(icon(kind[0]));
      const detail = element('span', undefined, 'notice-detail'), head = element('span', undefined, 'notice-head'), when = element('time', noticeWhen(notice.created));
      when.dateTime = new Date(notice.created).toISOString();
      when.title = noticeTime.format(notice.created);
      head.append(element('strong', game ?? kind[1]), when);
      if (!notice.read) {
        const dot = element('i', undefined, 'notice-new');
        dot.setAttribute('role', 'img');
        dot.setAttribute('aria-label', tr('Sin leer'));
        head.append(dot);
      }
      detail.append(head, element('span', noticeText(notice.text, window.habLocale.t), 'notice-text'));

      const menu = [];
      let open;
      if (!isActionable(notice)) {
        if (notice.type === 'report') open = [tr('Revisar reportes'), () => admin.open('reports')];
        else if (game && (notice.type !== 'finish' || mobile.savedRooms().some(room => room.game === notice.game && room.code === notice.room))) {
          open = [tr('Abrir partida'), () => {
            void client.api('/notifications/' + notice.id + '/read', 'POST').catch(() => {});
            // En las apps el lobby sigue vivo debajo de la partida.
            notice.read = 1;
            showCount();
            dialog.close();
            mobile.openRoom(notice.game, notice.room);
          }];
        }
        if (open) menu.push({ label: open[0], icon: icon('arrow'), action: open[1] });
        if (!notice.read) menu.push({ label: tr('Marcar como leído'), icon: icon('check'), action: () => run(async () => {
          await client.api('/notifications/' + notice.id + '/read', 'POST');
          notice.read = 1;
          showCount();
          showInbox(parent);
        }) });
        menu.push({ label: tr('Eliminar aviso'), icon: icon('trash'), danger: true, action: () => run(async () => {
          await client.api('/notifications/' + notice.id, 'DELETE');
          inbox = inbox.filter(item => item.id !== notice.id);
          showCount();
          showInbox(parent);
        }) });
      }
      const body = open ? button(undefined, open[1], 'notice-main') : element('div', undefined, 'notice-main');
      body.append(badge, detail);
      row.append(body);
      const more = action => iconButton(tr('Más opciones'), 'more', action, 'notice-more');
      if (menu.length) {
        const trigger = more(() => mobile.openMenu(trigger, menu, { name: tr('Más opciones') }));
        row.append(trigger);
      }
      if (!isActionable(notice)) return row;

      const actions = element('div', undefined, 'notice-answers');
      for (const [text, accept] of [[tr('Aceptar'), true], [tr('Rechazar'), false]]) {
        actions.append(button(text, async () => {
          const buttons = actions.querySelectorAll('button');
          buttons.forEach(control => { control.disabled = true; });
          try {
            if (isRequest) {
              await client.api('/friends/requests/' + notice.id, 'POST', { accept });
              discardPane('friends');
            } else {
              const room = accept ? await mobile.answerInvitation(notice) : await client.api('/notifications/' + notice.id + '/respond', 'POST', { accept });
              if (accept) {
                dialog.close();
                mobile.openRoom(room.game, room.room, false, true);
                return;
              }
            }
            await loadInbox();
            showInbox(parent);
            done(isRequest ? (accept ? tr('Solicitud aceptada.') : tr('Solicitud rechazada.')) : tr('Invitación rechazada.'));
          } catch (error) {
            if (!isRequest) await loadInbox().then(refreshVisibleInbox).catch(() => {});
            throw error;
          } finally {
            buttons.forEach(control => { control.disabled = false; });
          }
        }, accept ? 'profile-primary' : ''));
      }
      if (isRequest && notice.sender) actions.append(more(() => mobile.moderate({
        name: notice.text.replace(/ quiere añadirte como amigo\.$/, ''), profile: notice.sender,
        onBlocked: () => void loadInbox().then(() => showInbox(parent)).catch(() => {})
      })));
      row.append(actions);
      return row;
    }
    const waiting = inbox.filter(isActionable);
    for (const [title, notices] of [[tr('Por responder'), waiting], [tr('Nuevas'), ordinary.filter(notice => !notice.read)], [tr('Anteriores'), ordinary.filter(notice => notice.read)]]) {
      if (!notices.length) continue;
      const list = element('ul', undefined, 'profile-notices');
      list.append(...notices.map(noticeRow));
      parent.append(element('h3', title, 'inbox-section-title'), list);
    }
  }

  const labelsForProfile = () => account ? sections.profile : { activity: tr('Acceso'), preferences: tr('Ajustes') };
  const motionOff = matchMedia('(prefers-reduced-motion: reduce)');

  function discardPane(tab) {
    const pane = panes.get(tab);
    if (pane && pane !== view) pane.remove();
    panes.delete(tab);
  }

  function moveTab(direction) {
    if (panelName !== 'profile') return;
    const keys = Object.keys(labelsForProfile());
    const next = keys[keys.indexOf(currentTab) + direction];
    if (next) void run(() => render('profile', next, { reuse: true }));
  }

  function drawMarker(left, width) {
    marker.style.width = width + 'px';
    marker.style.transform = 'translateX(' + left + 'px)';
  }

  function positionMarker(scroll = false) {
    const active = tabs.querySelector('[aria-selected="true"]');
    if (!marker || !active || tabDrag) return;
    updateTabOverflow();
    drawMarker(active.offsetLeft, active.offsetWidth);
    if (scroll) tabs.scrollTo({
      left: active.offsetLeft - (tabs.clientWidth - active.offsetWidth) / 2,
      behavior: motionOff.matches ? 'instant' : 'smooth'
    });
  }

  function dragProfileTabs(clientX, startX) {
    if (!tabDrag) {
      const active = tabs.querySelector('[aria-selected="true"]');
      if (!active || !marker) return;
      const { left, right, width } = active.getBoundingClientRect();
      const grabOffset = startX >= left && startX <= right ? startX - left - width / 2 : 0;
      tabDrag = { grabOffset, frame: 0 };
      tabs.scrollTo({ left: tabs.scrollLeft, behavior: 'instant' });
      tabs.classList.add('is-sliding');
    }
    tabDrag.clientX = clientX;
    if (!tabDrag.frame) tabDrag.frame = requestAnimationFrame(updateTabDrag);
  }

  function updateTabDrag() {
    if (!tabDrag) return;
    tabDrag.frame = 0;
    const pointer = tabDrag.clientX - tabs.getBoundingClientRect().left - tabs.clientLeft;
    const edge = Math.min(28, tabs.clientWidth / 4);
    const direction = Math.max(0, pointer - tabs.clientWidth + edge) - Math.max(0, edge - pointer);
    const previousScroll = tabs.scrollLeft;
    if (direction) tabs.scrollLeft += Math.max(-edge, Math.min(edge, direction)) / 3;
    locateDraggedTab(pointer);
    if (tabs.scrollLeft !== previousScroll) tabDrag.frame = requestAnimationFrame(updateTabDrag);
  }

  function locateDraggedTab(pointer = tabDrag.clientX - tabs.getBoundingClientRect().left - tabs.clientLeft) {
    const stops = Array.from(tabs.querySelectorAll('[role="tab"]'), item => {
      const { offsetLeft, offsetWidth } = item;
      return { key: item.dataset.tab, middle: offsetLeft + offsetWidth / 2, width: offsetWidth };
    });
    if (!stops.length) return null;
    const position = pointer + tabs.scrollLeft - tabDrag.grabOffset;
    const center = Math.max(stops[0].middle, Math.min(stops.at(-1).middle, position));
    const next = stops.findIndex(item => item.middle >= center);
    const start = stops[Math.max(0, next - 1)];
    const end = stops[next];
    const distance = end.middle - start.middle;
    const part = distance ? (center - start.middle) / distance : 0;
    if (!motionOff.matches) {
      const width = start.width + (end.width - start.width) * part;
      drawMarker(center - width / 2, width);
    }
    return part < .5 ? start.key : end.key;
  }

  function endTabDrag(commit) {
    if (!tabDrag) return;
    cancelAnimationFrame(tabDrag.frame);
    const next = commit ? locateDraggedTab() : null;
    tabDrag = undefined;
    tabs.classList.remove('is-sliding');
    if (next && next !== currentTab) void run(() => render('profile', next, { reuse: true }));
    else positionMarker(true);
  }

  function updateTabOverflow() {
    tabs.classList.toggle('has-more', tabs.scrollWidth - tabs.clientWidth - tabs.scrollLeft > 2);
  }

  tabs.addEventListener('scroll', updateTabOverflow, { passive: true });

  function syncTabs(name, tab) {
    tabs.hidden = tabFrame.hidden = name !== 'profile';
    if (tabs.hidden) return;
    const signature = account ? 'member' : 'guest';
    if (signature !== tabKey) {
      tabKey = signature;
      marker = element('span', undefined, 'account-tab-marker');
      marker.setAttribute('aria-hidden', 'true');
      tabs.replaceChildren(marker);
      for (const [key, text] of Object.entries(labelsForProfile())) {
        const item = button(text, () => render('profile', key, { reuse: true }));
        item.addEventListener('click', event => { if (event.detail > 0) item.blur(); });
        item.id = 'platform-tab-' + key;
        item.dataset.tab = key;
        item.setAttribute('role', 'tab');
        item.setAttribute('aria-controls', 'platform-pane-' + key);
        tabs.append(item);
      }
    }
    for (const item of tabs.querySelectorAll('button')) {
      const active = item.dataset.tab === tab;
      item.setAttribute('aria-selected', String(active));
      item.tabIndex = active ? 0 : -1;
    }
    positionMarker(true);
  }

  tabs.addEventListener('keydown', event => {
    const keys = Object.keys(labelsForProfile());
    const index = keys.indexOf(currentTab);
    const target = {
      ArrowLeft: keys[index - 1], ArrowRight: keys[index + 1], Home: keys[0], End: keys.at(-1)
    }[event.key];
    if (!target) return;
    event.preventDefault();
    $('platform-tab-' + target).focus({ preventScroll: true });
    void run(() => render('profile', target, { reuse: true }));
  });
  new ResizeObserver(() => requestAnimationFrame(() => positionMarker())).observe(tabs);

  function mountPane(section, direction = 0) {
    if (section === view) return;
    if (view) {
      scrollPositions.set(view, scroller.scrollTop);
      view.hidden = true;
      if (panes.get(view.dataset.tab) !== view) view.remove();
    }
    content.append(section);
    view = section;
    section.hidden = false;
    scroller.scrollTop = scrollPositions.get(section) ?? 0;
    syncDivider();
    section.getAnimations().forEach(animation => animation.cancel());
    if (direction && !motionOff.matches) section.animate([
      { opacity: .8, transform: 'translateX(' + direction * 12 + 'px)' },
      { opacity: 1, transform: 'translateX(0)' }
    ], { duration: 180, easing: 'cubic-bezier(.2,.8,.25,1)' });
  }

  function setBusy(busy) {
    content.inert = busy;
    if (busy) content.setAttribute('aria-busy', 'true');
    else content.removeAttribute('aria-busy');
    dialog.classList.toggle('is-loading', busy);
  }

  async function render(name, tab, { reuse = false } = {}) {
    if (!dialog.open) return;
    const attempt = ++renderId;
    const token = account?.token;
    const isCurrent = () => attempt === renderId && account?.token === token && dialog.open;
    if (token !== panelToken) {
      for (const key of panes.keys()) discardPane(key);
      view?.remove();
      view = undefined;
      panelToken = token;
    }
    const keys = Object.keys(labelsForProfile());
    const direction = name === 'profile' && panelName === name
      ? Math.sign(keys.indexOf(tab) - keys.indexOf(currentTab)) : 0;
    currentTab = tab;
    const changed = panelName !== name;
    if (changed) {
      panelName = dialog.dataset.panel = name;
      $('platform-title').textContent = titles[name];
      $('platform-emblem').replaceChildren(icon(name === 'profile' ? 'person' : 'bell'));
    }
    syncTabs(name, tab);
    if (reuse && panes.has(tab)) {
      mountPane(panes.get(tab), direction);
      setBusy(false);
      return;
    }
    if (tab === 'account' && !reuse) discardPane('activity');
    const section = element('div', undefined, 'account-view');
    section.dataset.tab = tab;
    if (name === 'profile') {
      section.id = 'platform-pane-' + tab;
      section.setAttribute('role', 'tabpanel');
      section.setAttribute('aria-labelledby', 'platform-tab-' + tab);
      section.tabIndex = 0;
    }

    try {
      if (account && tab !== 'preferences') {
        setBusy(true);
        if (!view || changed) {
          mountPane(element('div', tr('Cargando…'), 'account-placeholder'));
        }
      }
      let data;
      if (account && tab === 'inbox') await loadInbox();
      else if (account && tab === 'friends') data = await client.api('/friends');
      else if (account && (tab === 'activity' || tab === 'account')) data = await loadProfile();
      if (!isCurrent()) return;
      const previousScroll = view?.dataset.tab === tab ? scroller.scrollTop : 0;
      if (name === 'profile') {
        discardPane(tab);
        panes.set(tab, section);
      }
      mountPane(section, direction);
      if (tab === 'inbox') showInbox(section);
      else if (tab === 'preferences') showPreferences(section);
      else if (!account) {
        showWelcome(section);
        if (pendingFriend) status(tr('Entra en tu perfil para enviar una solicitud de amistad.'));
      } else if (tab === 'friends') {
        void showFriends(section, data)?.catch(error => {
          if (view === section && dialog.open) status(error.message);
        });
      } else if (tab === 'activity') showActivity(section, data.stats);
      else showAccount(section, data.stats);
      if (previousScroll) scroller.scrollTop = previousScroll;
      syncDivider();
    } catch (error) {
      if (isCurrent()) {
        // Keep the selected tab available for a retry without exposing another tab's actions.
        section.append(element('p', error.message, 'profile-empty'),
          button(tr('Reintentar'), () => render(name, tab)));
        mountPane(section);
      }
    } finally {
      if (attempt === renderId) setBusy(false);
    }
  }

  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    renderId++;
    status();
    panes.clear();
    panelName = view = undefined;
    content.replaceChildren();
    setBusy(false);
  });

  for (const [name, tab] of [['profile', 'activity'], ['notifications', 'inbox']]) {
    $('open-' + name).addEventListener('click', () => run(async () => {
      openPanel();
      await render(name, tab);
    }));
  }
  createCodeEntry({ dialog: $('code-dialog'), trigger: $('open-code'), mobile, client, tr, title: id => games[id]?.[0] ?? id });
  // Todo lo que se pulsa responde: el hundido lo pone la hoja de estilo y aquí va el toque en la mano. Se espera a que
  // sea una pulsación de verdad: apoyar el dedo para deslizar la página no debe vibrar.
  let finger = false;
  document.addEventListener('pointerdown', event => { finger = event.pointerType !== 'mouse'; }, { passive: true, capture: true });
  document.addEventListener('click', event => {
    if (finger && event.detail && event.target.closest('button, .play, summary') && !event.target.closest('.adm')) mobile.feedback?.('select');
  });
  $('platform-close').append(icon('close'));
  $('platform-close').onclick = closePanel;
  function openNotifications() {
    openPanel();
    void run(() => render('notifications', 'inbox'));
  }
  window.addEventListener('hab-open-notifications', openNotifications);
  if (!mobile.isNative) navigator.serviceWorker?.addEventListener('message', event => {
    if (event.data?.type === 'hab-open-notifications') openNotifications();
  });
  const notificationsUrl = new URL(location.href);
  if (notificationsUrl.searchParams.get('notifications') === '1') {
    notificationsUrl.searchParams.delete('notifications');
    history.replaceState(history.state, '', notificationsUrl);
    openNotifications();
  }
  if (account) {
    connectInbox();
    void mobile.refreshNotices(pushSetup).catch(() => {});
  }
  $('platform').hidden = false;
  try {
    if (sessionStorage.getItem('hab:reopen-settings')) {
      sessionStorage.removeItem('hab:reopen-settings');
      if (!dialog.open) {
        openPanel();
        void run(() => render('profile', 'preferences'));
      }
    }
  } catch { /* Session storage is optional. */ }
  updateHeader();
  const refreshRecovery = () => {
    if (!dialog.open) discardPane('activity');
    showRecovery();
    void mobile.forgetGoneRooms().then(changed => { if (changed) showRecovery(); }).catch(() => {});
    void loadProfile().catch(() => {});
  };
  async function claimDevice() {
    openPanel();
    if (account) {
      await render('profile', 'account');
      status(tr('Cierra la sesión de este dispositivo para abrir el perfil del QR.'));
      return;
    }
    const code = deviceCode;
    deviceCode = null;
    await render('profile', 'activity');
    await enteredFrom('/profile/claim', { code });
    done(tr('Dispositivo vinculado. Ya puedes usar tu perfil.'));
  }
  function receiveDevice() {
    const match = /^#device=([A-F0-9]{24})$/.exec(location.hash);
    if (!match) return;
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
    deviceCode = match[1];
    void run(claimDevice);
  }
  window.addEventListener('hab-device-link', receiveDevice);
  window.addEventListener('hashchange', receiveDevice);
  receiveDevice();
  // La página de vuelta de Google o Apple trae aquí la pestaña que no pudo cerrarse.
  const authLink = new URL(location.href);
  if (authLink.searchParams.get('auth') === 'return') {
    authLink.searchParams.delete('auth');
    history.replaceState(history.state, '', authLink);
    void run(resumeProvider);
  }
  // /admin, /admin/estadisticas y /admin/reportes llegan aquí con ?admin=sección.
  const adminLink = new URL(location.href);
  if (adminLink.searchParams.has('admin')) {
    const section = adminLink.searchParams.get('admin');
    adminLink.searchParams.delete('admin');
    history.replaceState(history.state, '', adminLink);
    if (account?.admin) admin.open(section);
    else {
      openPanel();
      void run(async () => {
        await render('profile', account ? 'preferences' : 'activity');
        status(account ? tr('Tu perfil no tiene acceso a la administración.') : tr('Inicia sesión con tu perfil de administrador.'));
      });
    }
  }
  if (pendingFriend && !deviceCode && !dialog.open) {
    openPanel();
    void run(() => render('profile', account ? 'friends' : 'activity'));
  }
  window.addEventListener('storage', event => {
    const saved = client.get('profile');
    if (saved?.token === account?.token) {
      if (saved && event.key?.endsWith(':profile')) remember(saved, false);
      else showRecovery();
      return;
    }
    account = saved;
    inbox = [];
    accountRooms = [];
    if (account) connectInbox();
    else disconnectInbox();
    updateHeader();
    showCount();
    if (dialog.open) void run(() => render(currentTab === 'inbox' ? 'notifications' : 'profile',
      currentTab === 'inbox' ? 'inbox' : 'activity'));
  });
  window.addEventListener('hab-resume', refreshRecovery);
  const refreshAll = () => {
    refreshRecovery();
    if (account) void loadInbox().then(refreshVisibleInbox).catch(() => {});
  };
  // Al volver atrás, el navegador puede restaurar la página con los avisos de antes.
  window.addEventListener('pageshow', event => event.persisted ? refreshAll() : refreshRecovery());
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshAll(); });
  if ('requestIdleCallback' in window) requestIdleCallback(mobile.warmConnection, { timeout: 1200 });
  else setTimeout(mobile.warmConnection, 400);
}

returnToSpot();
arrive({ mobile, hello, show: mobile.pageReady });
mobile.readyLobby?.();
