import { cloneShowcase, enableArtworkHover } from '../party/art-motion.js';
import { button, makeBoard, node } from './boards.js';
import { durations, games, playMs } from './microgames.js';

enableArtworkHover();

const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
const directionKeys = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
let state, session = mobile.savedRoom(), selectedMinutes = 4;
let pending = false, toastTimer, frame, stageKey, roundView, serverOffset;

function toast(message) {
  const panel = $('toast');
  panel.textContent = message;
  panel.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { panel.hidden = true; }, 3500);
}

function send(event, data = {}, done) {
  if (pending) return;
  if (!socket.connected) return toast('Reconectando…');
  pending = true;
  socket.timeout(6000).emit(event, { ...data, rev: state?.rev, round: state?.round, match: state?.match }, (error, reply) => {
    pending = false;
    if (error || !reply?.ok) return toast(reply?.error || 'No se pudo completar la acción.');
    done?.(reply);
  });
}

function enter(result) {
  session = { code: result.code, token: result.token };
  mobile.saveRoom(session);
}

function invitation(code) {
  $('create').hidden = !!code;
  $('join').elements.code.value = code || '';
  $('join').elements.code.readOnly = !!code;
}

function stopFrame() {
  cancelAnimationFrame(frame);
  frame = undefined;
}

function reset() {
  pending = false;
  state = session = stageKey = roundView = null;
  stopFrame();
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  invitation(null);
  $('room').hidden = true;
  $('home').hidden = false;
}

invitation(new URL(location.href).searchParams.get('room')?.toUpperCase());
for (const event of ['create', 'join']) $(event).onsubmit = submission => {
  submission.preventDefault();
  send(event, Object.fromEntries(new FormData(submission.target)), enter);
};
$('share').onclick = () => mobile.shareRoom(state?.code);
$('leave').onclick = async () => {
  if (await mobile.confirmExit(false)) send('leave', {}, reset);
};

mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('closed', reason => { reset(); toast(reason); });
socket.on('disconnect', reason => {
  pending = false;
  if (reason !== 'io client disconnect') toast('Conexión perdida. Reconectando…');
});

function canStart(s) {
  return s.players.every(player => player.online);
}

function lobby(s) {
  const panel = node('section', undefined, 'game-panel chaos-setup');
  panel.append(node('h2', 'La próxima partida'),
    node('p', s.me === s.host ? 'Elige la duración y empieza. Puedes practicar en solitario.'
      : 'El anfitrión elige cuánto dura la partida.'));
  if (s.me === s.host) {
    const mode = node('select');
    mode.setAttribute('aria-label', 'Duración de la partida');
    for (const minutes of durations) {
      const option = node('option', minutes + ' minutos · ' + minutes * 5 + ' retos');
      option.value = String(minutes);
      mode.append(option);
    }
    mode.value = String(selectedMinutes);
    mode.onchange = () => { selectedMinutes = Number(mode.value); };
    const label = node('label', 'Duración');
    label.append(mode);
    const start = button('Empezar partida', () => send('start', { minutes: selectedMinutes }), 'primary');
    start.id = 'chaos-start';
    start.disabled = !canStart(s);
    panel.append(label, start);
  }
  return panel;
}

function elapsed() { return Math.floor(performance.now() + serverOffset - state.playAt); }

function activeRound(s) {
  const game = games[s.challenge];
  const scene = node('section', undefined, 'chaos-scene');
  scene.dataset.color = game.color;
  const heading = node('div', undefined, 'chaos-challenge');
  const message = node('p', undefined, 'chaos-message');
  const clock = node('span', undefined, 'chaos-time');
  clock.setAttribute('aria-hidden', 'true');
  heading.append(cloneShowcase(), node('h2', game.name), node('p', game.instruction), clock);
  const fill = node('div', undefined, 'chaos-clock-fill');
  heading.append(fill);
  scene.append(heading);
  const trace = [];
  let sent = s.submitted, expired = false;
  const submitted = () => sent || state.submitted;
  const record = value => {
    const at = elapsed();
    if (submitted() || at < 0 || at > playMs || trace.length >= 24) return false;
    trace.push({ at: Math.max(at, trace[trace.length - 1]?.at || 0), value });
    mobile.feedback('select');
    return true;
  };
  const submit = () => {
    if (submitted() || !socket.connected) return;
    sent = true;
    const match = state.match, round = state.round;
    socket.timeout(4500).emit('lock', { match, round, trace }, (error, result) => {
      if (state?.match !== match || state.round !== round || state.phase !== 'play') return;
      if (error && elapsed() < playMs) {
        sent = false;
        toast('No se pudo confirmar. Comprueba la conexión.');
      } else if (result && !result.ok && elapsed() < playMs) {
        sent = false;
        toast(result.error);
      }
    });
  };
  const board = makeBoard(s.challenge, s.card, { trace, record, submit, submitted });
  scene.append(board.root, message);
  function update() {
    if (state.phase !== 'play' || state.round !== s.round || state.match !== s.match) return;
    const time = elapsed();
    const playing = time >= 0 && time <= playMs;
    if (!expired && time >= playMs && board.waitForEnd && document.visibilityState === 'visible' && socket.connected) {
      expired = true;
      submit();
    }
    const blocked = !playing || submitted();
    board.root.inert = blocked;
    board.root.classList.toggle('chaos-get-ready', time < 0);
    const countdown = time < 0 ? 'Prepárate' : Math.ceil(Math.max(0, playMs - time) / 1000) + ' s';
    if (clock.textContent !== countdown) clock.textContent = countdown;
    fill.style.setProperty('--chaos-remaining', Math.max(0, 1 - Math.max(0, time) / playMs) * 100 + '%');
    const status = submitted() ? 'Reto enviado. Esperando el resultado.'
      : time > playMs ? 'Se acabó el tiempo.' : '';
    if (message.textContent !== status) message.textContent = status;
    message.hidden = !status;
    if (playing && !submitted()) board.frame?.(time);
    if (time < playMs + 650) frame = requestAnimationFrame(update);
  }
  roundView = {
    update,
    keydown(event) {
      if (submitted() || elapsed() < 0 || elapsed() > playMs
        || event.defaultPrevented || event.target.closest('input,textarea,select,dialog') || document.querySelector('dialog[open]')) return;
      const direction = directionKeys.indexOf(event.key);
      if (direction >= 0 && board.direction) {
        event.preventDefault();
        board.direction(direction);
      } else if (event.code === 'Space' && board.tap && !event.target.closest('button')) {
        event.preventDefault();
        if (!event.repeat) board.tap();
      }
    }
  };
  return scene;
}

