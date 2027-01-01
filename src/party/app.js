import { icon } from '../icons.js';
import { createEscape } from '../bite-escape/board.js';
import { createHangman } from '../ahorcado/board.js';
import { createAlterEgo } from '../alter-ego/board.js';
import { createDuermevela } from '../duermevela/board.js';
import { createOrbit } from '../orbit/board.js';
import { tr } from '../mobile-utils.js';
import { enableArtworkHover } from './art-motion.js';
import { codiciaPayout } from './codicia-score.js';
import { newsScene } from './news-board.js';
import { clueRounds, clueRoundsFor } from './clue-rounds.js';
import { cheer } from './cheer.js';

enableArtworkHover();

const game = document.body.dataset.screen;
const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
const artPath = '../party/cards.svg#';
// El tema llega ya en el idioma de quien juega.
const topicArt = { [tr('Tierra')]: 'globe', [tr('Objetos')]: 'key', [tr('Ciudad')]: 'city', [tr('Cultura')]: 'temple', [tr('Comida')]: 'apple',
  [tr('Ocio')]: 'dice', [tr('Fantasía')]: 'wand', [tr('Deporte')]: 'ball', [tr('Tecnología')]: 'phone', [tr('Música')]: 'guitar' };
let state, pending = false, session = mobile.savedRoom(), toastTimer;
let sceneKey, hintsKey, responseKey, roundKey, draft = '';

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function art(id) {
  const ns = 'http://www.w3.org/2000/svg';
  const picture = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  picture.setAttribute('viewBox', '0 0 120 120');
  picture.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', artPath + id);
  picture.append(use);
  return picture;
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

function send(event, data = {}, done) {
  if (pending) return;
  if (!socket.connected) return toast(tr('Reconectando…'));
  pending = true;
  socket.timeout(5500).emit(event, { ...data, rev: state?.rev, round: state?.round, match: state?.match, phase: state?.phase }, (error, result) => {
    pending = false;
    if (error || !result?.ok) return toast(result?.error || tr('Sin respuesta del servidor.'));
    done?.(result);
  });
}

function action(label, event, data, primary = false, disabled = false) {
  const button = node('button', label, primary ? 'primary' : undefined);
  button.type = 'button';
  button.disabled = disabled;
  button.onclick = () => send(event, typeof data === 'function' ? data() : data);
  return button;
}

function command(event, label, placeholder, limit) {
  const form = node('form', undefined, 'game-command');
  const field = node('input');
  field.type = 'text';
  field.maxLength = limit;
  field.required = true;
  field.autocomplete = 'off';
  field.value = draft;
  field.placeholder = placeholder;
  field.setAttribute('aria-label', placeholder);
  field.dataset.draft = '';
  field.oninput = () => { draft = field.value; };
  const button = node('button', label, 'primary');
  button.type = 'submit';
  form.append(field, button);
  form.onsubmit = eventObject => {
    eventObject.preventDefault();
    send(event, { text: field.value, attempt: state?.attempts }, () => {
      draft = '';
      field.value = '';
    });
  };
  return form;
}

function showScene(key, build) {
  if (key === sceneKey) return;
  sceneKey = key;
  $('scene').replaceChildren(build());
}

function useInvitation(code) {
  $('create').hidden = !!code;
  $('join').elements.code.value = code || '';
  $('join').elements.code.readOnly = !!code;
}

function enter(result) {
  session = { code: result.code, token: result.token };
  mobile.saveRoom(session);
}

function reset() {
  pending = false;
  escapeBoard?.stop();
  state = session = sceneKey = roundKey = null;
  draft = '';
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  useInvitation(null);
  $('home').hidden = false;
  $('room').hidden = true;
}

useInvitation(new URL(location.href).searchParams.get('room')?.toUpperCase());
for (const event of ['create', 'join']) $(event).onsubmit = e => {
  e.preventDefault();
  mobile.enterRoom(socket, event, Object.fromEntries(new FormData(e.target)), enter, toast);
};
$('share').onclick = () => mobile.shareRoom(state?.code);
$('leave').onclick = async () => {
  if (await mobile.confirmExit(false)) send('leave', {}, reset);
};

mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('closed', reason => { reset(); toast(reason); });
socket.on('disconnect', reason => {
  pending = false;
  if (state && reason !== 'io client disconnect') mobile.whenDown(socket, () => toast(tr('Conexión perdida. Reconectando…')));
});

function renderRoster(s) {
  $('players').replaceChildren(...s.players.map(player => {
    const item = node('li', undefined, player.id === (s.giver ?? s.turn) && s.phase !== 'finished' ? 'active' : '');
    const info = node('div');
    info.append(node('strong', player.id === s.me ? tr('Tú') : player.name));
    let detail = s.phase !== 'lobby' && game === 'clue' ? player.id === s.giver ? tr('Da la pista') : '' : player.id === s.host ? tr('Anfitrión') : tr('En sala');
    if (game === 'codicia' && typeof player.score === 'number') {
      detail = String(player.score);
      item.classList.toggle('is-sealed', s.phase === 'claim' && s.committed.includes(player.id));
    } else if (game === 'fake-news' && typeof player.score === 'number') {
      detail = player.score + (player.score === 1 ? tr(' punto') : tr(' puntos'));
      if (s.committed.includes(player.id)) detail += s.phase === 'write' ? tr(' · Respondió') : tr(' · Votó');
    } else if (s.committed?.includes(player.id)) detail = tr('Posición fijada');
    info.append(node('small', player.online ? detail : tr('Sin conexión')));
    item.append(mobile.avatar(player.profile || player), info);
    return item;
  }));
}

function person(s, id) { return s.players.find(player => player.id === id)?.name || tr('El equipo'); }

// Rondas de Clave Cero: se eligen en la sala y nunca son menos que jugadores, para que todo el mundo dé pistas.
function clueSetup(s) {
  const host = s.host === s.me;
  showScene('clue-lobby:' + host, () => {
    const panel = node('section', undefined, 'game-panel game-setup');
    const head = node('div', undefined, 'game-setup-head');
    head.append(node('h3', tr('Rondas')), node('span', '', 'game-setup-total'));
    const options = node('div', undefined, 'game-segments');
    options.setAttribute('role', 'group');
    options.setAttribute('aria-label', tr('Rondas'));
    options.append(...clueRounds.map(rounds => action(String(rounds), 'configure', { rounds }, false, !host)));
    panel.append(head, options, node('p', '', 'game-setup-note'));
    return panel;
  });
  const { rounds } = s.settings, played = clueRoundsFor(rounds, s.players.length);
  const panel = $('scene').firstElementChild;
  for (const item of panel.querySelectorAll('.game-segments button')) item.setAttribute('aria-pressed', String(Number(item.textContent) === rounds));
  panel.querySelector('.game-setup-total').textContent = played + tr(' rondas');
  panel.querySelector('.game-setup-note').textContent = played > rounds
    ? tr('Sois ') + s.players.length + tr(': habrá una ronda por persona para que todo el mundo dé pistas.')
    : host ? tr('Como mínimo se juega una ronda por persona.') : tr('Quien ha creado la sala elige cuántas se juegan.');
}

let clueSeen;
function reactClue(s, result) {
  const last = clueSeen;
  clueSeen = { key: [s.match, s.round].join(':'), result, attempts: s.attempts };
  if (last?.key !== clueSeen.key || last.result) return;
  const shake = target => {
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) target?.animate(
      [0, -8, 7, -5, 3, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 420, easing: 'ease-out' });
  };
  if (result && s.roundPoints) {
    $('scene').querySelector('.clue-card')?.classList.add('clue-card--found');
    cheer({ picture: 'key', title: s.resolution, name: s.card[0], color: '#ffb999', second: '#ffe08a',
      detail: '+' + s.roundPoints + (s.roundPoints === 1 ? tr(' punto') : tr(' puntos')) });
  } else if (result) shake($('scene').querySelector('.clue-card'));
  else if (s.attempts > last.attempts) {
    mobile.feedback('ah-miss');
    shake($('controls'));
  }
}

