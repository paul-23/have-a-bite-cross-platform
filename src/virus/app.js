const $ = id => document.getElementById(id);
const socket = window.mobile.connect();
const names = {
  organ: 'Órgano', virus: 'Virus', medicine: 'Medicina', transplant: 'Trasplante',
  thief: 'Ladrón de órganos', contagion: 'Contagio', glove: 'Guante de látex', error: 'Error médico'
};
const treatments = {
  transplant: 'Intercambia dos órganos de personas distintas. Los inmunes quedan protegidos.',
  thief: 'Roba a un rival un órgano no inmune de un color que aún no tengas.',
  contagion: 'Pasa tus virus a órganos limpios de los rivales y de color compatible.',
  glove: 'Los rivales descartan su mano. Roban al llegar su turno y lo pierden.',
  error: 'Intercambia tu cuerpo entero con el de un rival, incluidos los órganos inmunes.'
};
const organs = { red: 'Corazón', green: 'Estómago', blue: 'Cerebro', yellow: 'Hueso', wild: 'Multicolor' };
const colors = { red: 'rojo', green: 'verde', blue: 'azul', yellow: 'amarillo', wild: 'multicolor' };
const svgNS = 'http://www.w3.org/2000/svg';
let state, pending = false, session = window.mobile.savedRoom(), recent = new Set(), openTreatment = null;
const selected = new Set(), handCards = new Map(), tableCards = new Map(), tablePlayers = new Map();

const invite = new URL(location.href).searchParams.get('room');
if (invite) {
  $('code').value = invite.toUpperCase();
  $('create-form').hidden = true;
  $('virus-forms').classList.add('is-invited');
  $('code').readOnly = true;
}