function result(s) {
  const panel = node('section', undefined, 'chaos-result game-panel');
  if (s.phase !== 'finished') {
    panel.classList.toggle('chaos-cleared', s.passed === true);
    panel.append(node('div', s.passed ? '✦' : '↯', 'chaos-result-mark'),
      node('h2', s.passed ? 'Reto superado' : 'Reto fallido'),
      node('p', s.passed ? '+100 puntos' : 'Siguiente reto en unos segundos.'));
    return panel;
  }
  panel.classList.add('chaos-final');
  panel.append(node('h2', 'Marcador final'));
  const names = s.players.filter(p => s.champions.includes(p.id)).map(p => p.name);
  const headline = s.players.length === 1 ? 'Tu puntuación'
    : names.length === 1 ? 'Gana ' + names[0] : names.length ? 'Empate en cabeza' : 'Partida completada';
  panel.append(node('p', headline));
  const table = node('ol', undefined, 'chaos-scores');
  [...s.players].sort((a, b) => b.score - a.score).forEach(p => {
    const item = node('li');
    if (s.champions.includes(p.id)) item.classList.add('chaos-champion');
    item.append(mobile.avatar(p.profile || p), node('strong', p.name), node('b', p.score + ' pts'));
    table.append(item);
  });
  panel.append(table);
  return panel;
}

function roster(s) {
  $('players').replaceChildren(...s.players.map(p => {
    const slot = node('li');
    const info = node('div');
    info.append(node('strong', p.name + (p.id === s.me ? ' (tú)' : '')),
      node('small', !p.online ? 'Sin conexión' : s.phase === 'lobby'
        ? (p.id === s.host ? 'Anfitrión' : 'En sala') : p.score + ' pts'));
    slot.append(mobile.avatar(p.profile || p), info);
    return slot;
  }));
}

function render(s) {
  if (s.serverNow) {
    const estimate = s.serverNow - performance.now();
    serverOffset = s.round === state?.round && s.match === state?.match
      ? Math.max(serverOffset, estimate) : estimate;
  }
  const key = [s.code, s.match, s.round, s.phase, s.matchClosed,
    s.phase !== 'play' && s.host, s.phase === 'finished' && s.players.length].join(':');
  state = s;
  $('home').hidden = true;
  $('room').hidden = false;
  $('room').classList.toggle('chaos-live', s.phase === 'play' || s.phase === 'result');
  const code = document.querySelector('[data-room-code]');
  if (code.textContent !== s.code) code.textContent = s.code;
  roster(s);
  const status = s.phase === 'lobby' ? 'Preparad la mesa'
    : s.matchClosed ? 'Partida cerrada' : 'Reto ' + s.round + ' de ' + s.rounds;
  if ($('game-status').textContent !== status) $('game-status').textContent = status;
  if (key !== stageKey) {
    stageKey = key;
    stopFrame();
    roundView = null;
    $('scene').replaceChildren(s.phase === 'lobby' ? lobby(s)
      : s.matchClosed ? node('p', 'Volved a la sala para jugar otra partida.', 'game-panel')
      : s.phase === 'play' ? activeRound(s) : result(s));
    const controls = $('controls');
    controls.replaceChildren();
    if (s.phase === 'finished' && s.me === s.host) {
      controls.append(button('Volver a la sala', () => send('reset'), 'primary'));
    }
    if (s.phase === 'play' && !s.matchClosed) {
      mobile.feedback('deal');
      roundView.update();
    }
  }
  if (s.phase === 'lobby' && $('chaos-start')) $('chaos-start').disabled = !canStart(s);
}

document.addEventListener('keydown', event => roundView?.keydown(event));
socket.on('state', render);
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