function clueBoard(s) {
  const mine = s.giver === s.me;
  const result = s.phase === 'result' || s.phase === 'finished';
  $('game-status').textContent = tr('Ronda ') + s.round + '/' + (s.rounds ?? 5) + ' · ' + s.points + '/' + s.goal + tr(' puntos');
  showScene('clue:' + JSON.stringify([s.match, s.round, s.phase, s.card, s.clues]), () => {
    const board = node('div', undefined, 'clue-board'), card = node('article', undefined, 'clue-card'), side = node('aside', undefined, 'clue-side');
    const word = s.card?.[0];
    card.dataset.topic = topicArt[s.topic] ?? '';
    const title = node('h2', word || '?');
    if (!word) { title.className = 'is-hidden'; title.setAttribute('aria-label', tr('Clave oculta')); }
    // La palabra más larga decide el tamaño: «Máquina del tiempo» cabe en dos líneas y «Ola» no se queda pequeña.
    title.style.setProperty('--long', Math.max(4, ...(word || '????').split(' ').map(part => part.length)));
    card.append(node('span', s.topic), icon(topicArt[s.topic] ?? 'bulb'), title);
    const list = node('ul'), words = s.card ? s.card[2] : s.clues;
    list.append(...words.map(item => node('li', item)));
    side.classList.toggle('clue-side--banned', !!s.card);
    side.append(node('h3', s.card ? tr('Palabras prohibidas') : tr('Pistas')), words.length ? list : node('p', tr('Escucha a la mesa. Las pistas escritas aparecerán aquí.')));
    board.append(card, side);
    const note = node('div', undefined, 'clue-note');
    note.append(node('h2', result ? s.resolution : mine ? tr('Te toca dar las pistas') : person(s, s.giver) + tr(' da las pistas')));
    if (result) note.append(node('strong', '+' + s.roundPoints + (s.roundPoints === 1 ? tr(' punto') : tr(' puntos'))));
    else note.append(node('p', mine ? tr('Puedes darlas en voz alta o escribirlas aquí.') : tr('Si oyes la pista en la mesa, ya puedes responder.')));
    const scene = document.createDocumentFragment();
    scene.append(board, note);
    return scene;
  });
  reactClue(s, result);
  if (result) return s.phase === 'result' ? nextButtons(s) : [];
  if (mine) return [
    ...(s.clues.length < 3 ? [command('clue', tr('Enviar pista'), tr('Tu pista'), 80)] : []),
    action(tr('Pasar de carta'), 'pass')
  ];
  if (s.attempts >= 5) return [node('span', tr('Has usado tus cinco intentos.'))];
  return [command('guess', tr('Adivinar · ') + (5 - s.attempts), tr('Tu respuesta'), 60)];
}

