import { enableArtworkHover } from '../party/art-motion.js';
import { tableCatalog, families, runes, spectrum, prismBonus } from './catalog.js';
import { creatureColors, motitaShape, prismColors, prismShape, runeColors, runeShape, totemShape } from './figures.js';

enableArtworkHover();

const mobile = window.mobile;
const socket = mobile.connect();
const gameId = document.body.dataset.screen;
const definition = tableCatalog[gameId];
const $ = id => document.getElementById(id);
let session = mobile.savedRoom(), state, pending = false, toastTimer, sceneKey, serverOffset = 0;

function node(tag, value, classes) {
  const item = document.createElement(tag);
  if (value !== undefined) item.textContent = value;
  if (classes) item.className = classes;
  return item;
}

function figure(markup) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 120');
  svg.setAttribute('focusable', 'false');
  svg.setAttribute('aria-hidden', 'true');
  svg.innerHTML = markup;
  return svg;
}

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

function send(event, data = {}, complete) {
  if (pending) return;
  if (!socket.connected) return toast('Reconectando…');
  pending = true;
  socket.timeout(6000).emit(event, { ...data, rev: state?.rev, match: state?.match, round: state?.round }, (error, response) => {
    pending = false;
    if (error || !response?.ok) return toast(response?.error || 'No se pudo completar la acción.');
    if (['draw', 'bank', 'lock', 'decide'].includes(event)) mobile.feedback('select');
    complete?.(response);
  });
}

function action(label, event, data = {}, primary = false, disabled = false) {
  const button = node('button', label, primary ? 'primary' : undefined);
  button.type = 'button';
  button.disabled = disabled;
  button.onclick = () => send(event, data);
  return button;
}

