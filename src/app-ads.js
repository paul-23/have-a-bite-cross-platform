// Anuncios de las apps (AdMob), en los mismos sitios que en la web: portada, entrada de cada juego y sala de espera.
// Google los pinta con vistas del sistema encima de la página, así que aquí solo se reserva el hueco y se retiran
// en cuanto algo de la página pasa por delante: un diálogo, un aviso o el gesto de volver. bridge.js carga este
// archivo solo en las apps que llevan el complemento; en las anteriores no hace nada.
import { Capacitor } from '@capacitor/core';
import { AdMob, NativeAdFeed } from '@capacitor-community/admob';
import { configureNativeAdBridge } from '@capacitor-community/admob/dist/esm/native-ads/native-ad-feed';
import { adPlaces, expected, remember } from './ad-places.js';

const ios = Capacitor.getPlatform() === 'ios';
const publisher = 'ca-app-pub-5410328670734652/';
const units = ios ? { lobby: '3212187239', game: '5332752415' } : { lobby: '1798344857', game: '4211242430' };
// Compilaciones de prueba: anuncios de ejemplo de Google, que se pueden tocar sin riesgo para la cuenta.
// Con 'eu' el mensaje de consentimiento sale como en Europa, esté donde esté el simulador.
const testing = !!window.HAB_ADS_TEST;
const note = (...parts) => { if (testing) console.info('ANUNCIOS ' + parts.join(' ')); };
const tr = text => window.habLocale?.t(text) ?? text;
const staleAfter = 10 * 60_000;

const slots = new Map();
let serial = 0;
// El complemento avisa por aquí de cuándo pide cada anuncio y de si ha llegado.
configureNativeAdBridge(new Proxy(AdMob, { get: (target, name) => name !== 'loadNativeAd' ? target[name] : async options => {
  const slot = slots.get(options.slotKey);
  note('pide', options.slotKey);
  slot?.asked();
  try {
    await target.loadNativeAd(options);
    note('llega', options.slotKey);
    slot?.filled();
  } catch (error) {
    note('falta', options.slotKey, error?.code, error?.message);
    slot?.empty();
    throw error;
  }
} }));

// El mensaje de consentimiento sale una vez, con la primera pantalla que lleva anuncio.
let permission = null;
let answered = false; // Hasta que la persona contesta al mensaje, sin personalizar; después manda su respuesta.
function permitted() {
  permission ??= (async () => {
    let info = await AdMob.requestConsentInfo(window.HAB_ADS_TEST === 'eu' ? { debugGeography: 1 } : {});
    note('permiso', JSON.stringify(info));
    if (info.status === 'REQUIRED' && info.isConsentFormAvailable) info = await AdMob.showConsentForm();
    if (info.privacyOptionsRequirementStatus === 'REQUIRED') offerPreferences();
    answered = info.status === 'OBTAINED';
    if (!info.canRequestAds) return false;
    await AdMob.initialize();
    return true;
  })().catch(error => {
    note('sin permiso', error?.message);
    // Sin conexión o sin respuesta de Google: se vuelve a preguntar en la siguiente pantalla.
    permission = null;
    return false;
  });
  return permission;
}

function offerPreferences() {
  const place = document.querySelector('.lobby-legal');
  if (!place || place.querySelector('[data-ad-preferences]')) return;
  const button = document.createElement('button');
  button.type = 'button';
  button.dataset.adPreferences = '';
  button.textContent = tr('Preferencias de anuncios');
  button.addEventListener('click', () => void AdMob.showPrivacyOptionsForm().catch(() => {}));
  place.append(button);
}