function coins(amount) { return amount + (amount === 1 ? tr(' moneda') : tr(' monedas')); }

function codiciaSelector(loot, quota) {
  const form = node('form', undefined, 'codicia-choice');
  // Cada moneda del botín, para tocarla o arrastrar. El control de verdad es el deslizador, que sigue ahí para el teclado.
  const pile = node('div', undefined, 'codicia-coins'), cols = [8, 9, 7, 10].reduce((best, n) => (loot % n || n) / n > (loot % best || best) / best ? n : best);
  pile.setAttribute('aria-hidden', 'true');
  pile.style.setProperty('--cols', cols);
  const coinsOf = Array.from({ length: loot }, (_, i) => node('i', undefined, i >= quota * 2 ? 'is-danger' : i >= quota ? 'is-risk' : undefined));
  pile.append(...coinsOf);
  let held = null;
  const pick = event => {
    const box = pile.getBoundingClientRect(), first = coinsOf[0].getBoundingClientRect(), pitchY = coinsOf[cols]?.getBoundingClientRect().top - first.top || first.height;
    const row = Math.max(0, Math.min(Math.ceil(loot / cols) - 1, Math.floor((event.clientY - box.top) / pitchY)));
    const column = Math.max(0, Math.min(cols, Math.ceil((event.clientX - box.left) / (box.width / cols))));
    return Math.min(loot, row * cols + column);
  };
  pile.onpointerdown = event => {
    const value = pick(event);
    held = event.pointerId;
    try { pile.setPointerCapture(held); } catch { /* Sin captura solo se toca. */ }
    // Tocar la última encendida la quita.
    slider.value = String(value === slider.valueAsNumber ? value - 1 : value);
    update();
  };
  pile.onpointermove = event => { if (event.pointerId === held) { slider.value = String(pick(event)); update(); } };
  pile.onpointerup = pile.onpointercancel = () => { held = null; };
  const slider = node('input');
  slider.type = 'range';
  slider.min = '0';
  slider.max = String(loot);
  slider.value = '0';
  slider.setAttribute('aria-label', tr('Monedas que quieres pedir'));
  const amount = node('output', coins(0), 'codicia-amount');
  const decrement = node('button', '−');
  decrement.type = 'button';
  decrement.setAttribute('aria-label', tr('Quitar una moneda'));
  const increment = node('button', '+');
  increment.type = 'button';
  increment.setAttribute('aria-label', tr('Añadir una moneda'));
  const risk = node('p', undefined, 'codicia-risk');
  risk.id = 'codicia-risk';
  slider.setAttribute('aria-describedby', risk.id);
  const update = () => {
    const value = slider.valueAsNumber;
    const payout = codiciaPayout(value, quota, false);
    const bust = codiciaPayout(value, quota, true);
    amount.value = coins(value);
    coinsOf.forEach((coin, i) => coin.classList.toggle('is-on', i < value));
    risk.dataset.risk = value <= quota ? 'safe' : value <= quota * 2 ? 'risk' : 'danger';
    risk.textContent = value <= quota ? tr('Dentro de la cuota segura · Sin penalización')
      : tr('Si hay botín, ') + signed(payout.net) + tr(' netas · Si la mesa se pasa, ') + signed(bust.net) + tr(' monedas');
    decrement.disabled = value === 0;
    increment.disabled = value === loot;
  };
  decrement.onclick = () => { slider.stepDown(); update(); };
  increment.onclick = () => { slider.stepUp(); update(); };
  slider.oninput = update;
  update();
  const steps = node('div', undefined, 'codicia-steps');
  steps.append(decrement, amount, increment);
  const confirm = node('button', tr('Sellar mi elección'), 'primary');
  confirm.type = 'submit';
  confirm.dataset.card = '';
  form.append(pile, steps, slider, risk, confirm);
  form.onsubmit = event => {
    event.preventDefault();
    send('lock', { value: slider.valueAsNumber });
  };
  return form;
}

