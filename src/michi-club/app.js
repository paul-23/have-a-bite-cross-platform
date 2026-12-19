import { tr } from '../mobile-utils.js';
import { enableArtworkHover } from '../party/art-motion.js';
import { node, figure } from '../table/elements.js';
import { cats, portrait } from './cats.js';
import { celebrate, crownHeading } from './effects.js';
import { soloMenu, soloTitle } from './solo.js';
import { makeBoard, button } from './board.js';

enableArtworkHover();
const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
let session = mobile.savedRoom(), state, board, toastTimer, countdown;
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
    if (error || !reply?.ok) {
      return toast(reply?.error || tr('No se pudo completar la acción.'));
    }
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
  for (const n of [5, 6, 7, 8, 9, 10]) {
    const b = button(n + '×' + n, () => {
      size = n;
      for (const item of chooser.children) item.setAttribute('aria-pressed', String(item === b));
    });
    b.setAttribute('aria-pressed', String(size === n));
    chooser.append(b);
  }
  return chooser;
}

function playSolo(options) {
  const name = $('create').elements.name.value.trim() || tr('Jugador');
  const begin = () => mobile.enterRoom(socket, 'create', { name, size, ...options }, enter, message => {
    reset();
    toast(message);
  });
  if (!session) return begin();
  send('leave', {}, () => {
    pending = false;
    state = session = board = null;
    mobile.saveRoom(null);
    mobile.clearRoomQuery();
    invitation(null);
    begin();
  });
}
const menu = soloMenu(socket, toast, playSolo, sizes);
const solo = menu.panel;
document.querySelector('#home .game-hero').append(solo);
const roomCode = document.querySelector('[data-room-code]');
const soloLabel = node('div', undefined, 'mc-stage');
document.querySelector('.room-heading').prepend(soloLabel);
soloLabel.hidden = true;

function invitation(code) {
  $('create').hidden = solo.hidden = !!code;
  $('join').elements.code.value = code || '';
  $('join').elements.code.readOnly = !!code;
}

function reset() {
  clearInterval(countdown);
  pending = false;
  state = session = board = null;
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  $('scene').replaceChildren();
  invitation(null);
  menu.refresh();
  $('room').hidden = true;
  $('home').hidden = false;
}

invitation(new URL(location.href).searchParams.get('room')?.toUpperCase());
for (const event of ['create', 'join']) $(event).onsubmit = submission => {
  submission.preventDefault();
  mobile.enterRoom(socket, event, Object.fromEntries(new FormData(submission.target)), enter, toast);
};
$('share').onclick = () => mobile.shareRoom(state?.code);
$('leave').onclick = async () => {
  const quit = session?.solo ? state?.phase === 'finished' || await mobile.ask({
    title: tr('¿Dejar el tablero?'), message: tr('El intento cuenta. Para continuar más tarde, elige Guardar y volver.'),
    accept: tr('Salir'), cancel: tr('Seguir jugando'), danger: true
  }) : await mobile.confirmExit(false);
  if (quit) send('leave', {}, reset);
};
mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('closed', reason => { reset(); toast(reason); });
socket.on('disconnect', reason => {
  pending = false;
  if (state && reason !== 'io client disconnect') mobile.whenDown(socket, () => toast(tr('Conexión perdida. Reconectando…')));
});

function roster(s) {
  const lobby = s.phase === 'lobby';
  $('players').hidden = !lobby && s.rounds === 1;
  if ($('players').hidden) return;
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
    const start = button(tr('Empezar carrera'),
      () => send('start', { size }), 'primary');
    start.disabled = s.players.length < 2 || !s.players.every(p => p.online);
    panel.append(node('p', s.players.length === 1 ? tr('Invita a alguien para empezar la carrera.')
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
      const mode = s.solo?.mode ?? 'free';
      if (mode === 'free') {
        panel.append(sizes(), button(tr('Otro tablero'), () => menu.launch('free'), 'primary'));
      } else {
        if (mode === 'level') {
          panel.append(button(s.won ? tr('Siguiente nivel') : tr('Reintentar'),
            () => menu.launch(mode, s.solo.level + Number(s.won)), 'primary'));
        } else if (!s.won && s.solo.day === new Date().toISOString().slice(0, 10)) {
          panel.append(button(tr('Reintentar'), () => menu.launch('daily'), 'primary'));
        }
        panel.append(button(tr('Ranking mundial'), () => menu.records(mode === 'daily' ? 'daily' : 'world', s.solo.level)));
      }
      panel.append(button(tr('Volver al menú'), () => send('leave', {}, reset)));
    } else panel.append(button(tr('Volver a la sala'), () => send('reset'), 'primary'));
  } else if (s.phase === 'result') {
    panel.append(node('p', tr('La siguiente ronda empieza en unos segundos.')));
  }
  return panel;
}

