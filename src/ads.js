// Un solo anuncio por página: entre los juegos del lobby, entre dos apartados de una guía o un artículo o, en los
// juegos, al pie de la entrada y de la sala de espera. Al empezar la partida se retira y no vuelve.
const client = 'ca-pub-5410328670734652';
const units = { lobby: '7549199714', article: '7017203907' };
// Las guías son páginas estáticas, sin los textos de la aplicación.
const words = { ca: { 'Anuncios': 'Anuncis', 'Preferencias de anuncios': 'Preferències d’anuncis' }, en: { 'Anuncios': 'Advertisements', 'Preferencias de anuncios': 'Ad preferences' } };
const tr = text => window.habLocale?.t(text) ?? words[document.documentElement.lang]?.[text] ?? text;

const inLobby = document.body.dataset.screen === 'lobby';
const slot = document.createElement('aside');
slot.className = 'hab-ad';
slot.setAttribute('aria-label', tr('Anuncios'));
const label = document.createElement('small');
label.textContent = tr('Anuncios');
const unit = document.createElement('ins');
unit.className = 'adsbygoogle';
unit.dataset.adClient = client;
unit.dataset.adSlot = units[inLobby ? 'lobby' : 'article'];
slot.append(label, unit);

function loadTag() {
  if (document.querySelector('script[src*="/adsbygoogle.js"]')) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
  document.head.append(script);
}

// Ya se ha contestado al mensaje de consentimiento, o aquí no hace falta: los juegos pueden pedir anuncio sin que salga nada encima.
const consentKey = 'hab:ads-asked';
const answered = () => { try { localStorage.setItem(consentKey, '1'); } catch { /* Los juegos se quedan sin anuncio. */ } };
const wasAsked = () => { try { return localStorage.getItem(consentKey) === '1'; } catch { return false; } };

// El hueco no ocupa nada hasta que Google confirma que hay anuncio.
function request(show) {
  const result = new MutationObserver(() => {
    if (!unit.dataset.adStatus) return;
    result.disconnect();
    answered();
    if (unit.dataset.adStatus === 'filled') show();
    else slot.remove();
  });
  result.observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
  loadTag();
  (window.adsbygoogle = window.adsbygoogle || []).push({});
}

const reveal = () => slot.classList.add('shown');

// Abrir el hueco mueve lo de debajo: si ya se están viendo, se espera
// a que salgan de la pantalla para no cambiar un botón justo al ir a tocarlo.
function revealUnseen(card) {
  const steady = () => card.getBoundingClientRect().bottom >= innerHeight || !navigator.userActivation?.hasBeenActive && !scrollY;
  if (steady()) return reveal();
  const view = new IntersectionObserver(() => {
    if (!steady()) return;
    view.disconnect();
    reveal();
  });
  view.observe(card);
}

function startLobby() {
  const games = document.querySelector('.games');
  // Tras unas dos filas y siempre al final de una: la carta del día ocupa más y no vale con contar columnas.
  const cards = [...games.children], single = getComputedStyle(games).gridTemplateColumns.split(' ').length === 1;
  const card = single ? cards[2] : cards.find((item, i) => i >= 4 && cards[i + 1]?.offsetTop > item.offsetTop) ?? cards.at(-1);
  card.after(slot);
  return card;
}

function startArticle() {
  const place = document.querySelector('[data-ad-place]');
  place?.append(slot);
  return place;
}

function whenNear(card) {
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    request(() => revealUnseen(card));
  }, { rootMargin: '600px 0px' });
  near.observe(card);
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
    if (ok && (!data.gdprApplies || ['tcloaded', 'useractioncomplete'].includes(data.eventStatus))) answered();
    if (ok && data.gdprApplies) document.querySelector('.lobby-legal, .foot nav')?.append(button);
  }) });
}

// Los consejos vienen del servidor en el idioma de la dirección; si la persona usa otro, se toman de su guía.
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

function startGame(tips) {
  const connection = document.querySelector('[data-hab-connection]');
  let timer, requested = false;
  const changes = new MutationObserver(update);
  function update() {
    clearTimeout(timer);
    if (document.body.dataset.room === 'playing') {
      slot.remove();
      changes.disconnect();
      return;
    }
    // Quien vuelve a una partida a medias o acaba de aceptar una invitación todavía está llegando.
    if (requested || connection?.dataset.status !== 'online' || document.querySelector('.hab-entering')) return;
    timer = setTimeout(() => {
      requested = true;
      tips.parentElement.append(slot);
      const near = new IntersectionObserver(([entry]) => {
        if (!entry.isIntersecting) return;
        near.disconnect();
        if (slot.isConnected) request(reveal);
      }, { rootMargin: '300px 0px' });
      near.observe(tips);
    }, 1500);
  }
  changes.observe(document.body, { attributes: true, attributeFilter: ['data-room'], childList: true });
  if (connection) changes.observe(connection, { attributes: true, attributeFilter: ['data-status'] });
  update();
}

const tips = document.querySelector('[data-tips]');
if (tips) {
  void translateTips(tips);
  if (wasAsked()) startGame(tips);
} else {
  const place = inLobby ? startLobby() : startArticle();
  if (place) whenNear(place);
  offerPreferences();
}