function signed(value) { return value > 0 ? '+' + value : String(value).replace('-', '−'); }

function codiciaRecap(s) {
  const { bust, total, claims } = s.recap;
  const box = node('section', undefined, 'codicia-result');
  box.classList.toggle('codicia-bust', bust);
  const heading = bust ? tr('Demasiada codicia') : total === 0 ? tr('Botín intacto') : tr('Botín repartido');
  box.append(node('h2', heading), node('p', coins(total) + tr(' pedidas de ') + s.loot + tr(' disponibles.')
    + (bust ? s.recap.quota === undefined ? tr(' Nadie cobra.') : tr(' Se protege la cuota segura.')
      : s.recap.quota === undefined ? '' : tr(' Se descuentan las penalizaciones.'))));
  const list = node('ul', undefined, 'codicia-tally');
  for (const claim of claims) {
    const row = node('li');
    const player = s.players.find(item => item.id === claim.id);
    row.append(mobile.avatar(player?.profile || player || claim), node('strong', claim.name + (claim.id === s.me ? tr(' (tú)') : '')),
      node('span', tr('Pidió ') + claim.amount + (claim.penalty ? ' · −' + claim.penalty : '')),
      node('b', signed(claim.net ?? claim.paid), (claim.net ?? claim.paid) < 0 ? 'codicia-loss' : undefined));
    list.append(row);
  }
  box.append(list);
  return box;
}