function toast(text) {
  $('toast').textContent = text;
  $('toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').style.display = 'none'; }, 3500);
}
function request(event, data = {}, done) {
  if (pending) return;
  if (!socket.connected) return toast('Reconectando…');
  pending = true;
  socket.timeout(7000).emit(event, data, (error, result) => {
    pending = false;
    if (error || !result?.ok) return toast(result?.error || 'Sin respuesta del servidor.');
    done?.(result);
  });
}
function enter(result) {
  session = { code: result.code, token: result.token };
  window.mobile.saveRoom(session);
  $('room').textContent = session.code;
  $('home').hidden = true;
  $('game').hidden = false;
  $('leave').hidden = false;
}
function reset() {
  session = null;
  state = null;
  selected.clear();
  recent.clear();
  openTreatment = null;
  window.mobile.saveRoom(null);
  window.mobile.clearRoomQuery();
  $('create-form').hidden = false;
  $('virus-forms').classList.remove('is-invited');
  $('code').readOnly = false;
  $('game').hidden = true;
  $('home').hidden = false;
  $('leave').hidden = true;
}
window.mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('disconnect', reason => { pending = false; if (reason !== 'io client disconnect') toast('Reconectando…'); });
socket.on('closed', message => { reset(); toast(message); });
$('join-form').onsubmit = event => {
  event.preventDefault();
  request('join', { name: $('join-name').value, code: window.mobile.parseInvite($('code').value) || $('code').value }, enter);
};
$('create-form').onsubmit = event => {
  event.preventDefault();
  request('create', { name: $('name').value }, enter);
};
$('leave').onclick = async () => { if (await window.mobile.confirmExit(false)) request('leave', {}, reset); };
$('start').onclick = () => request('start');
$('share').onclick = () => window.mobile.shareRoom(state?.code);

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}
function organIcon(color, action = false) {
  const svg = document.createElementNS(svgNS, 'svg');
  const use = document.createElementNS(svgNS, 'use');
  svg.setAttribute('class', action ? 'organ-icon action-icon' : 'organ-icon');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', 'organs.svg#' + color);
  svg.append(use);
  return svg;
}
function card(data, button = false) {
  const node = el(button ? 'button' : 'div', 'card ' + data.color);
  if (button) node.type = 'button';
  const type = data.type === 'organ' ? organs[data.color] : names[data.type];
  const color = colors[data.color];
  const description = ['virus', 'medicine'].includes(data.type) && color
    ? type + ' ' + (data.type === 'medicine' && color.endsWith('o') ? color.slice(0, -1) + 'a' : color)
    : type;
  const category = { organ: 'Órgano', virus: 'Ataque', medicine: 'Medicina' }[data.type] || 'Tratamiento';
  node.append(el('small', '', category),
    data.type === 'organ' ? organIcon(data.color) : organIcon(data.type, true),
    el('b', '', description));
  if (button) node.setAttribute('aria-label', description);
  if (data.layers?.length) {
    const layer = data.layers[0], infected = layer.type === 'virus';
    const immune = data.layers.length === 2;
    const label = infected ? 'Infectado' : immune ? 'Inmune' : 'Vacunado';
    node.classList.add(infected ? 'infected' : immune ? 'immune' : 'vaccinated');
    const badge = el('span', 'layer ' + layer.color, (infected ? '✳ ' : '✚ ') + label);
    badge.title = names[layer.type] + ' ' + colors[layer.color];
    node.append(badge);
  }
  return node;
}
function treatmentCard(data, front) {
  const wrapper = el('div', 'treatment-card');
  const flip = el('div', 'treatment-flip');
  const back = el('div', 'card treatment-back');
  back.id = 'treatment-' + data.id;
  back.append(el('strong', '', names[data.type]), el('p', '', treatments[data.type]));
  const info = el('button', 'treatment-info');
  const symbol = el('span');
  symbol.setAttribute('aria-hidden', 'true');
  const icon = document.createElementNS(svgNS, 'svg');
  icon.setAttribute('viewBox', '0 0 16 16');
  icon.setAttribute('fill', 'none');
  icon.setAttribute('stroke', 'currentColor');
  icon.setAttribute('stroke-width', '1.8');
  icon.setAttribute('stroke-linecap', 'round');
  const path = document.createElementNS(svgNS, 'path');
  icon.append(path);
  symbol.append(icon);
  info.type = 'button';
  info.dataset.treatmentInfo = data.id;
  info.setAttribute('aria-controls', back.id);
  info.append(symbol);
  front.classList.add('treatment-front');
  flip.append(front, back);
  wrapper.append(flip, info);

  function update() {
    const open = openTreatment === data.id;
    wrapper.classList.toggle('is-flipped', open);
    front.inert = open;
    back.setAttribute('aria-hidden', String(!open));
    info.setAttribute('aria-expanded', String(open));
    info.setAttribute('aria-label', (open ? 'Ocultar efecto de ' : 'Ver efecto de ') + names[data.type]);
    path.setAttribute('d', open ? 'M4.6 4.6l6.8 6.8m0-6.8-6.8 6.8' : 'M8 7v5m0-8v.1');
  }

  info.onclick = () => {
    const old = openTreatment && openTreatment !== data.id
      ? document.getElementById('treatment-' + openTreatment)?.closest('.treatment-card') : null;
    openTreatment = openTreatment === data.id ? null : data.id;
    old?.updateTreatment();
    update();
  };
  wrapper.updateTreatment = update;
  update();
  return wrapper;
}
function playerName(player) {
  return (player.avatar ? player.avatar + ' ' : '') + player.name;
}
function reference(ref) {
  const player = state.players.find(p => p.id === ref.player);
  const organ = player?.body.find(item => item.id === ref.organ);
  if (!organ) return el('span', '', player?.name || 'Jugador');
  const badge = el('span', 'target-organ ' + organ.color);
  badge.append(organIcon(organ.color), el('span', '', playerName(player) + ' · ' + organs[organ.color]));
  return badge;
}
function markTargets(ids = [], players = []) {
  const marked = new Set(ids);
  for (const [id, node] of tableCards) node.classList.toggle('is-target', marked.has(id));
  for (const [id, node] of tablePlayers) node.classList.toggle('is-target', players.includes(id));
}
function targetButton(type, option, index, cardId) {
  const button = el('button', 'target-button');
  const refs = [];
  const players = [];
  if (option.moves) {
    for (const move of option.moves) {
      const row = el('span', 'target-row');
      row.append(reference({ player: state.me, organ: move.from }), el('span', '', '→'), reference(move.to));
      button.append(row);
      refs.push(move.from, move.to.organ);
    }
    button.prepend(el('strong', '', 'Transferir infección'));
  } else if (option.a) {
    const row = el('span', 'target-row');
    row.append(reference(option.a));
    refs.push(option.a.organ);
    if (option.b) {
      row.append(el('span', '', '↔'), reference(option.b));
      refs.push(option.b.organ);
    }
    const action = { virus: 'Aplicar virus', medicine: 'Aplicar medicina', transplant: 'Intercambiar órganos', thief: 'Robar órgano' }[type];
    button.append(el('strong', '', action), row);
  } else if (type === 'error') {
    const from = state.players.find(p => p.id === state.me);
    const to = state.players.find(p => p.id === option.player);
    players.push(from.id, to.id);
    button.append(el('strong', '', 'Intercambiar cuerpos completos'),
      el('small', 'target-note', 'Incluye los órganos inmunes'));
    const row = el('span', 'target-row');
    for (const [index, player] of [from, to].entries()) {
      if (index) row.append(el('span', '', '↔'));
      const group = el('span', 'target-team');
      group.append(el('span', '', playerName(player)));
      for (const organ of player.body) group.append(reference({ player: player.id, organ: organ.id }));
      row.append(group);
    }
    button.append(row);
  } else {
    button.textContent = option.label;
  }
  const highlight = () => markTargets(refs, players);
  button.addEventListener('focus', highlight);
  button.addEventListener('blur', () => markTargets());
  button.addEventListener('pointerenter', highlight);
  button.addEventListener('pointerleave', () => { if (document.activeElement !== button) markTargets(); });
  button.onclick = () => request('play', { id: cardId, index });
  return button;
}
function renderSelection() {
  const active = state.phase === 'play' && state.turn === state.me;
  $('choices').replaceChildren();
  markTargets();
  for (const [id, node] of handCards) {
    node.classList.toggle('selected', selected.has(id));
    node.setAttribute('aria-pressed', String(selected.has(id)));
  }
  $('discard').disabled = !active || !selected.size;
  if (!active || selected.size !== 1) return;
  const [id] = selected;
  const options = state.options[id] || [];
  const type = state.hand.find(item => item.id === id)?.type;
  if (!options.length) {
    $('choices').append(el('p', '', 'No hay objetivos válidos. Puedes descartar esta carta.'));
    if (['virus', 'medicine', 'thief', 'transplant', 'contagion'].includes(type)
      && state.players.some(player => player.body.some(organ => organ.layers.length >= 2))) {
      $('choices').append(el('p', 'target-note', 'Los órganos inmunes están protegidos frente a esta carta.'));
    }
  }
  options.forEach((option, index) => $('choices').append(targetButton(type, option, index, id)));
}
function render() {
  $('room').textContent = state.code;
  const turn = state.players.find(p => p.id === state.turn);
  const active = state.phase === 'play' && state.turn === state.me;
  const log = state.log?.replace(/ha jugado (\w+)/u, (text, type) =>
    names[type] ? 'ha jugado ' + names[type].toLowerCase() : text);
  $('status').textContent = state.phase === 'lobby'
    ? 'Esperando jugadores · ' + state.players.length + '/6'
    : state.matchClosed ? 'Partida cerrada antes de terminar.' : state.phase === 'finished'
      ? '🏆 ' + state.players.filter(p => state.winners.includes(p.id)).map(playerName).join(' y ') + ' gana la partida'
      : (active ? '¡Tu turno!' : 'Turno de ' + turn?.name) + ' · ' + log + ' · Mazo: ' + state.deck;
  $('start').hidden = state.host !== state.me || state.phase === 'play';
  $('start').disabled = state.players.length < 2;
  $('start').textContent = state.phase === 'finished' ? 'Volver a jugar' : 'Empezar partida';
  const table = document.createDocumentFragment();
  tableCards.clear();
  tablePlayers.clear();
  for (const player of state.players) {
    const node = el('article', 'player' + (player.id === state.turn && state.phase === 'play' ? ' active' : ''));
    tablePlayers.set(player.id, node);
    const header = el('div', 'playerhead');
    const heading = el('h3', 'virus-player-name');
    if (player.profile) heading.append(window.mobile.avatar(player.profile));
    heading.append(document.createTextNode(player.name + (player.id === state.me ? ' (tú)' : '')));
    header.append(heading,
      el('span', '', player.online ? player.healthy + '/4 sanos · ' + player.count + ' cartas' : 'Desconectado'));
    const body = el('div', 'body');
    for (const organ of player.body) {
      const organCard = card(organ);
      organCard.classList.toggle('recent-move', recent.has(organ.id));
      tableCards.set(organ.id, organCard);
      body.append(organCard);
    }
    if (!player.body.length) body.append(el('small', '', 'Sin órganos'));
    node.append(header, body);
    table.append(node);
  }
  $('table').replaceChildren(table);
  $('handpanel').hidden = state.phase !== 'play';
  const focusedInfo = document.activeElement?.dataset.treatmentInfo;
  if (!state.hand.some(item => item.id === openTreatment)) openTreatment = null;
  $('hand').replaceChildren();
  handCards.clear();
  for (const item of state.hand) {
    const node = card(item, true);
    node.disabled = !active;
    node.onclick = () => {
      if (selected.has(item.id)) selected.delete(item.id);
      else selected.add(item.id);
      renderSelection();
    };
    handCards.set(item.id, node);
    const handCard = Object.hasOwn(treatments, item.type) ? treatmentCard(item, node) : node;
    $('hand').append(handCard);
    if (item.id === focusedInfo) handCard.querySelector('.treatment-info')?.focus({ preventScroll: true });
  }
  renderSelection();
}
$('discard').onclick = () => request('discard', { ids: [...selected] });
socket.on('state', next => {
  if (!state || next.seq !== state.seq || next.turn !== state.turn || next.phase !== state.phase) selected.clear();
  if (state && next.seq > state.seq && next.actor !== undefined) {
    const before = new Map(state.players.flatMap(player => player.body.map(organ =>
      [organ.id, [player.id, organ.layers.map(layer => layer.id).join(',')]])));
    recent = new Set(next.players.flatMap(player => player.body.filter(organ => {
      const prior = before.get(organ.id);
      return prior && (prior[0] !== player.id || prior[1] !== organ.layers.map(layer => layer.id).join(','));
    }).map(organ => organ.id)));
  } else if (!state || next.match !== state.match) recent.clear();
  state = next;
  render();
});

window.returnToLobby = () => window.mobile.leaveToLobby(socket, session, 'leave', () => window.mobile.saveRoom(null));
window.mobile.bindGame(socket, window.returnToLobby);