// Keep the same actions available below the solved board after dismissal.
function levelComplete(s, actions, animate) {
  const arena = board.root;
  const dialog = node('dialog', undefined, 'mc-dialog mc-victory');
  dialog.setAttribute('aria-labelledby', 'mc-win-title');
  const panel = node('section');
  const art = node('div', undefined, 'mc-podium');
  art.setAttribute('aria-hidden', 'true');
  for (const id of s.cats.slice(0, 3)) {
    const cat = figure(portrait(id, 'podium'));
    cat.setAttribute('viewBox', '0 0 100 100');
    art.append(cat);
  }
  crownHeading(art);
  const title = node('h2', tr('¡Nivel superado!'));
  title.id = 'mc-win-title';
  const score = node('strong', '+' + s.players[0].score + ' pts', 'mc-reward');
  const close = button('×', () => dialog.close(), 'mc-dismiss');
  close.setAttribute('aria-label', tr('Ver tablero completo'));
  title.tabIndex = -1;
  title.autofocus = true;
  panel.append(node('small', soloTitle(s.solo), 'mc-kicker'), art, title, score, actions, close);
  dialog.append(panel);
  arena.append(dialog);
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (arena.isConnected && dialog.isConnected) arena.querySelector('.mc-side').append(actions);
    dialog.remove();
  }, { once: true });
  dialog.showModal();
  if (animate && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    celebrate(panel, s.cats.map(id => cats[id][1]));
  }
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
    const time = Math.floor(seconds/60) + ':' + String(seconds % 60).padStart(2, '0');
    if (board.clock.textContent !== time) board.clock.textContent = time;
  };
  tick();
  countdown = setInterval(tick, 200);
}

socket.on('state', s => {
  const entering = !state;
  const fresh = s.match !== state?.match || s.round !== state?.round || !board;
  const wonLevel = s.phase === 'finished' && s.won && s.solo?.mode === 'level';
  const replay = !fresh && wonLevel && state?.phase === 'finished';
  state = s;
  const waiting = s.phase === 'lobby';
  $('home').hidden = true;
  $('room').hidden = false;
  $('room-intro').hidden = !waiting;
  $('room').classList.toggle('mc-live', !waiting);
  const single = !waiting && s.rounds === 1;
  const mode = s.solo || { mode: 'free', size: s.n };
  roomCode.closest('.room-heading > div').hidden = single;
  const save = document.querySelector('[data-room-action=save]');
  if (save) save.hidden = single && s.phase === 'finished';
  roomCode.textContent = single ? '' : s.code;
  soloLabel.hidden = !single;
  if (single) {
    if (fresh || !soloLabel.childElementCount) {
      soloLabel.replaceChildren(node('strong', soloTitle(mode) + ' · ' + s.n + '×' + s.n));
      if (mode.attempt) soloLabel.append(node('small', tr('Intento') + ' ' + mode.attempt));
    }
    if (session && !session.solo) {
      session.solo = mode;
      mobile.saveRoom(session);
    }
    if (s.solo) {
      menu.remember(s);
      if (s.phase === 'finished') menu.refresh();
    }
  }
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
    } else {
      $('scene').replaceChildren();
      if (s.me === s.host) $('controls').append(button(tr('Volver a la sala'), () => send('reset'), 'primary'));
    }
    return;
  }
  if (s.n <= 10) size = s.n;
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
  // A repeated snapshot must not reopen a dismissed reward or restart its effects.
  if (replay) return;
  board.root.querySelector('.mc-results')?.remove();
  board.update(s);
  updateClock(s);
  if (wonLevel) levelComplete(s, results(s), !fresh);
  else if (s.phase !== 'play') board.root.querySelector('.mc-side').append(results(s));
});
window.returnToLobby = () => {
  if (session?.solo && (state?.phase === 'play' || !socket.connected)) {
    socket.disconnect();
    return mobile.lobby();
  }
  if (session?.solo) return send('leave', {}, () => { mobile.saveRoom(null); mobile.lobby(); });
  return mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
};
mobile.bindGame(socket, window.returnToLobby);
