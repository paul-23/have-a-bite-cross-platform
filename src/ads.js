// Anuncios de la web. En la portada, bajo los primeros botones y entre los juegos; en una guía o un artículo, entre dos
// apartados; y en los juegos, bajo los botones de la entrada y bajo la sala de espera. Con la partida en marcha, ninguno.
// Las apps no cargan este archivo: AdSense no está permitido dentro de ellas.
import { adPlaces, expected, remember } from './ad-places.js';

const client = 'ca-pub-5410328670734652';
const units = { lobby: '7549199714', article: '7017203907' };
// Las guías son páginas estáticas, sin los textos de la aplicación.
const words = { ca: { 'Anuncios': 'Anuncis', 'Preferencias de anuncios': 'Preferències d’anuncis' }, en: { 'Anuncios': 'Advertisements', 'Preferencias de anuncios': 'Ad preferences' } };
const tr = text => window.habLocale?.t(text) ?? words[document.documentElement.lang]?.[text] ?? text;
const inLobby = document.body.dataset.screen === 'lobby';

function loadTag() {
  if (document.querySelector('script[src*="/adsbygoogle.js"]')) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
  document.head.append(script);
}

const { startLobby, startGame, whenUnseen } = adPlaces(window);

function createSlot(id, put, moment) {
  const slot = document.createElement('aside'), label = document.createElement('small'), unit = document.createElement('ins');
  slot.className = 'hab-ad';
  slot.setAttribute('aria-label', tr('Anuncios'));
  label.textContent = tr('Anuncios');
  unit.dataset.adClient = client;
  unit.dataset.adSlot = id;
  slot.append(label, unit);
  if (expected()) slot.classList.add('shown');
  put(slot);

  function show() {
    remember(true);
    if (slot.classList.contains('shown')) return;
    moment(slot, () => {
      // Recién abierto no se puede pulsar: evita el toque que iba para otra cosa.
      slot.classList.add('shown', 'is-new');
      setTimeout(() => slot.classList.remove('is-new'), 700);
    });
  }
  function drop() {
    remember(false);
    if (slot.classList.contains('shown')) moment(slot, () => slot.remove());
    else slot.remove();
  }
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting || !slot.offsetWidth) return;
    near.disconnect();
    const result = new MutationObserver(() => {
      if (!unit.dataset.adStatus) return;
      result.disconnect();
      if (unit.dataset.adStatus === 'filled') show();
      else drop();
    });
    result.observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
    // La clase se pone aquí: Google rellena el primer hueco pendiente de la página, y ha de ser este.
    unit.className = 'adsbygoogle';
    loadTag();
    (window.adsbygoogle = window.adsbygoogle || []).push({});
    // Con un bloqueador nunca hay respuesta: el hueco guardado no se queda vacío.
    setTimeout(() => { if (!unit.dataset.adStatus && !unit.dataset.adsbygoogleStatus) drop(); }, 12_000);
  }, { rootMargin: '500px 0px' });
  near.observe(slot);
  return slot;
}

function startArticle() {
  const place = document.querySelector('[data-ad-place]');
  if (place) createSlot(units.article, slot => place.append(slot), whenUnseen);
}

// Los consejos vienen del servidor en el idioma de la dirección; si la persona usa otro, se piden en el suyo.
async function translateTips(tips) {
  const language = window.habLocale?.locale;
  if (!language || language === tips.lang) return;
  try {
    const page = new DOMParser().parseFromString(await (await fetch(`/guias/consejos/${tips.dataset.tips}/${language}`)).text(), 'text/html').querySelector('[data-tips]');
    if (!page) return;
    tips.lang = language;
    tips.replaceChildren(...page.childNodes);
  } catch { /* Sin conexión se quedan como estaban. */ }
}

// Google exige poder retirar el consentimiento con la misma facilidad.
function offerPreferences() {
  const fc = window.googlefc = window.googlefc || {};
  fc.callbackQueue = fc.callbackQueue || [];
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = tr('Preferencias de anuncios');
  button.addEventListener('click', () => fc.callbackQueue.push(() => window.googlefc.showRevocationMessage()));
  fc.callbackQueue.push({ CONSENT_API_READY: () => window.__tcfapi?.('addEventListener', 2, (data, ok) => {
    if (ok && data.gdprApplies) document.querySelector('.lobby-legal, .foot nav, .hab-guide')?.append(button);
  }) });
}

const tips = document.querySelector('[data-tips]');
if (tips) {
  void translateTips(tips);
  startGame((put, moment) => createSlot(units.article, put, moment));
} else if (inLobby) startLobby((put, moment) => createSlot(units.lobby, put, moment));
else startArticle();
offerPreferences();