// El sistema solo entiende #RRGGBBAA; la página usa variables y mezclas de color.
const canvas = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext('2d', { willReadFrequently: true });
function hex(color, alpha = 1) {
  canvas.clearRect(0, 0, 1, 1);
  canvas.fillStyle = '#000';
  canvas.fillStyle = color;
  canvas.fillRect(0, 0, 1, 1);
  const [r, g, b] = canvas.getImageData(0, 0, 1, 1).data;
  return '#' + [r, g, b, Math.round(alpha * 255)].map(value => value.toString(16).padStart(2, '0')).join('');
}
function look(view, main) {
  const ink = hex(view.getComputedStyle(main).color), [r, g, b] = [1, 3, 5].map(at => parseInt(ink.slice(at, at + 2), 16));
  const solid = ink.slice(0, 7);
  return { attribution: tr('Anuncio'), backgroundColor: hex(solid, .09), borderWidth: 0, cornerRadius: 20, headlineColor: solid, headlineFontSize: 16, bodyColor: hex(solid, .74), bodyFontSize: 13,
    callToActionBackgroundColor: solid, callToActionTextColor: r * .3 + g * .59 + b * .11 > 140 ? '#14141c' : '#ffffff', callToActionFontSize: 14 };
}

// Una pantalla con anuncios: la portada, o el juego abierto dentro de su marco.
function openPage(view, kind) {
  const { document: page } = view;
  const main = page.querySelector('.hab-screen > main'), header = page.querySelector('.hab-screen > header');
  if (!main) return null;
  const scroller = () => ios ? main : page.querySelector('.hab-screen');
  const places = adPlaces(view, scroller), mine = new Set(), stops = [];
  let feed = null, closed = false, held = false, checking = 0;

  if (!page.querySelector('link[href$="/ads.css"]')) page.head.append(Object.assign(page.createElement('link'), { rel: 'stylesheet', href: '/ads.css' }));

  // ¿Se ve la página en ese punto, o hay algo delante?
  function reaches(x, y, slot) {
    let hit = document.elementFromPoint(x, y);
    if (view !== window) {
      if (hit?.tagName !== 'IFRAME' || hit.contentWindow !== view) return false;
      hit = page.elementFromPoint(x, y);
    }
    return !!hit && (slot.open ? slot.box.contains(hit) : main.contains(hit));
  }
  function covered(slot) {
    const area = slot.unit.getBoundingClientRect(), frame = main.getBoundingClientRect();
    const top = Math.max(header?.getBoundingClientRect().bottom ?? 0, frame.top, area.top), bottom = Math.min(view.innerHeight, frame.bottom, area.bottom);
    if (bottom - top < 8) return false;
    // Los lados se miran por dentro de la franja del gesto de volver.
    return [[area.left + area.width / 2, (top + bottom) / 2], ...[area.left + 30, area.right - 30].flatMap(x => [[x, top + 4], [x, bottom - 4]])].some(([x, y]) => !reaches(x, y, slot));
  }
  function check() {
    checking = 0;
    if (closed || !feed) return;
    const hold = document.hidden || !!page.querySelector('.hab-moving') || [...mine].some(covered);
    if (hold === held) return;
    held = hold;
    if (hold) feed.pause().catch(() => {});
    else feed.resume();
  }
  const soon = () => { checking ||= requestAnimationFrame(check); };

  // El mensaje de consentimiento espera a que se vea la pantalla, sin la presentación ni un diálogo delante.
  const clear = () => !document.hidden && !document.querySelector('.hab-splash, .hab-entering, dialog[open]') && !page.querySelector('.hab-entering, dialog[open]');
  let starting = false;
  async function start() {
    if (feed || closed || starting) return;
    starting = true;
    try {
      while (!clear()) {
        await new Promise(resolve => setTimeout(resolve, 300));
        if (closed) return;
      }
      if (await permitted() && !closed) await open();
    } finally { starting = false; }
  }
  async function open() {
    const created = await NativeAdFeed.create({
      feedId: 'hab-' + kind, template: 'small', style: look(view, main), ...(testing ? { isTesting: true } : { adId: publisher + units[kind] }),
      // Sin permiso de rastreo de Apple, en iOS nunca se personalizan.
      npa: ios || !answered,
      ...(ios ? { scrollElement: main } : { visibleArea: () => {
        const top = header?.getBoundingClientRect().bottom ?? 0;
        return { x: 0, y: top, width: view.innerWidth, height: view.innerHeight - top };
      } })
    }).catch(error => note('sin arrancar', error?.message));
    if (!created) return;
    if (closed) return void created.destroy().catch(() => {});
    feed = created;
    for (const slot of mine) feed.attach(slot.key, slot.unit);
    check();
  }

  function createSlot(put, moment) {
    const box = page.createElement('aside'), label = page.createElement('small'), unit = page.createElement('div');
    const slot = { key: `${kind}-${++serial}`, box, unit, open: expected(), asked, filled, empty, since: 0 };
    box.className = 'hab-ad hab-ad-app';
    box.setAttribute('aria-label', tr('Anuncios'));
    label.textContent = tr('Anuncios');
    unit.className = 'hab-ad-unit';
    box.append(label, unit);
    box.classList.toggle('shown', slot.open);
    slots.set(slot.key, slot);
    mine.add(slot);
    box.habSlot = slot;
    put(box);
    const show = () => {
      unit.style.visibility = '';
      feed?.invalidateLayout().catch(() => {});
      soon();
    };
    // Mientras está cerrado se pide sin ocupar sitio y sin que llegue a verse.
    function asked() { if (!slot.open) unit.style.visibility = 'hidden'; }
    function filled() {
      remember(true);
      slot.since = Date.now();
      if (slot.open) return show();
      moment(box, () => {
        slot.open = true;
        box.classList.add('shown');
        show();
      });
    }
    function empty() {
      remember(false);
      if (slot.open) moment(box, () => remove(box));
      else remove(box);
    }
    if (feed) feed.attach(slot.key, unit);
    else void start();
    return box;
  }
  function remove(box) {
    const slot = box.habSlot;
    box.remove();
    if (!mine.delete(slot)) return;
    slots.delete(slot.key);
    if (feed) {
      feed.detach(slot.unit);
      void feed.release(slot.key).catch(() => {});
    }
  }

  // Los cambios de la página que pueden tapar un hueco: algo que se abre, se añade o cambia de clase.
  const watch = { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'open', 'hidden', 'data-room'] };
  const changes = new MutationObserver(soon);
  changes.observe(document, watch);
  if (view !== window) {
    changes.observe(page, watch);
    // El complemento escucha el desplazamiento en la ventana de fuera.
    const moved = () => document.dispatchEvent(new Event('scroll'));
    page.addEventListener('scroll', moved, { capture: true, passive: true });
  }
  const pulse = setInterval(check, 400);
  stops.push(() => changes.disconnect(), () => clearInterval(pulse));
  if (kind === 'lobby') places.startLobby(createSlot);
  else stops.push(places.startGame(createSlot, remove));

  return {
    // Al volver de una partida se pide otro si el que había lleva un buen rato puesto.
    renew() {
      if (!feed) return void start();
      for (const slot of mine) if (slot.since && Date.now() - slot.since > staleAfter) void feed.reload(slot.key).catch(() => {});
    },
    close() {
      closed = true;
      cancelAnimationFrame(checking);
      for (const stop of stops) stop();
      for (const slot of mine) slots.delete(slot.key);
      void feed?.destroy().catch(() => {});
    }
  };
}

// Lengua Suelta (+18) no lleva anuncios.
const allowed = view => !!view.document.body?.dataset.screen && view.document.body.dataset.screen !== 'frases' && !!view.document.getElementById('home');

function begin() {
  if (document.body.dataset.screen !== 'lobby') return allowed(window) && openPage(window, 'game');
  const lobby = openPage(window, 'lobby');
  let game = null, shown = null;
  // Los juegos se abren en un marco encima de la portada (bridge.js).
  const follow = () => {
    const frame = [...document.querySelectorAll('iframe.hab-game-frame')].find(item => item.style.visibility === 'visible') ?? null;
    if (frame === shown) return;
    game?.close();
    game = null;
    shown = frame;
    try { if (frame && allowed(frame.contentWindow)) game = openPage(frame.contentWindow, 'game'); } catch { /* Marco en plena carga. */ }
    if (!frame) lobby?.renew();
  };
  new MutationObserver(follow).observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });
  follow();
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', begin, { once: true });
else begin();
