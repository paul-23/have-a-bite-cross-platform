import { tr } from '../mobile-utils.js';
import { enableArtworkHover } from '../party/art-motion.js';
import { node } from '../table/elements.js';
import { makeBoard, button } from './board.js';

enableArtworkHover();
const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
let session = mobile.savedRoom(), state, board, toastTimer, countdown, autoStart;
let pending = false, size = 5;

function toast(message) {
  const panel = $('toast');
  panel.textContent = message;
  panel.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { panel.hidden = true; }, 3200);
}

function send(event, data = {}, done) {
  if (pending) return;
  if (!socket.connected) return toast(tr('Reconectando…'));
  // Different squares may be searched while a previous guess is in flight.
  const exclusive = event !== 'guess';
  if (exclusive) pending = true;
  socket.timeout(6000).emit(event, { ...data, rev: state?.rev, match: state?.match, round: state?.round }, (error, reply) => {
    if (exclusive) pending = false;
    if (error || !reply?.ok) return toast(reply?.error || tr('No se pudo completar la acción.'));
    done?.(reply);
  });
}

function enter(result) {
  session = { code: result.code, token: result.token };
  mobile.saveRoom(session);
}

function sizes() {
  const chooser = node('div', undefined, 'mc-sizes');
  chooser.setAttribute('role', 'group');
  chooser.setAttribute('aria-label', tr('Tamaño del tablero'));
  for (const n of [5, 6, 7, 8]) {
    const b = button(n + '×' + n, () => {
      size = n;
      for (const item of chooser.children) item.setAttribute('aria-pressed', String(item === b));
    });
    b.setAttribute('aria-pressed', String(size === n));
    chooser.append(b);
  }
  return chooser;
}

const solo = node('div', undefined, 'mc-solo');
function soloControls() {
  solo.replaceChildren(sizes(), button(tr('Jugar en solitario'), () => {
    const name = $('create').elements.name.value.trim() || tr('Jugador');
    send('create', { name }, result => { enter(result); autoStart = result.code; });
  }, 'primary'));
}
soloControls();
document.querySelector('#home .game-hero').append(solo);

function invitation(code) {
  $('create').hidden = solo.hidden = !!code;
  $('join').elements.code.value = code || '';
  $('join').elements.code.readOnly = !!code;
}

function reset() {
  clearInterval(countdown);
  pending = false;
  state = session = board = autoStart = null;
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  invitation(null);
  soloControls();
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
  if (reason !== 'io client disconnect') toast(tr('Conexión perdida. Reconectando…'));
});

function roster(s) {
  const lobby = s.phase === 'lobby';
  $('players').hidden = !lobby && s.rounds === 1;
  $('players').replaceChildren(...s.players.map(p => {
    const item = node('li');
    const text = node('div');
    text.append(node('strong', p.name + (p.id === s.me ? tr(' (tú)') : '')),
      node('small', !p.online ? tr('Sin conexión') : lobby ? (p.id === s.host ? tr('Anfitrión') : tr('En sala'))
        : p.count + '/' + s.n + ' · ' + p.score + ' pts'));
    item.classList.toggle('active', p.id === s.me);
    item.append(mobile.avatar(p.profile || p), text);
    return item;
  }));
}

function lobby(s) {
  const panel = node('div', undefined, 'mc-setup');
  if (s.me === s.host) {
    const start = button(s.players.length === 1 ? tr('Jugar en solitario') : tr('Empezar carrera'),
      () => send('start', { size }), 'primary');
    start.disabled = !s.players.every(p => p.online);
    panel.append(node('p', s.players.length === 1 ? tr('Invita a alguien para jugar una carrera o empieza a tu ritmo.')
      : tr('Tres rondas. Todos buscáis a los mismos gatos.')), sizes(), start);
  } else panel.append(node('p', tr('El anfitrión elige el tamaño del tablero.')));
  return panel;
}

