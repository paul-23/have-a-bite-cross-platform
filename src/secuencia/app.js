const tr = window.habLocale.t;
const socket = window.mobile.connect();
const $ = id => document.getElementById(id);
let state, pending = false, toastTimer, effectTimer, effectUntil = 0, effectId;
let session = window.mobile.savedRoom();
const invite = new URL(location.href).searchParams.get('room');
if (invite) {
  $('join').elements.code.value = invite.toUpperCase().slice(0, 6);
  $('codeLabel').hidden = true;
  $('create').hidden = true;
  $('join').querySelector('h2').textContent = tr('Únete a ') + invite.toUpperCase().slice(0, 6);
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2500);
}
function save(room) {
  session = room;
  window.mobile.saveRoom(room);
}
function reset() {
  save(null);
  state = null;
  pending = false;
  effectId = undefined;
  clearTimeout(effectTimer);
  $('home').hidden = false;
  $('room').hidden = true;
  window.mobile.clearRoomQuery();
  $('create').hidden = false;
  $('codeLabel').hidden = false;
  $('join').querySelector('h2').textContent = tr('Entra a jugar');
}
function send(event, data = {}, callback) {
  if (pending || !socket.connected) return;
  pending = true;
  socket.timeout(7000).emit(event, data, (error, result) => {
    pending = false;
    if (error || !result?.ok) return toast(error ? tr('Sin respuesta del servidor.') : result?.error || tr('Acción no disponible.'));
    if (result.token) save({ code: result.code, token: result.token });
    callback?.(result);
  });
}
window.mobile.bindResume(socket, 'resume', result => save({ code: result.code, token: result.token }), reset, toast);
socket.on('disconnect', reason => {
  pending = false;
  if (state && reason !== 'io client disconnect') render();
});
socket.on('roomClosed', message => { reset(); toast(message); });
socket.on('state', next => {
  state = next;
  const effect = next.effect;
  const remaining = effect?.until ? Math.max(0, effect.until - next.serverNow) : 0;
  effectUntil = performance.now() + remaining;
  clearTimeout(effectTimer);
  if (remaining) effectTimer = setTimeout(render, remaining + 30);
  const marker = effect ? next.code + ':' + effect.id : undefined;
  if (effect?.type === 'life' && marker !== effectId && remaining) {
    $('life-alert').hidden = false;
    $('life-alert').textContent = next.lives === 0 ? tr('♥ Sin vidas') : tr('−1 vida');
    $('life-alert').getAnimations?.().forEach(animation => animation.cancel());
    $('life-alert').classList.remove('life-flash');
    void $('life-alert').offsetWidth;
    $('life-alert').classList.add('life-flash');
    $('lives').classList.add('life-flash');
  }
  effectId = marker;
  render();
});
for (const id of ['create', 'join']) $(id).addEventListener('submit', event => {
  event.preventDefault();
  window.mobile.enterRoom(socket, id, Object.fromEntries(new FormData(event.target)),
    result => save({ code: result.code, token: result.token }), toast);
});
$('leave').onclick = async () => { if (await window.mobile.confirmExit(false)) send('leave', {}, reset); };
$('share').onclick = () => window.mobile.shareRoom(state?.code);