function codiciaStandings(s) {
  const panel = node('section', undefined, 'codicia-standings');
  panel.append(node('h2', tr('Marcador final')));
  let headline = tr('El cofre ganó esta vez. Nadie terminó en positivo.');
  if (s.winners.length === 1) headline = person(s, s.winners[0]) + tr(' se lleva la victoria.');
  else if (s.winners.length > 1) headline = tr('Empate en cabeza. La victoria se comparte.');
  panel.append(node('p', headline));
  const list = node('ol', undefined, 'codicia-tally');
  for (const player of [...s.players].sort((a, b) => b.score - a.score)) {
    const row = node('li');
    if (s.winners.includes(player.id)) row.className = 'codicia-winner';
    row.append(mobile.avatar(player.profile || player), node('strong', player.name), node('b', String(player.score)));
    list.append(row);
  }
  panel.append(list);
  return panel;
}

function codiciaBoard(s) {
  const status = tr('Ronda ') + s.round + tr(' de ') + s.rounds + (s.phase === 'claim'
    ? ' · ' + s.committed.length + '/' + s.players.length + tr(' elecciones selladas') : '');
  if ($('game-status').textContent !== status) $('game-status').textContent = status;
  showScene('codicia:' + JSON.stringify([s.match, s.round, s.phase, s.selection, s.players.length]), () => {
    const board = node('div', undefined, 'codicia-board');
    const pot = node('section', undefined, 'codicia-pot');
    pot.classList.toggle('codicia-pot--bust', !!s.recap?.bust);
    const total = node('p');
    total.append(node('strong', String(s.loot)), node('span', tr('monedas de botín')));
    pot.append(art('treasure'), total);
    // Al acabar, lo primero es quién ha ganado.
    if (s.phase === 'finished') board.append(codiciaStandings(s));
    else board.append(pot);
    if (s.recap) board.append(codiciaRecap(s));
    else {
      const panel = node('section', undefined, 'codicia-result');
      if (s.selection === undefined) {
        panel.append(node('h2', tr('¿Cuánto te llevas?')), node('p', tr('Hasta {n} no hay riesgo. Solo tú ves tu elección.').replace('{n}', s.quota)),
          codiciaSelector(s.loot, s.quota));
      } else {
        panel.append(node('h2', tr('Elección sellada')), node('div', String(s.selection), 'codicia-sealed'), node('p', tr('Has pedido ') + coins(s.selection) + tr('. Esperando al resto de la mesa.')));
      }
      board.append(panel);
    }
    return board;
  });
  return s.phase === 'result' ? nextButtons(s) : [];
}

function newsBoard(s) {
  const writing = s.phase === 'write';
  const voting = s.phase === 'vote';
  const label = tr('Ronda ') + s.round + tr(' de ') + s.rounds;
  const status = writing || voting ? label + ' · ' + s.committed.length + '/' + s.players.length
    + (writing ? tr(' respuestas') : tr(' votos')) : label;
  if ($('game-status').textContent !== status) $('game-status').textContent = status;
  const key = JSON.stringify([s.match, s.round, s.phase, s.committed.includes(s.me), s.players.length]);
  showScene('news:' + key, () => newsScene(s, value => send('lock', { value })));
  if (s.canClosePhase) return [action(writing ? tr('Abrir votación') : tr('Revelar la noticia'), 'closePhase', undefined, true)];
  return s.phase === 'result' ? nextButtons(s) : [];
}

function renderHints(s) {
  // En Clave Cero, quien adivina las lee ya en su carta.
  const hints = s.matchClosed || game === 'clue' && !s.card ? [] : s.clues ?? [];
  const key = JSON.stringify(hints);
  if (key === hintsKey) return;
  hintsKey = key;
  const panel = $('round-hints');
  panel.hidden = !hints.length;
  if (!hints.length) return;
  const list = node('ul');
  list.append(...hints.map(hint => node('li', hint)));
  panel.replaceChildren(node('strong', hints.length === 1 ? tr('Pista escrita') : tr('Pistas escritas')), list);
}