function invitation(code) {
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
  state = session = sceneKey = null;
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  invitation(null);
  $('home').hidden = false;
  $('room').hidden = true;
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
socket.on('closed', error => { reset(); toast(error?.message || error); });
socket.on('disconnect', reason => {
  pending = false;
  if (reason !== 'io client disconnect') toast('Conexión perdida. Reconectando…');
});

function name(s, id) { return s.players.find(player => player.id === id)?.name || 'Jugador'; }

function roster(s) {
  $('players').replaceChildren(...s.players.map(player => {
    const item = node('li', undefined, player.id === s.actor ? 'active' : undefined);
    const info = node('div');
    info.append(node('strong', player.name + (player.id === s.me ? ' (tú)' : '')));
    let detail = 'En sala';
    if (s.phase !== 'lobby') detail = player.score + ' pts' + (s.colors ? ' · ' + player.collected + '/7' : '');
    if (!player.online) detail = 'Sin conexión';
    info.append(node('small', detail));
    item.append(mobile.avatar(player.profile || player), info);
    return item;
  }));
}

function smallCard(label, picture, tint, value, classes = '') {
  const card = node('div', undefined, ('table-card ' + classes).trim());
  card.style.setProperty('--card-tint', tint);
  card.append(node('strong', value, 'table-card-value'), picture, node('span', label, 'table-card-label'));
  return card;
}

function recapRows(s, rows, content) {
  const list = node('ul', undefined, 'table-recap');
  for (const row of rows) {
    const item = node('li', undefined, row.collision || row.bust || row.reason === 'repeat' ? 'table-collision' : undefined);
    item.append(node('strong', name(s, row.id)), node('span', content(row)), node('b', '+' + row.points));
    list.append(item);
  }
  return list;
}

function harvestScene(s) {
  const panel = node('section', undefined, 'game-panel table-stage');
  const collecting = s.phase === 'collect';
  const recent = s.harvest.at(-1);
  if (!collecting) {
    panel.append(node('h2', 'Recuento de motitas'), recapRows(s, s.harvest,
      row => row.reason === 'repeat' ? 'Número repetido' : row.drawn.length + ' cartas guardadas'));
    return panel;
  }
  const yourTurn = s.actor === s.me;
  panel.append(node('h2', yourTurn ? 'Tu turno' : 'Turno de ' + name(s, s.actor)));
  const cards = node('div', undefined, 'table-card-row table-harvest');
  if (s.drawn.length) {
    s.drawn.forEach((value, i) => {
      const family = value % families.length;
      const card = smallCard(families[family], figure(motitaShape(family, creatureColors[family], value)), creatureColors[family], value,
        i === s.drawn.length - 1 ? 'table-deal' : '');
      cards.append(card);
    });
  } else {
    const deck = node('div', 'Mazo', 'table-card table-back');
    deck.prepend(figure(motitaShape(0)));
    cards.append(deck);
  }
  panel.append(cards, node('p', s.drawn.length ? 'En juego · ' + s.available + ' pts' : 'Las cartas aparecerán al robar.', 'table-note'));
  if (recent) {
    const repeated = recent.reason === 'repeat';
    const note = repeated ? ' repitió el ' + recent.drawn.at(-1) + ' y perdió el turno.'
      : ' guardó ' + recent.points + ' puntos.';
    panel.append(node('p', name(s, recent.id) + note, repeated ? 'table-alert table-shake' : 'table-note'));
  }
  if (yourTurn) {
    const controls = node('div', undefined, 'table-actions');
    controls.append(action('Robar carta', 'draw', {}, true),
      action(s.drawn.length ? 'Guardar ' + s.available + ' pts' : 'Plantarse', 'bank', {}, false, !s.drawn.length));
    panel.append(controls);
  }
  return panel;
}

function duelScene(s) {
  const panel = node('section', undefined, 'game-panel table-stage table-arena');
  const preview = s.phase === 'prepare';
  const revealed = s.phase === 'duel';
  const landed = s.dropped.includes(s.me);
  const tie = s.duelWinners.length > 1;
  let heading = preview ? 'Carta boca abajo' : 'Busca tu símbolo gemelo';
  if (!preview && !revealed) {
    const values = Object.values(s.symbols);
    const twin = values.find((value, index) => values.indexOf(value) !== index);
    heading = tie ? 'Empate en el tótem' : s.claimed ? name(s, s.claimed) + ' se lleva el duelo'
      : twin === undefined ? 'No había pareja' : 'El tótem quedó libre';
  }
  panel.append(node('h2', heading));
  const arena = node('div', undefined, 'table-duel');
  const label = preview ? 'Bajar mi carta' : 'Pulsar el tótem';
  const control = action(undefined, 'lock', { move: preview ? 'drop' : 'grab' }, false, preview ? landed : !revealed || s.pressed);
  control.id = 'table-totem';
  control.className = 'table-totem';
  control.setAttribute('aria-keyshortcuts', 'Space');
  control.setAttribute('aria-label', label);
  const image = preview ? figure(runeShape(7)) : figure(totemShape);
  control.append(image, node('strong', preview && landed ? 'Tu carta está en la mesa' : label));
  if (s.duelWinners.length) control.classList.add('table-claimed');
  const cards = node('div', undefined, 'table-duel-cards');
  for (const [seat, player] of s.players.entries()) {
    const value = s.symbols?.[player.id];
    const cell = node('div', undefined, 'table-seat');
    const card = value === undefined
      ? node('div', '✦', 'table-card table-back')
      : smallCard(runes[value], figure(runeShape(value)), runeColors[(seat + s.round) % runeColors.length], undefined, revealed ? 'table-flip' : '');
    if (preview) {
      card.classList.toggle('table-awaiting-drop', !s.dropped.includes(player.id));
      card.classList.toggle('table-deal', s.dropped.at(-1) === player.id);
    }
    if (player.id === s.me) card.classList.add('table-mine');
    cell.append(card, node('span', player.name + (player.id === s.me ? ' (tú)' : '')));
    cards.append(cell);
  }
  arena.append(control, cards);
  panel.append(arena);
  if (preview) panel.append(node('p', s.dropped.length + '/' + s.players.length + ' en la mesa · Revelación simultánea', 'table-note'));
  else if (revealed) {
    const message = s.pressResult === false ? 'Tu pulsación no tenía pareja · −1 punto'
      : s.pressed ? 'Pulsación registrada' : 'En el teclado puedes usar Espacio.';
    panel.append(node('p', message, s.pressResult === false ? 'table-alert' : 'table-note'));
  } else if (tie) panel.append(node('p', '+2 puntos para cada finalista', 'table-note'));
  else if (s.claimed) panel.append(node('p', '+3 puntos', 'table-note'));
  return panel;
}

const powerLabels = { life: 'Vida extra', freeze: 'Bloqueo', triple: 'Roba tres', eco: 'Eco' };
const outLabels = { stay: 'Se plantó', repeat: 'Repetido', freeze: 'Bloqueo' };

function dealScene(s) {
  const panel = node('section', undefined, 'game-panel table-stage');
  const mine = s.actor === s.me;
  const recap = s.phase === 'result';
  const heading = recap ? 'Recuento de la ronda' : mine ? 'Tu turno' : 'Turno de ' + name(s, s.actor);
  panel.append(node('h2', heading), node('p', s.message, 'table-note'));
  const rows = [...s.rows].sort((a, b) => Number(b.id === s.me) - Number(a.id === s.me));
  for (const row of rows) {
    const strip = node('section', undefined, 'deal-row');
    strip.classList.toggle('is-turn', row.id === s.actor);
    strip.classList.toggle('is-out', row.out === 'repeat');
    const info = node('div', undefined, 'deal-info');
    const state = outLabels[row.out] || (row.rainbow ? 'Espectro completo' : '');
    info.append(node('strong', row.id === s.me ? 'Tu fila' : name(s, row.id)),
      node('span', state), node('b', row.points + ' pts'));
    const cards = node('div', undefined, 'deal-cards');
    for (const [index, value] of row.line.entries()) {
      const number = Number.isInteger(value);
      const label = powerLabels[value] ?? value;
      const card = node('div', label, 'deal-card');
      card.style.setProperty('--tone', number ? prismColors[value % 7] : value === 'life' ? '#a4ffcf' : '#ffe394');
      if (number) card.prepend(figure(prismShape('currentColor')));
      else card.classList.add('modifier');
      if (row.out === 'repeat' && index === row.line.length - 1) card.classList.add('duplicate');
      cards.append(card);
    }
    strip.append(info, cards);
    if ((row.id === s.me || recap) && row.out !== 'repeat') {
      const math = [row.base, row.factor > 1 ? '× 2' : '', row.bonus ? '+ ' + row.bonus : '', row.rainbow ? '+ 15' : ''].filter(part => part !== '');
      if (math.length > 1) strip.append(node('small', math.join(' ') + ' = ' + row.points));
    }
    panel.append(strip);
    if (row.id === s.me && mine) {
      const buttons = node('div', undefined, 'table-actions');
      if (s.power) {
        panel.append(node('p', powerLabels[s.power] + ' · Elige a quién afecta', 'table-note'));
        for (const id of s.targets) buttons.append(action(id === s.me ? 'A mí' : name(s, id), 'decide', { move: 'target', targetId: id }));
      } else {
        buttons.append(action('Pedir carta', 'decide', { move: 'hit' }, true),
          action('Plantarme · ' + row.points, 'decide', { move: 'stay' }, false, !row.line.length));
      }
      panel.append(buttons);
    }
  }
  panel.append(node('p', 'Mazo · ' + s.remaining + ' cartas · Meta ' + s.target + ' pts', 'table-note'));
  return panel;
}

const prismPowers = {
  life: { name: 'Vida extra', symbol: '✚', tint: '#bdf7cc',
    effect: 'Descarta automáticamente el primer color repetido que robes.' },
  seal: { name: 'Bloqueo', symbol: '◇', tint: '#d8b5ff',
    effect: 'Protege tu color de un choque, salvo si alguien bloquea ese mismo color.' },
  triple: { name: 'Roba tres', symbol: 'Ⅲ', tint: '#ffe1a3',
    effect: 'Roba tres cartas seguidas. Si repites un color, se corta el robo y pierdes la ronda.' },
  echo: { name: 'Eco', symbol: '+2', tint: '#aee9ff',
    effect: 'Si consigues un color vecino al destacado en el prisma, ganas dos puntos extra.' }
};

function spectrumScene(s) {
  if (s.mode === 'deal') return dealScene(s);
  const panel = node('section', undefined, 'game-panel table-stage');
  const choosing = s.phase === 'choose';
  const committed = s.selection !== undefined;
  panel.append(node('h2', choosing ? 'Tu mano para esta ronda' : 'Revelación de colores'));
  const prism = node('ol', undefined, 'table-spectrum');
  prism.setAttribute('aria-label', 'Tu colección');
  for (const [index, color] of spectrum.entries()) {
    const owned = s.colors.includes(index);
    const shard = node('li', String(index + 1), owned ? 'table-filled' : undefined);
    shard.style.setProperty('--card-tint', prismColors[index]);
    shard.setAttribute('aria-label', color + (owned ? ', conseguido' : ', pendiente'));
    prism.append(shard);
  }
  panel.append(prism);
  if (choosing) {
    const cards = node('div', undefined, 'table-prism-cards');
    const available = s.hand ?? spectrum.map((_, index) => index);
    let seal = false;
    if (s.hand) panel.append(node('p', 'Color destacado · ' + spectrum[s.highlight] + ' gana +3', 'table-note'));
    for (const index of available) {
      const color = spectrum[index];
      const bonus = prismBonus(index, s.highlight, s.power);
      const owned = s.colors.includes(index);
      const points = index + 1 + bonus;
      const pick = action(undefined, 'lock', {}, false, committed || owned);
      pick.onclick = () => send('lock', { color: index, move: seal ? 'seal' : undefined });
      pick.className = 'table-pick';
      pick.classList.toggle('table-picked', s.selection === index);
      pick.setAttribute('aria-label', color + ' · ' + points + ' puntos' + (owned ? ' · conseguido' : ''));
      const justDrawn = s.extra && (s.extra.drawn ?? [s.extra.color]).includes(index) && !s.extra.bust;
      const card = smallCard(color, figure(prismShape(prismColors[index])), prismColors[index], index + 1,
        [bonus ? 'table-bonus' : '', justDrawn ? 'table-deal' : ''].join(' '));
      if (bonus) card.append(node('span', '+' + bonus, 'table-bonus-label'));
      pick.append(card);
      cards.append(pick);
    }
    panel.append(cards);
    const power = prismPowers[s.power];
    if (power && !committed) {
      const row = node('div', undefined, 'table-power');
      const badge = node('div', power.symbol, 'table-power-card');
      badge.setAttribute('aria-hidden', 'true');
      row.style.setProperty('--power-tint', power.tint);
      const content = node('div', undefined, 'table-power-copy');
      content.append(node('strong', power.name));
      const spent = s.power === 'life' && s.extra?.saved;
      const message = node('p', spent ? 'Vida usada. Tu prisma sigue en juego.' : power.effect);
      message.setAttribute('aria-live', 'polite');
      content.append(message);
      if (s.power === 'seal') {
        const button = node('button', 'Activar bloqueo');
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.onclick = () => {
          seal = !seal;
          button.setAttribute('aria-pressed', String(seal));
          button.textContent = seal ? 'Cancelar bloqueo' : 'Activar bloqueo';
          cards.classList.toggle('table-sealing', seal);
          message.textContent = seal ? 'Ahora elige el color que quieres proteger.' : power.effect;
        };
        content.append(button);
      } else if (s.power === 'triple' && !s.extra) {
        content.append(action('Usar Roba tres', 'lock', { move: 'triple' }));
      }
      row.append(badge, content);
      panel.append(row);
    }
    if (s.extra?.drawn?.length > 1) {
      const draws = node('p', 'Del mazo · ' + s.extra.drawn.map(color => spectrum[color]).join(', '), 'table-note');
      panel.append(draws);
    }
    if (!committed) {
      const dec = node('div', undefined, 'table-actions');
      if (s.hand && !s.extra) dec.append(action('Arriesgar una carta', 'lock', { move: 'draw' }, true));
      dec.append(action('Reservarme', 'lock', { color: null }));
      panel.append(dec);
      if (s.hand && !s.extra && s.power !== 'life') panel.append(node('p', 'Si repites un color de tu mano al robar, pierdes esta ronda.', 'table-note'));
    } else if (s.extra?.bust) {
      panel.append(node('p', 'Salió de nuevo ' + spectrum[s.extra.color] + ' · Prisma saturado', 'table-alert table-shake'));
    } else panel.append(node('p', 'Elección sellada', 'table-note'));
  } else {
    panel.append(recapRows(s, s.recap, row => {
      if (row.complete) return 'Prisma completo · ' + spectrum[row.color];
      if (row.bust) return 'Prisma saturado';
      const result = row.color === null ? 'Pasó'
        : (row.collision ? 'Chocó · ' : row.sealed ? 'Protegido · ' : '') + spectrum[row.color];
      return row.saved ? result + ' · Vida extra' : result;
    }));
    if (s.recap.some(row => row.complete)) panel.classList.add('table-prism-flare');
  }
  return panel;
}

function scoreboard(s) {
  const panel = node('section', undefined, 'game-panel table-stage');
  panel.append(node('h2', 'Marcador final'));
  const list = node('ol', undefined, 'table-recap');
  const sorted = [...s.players].sort((a, b) => b.score - a.score);
  const leaders = sorted.filter(player => player.score === sorted[0].score);
  const headline = leaders.length === sorted.length && leaders[0].score <= 0 ? 'Sin ganador'
    : leaders.length === 1 ? 'Gana ' + leaders[0].name : 'Empate en cabeza';
  panel.append(node('p', headline, 'table-note'));
  for (const player of sorted) {
    const row = node('li');
    row.append(node('strong', player.name), node('b', player.score + ' pts'));
    list.append(row);
  }
  panel.append(list);
  return panel;
}

const scenes = { motitas: harvestScene, 'totem-relampago': duelScene, 'espectro-7': spectrumScene };

function clock() {
  if (!state?.deadline) return;
  const seconds = Math.max(0, Math.ceil((state.deadline - performance.now() - serverOffset) / 1000));
  const progress = state.phase === 'choose' ? state.committed + '/' + state.players.length + ' · ' : '';
  const label = 'Ronda ' + state.round + (state.rounds ? '/' + state.rounds : '') + ' · ' + progress + seconds + ' s';
  if ($('game-status').textContent !== label) $('game-status').textContent = label;
}

function render(s) {
  state = s;
  if (s.serverNow) serverOffset = s.serverNow - performance.now();
  $('home').hidden = true;
  $('room').hidden = false;
  document.querySelector('[data-room-code]').textContent = s.code;
  $('room-intro').hidden = s.phase !== 'lobby';
  roster(s);
  clock();
  const key = JSON.stringify([s.match, s.round, s.phase, s.matchClosed, s.host, s.players.length,
    s.players.every(player => player.online), s.drawn?.length, s.harvest?.length, s.selection, s.pressed, s.dropped, s.extra, s.power, s.mode === 'deal' && s.rev]);
  if (sceneKey === key) return;
  sceneKey = key;
  const controls = $('controls');
  controls.replaceChildren();
  if (s.phase === 'lobby') {
    const enough = s.players.length >= definition.min;
    const online = s.players.every(player => player.online);
    $('game-status').textContent = enough ? online ? 'Todo listo para jugar' : 'Esperando conexión' : 'Se necesitan al menos dos jugadores.';
    $('scene').replaceChildren();
    if (s.host === s.me) {
      controls.append(action('Empezar partida', 'start', {}, true, !enough || !online));
      if (gameId === 'espectro-7') controls.append(action('Jugar al modo Prisma', 'start', { mode: 'colors' }, false, !enough || !online));
    }
    return;
  }
  if (s.matchClosed || s.phase === 'finished') {
    $('game-status').textContent = s.matchClosed ? 'Partida cerrada' : 'Partida terminada';
    $('scene').replaceChildren(s.matchClosed ? node('p', 'Alguien salió de la mesa.', 'game-panel') : scoreboard(s));
    if (s.host === s.me) controls.append(action('Volver a la sala', 'reset', {}, true));
    return;
  }
  $('scene').replaceChildren(scenes[gameId](s));
}

document.addEventListener('keydown', event => {
  if (gameId !== 'totem-relampago' || event.code !== 'Space' || event.repeat || event.defaultPrevented
    || event.target.closest('button,a,input,textarea,select,dialog') || document.querySelector('dialog[open]')) return;
  const totem = $('table-totem');
  if (!totem || totem.disabled) return;
  event.preventDefault();
  totem.click();
});
setInterval(clock, 200);
socket.on('state', render);
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