function el(tag, classes, text) {
  const node = document.createElement(tag);
  if (classes) node.className = classes;
  if (text !== undefined) node.textContent = text;
  return node;
}
function button(text, event, data = {}, style = 'primary', disabled = false) {
  const node = el('button', style, text);
  node.type = 'button';
  node.disabled = disabled || !socket.connected;
  node.onclick = () => send(event, data);
  return node;
}
function card(number, interactive = false) {
  const text = number ?? '✧';
  const node = el(interactive ? 'button' : 'div', 'card' + (number === null ? ' back' : ''));
  node.append(el('i', '', text), el('b', '', text));
  return node;
}
function render() {
  const s = state;
  if (!s) return;
  const me = s.players.find(player => player.id === s.me);
  if (!me) return;
  const host = s.host === s.me, online = s.players.every(player => player.online), { epoch } = s;
  const locked = performance.now() < effectUntil;
  if (!locked) {
    $('life-alert').hidden = true;
    $('lives').classList.remove('life-flash');
  }
  $('home').hidden = true;
  $('room').hidden = false;
  $('code').textContent = s.code;
  $('lobby').hidden = s.phase !== 'lobby';
  $('board').hidden = s.phase === 'lobby';
  $('players').replaceChildren(...s.players.map(player => {
    const box = el('div', 'player'), info = el('div', 'playername');
    let detail = player.count + (player.count === 1 ? tr(' CARTA') : tr(' CARTAS'));
    if (!player.online) detail = tr('DESCONECTADO');
    else if (s.phase === 'lobby') detail = player.id === s.host ? tr('ANFITRIÓN') : tr('CONECTADO');
    else if (s.phase === 'focus') detail = player.ready ? tr('PREPARADO') : tr('CONCENTRÁNDOSE');
    else if (s.phase === 'star') detail = player.voted ? tr('DE ACUERDO') : tr('PENDIENTE');
    info.append(el('div', '', player.name + (player.id === s.me ? tr(' (tú)') : '')), el('small', '', detail));
    box.append(window.mobile.avatar(player.profile || player), info);
    return box;
  }));
  $('lobbyActions').replaceChildren(host
    ? button(tr('Empezar partida'), 'start', {}, 'primary', s.players.length < 2 || !online)
    : el('p', '', tr('Esperando al anfitrión…')));
  if (s.phase === 'lobby') return;
  $('level').textContent = s.level + ' / ' + s.max;
  $('lives').textContent = '♥ '.repeat(s.lives).trim() || '—';
  $('stars').textContent = '✦ '.repeat(s.stars).trim() || '—';
  $('progress').replaceChildren(...Array.from({ length: s.max }, (_, i) =>
    el('span', i + 1 < s.level || s.phase === 'won' ? 'done' : i + 1 === s.level ? 'current' : '')));
  $('mode').textContent = s.blind ? tr('MODO CIEGO · PILA CENTRAL') : tr('PILA CENTRAL');
  const tableCard = s.tableCard === undefined ? s.pile.at(-1) : s.tableCard;
  const pileKey = JSON.stringify([s.level, s.blind, tableCard]);
  if ($('pile').dataset.key !== pileKey) {
    $('pile').dataset.key = pileKey;
    $('pile').replaceChildren(tableCard !== undefined ? card(tableCard) : el('div', 'empty', '✧'));
  }
  $('message').textContent = !online ? tr('Esperando a que vuelva el equipo.') : s.message;
  const discard = s.discard.length ? tr('Descartadas: ') + s.discard.join(' · ') : '';
  const sequence = s.blind && ['level', 'won', 'lost'].includes(s.phase) ? tr('Secuencia: ') + s.pile.join(' → ') : '';
  $('discard').textContent = [discard, sequence].filter(Boolean).join(' · ');
  const controls = [];
  if (s.phase === 'focus') controls.push(button(me.ready ? tr('Preparado ✓') : tr('Estoy preparado'), 'ready', {}, 'primary', me.ready || !online));
  if (s.phase === 'play') controls.push(
    button(tr('✦ Proponer estrella'), 'star', { epoch }, 'secondary', !s.stars || !online || locked),
    button(tr('Pausa'), 'pause', { epoch }, 'quiet', !online || locked)
  );
  if (s.phase === 'star') controls.push(
    button(me.voted ? tr('Aprobada ✓') : tr('Sí, usar estrella'), 'vote', { epoch, yes: true }, 'primary', me.voted || !online),
    button('No', 'vote', { epoch, yes: false }, 'quiet', !online)
  );
  if (s.phase === 'level') controls.push(host ? button(tr('Siguiente nivel ↗'), 'next', {}, 'primary', !online || locked) : el('p', '', tr('Esperando al anfitrión…')));
  if (['won', 'lost'].includes(s.phase) && host) {
    controls.push(button(tr('Nueva partida'), 'start', {}, 'secondary hab-own-again', !online || locked));
    if (s.phase === 'won' && !s.blind) controls.push(button(tr('Modo ciego ↗'), 'blind', {}, 'primary', !online || locked));
  }
  $('controls').replaceChildren(...controls);
  $('remaining').textContent = s.hand.length + (s.hand.length === 1 ? tr(' carta') : tr(' cartas'));
  const handKey = JSON.stringify([s.hand, s.phase, epoch, online, socket.connected, locked]);
  if ($('hand').dataset.key === handKey) return;
  $('hand').dataset.key = handKey;
  $('hand').replaceChildren(...s.hand.map((number, i) => {
    const node = card(number, true);
    node.type = 'button';
    node.disabled = i !== 0 || s.phase !== 'play' || !online || !socket.connected || locked;
    node.setAttribute('aria-label', tr('Jugar carta ') + number);
    node.onclick = () => send('play', { card: number, epoch });
    return node;
  }));
  if (!s.hand.length) $('hand').append(el('p', '', tr('No te quedan cartas. Acompaña al equipo.')));
}

window.returnToLobby = () => window.mobile.leaveToLobby(socket, session, 'leave', () => window.mobile.saveRoom(null));
window.mobile.bindGame(socket, window.returnToLobby);
