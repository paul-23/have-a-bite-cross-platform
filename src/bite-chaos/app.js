import { tr } from '../mobile-utils.js';
import { enableArtworkHover } from '../party/art-motion.js';
import { button, makeBoard, node, tileFace } from './boards.js';
import { icon, symbolNames } from './icons.js';
import { burst, replay } from './kit.js';
import { arrows, colors, cupsAnswer, durations, games, introMs, playMs, revealMs, roundsFor } from './microgames.js';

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
  if (!socket.connected) return toast(tr('Reconectando…'));
  pending = true;
  socket.timeout(6000).emit(event, { ...data, rev: state?.rev, round: state?.round, match: state?.match }, (error, reply) => {
    pending = false;
    if (error || !reply?.ok) return toast(reply?.error || tr('No se pudo completar la acción.'));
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
  mobile.enterRoom(socket, event, Object.fromEntries(new FormData(submission.target)), enter, toast);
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

function canStart(s) {
  return s.players.every(player => player.online);
}

function lobby(s) {
  const panel = node('section', undefined, 'game-panel chaos-setup');
  panel.append(node('h2', tr('La próxima partida')),
    node('p', s.me === s.host ? tr('Elige la duración y empieza. Puedes practicar en solitario.')
      : tr('El anfitrión elige cuánto dura la partida.')));
  if (s.me === s.host) {
    const mode = node('select');
    mode.setAttribute('aria-label', tr('Duración de la partida'));
    for (const minutes of durations) {
      const option = node('option', minutes + tr(' minutos · ') + roundsFor(minutes) + tr(' retos'));
      option.value = String(minutes);
      mode.append(option);
    }
    mode.value = String(selectedMinutes);
    mode.onchange = () => { selectedMinutes = Number(mode.value); };
    const label = node('label', tr('Duración'));
    label.append(mode);
    mobile.dressSelect(mode, tr('Duración'));
    const start = button(tr('Empezar partida'), () => send('start', { minutes: selectedMinutes }), 'primary');
    start.id = 'chaos-start';
    start.disabled = !canStart(s);
    panel.append(label, start);
  }
  return panel;
}

function elapsed() { return Math.floor(performance.now() + serverOffset - state.playAt); }

const challengeKinds = {
  stars: [tr('Trazo'), '✦'], reactor: [tr('Ingenio'), 'bolt'], sparks: [tr('Reflejos'), 'firefly'], orbit: [tr('Precisión'), '●'],
  color: [tr('Reflejos'), 'eye'], odd: [tr('Observación'), '◆'], dodge: [tr('Esquiva'), 'ship'],
  memory: [tr('Memoria'), '✦'], zero: [tr('Precisión'), 'clock'], opposite: [tr('Dirección'), 'arrow'],
  sort: [tr('Orden'), '▲'], bar: [tr('Precisión'), 'clock'], maze: [tr('Movimiento'), 'door'],
  freeze: [tr('Autocontrol'), 'bolt'], math: [tr('Cálculo'), '✚'], wire: [tr('Nervios'), 'scissors'],
  stack: [tr('Equilibrio'), 'blocks'], catch: [tr('Atrapa'), 'basket'], missing: [tr('Memoria'), '☾'],
  count: [tr('Observación'), '✦'], parity: [tr('Cálculo'), '✚'], pairs: [tr('Observación'), '⬟'],
  signal: [tr('Reflejos'), '●'], pulse: [tr('Ritmo'), 'note'], targets: [tr('Puntería'), 'target'],
  cups: [tr('Atención'), 'cup'], hold: [tr('Precisión'), 'battery'], mash: [tr('Velocidad'), 'turbine'],
  code: [tr('Memoria'), 'lock'], compare: [tr('Cálculo'), 'scale']
};

function header(s) {
  const game = games[s.challenge];
  const [category, mark] = challengeKinds[s.challenge];
  const heading = node('header', undefined, 'chaos-challenge');
  const label = node('span', undefined, 'chaos-category');
  const art = icon(mark, 'chaos-challenge-art');
  const clock = node('span', undefined, 'chaos-time');
  const fill = node('div', undefined, 'chaos-clock-fill');
  clock.setAttribute('aria-hidden', 'true');
  label.append(icon(mark), node('span', category));
  heading.append(art, label, clock, node('h2', game.name), node('p', game.instruction), fill);
  return { heading, clock, fill };
}

function activeRound(s) {
  const game = games[s.challenge];
  const scene = node('section', undefined, 'chaos-scene');
  scene.dataset.color = game.color;
  const { heading, clock, fill } = header(s);
  const stage = node('div', undefined, 'chaos-stage');
  const overlay = node('div', undefined, 'chaos-ready');
  const preview = node('strong');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.append(icon(challengeKinds[s.challenge][1]), node('span', game.name, 'chaos-caption'), preview);
  const message = node('p', undefined, 'chaos-message');
  const trace = [];
  let sealed = s.submitted, inFlight = false, fault = '', retryAt = 0;
  const stopped = () => sealed || state.submitted;
  function record(value) {
    const at = elapsed();
    if (stopped() || at < 0 || at > playMs || trace.length >= game.limit) return false;
    trace.push({ at: Math.max(at, trace.at(-1)?.at ?? 0), value });
    mobile.feedback('select');
    return true;
  }
  // Cada acierto o fallo se nota en la mesa, en el oído y en la mano.
  function cheer(tone, target) {
    burst(stage, target, tone, tone === 'good' ? 10 : 7);
    replay(stage, tone === 'good' ? 'chaos-cheer' : 'chaos-hurt');
    mobile.feedback(tone === 'good' ? 'ah-hit' : 'ah-miss');
  }
  function flush() {
    if (!sealed || state.submitted || inFlight || fault || !socket.connected || performance.now() < retryAt) return;
    inFlight = true;
    const { match, round } = s;
    socket.timeout(1300).emit('lock', { match, round, trace }, (error, result) => {
      if (state?.match !== match || state.round !== round || state.phase !== 'play') return;
      if (error) {
        inFlight = false;
        retryAt = performance.now() + 180;
      } else if (!result?.ok && !state.submitted) {
        fault = result?.error || tr('No se pudo registrar el reto.');
      }
    });
  }
  function submit() {
    sealed = true;
    flush();
  }
  const board = makeBoard(s.challenge, s.card, {
    trace, record, submit, now: elapsed,
    good: target => cheer('good', target), bad: target => cheer('bad', target)
  });
  stage.append(board.root, overlay, message);
  scene.append(heading, stage);

  let lastBlocked, lastReady;
  function update() {
    if (state.phase !== 'play' || state.round !== s.round || state.match !== s.match) return;
    const time = elapsed();
    const ready = time < 0;
    const playing = !ready && time <= playMs;
    if (time >= playMs && board.waitForEnd && !sealed && document.visibilityState === 'visible') submit();
    if (time < revealMs - introMs) flush();
    const blocked = !playing || stopped();
    if (blocked !== lastBlocked) {
      board.root.inert = blocked;
      board.root.classList.toggle('chaos-submitted', stopped());
      lastBlocked = blocked;
    }
    if (ready !== lastReady) {
      board.root.classList.toggle('chaos-get-ready', ready);
      overlay.hidden = !ready;
      lastReady = ready;
    }
    if (ready) {
      const prep = String(Math.ceil(-time / 1000));
      if (preview.textContent !== prep) preview.textContent = prep;
    }
    const seconds = Math.ceil(Math.max(0, playMs - time) / 1000);
    const countdown = ready ? tr('En breve') : seconds + ' s';
    if (clock.textContent !== countdown) {
      clock.textContent = countdown;
      clock.classList.toggle('chaos-urgent', !ready && seconds <= 2);
    }
    fill.style.setProperty('--chaos-remaining', String(Math.max(0, 1 - Math.max(0, time) / playMs)));
    const status = fault || (state.submitted ? tr('Registrado · Esperando el resultado')
      : sealed ? tr('Confirmando…') : time > playMs ? tr('Se acabó el tiempo') : '');
    if (message.textContent !== status) message.textContent = status;
    if (playing && !stopped()) board.frame?.(time);
    if (time < revealMs - introMs) frame = requestAnimationFrame(update);
  }
  roundView = {
    update,
    key(event, down) {
      const time = elapsed();
      if (stopped() || time < 0 || time > playMs || event.defaultPrevented
        || event.altKey || event.ctrlKey || event.metaKey
        || event.target.closest('input,textarea,select,dialog') || document.querySelector('dialog[open]')) return;
      if (event.code === 'Space' && board.hold) {
        event.preventDefault();
        if (!event.repeat) board.hold(down);
        return;
      }
      if (!down) return;
      const direction = directionKeys.indexOf(event.key);
      if (direction >= 0 && board.direction) {
        event.preventDefault();
        board.direction(direction);
      } else if (event.code === 'Space' && board.tap && !event.target.closest('button')) {
        event.preventDefault();
        if (!event.repeat) board.tap();
      } else if (board.digit && /^[0-9]$/.test(event.key) && !event.repeat) {
        event.preventDefault();
        board.digit(Number(event.key));
      } else if (board.choice && /^[1-9]$/.test(event.key) && !event.repeat) {
        event.preventDefault();
        board.choice(Number(event.key) - 1);
      }
    }
  };
  return scene;
}

function resultNote(s) {
  const { challenge, card, solution, count } = s;
  const { kind } = games[challenge];
  if (typeof count === 'number') {
    if (challenge === 'dodge') return tr('Chatarra esquivada · ') + count + '/' + card.objects.length;
    if (challenge === 'catch') return tr('Estrellas atrapadas · ') + count + tr('/5 necesarias');
    if (challenge === 'targets') return tr('Dianas · ') + count + tr('/6 necesarias');
    return tr('Bloques con apoyo · ') + count + '/4';
  }
  switch (challenge) {
    case 'color': return solution ? tr('Colores · ') + solution.map(color => colors[color].name).join(' · ') : '';
    case 'math': case 'parity': return solution ? tr('Respuestas · ') + solution.join(' · ') : '';
    case 'opposite': return tr('Direcciones correctas · ') + card.directions.map(direction => arrows[(direction + 2) % 4]).join(' ');
    case 'wire': return tr('Orden · ') + card.order.map(wire => colors[card.wires[wire]].name).join(' → ');
    case 'code': return tr('Código · ') + card.digits.join('');
    case 'cups': return tr('La bola estaba en el vaso ') + (cupsAnswer(card) + 1);
    case 'count': return tr('Destellos · ') + card.count;
    case 'zero': return tr('El cero llegaba a los ') + (card.target / 1000).toFixed(2) + ' s';
  }
  if (!s.attempted && !s.passed) return tr('El tiempo terminó antes de registrar una respuesta.');
  if (!s.passed && ['timing', 'bar', 'rhythm', 'orbit', 'hold'].includes(kind)) return tr('La pulsación quedó fuera de la zona de acierto.');
  return '';
}

function resultPreview(s) {
  const label = node('span', undefined, 'chaos-caption');
  let values;
  if (s.challenge === 'memory') {
    label.textContent = tr('Secuencia correcta');
    values = s.card.sequence;
  }
  if (s.challenge === 'missing' && s.solution) {
    label.textContent = tr('El símbolo que faltaba');
    values = [s.solution];
  }
  if (s.challenge === 'pairs') {
    label.textContent = tr('La pareja');
    const match = s.card.options.find((value, i, all) => all.indexOf(value) !== i);
    values = [match, match];
  }
  if (s.challenge === 'sort') {
    label.textContent = tr('Orden correcto');
    values = s.card.options.slice().sort((a, b) => a - b);
  }
  if (!values) return null;
  const summary = node('div', undefined, 'chaos-review');
  const tiles = node('div', undefined, 'chaos-review-tiles');
  for (const value of values) {
    const slot = node('span', undefined, 'chaos-review-tile');
    slot.setAttribute('aria-label', String(symbolNames[String(value)[0]] ?? value));
    slot.append(tileFace(value));
    tiles.append(slot);
  }
  summary.append(label, tiles);
  return summary;
}

// Los puntos suben de cero en lugar de aparecer de golpe.
function countUp(target, value) {
  if (!value || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const start = performance.now();
  const step = now => {
    const part = Math.min(1, (now - start) / 650);
    target.textContent = '+' + Math.round(value * (1 - (1 - part) ** 3));
    if (part < 1 && target.isConnected) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

function result(s) {
  const panel = node('section', undefined, 'chaos-result game-panel');
  const me = s.players.find(player => player.id === s.me);
  if (s.phase !== 'finished') {
    panel.classList.toggle('chaos-cleared', s.passed === true);
    const mark = node('span', undefined, 'chaos-result-mark');
    mark.append(icon(s.passed ? 'check' : 'bolt'));
    const number = node('span', '+' + (s.points ?? (s.passed ? 100 : 0)), 'chaos-result-points');
    countUp(number, s.points ?? (s.passed ? 100 : 0));
    const info = node('div');
    info.append(node('h2', s.passed ? tr('¡Reto superado!') : tr('Reto fallido')));
    const note = resultNote(s);
    if (note) info.append(node('p', note));
    const breakdown = resultPreview(s);
    if (breakdown) info.append(breakdown);
    panel.append(mark, info, number);
    const footer = node('div', undefined, 'chaos-result-footer');
    footer.append(node('span', 'Total · ' + (me?.score ?? 0) + ' pts'));
    if (s.place) footer.append(node('span', tr('Posición · ') + s.place + (s.tied ? tr(' · Empate') : ''), 'chaos-placement'));
    if (me?.streak > 1) footer.append(node('span', tr('Racha · ') + me.streak + tr(' seguidos'), 'chaos-streak'));
    footer.append(node('span', tr('Preparando el siguiente reto…')));
    panel.append(footer);
    return panel;
  }
  panel.classList.add('chaos-final');
  panel.append(node('h2', tr('Marcador final')));
  const names = s.players.filter(p => s.champions.includes(p.id)).map(p => p.name);
  const headline = s.players.length === 1 ? tr('Tu puntuación')
    : names.length === 1 ? tr('Gana ') + names[0] : names.length ? tr('Empate en cabeza') : tr('Partida completada');
  panel.append(node('p', headline));
  const table = node('ol', undefined, 'chaos-scores');
  [...s.players].sort((a, b) => b.score - a.score).forEach(p => {
    const item = node('li');
    if (s.champions.includes(p.id)) item.classList.add('chaos-champion');
    const detail = node('div', undefined, 'chaos-score-player');
    detail.append(node('strong', p.name));
    if (p.bestStreak) detail.append(node('small', tr('Mejor racha · ') + p.bestStreak));
    item.append(mobile.avatar(p.profile || p), detail, node('b', p.score + ' pts'));
    table.append(item);
  });
  panel.append(table);
  return panel;
}

function roster(s) {
  $('players').replaceChildren(...s.players.map(p => {
    const slot = node('li');
    const info = node('div');
    info.append(node('strong', p.name + (p.id === s.me ? tr(' (tú)') : '')),
      node('small', !p.online ? tr('Sin conexión') : s.phase === 'lobby'
        ? (p.id === s.host ? tr('Anfitrión') : tr('En sala')) : p.score + ' pts'));
    slot.append(mobile.avatar(p.profile || p), info);
    return slot;
  }));
}

function render(s) {
  if (s.serverNow) {
    const estimate = s.serverNow - performance.now();
    serverOffset = s.match === state?.match && Number.isFinite(serverOffset)
      ? Math.max(serverOffset, estimate) : estimate;
  }
  const key = [s.code, s.match, s.round, s.phase, s.matchClosed,
    s.phase !== 'play' && s.host, s.phase === 'finished' && s.players.length].join(':');
  state = s;
  $('home').hidden = true;
  $('room').hidden = false;
  $('room-intro').hidden = s.phase !== 'lobby';
  $('room').classList.toggle('chaos-live', s.phase === 'play' || s.phase === 'result');
  const code = document.querySelector('[data-room-code]');
  if (code.textContent !== s.code) code.textContent = s.code;
  roster(s);
  const score = s.players.find(player => player.id === s.me)?.score ?? 0;
  const status = s.phase === 'lobby' ? tr('Preparad la mesa')
    : s.matchClosed ? tr('Partida cerrada') : tr('Reto ') + s.round + tr(' de ') + s.rounds + ' · ' + score + ' pts';
  if ($('game-status').textContent !== status) $('game-status').textContent = status;
  if (key !== stageKey) {
    stageKey = key;
    stopFrame();
    roundView = null;
    $('scene').replaceChildren(s.phase === 'lobby' ? lobby(s)
      : s.matchClosed ? node('p', tr('Volved a la sala para jugar otra partida.'), 'game-panel')
      : s.phase === 'play' ? activeRound(s) : result(s));
    const controls = $('controls');
    controls.replaceChildren();
    if (s.phase === 'finished' && s.me === s.host) {
      controls.append(button(tr('Volver a la sala'), () => send('reset'), 'primary hab-own-again'));
    }
    if (s.phase === 'play' && !s.matchClosed) {
      mobile.feedback('deal');
      roundView.update();
    }
    if (s.phase === 'result' && s.passed) mobile.feedback('win');
  }
  if (s.phase === 'lobby' && $('chaos-start')) $('chaos-start').disabled = !canStart(s);
}

document.addEventListener('keydown', event => roundView?.key(event, true));
document.addEventListener('keyup', event => roundView?.key(event, false));
socket.on('state', render);
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
