// Anuncios de la web. En la portada, bajo los primeros botones y entre los juegos; en una guía o un artículo, entre dos
// apartados; y en los juegos, bajo los botones de la entrada y bajo la sala de espera. Con la partida en marcha, ninguno.
// Las apps no cargan este archivo: AdSense no está permitido dentro de ellas.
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

// Si la última vez hubo anuncio, el hueco se guarda desde el principio y nada se mueve al llegar.
const memory = 'hab:ads-filled';
const expected = () => { try { return localStorage.getItem(memory) === '1'; } catch { return false; } };
const remember = filled => { try { localStorage.setItem(memory, filled ? '1' : '0'); } catch { /* Se abrirá al llegar. */ } };

// Abrir o cerrar un hueco mueve lo de debajo. Se hace si está fuera de la vista o si aún no se ha tocado nada;
// si queda por encima, se compensa el desplazamiento donde el navegador no lo hace solo.
function whenUnseen(slot, change) {
  const act = () => {
    const box = slot.getBoundingClientRect(), above = box.bottom <= 0;
    if (!above && box.top < innerHeight && (scrollY || navigator.userActivation?.hasBeenActive)) return false;
    const before = document.documentElement.scrollHeight;
    change();
    if (above && !CSS.supports('overflow-anchor', 'auto')) scrollBy(0, document.documentElement.scrollHeight - before);
    return true;
  };
  if (act()) return;
  const retry = () => { if (!slot.isConnected || act()) removeEventListener('scroll', retry); };
  addEventListener('scroll', retry, { passive: true });
}

// En los juegos el anuncio queda debajo de los botones: basta con que nadie esté tocando la pantalla en ese momento.
let touched = -Infinity;
addEventListener('pointerdown', () => { touched = performance.now(); }, { capture: true, passive: true });
function whenQuiet(slot, change) {
  const left = 700 - (performance.now() - touched);
  if (left > 0) setTimeout(() => { if (slot.isConnected) whenQuiet(slot, change); }, left);
  else change();
}

function createSlot(id, put, moment = whenUnseen) {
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

function startLobby() {
  createSlot(units.lobby, slot => document.querySelector('.lobby-now').before(slot));
  // Entre los juegos, siempre al final de una fila y con unas cuantas por medio.
  const cards = [...document.querySelectorAll('.games > :not(.hab-ad)')];
  const ends = cards.filter((card, i) => i < cards.length - 1 && cards[i + 1].offsetTop > card.offsetTop + 8);
  const columns = getComputedStyle(document.querySelector('.games')).gridTemplateColumns.split(' ').length;
  const every = columns === 1 ? 5 : columns < 4 ? 4 : 2;
  for (let i = every - 1; i < ends.length - 1 && i < every * 2; i += every) createSlot(units.lobby, slot => ends[i].after(slot));
}

function startArticle() {
  const place = document.querySelector('[data-ad-place]');
  if (place) createSlot(units.article, slot => place.append(slot));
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

// Cada pantalla previa a la partida tiene el suyo; al cambiar de pantalla el anterior se retira.
function startGame(tips) {
  const home = document.getElementById('home'), main = tips.parentElement;
  let view = null, slot = null, timer;
  const places = {
    door: item => (home.querySelector('.hab-door') ?? home.lastElementChild).after(item),
    // Debajo del botón de empezar. Si con los ajustes de ese juego quedaría fuera de la pantalla, debajo de la gente.
    waiting(item) {
      const end = [...main.children].find(child => child.matches('details, .hab-guide, .hab-tips') && child.checkVisibility()) ?? tips;
      const seats = document.querySelector('.hab-seats');
      if (seats?.checkVisibility() && end.getBoundingClientRect().top + scrollY > innerHeight - 110) seats.after(item);
      else end.before(item);
    }
  };
  function update() {
    clearTimeout(timer);
    const room = document.body.dataset.room;
    const next = room === 'playing' ? null : home.checkVisibility() ? 'door' : room === 'waiting' ? 'waiting' : null;
    if (next !== view) {
      slot?.remove();
      slot = view = null;
    }
    // Quien vuelve a una partida o acaba de aceptar una invitación todavía está llegando.
    if (!next || slot || document.querySelector('.hab-entering')) return;
    timer = setTimeout(() => {
      view = next;
      slot = createSlot(units.article, places[next], whenQuiet);
    }, next === 'door' ? 500 : 250);
  }
  const changes = new MutationObserver(update);
  changes.observe(document.body, { attributes: true, attributeFilter: ['data-room'], childList: true });
  changes.observe(home, { attributes: true, attributeFilter: ['hidden', 'class'] });
  update();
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
  startGame(tips);
} else if (inLobby) startLobby();
else startArticle();
offerPreferences();