function nextButtons(s) {
  return s.host === s.me || s.giver === s.me ? [action(tr('Siguiente ronda'), 'next', undefined, true)] : [];
}

function render(s) {
  const nextRound = [s.code, s.match, s.round, s.phase].join(':');
  if (nextRound !== roundKey) {
    roundKey = nextRound;
    draft = '';
  }
  state = s;
  $('home').hidden = true;
  $('room').hidden = false;
  document.querySelector('[data-room-code]').textContent = s.code;
  if (escapeBoard) {
    $('room').classList.toggle('escape-live', s.phase !== 'lobby');
    $('players').hidden = s.phase !== 'lobby';
  }
  if (board) $('players').hidden = s.phase !== 'lobby';
  if ((!escapeBoard && !board) || s.phase === 'lobby') renderRoster(s);
  const oldInput = document.activeElement?.hasAttribute('data-draft');
  const selection = oldInput ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  let controls = [];
  $('room-intro').hidden = s.phase !== 'lobby';
  if (s.phase === 'lobby') {
    const solo = game === 'ahorcado' || !!escapeBoard;
    const min = solo ? 1 : ['clue', 'codicia', 'fake-news', 'duermevela'].includes(game) ? 3 : 2;
    $('game-status').textContent = s.players.length < min ? tr('Hacen falta ') + min + tr(' jugadores.') : tr('La mesa está preparada.');
    if (board) board.lobby(s);
    else if (escapeBoard) escapeBoard.lobby(s);
    else if (game === 'clue') clueSetup(s);
    else showScene('lobby', () => document.createDocumentFragment());
    const label = solo && s.players.length === 1 ? tr('Jugar en solitario') : tr('Empezar partida');
    if (s.host === s.me) controls.push(action(label, 'start', undefined, true,
      s.players.length < min || s.players.some(player => !player.online)));
  } else if (s.matchClosed) {
    escapeBoard?.stop();
    $('game-status').textContent = tr('Partida cerrada');
    showScene('closed', () => node('p', tr('Podéis volver a la sala para empezar otra partida.'), 'game-panel'));
  } else if (escapeBoard) {
    $('game-status').textContent = '';
    escapeBoard.render(s);
  } else if (board) {
    controls = board.render(s);
  } else {
    controls = { clue: clueBoard, codicia: codiciaBoard, 'fake-news': newsBoard }[game](s);
    if (s.phase === 'finished' && !['codicia', 'fake-news'].includes(game)) {
      $('game-status').textContent = (s.won ? tr('¡Objetivo cumplido!') : tr('Objetivo pendiente')) + ' · ' + s.points + '/' + s.goal + tr(' puntos');
    }
  }
  if (s.phase === 'finished' && s.host === s.me) {
    const back = action(tr('Volver a la sala'), 'reset', undefined, true);
    back.classList.add('hab-own-again');
    controls.push(back);
  }
  renderHints(s);
  const nextResponse = game === 'clue' && s.phase === 'clue' && !s.matchClosed && s.me !== s.giver
    ? JSON.stringify([s.match, s.round, s.me, s.attempts]) : null;
  if (nextResponse && nextResponse === responseKey) return;
  responseKey = nextResponse;
  $('controls').replaceChildren(...controls);
  if (selection) {
    const field = $('controls').querySelector('[data-draft]');
    field?.focus({ preventScroll: true });
    field?.setSelectionRange(...selection);
  }
}

socket.on('state', render);
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);

const escapeBoard = game === 'bite-escape' ? createEscape({ socket, send, showScene, person, toast }) : null;
const board = { 'alter-ego': createAlterEgo, duermevela: createDuermevela, orbit: createOrbit, ahorcado: createHangman }[game]
  ?.({ socket, send, enter, showScene, person, action, toast });
