// Un solo anuncio por visita: entre los juegos del lobby o al pie de la portada
// de un juego. Al entrar en una sala desaparece y no vuelve a pedirse.
const client = 'ca-pub-5410328670734652';
const units = { lobby: '7549199714', game: '7017203907' };
const settleMs = 1200;
const tr = text => window.habLocale?.t(text) ?? text;

const inLobby = document.body.dataset.screen === 'lobby';
const slot = document.createElement('aside');
slot.className = 'hab-ad';
slot.setAttribute('aria-label', tr('Anuncios'));
const label = document.createElement('small');
label.textContent = tr('Anuncios');
const unit = document.createElement('ins');
unit.className = 'adsbygoogle';
unit.dataset.adClient = client;
unit.dataset.adSlot = units[inLobby ? 'lobby' : 'game'];
slot.append(label, unit);

function loadTag() {
  if (document.querySelector('script[src*="/adsbygoogle.js"]')) return;
  const script = document.createElement('script');
  script.async = true;
  script.crossOrigin = 'anonymous';
  script.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + client;
  document.head.append(script);
}

// El hueco no ocupa nada hasta que Google confirma que hay anuncio.
function request(show) {
  const result = new MutationObserver(() => {
    if (!unit.dataset.adStatus) return;
    result.disconnect();
    if (unit.dataset.adStatus === 'filled') show();
    else slot.remove();
  });
  result.observe(unit, { attributes: true, attributeFilter: ['data-ad-status'] });
  loadTag();
  (window.adsbygoogle = window.adsbygoogle || []).push({});
}

const reveal = () => slot.classList.add('shown');

// Abrir el hueco mueve las tarjetas de debajo: si ya se están viendo, se espera
// a que salgan de la pantalla para no cambiar un botón justo al ir a tocarlo.
function revealInLobby(card) {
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
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect();
    request(() => revealInLobby(card));
  }, { rootMargin: '600px 0px' });
  near.observe(card);
  offerPreferences();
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
    if (ok && data.gdprApplies) document.querySelector('.lobby-legal').append(button);
  }) });
}

function startGame() {
  const home = document.getElementById('home'), connection = document.querySelector('[data-hab-connection]');
  let timer, requested = false;
  const changes = new MutationObserver(update);
  // Con conexión, una partida pendiente o una invitación ya se habrían abierto.
  function update() {
    clearTimeout(timer);
    if (requested) {
      if (!home.hidden) return;
      slot.remove();
      changes.disconnect();
    } else if (!home.hidden && connection.dataset.status === 'online') {
      timer = setTimeout(() => {
        requested = true;
        document.querySelector('main').append(slot);
        request(reveal);
      }, settleMs);
    }
  }
  changes.observe(home, { attributes: true, attributeFilter: ['hidden'] });
  changes.observe(connection, { attributes: true, attributeFilter: ['data-status'] });
  update();
}

if (inLobby) startLobby();
else startGame();