function results(s) {
  const panel = node('div', undefined, 'mc-results');
  if (s.rounds > 1) {
    const ordered = [...s.players].sort((a, b) => b.score - a.score);
    for (const p of ordered) {
      const row = node('div');
      row.append(node('strong', p.name), node('span', '+' + p.gained), node('b', p.score + ' pts'));
      if (p.score === ordered[0].score && p.score) row.classList.add('leader');
      panel.append(row);
    }
  }
  if (s.phase === 'finished' && s.me === s.host) {
    if (s.rounds === 1) {
      panel.append(sizes(), button(tr('Otro tablero'), () => send('reset', {}, () => { autoStart = s.code; }), 'primary'));
    }
    panel.append(button(tr('Volver a la sala'), () => send('reset'), s.rounds === 1 ? '' : 'primary'));
  } else if (s.phase === 'result') {
    panel.append(node('p', tr('La siguiente ronda empieza en unos segundos.')));
  }
  return panel;
}

function updateClock(s) {
  clearInterval(countdown);
  if (!s.deadline) {
    board.clock.classList.remove('rush');
    board.clock.textContent = s.players.find(p => p.id === s.me).score + ' pts';
    return;
  }
  const end = performance.now() + s.deadline - s.serverNow;
  const tick = () => {
    const seconds = Math.max(0, Math.ceil((end - performance.now()) / 1000));
    board.clock.classList.toggle('rush', seconds <= 15);
    board.clock.textContent = Math.floor(seconds/60) + ':' + String(seconds % 60).padStart(2, '0');
  };
  tick();
  countdown = setInterval(tick, 200);
}

socket.on('state', s => {
  const entering = !state;
  const fresh = s.match !== state?.match || s.round !== state?.round || !board;
  state = s;
  const waiting = s.phase === 'lobby';
  $('home').hidden = true;
  $('room').hidden = false;
  $('room-intro').hidden = !waiting;
  $('room').classList.toggle('mc-live', !waiting);
  const code = document.querySelector('[data-room-code]');
  if (code.textContent !== s.code) code.textContent = s.code;
  if (entering || (fresh && !waiting)) window.scrollTo(0, 0);
  roster(s);
  $('controls').replaceChildren();
  $('game-status').hidden = waiting || (!s.matchClosed && s.rounds === 1 && s.phase === 'play');
  if (waiting || s.matchClosed) {
    clearInterval(countdown);
    board = null;
    $('game-status').textContent = s.matchClosed ? tr('Partida cerrada') : '';
    if (waiting) {
      $('scene').replaceChildren(lobby(s));
      if (autoStart === s.code && s.host === s.me && s.players.length === 1) send('start', { size });
      autoStart = null;
    } else {
      $('scene').replaceChildren();
      if (s.me === s.host) $('controls').append(button(tr('Volver a la sala'), () => send('reset'), 'primary'));
    }
    return;
  }
  size = s.n;
  const me = s.players.find(p => p.id === s.me);
  const rush = s.phase === 'play' && me.count < s.n && me.lives && s.players.some(p => p.count === s.n);
  $('game-status').textContent = s.phase === 'finished'
    ? (s.won ? tr('¡Victoria!') : tr('Fin de la partida')) + ' · ' + me.score + ' pts'
    : tr('Ronda ') + s.round + ' / ' + s.rounds + (me.bonus ? ' · +' + me.bonus + tr(' por velocidad') : rush ? ' · ' + tr('¡Últimos segundos!') : '');
  if (fresh) {
    board = makeBoard(s, send, mobile.platform, mobile.feedback);
    $('scene').replaceChildren(board.root);
    if (s.phase === 'play') mobile.feedback('deal');
  }
  board.root.querySelector('.mc-results')?.remove();
  board.update(s);
  updateClock(s);
  if (s.phase !== 'play') board.root.querySelector('.mc-side').append(results(s));
});
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
