import { createEscape } from '../bite-escape/board.js';
import { createHangman } from '../ahorcado/board.js';
import { tr } from '../mobile-utils.js';
import { cloneShowcase, enableArtworkHover } from './art-motion.js';
import { codiciaPayout } from './codicia-score.js';
import { newsScene } from './news-board.js';
import { createDial } from './dial.js';

enableArtworkHover();

const game = document.body.dataset.screen;
const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
const artPath = '../party/cards.svg#';
const topicArt = { Tierra: 'earth', Ciudad: 'city', Objetos: 'supply', Cultura: 'signal' };
const names = { cell: tr('Celda'), core: tr('Núcleo'), surge: tr('Sobrecarga'), repair: tr('Reparación'), supply: tr('Suministros') };
let state, pending = false, session = mobile.savedRoom(), toastTimer;
let sceneKey, hintsKey, responseKey, orbitValue = 50, roundKey, draft = '';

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
  const form = node('form', undefined, event === 'clue' ? 'game-command game-command--clue' : 'game-command');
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
    info.append(node('strong', player.name + (player.id === s.me ? tr(' (tú)') : '')));
    let detail = player.id === s.host ? tr('Anfitrión') : tr('En sala');
    if (typeof player.hull === 'number') detail = '↯ ' + player.score + ' · ' + player.hull + tr(' fusibles');
    if (game === 'codicia' && typeof player.score === 'number') {
      detail = coins(player.score) + (s.phase === 'claim' && s.committed.includes(player.id) ? tr(' · Sellado') : '');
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

const moduleEffects = { cell: tr('+1 energía'), core: tr('+2 energía'), surge: tr('−1 fusible'), supply: tr('+1 herramienta'), repair: tr('+1 fusible') };
const maneuvers = {
  reroute: [tr('Desvío'), tr('Manda la siguiente carta al fondo.'), 'orbit'],
  shuffle: [tr('Remolino'), tr('Baraja los módulos restantes.'), 'signal'],
  reserve: [tr('Reserva'), tr('Guarda la carga y sigue jugando.'), 'shield']
};

function sparkCard(type) {
  const card = node('div', undefined, 'spark-card ' + (type || 'empty'));
  if (type) card.append(art(type), node('span', names[type]), node('small', moduleEffects[type]));
  else card.setAttribute('aria-hidden', 'true');
  return card;
}

function sparkBoard(s) {
  const mine = s.turn === s.me;
  const revealed = s.revealed.length ? s.revealed : s.last?.card ? [s.last.card] : [];
  $('game-status').textContent = (mine ? tr('Tu turno') : tr('Turno de ') + person(s, s.turn))
    + ' · ' + s.charge + tr(' de energía sin guardar');
  showScene('spark:' + s.rev, () => {
    const board = node('div', undefined, 'game-panel spark-board');
    board.append(node('h2', tr('Módulos de la expedición')),
      node('small', s.deckSize + tr(' en el mazo · Meta de ') + s.target + tr(' de energía')));
    const cards = node('div', undefined, 'spark-cards');
    for (let i = 0; i < 3; i++) cards.append(sparkCard(revealed[i]));
    board.append(cards);
    if (s.last) board.append(node('div', s.last.text));
    if (s.peek) board.append(node('div', tr('Radar privado · ') + (s.scan ?? [s.peek]).map(id => names[id]).join(' → '), 'private-hint'));
    if (mine && s.captured) {
      const recycle = node('div', undefined, 'game-controls');
      const slots = [tr('Primera'), tr('Segunda'), tr('Tercera')];
      for (let depth = 0; depth <= Math.min(2, s.deckSize); depth++) {
        recycle.append(action(slots[depth], 'bank', { depth }));
      }
      board.append(node('p', tr('Guarda la carga y recupera una herramienta devolviendo la sobrecarga. Solo tú sabrás en qué posición.'), 'private-hint'), recycle);
    }
    if (s.hand?.length) {
      const row = node('div', undefined, 'spark-maneuvers');
      for (const kind of s.hand) {
        const [title, effect, artwork] = maneuvers[kind];
        const move = action(undefined, 'maneuver', { kind }, false,
          !mine || s.maneuverUsed || s.revealed.length >= 3 || (kind === 'reserve' && !s.charge));
        move.append(art(artwork), node('strong', title), node('small', effect));
        row.append(move);
      }
      board.append(node('small', tr('Tus maniobras · Una por turno')), row);
    }
    if (s.shield) board.append(node('div', tr('Escudo activo'), 'private-hint'));
    return board;
  });
  const player = s.players.find(item => item.id === s.me);
  if (!mine) return [];
  return [
    action(tr('Explorar módulo'), 'explore', undefined, true, s.revealed.length >= 3),
    action(tr('Guardar energía'), 'bank', undefined, false, !s.revealed.length),
    action(tr('Escudo · ') + player.tools, 'tool', { kind: 'shield' }, false, !player.tools || s.toolUsed || s.revealed.length >= 3),
    action(tr('Escanear hasta 3'), 'tool', { kind: 'scan' }, false, !player.tools || s.toolUsed || s.revealed.length >= 3)
  ];
}

function clueBoard(s) {
  const mine = s.giver === s.me;
  const result = s.phase === 'result' || s.phase === 'finished';
  $('game-status').textContent = tr('Ronda ') + s.round + '/5 · ' + s.points + '/' + s.goal + tr(' puntos');
  showScene('clue:' + JSON.stringify([s.match, s.round, s.phase, s.card]), () => {
    const board = node('div', undefined, 'clue-board');
    const card = node('article', undefined, 'clue-card');
    card.dataset.topic = s.topic;
    card.append(art(topicArt[s.topic] || 'signal'), node('span', s.topic), node('h2', s.card?.[0] || tr('Clave oculta')));
    if (s.card) {
      const blocked = node('ul');
      blocked.setAttribute('aria-label', tr('Palabras prohibidas'));
      blocked.append(...s.card[2].map(word => node('li', word)));
      card.append(node('p', tr('Palabras prohibidas'), 'clue-caption'), blocked);
    }
    const notes = node('div', undefined, 'game-panel clue-notes');
    notes.append(node('h2', result ? s.resolution : mine ? tr('Te toca dar las pistas') : person(s, s.giver) + tr(' da las pistas')));
    if (result) notes.append(node('p', '+' + s.roundPoints + tr(' puntos')));
    else notes.append(node('p', mine
      ? tr('Puedes darlas en voz alta o escribirlas aquí.')
      : tr('Si oyes la pista en la mesa, ya puedes responder.')));
    board.append(card, notes);
    return board;
  });
  if (result) return s.phase === 'result' ? nextButtons(s) : [];
  if (mine) return [
    ...(s.clues.length < 3 ? [command('clue', tr('Enviar pista'), tr('Tu pista'), 80)] : []),
    action(tr('Pasar de carta'), 'pass')
  ];
  if (s.attempts >= 5) return [node('span', tr('Has usado tus cinco intentos.'))];
  return [command('guess', tr('Adivinar · ') + (5 - s.attempts), tr('Tu respuesta'), 60)];
}

function orbitBoard(s) {
  const own = s.giver === s.me;
  const result = s.phase === 'result' || s.phase === 'finished';
  const guessing = s.phase === 'clue' || s.phase === 'guess';
  const interactive = guessing && !own && s.selection === undefined;
  $('game-status').textContent = tr('Ronda ') + s.round + '/5 · ' + s.points + '/' + s.goal + tr(' puntos')
    + (guessing ? ' · ' + s.committed.length + '/' + (s.players.length - 1) + tr(' posiciones fijadas') : '');
  showScene('orbit:' + JSON.stringify([s.match, s.round, result, s.selection, s.target]), () => {
    const board = node('div', undefined, 'game-panel');
    board.append(createDial({
      axes: s.axes, value: s.selection ?? (interactive ? orbitValue : undefined),
      target: s.target, median: s.median, interactive, change: value => { orbitValue = value; }
    }));
    if (result) board.append(node('p', '+' + s.roundPoints + tr(' puntos'), 'dial-reading'));
    return board;
  });
  if (result) return s.phase === 'result' ? nextButtons(s) : [];
  if (s.phase === 'clue' && own) return [command('clue', tr('Enviar pista'), tr('Tu pista sin cifras'), 80)];
  if (interactive) return [action(tr('Fijar mi posición'), 'lock', () => ({ value: orbitValue }), true)];
  return [];
}

function coins(amount) { return amount + (amount === 1 ? tr(' moneda') : tr(' monedas')); }

function codiciaSelector(loot, quota) {
  const form = node('form', undefined, 'codicia-choice');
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
  form.append(steps, slider, risk, confirm);
  form.onsubmit = event => {
    event.preventDefault();
    send('lock', { value: slider.valueAsNumber });
  };
  return form;
}

function signed(value) { return value > 0 ? '+' + value : String(value).replace('-', '−'); }

function codiciaRecap(s) {
  const { bust, total, claims } = s.recap;
  const box = node('section', undefined, 'game-panel codicia-result');
  box.classList.toggle('codicia-bust', bust);
  const heading = bust ? tr('Demasiada codicia') : total === 0 ? tr('Botín intacto') : tr('Botín repartido');
  box.append(node('h2', heading), node('p', coins(total) + tr(' pedidas de ') + s.loot + tr(' disponibles.')
    + (bust ? s.recap.quota === undefined ? tr(' Nadie cobra.') : tr(' Se protege la cuota segura.')
      : s.recap.quota === undefined ? '' : tr(' Se descuentan las penalizaciones.'))));
  const list = node('ul', undefined, 'codicia-tally');
  for (const claim of claims) {
    const row = node('li');
    row.append(node('strong', claim.name + (claim.id === s.me ? tr(' (tú)') : '')),
      node('span', tr('Pidió ') + claim.amount + (claim.penalty ? tr(' · Penalización −') + claim.penalty : '')),
      node('b', signed(claim.net ?? claim.paid), (claim.net ?? claim.paid) < 0 ? 'codicia-loss' : undefined));
    list.append(row);
  }
  box.append(list);
  return box;
}

function codiciaStandings(s) {
  const panel = node('section', undefined, 'game-panel codicia-standings');
  panel.append(node('h2', tr('Marcador final')));
  let headline = tr('El cofre ganó esta vez. Nadie terminó en positivo.');
  if (s.winners.length === 1) headline = person(s, s.winners[0]) + tr(' se lleva la victoria.');
  else if (s.winners.length > 1) headline = tr('Empate en cabeza. La victoria se comparte.');
  panel.append(node('p', headline));
  const list = node('ol', undefined, 'codicia-tally');
  for (const player of [...s.players].sort((a, b) => b.score - a.score)) {
    const row = node('li');
    if (s.winners.includes(player.id)) row.className = 'codicia-winner';
    row.append(node('strong', player.name), node('b', coins(player.score)));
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
    pot.append(cloneShowcase(), node('h2', tr('Botín de la ronda')), node('p', coins(s.loot)),
      node('span', tr('Cuota segura · ') + coins(s.quota), 'codicia-quota'));
    board.append(pot);
    if (s.recap) board.append(codiciaRecap(s));
    else {
      const panel = node('section', undefined, 'game-panel codicia-result');
      if (s.selection === undefined) {
        panel.append(node('h2', tr('¿Cuánto te llevas?')), node('p', tr('Solo tú ves tu elección hasta que toda la mesa confirme.')),
          codiciaSelector(s.loot, s.quota));
      } else {
        panel.append(node('h2', tr('Elección sellada')), node('p', tr('Has pedido ') + coins(s.selection) + tr('. Esperando al resto de la mesa.')));
      }
      board.append(panel);
    }
    if (s.phase === 'finished') board.append(codiciaStandings(s));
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
  const hints = s.matchClosed ? [] : s.clues ?? [];
  const prompt = game === 'orbit' && !hints.length && !s.matchClosed && s.phase === 'clue'
    ? s.giver === s.me ? tr('Describe el punto dorado en voz alta o escribe una pista.') : tr('Cuando oigas la pista, gira el dial.')
    : '';
  const key = JSON.stringify([hints, prompt]);
  if (key === hintsKey) return;
  hintsKey = key;
  const panel = $('round-hints');
  panel.hidden = !hints.length && !prompt;
  if (!hints.length) {
    panel.textContent = prompt;
    return;
  }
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
    if (s.phase === 'clue' || s.phase === 'lobby') orbitValue = 50;
  }
  state = s;
  $('home').hidden = true;
  $('room').hidden = false;
  document.querySelector('[data-room-code]').textContent = s.code;
  if (hangman) {
    $('room').classList.toggle('ah-live', s.phase !== 'lobby');
    $('room').classList.toggle('ah-solo', s.players.length === 1 && s.phase !== 'lobby');
  }
  if (escapeBoard) {
    $('room').classList.toggle('escape-live', s.phase !== 'lobby');
    $('room').classList.toggle('escape-solo', s.players.length === 1 && s.phase !== 'lobby');
    $('players').hidden = s.phase !== 'lobby';
  }
  if ((!hangman && !escapeBoard) || s.phase === 'lobby') renderRoster(s);
  const oldInput = document.activeElement?.hasAttribute('data-draft');
  const selection = oldInput ? [document.activeElement.selectionStart, document.activeElement.selectionEnd] : null;
  let controls = [];
  $('room-intro').hidden = s.phase !== 'lobby';
  if (s.phase === 'lobby') {
    const min = hangman || escapeBoard ? 1 : ['clue', 'codicia', 'fake-news'].includes(game) ? 3 : 2;
    $('game-status').textContent = s.players.length < min ? tr('Hacen falta ') + min + tr(' jugadores.') : tr('La mesa está preparada.');
    showScene('lobby', () => document.createDocumentFragment());
    const label = (hangman || escapeBoard) && s.players.length === 1 ? tr('Jugar en solitario') : tr('Empezar partida');
    if (s.host === s.me) controls.push(action(label, 'start', escapeBoard ? { expedition:true } : undefined, true,
      s.players.length < min || s.players.some(player => !player.online)));
  } else if (s.matchClosed) {
    $('game-status').textContent = tr('Partida cerrada');
    showScene('closed', () => node('p', tr('Podéis volver a la sala para empezar otra partida.'), 'game-panel'));
  } else if (escapeBoard) {
    sceneKey = null;
    escapeBoard(s);
  } else if (hangman) {
    controls = hangman(s);
  } else {
    controls = game === 'spark' && s.phase === 'finished' ? []
      : { spark: sparkBoard, clue: clueBoard, orbit: orbitBoard, codicia: codiciaBoard, 'fake-news': newsBoard }[game](s);
    if (s.phase === 'finished' && !['codicia', 'fake-news'].includes(game)) {
      $('game-status').textContent = game === 'spark' ? person(s, s.winner) + tr(' gana la expedición.')
        : (s.won ? tr('¡Objetivo cumplido!') : tr('Objetivo pendiente')) + ' · ' + s.points + '/' + s.goal + tr(' puntos');
      if (game === 'spark') showScene('spark-finished', () => {
        const card = node('div', undefined, 'game-panel game-result');
        card.append(node('h2', person(s, s.winner)), node('p', s.last?.text || tr('La expedición ha terminado.')));
        return card;
      });
    }
  }
  if (s.phase === 'finished' && s.host === s.me) controls.push(action(tr('Volver a la sala'), 'reset', undefined, true));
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

const escapeBoard = game === 'bite-escape' ? createEscape({ socket, send, node, person, toast }) : null;
const hangman = game === 'ahorcado' ? createHangman({ socket, send, enter, showScene, person, action, toast }) : null;
