import { tr } from '../mobile-utils.js';
import { node, figure } from './elements.js';
import { dealScene, closePicker } from './deal.js';
import { enableArtworkHover } from '../party/art-motion.js';
import { tableCatalog, families, runes, spectrum, prismBonus } from './catalog.js';
import { creatureColors, motitaShape, prismColors, prismShape, runeColors, runeStroke, totemShape } from './figures.js';

enableArtworkHover();

const mobile = window.mobile;
const socket = mobile.connect();
const gameId = document.body.dataset.screen;
const definition = tableCatalog[gameId];
const $ = id => document.getElementById(id);
let session = mobile.savedRoom(), state, pending = false, toastTimer, sceneKey, serverOffset = 0;

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

function send(event, data = {}, complete) {
  if (pending) return;
  if (!socket.connected) return toast(tr('Reconectando…'));
  pending = true;
  socket.timeout(6000).emit(event, { ...data, rev: state?.rev, match: state?.match, round: state?.round }, (error, response) => {
    pending = false;
    if (error || !response?.ok) return toast(response?.error || tr('No se pudo completar la acción.'));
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
  closePicker();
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
  mobile.enterRoom(socket, event, Object.fromEntries(new FormData(submission.target)), enter, toast);
};
$('share').onclick = () => mobile.shareRoom(state?.code);
$('leave').onclick = async () => {
  if (await mobile.confirmExit(false)) send('leave', {}, reset);
};

mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('closed', error => { reset(); toast(error?.message || error); });
socket.on('disconnect', reason => {
  pending = false;
  if (state && reason !== 'io client disconnect') mobile.whenDown(socket, () => toast(tr('Conexión perdida. Reconectando…')));
});

function name(s, id) { return s.players.find(player => player.id === id)?.name || tr('Jugador'); }

function roster(s) {
  $('players').replaceChildren(...s.players.map(player => {
    const item = node('li', undefined, player.id === s.actor ? 'active' : undefined);
    const info = node('div');
    info.append(node('strong', player.id === s.me ? tr('Tú') : player.name));
    let detail = tr('En sala');
    if (s.phase !== 'lobby') detail = String(player.score) + (s.colors ? ' · ' + player.collected + '/7' : '');
    if (!player.online) detail = tr('Sin conexión');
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
    const player = s.players.find(entry => entry.id === row.id), detail = content(row), line = node('span');
    line.append(...[detail].flat());
    item.append(mobile.avatar(player?.profile || player || { name: '?' }), node('strong', name(s, row.id)), line, node('b', '+' + row.points));
    list.append(item);
  }
  return list;
}

// Una motita por familia: se encienden al salir y las tres juntas dan cinco puntos.
function familyTrio(drawn) {
  const found = new Set(drawn.map(value => value % families.length)), trio = node('div', undefined, 'mt-trio');
  trio.classList.toggle('is-full', found.size === families.length);
  families.forEach((label, i) => {
    const face = node('span', undefined, found.has(i) ? 'is-on' : undefined);
    face.append(figure(motitaShape(i)));
    trio.append(face);
  });
  trio.append(node('b', '+5'));
  trio.setAttribute('aria-hidden', 'true');
  return trio;
}

function harvestScene(s) {
  const stage = node('section', undefined, 'mt-stage');
  if (s.phase !== 'collect') {
    stage.append(node('h2', tr('Recuento de motitas')), recapRows(s, s.harvest, row => row.drawn.map((value, i) => {
      const chip = node('i', String(value), row.reason === 'repeat' && i === row.drawn.length - 1 ? 'is-repeat' : undefined);
      chip.style.setProperty('--card-tint', creatureColors[value % families.length]);
      return chip;
    })));
    return stage;
  }
  const yours = s.actor === s.me, recent = s.harvest.at(-1);
  stage.classList.toggle('is-mine', yours);
  stage.append(node('h2', yours ? tr('Tu turno') : tr('Turno de ') + name(s, s.actor)));
  const field = node('div', undefined, 'mt-field'), places = s.drawn.length + 1;
  field.dataset.size = places <= 3 ? 'big' : places === 4 ? 'four' : places <= 6 ? 'mid' : 'small';
  s.drawn.forEach((value, i) => {
    const family = value % families.length;
    field.append(smallCard(families[family], figure(motitaShape(family, creatureColors[family], value)), creatureColors[family], value,
      'mt-card' + (i === s.drawn.length - 1 ? ' table-deal' : '')));
  });
  // El mazo también se puede tocar para robar.
  const deck = yours ? action(undefined, 'draw') : node('div');
  deck.className = 'mt-deck';
  if (yours) { deck.tabIndex = -1; deck.setAttribute('aria-hidden', 'true'); }
  deck.append(figure(motitaShape(0)));
  field.append(deck);
  const tally = node('div', undefined, 'mt-tally'), count = node('p');
  count.append(node('strong', String(s.available)), node('span', tr('puntos en juego')));
  tally.append(count, familyTrio(s.drawn));
  stage.append(field, tally);
  if (yours) {
    const controls = node('div', undefined, 'table-actions');
    controls.append(action(tr('Robar carta'), 'draw', {}, true),
      action(s.drawn.length ? tr('Guardar ') + s.available + ' pts' : tr('Plantarse'), 'bank', {}, false, !s.drawn.length));
    stage.append(controls);
  }
  if (recent && !s.drawn.length) {
    const repeated = recent.reason === 'repeat';
    stage.append(node('p', name(s, recent.id) + (repeated ? tr(' repitió el ') + recent.drawn.at(-1) + tr(' y perdió el turno.')
      : tr(' guardó ') + recent.points + tr(' puntos.')), repeated ? 'table-alert table-shake' : 'table-note'));
  }
  return stage;
}

function duelScene(s, before) {
  const stage = node('section', undefined, 'tt-stage');
  const preview = s.phase === 'prepare', revealed = s.phase === 'duel', landed = s.dropped.includes(s.me), tie = s.duelWinners.length > 1;
  const turned = before?.phase !== s.phase || before?.round !== s.round;
  stage.dataset.phase = s.phase;
  let heading = preview ? landed ? tr('Tu carta está en la mesa') : tr('Baja tu carta') : tr('Busca tu símbolo gemelo');
  if (!preview && !revealed) {
    const values = Object.values(s.symbols);
    const twin = values.find((value, index) => values.indexOf(value) !== index);
    heading = tie ? tr('Empate en el tótem') : s.claimed ? name(s, s.claimed) + tr(' se lleva el duelo')
      : twin === undefined ? tr('No había pareja') : tr('El tótem quedó libre');
  }
  const mine = player => player.id === s.me;
  function seat(player, index) {
    const value = s.symbols?.[player.id], own = mine(player), cell = node('div', undefined, 'tt-seat' + (own ? ' is-me' : ''));
    const card = preview && own && !landed ? action(undefined, 'lock', { move: 'drop' }) : node('div');
    card.className = 'tt-card';
    if (value === undefined) {
      card.classList.add('is-back');
      card.append(figure(runeStroke(8)));
      if (!s.dropped.includes(player.id)) card.classList.add(own ? 'is-held' : 'is-empty');
      else if (s.dropped.at(-1) === player.id && before?.dropped?.length !== s.dropped.length) card.classList.add('table-deal');
    } else {
      card.style.setProperty('--tone', runeColors[(index + s.round) % runeColors.length]);
      card.append(figure(runeStroke(value)), node('span', runes[value]));
      if (turned && revealed) card.classList.add('table-flip');
      if (s.duelWinners.includes(player.id)) card.classList.add('is-winner');
    }
    if (card.tagName === 'BUTTON') {
      card.id = 'table-totem';
      card.setAttribute('aria-label', tr('Bajar mi carta'));
      card.setAttribute('aria-keyshortcuts', 'Space');
    }
    const who = node('p');
    who.append(mobile.avatar(player.profile || player), node('strong', own ? tr('Tú') : player.name), node('b', String(player.score)));
    who.classList.toggle('is-away', !player.online);
    cell.append(card, who);
    return cell;
  }
  const rivals = node('div', undefined, 'tt-rivals'), seats = s.players.map(seat), me = s.players.findIndex(mine);
  rivals.dataset.count = s.players.length - 1;
  rivals.append(...seats.filter((_, i) => i !== me));
  const totem = preview ? node('div') : action(undefined, 'lock', { move: 'grab' }, false, !revealed || s.pressed);
  totem.className = 'tt-totem';
  totem.append(figure(totemShape));
  if (!preview) {
    totem.id = 'table-totem';
    totem.setAttribute('aria-label', tr('Pulsar el tótem'));
    totem.setAttribute('aria-keyshortcuts', 'Space');
  }
  totem.classList.toggle('is-live', revealed && !s.pressed);
  totem.classList.toggle('is-claimed', s.duelWinners.length > 0);
  let note = s.dropped.length + '/' + s.players.length + tr(' en la mesa');
  if (revealed) note = s.pressResult === false ? tr('Tu pulsación no tenía pareja · −1 punto') : s.pressed ? tr('Pulsación registrada') : tr('Si alguien tiene tu símbolo, toca el tótem');
  else if (!preview) note = tie ? tr('+2 puntos para cada finalista') : s.claimed ? tr('+3 puntos') : tr('Sin puntos');
  stage.append(node('h2', heading), rivals, totem, seats[me], node('p', note, s.pressResult === false ? 'table-alert' : 'table-note'));
  return stage;
}

const prismPowers = {
  life: { name: tr('Vida extra'), symbol: '✚', tint: '#bdf7cc',
    effect: tr('Descarta automáticamente el primer color repetido que robes.') },
  seal: { name: tr('Bloqueo'), symbol: '◇', tint: '#d8b5ff',
    effect: tr('Protege tu color de un choque, salvo si alguien bloquea ese mismo color.') },
  triple: { name: tr('Roba tres'), symbol: 'Ⅲ', tint: '#ffe1a3',
    effect: tr('Roba tres cartas seguidas. Si repites un color, se corta el robo y pierdes la ronda.') },
  echo: { name: tr('Eco'), symbol: '+2', tint: '#aee9ff',
    effect: tr('Si consigues un color vecino al destacado en el prisma, ganas dos puntos extra.') }
};

function spectrumScene(s) {
  const panel = node('section', undefined, 'table-stage');
  const choosing = s.phase === 'choose';
  const committed = s.selection !== undefined;
  panel.append(node('h2', choosing ? tr('Tu mano para esta ronda') : tr('Revelación de colores')));
  const prism = node('ol', undefined, 'table-spectrum');
  prism.setAttribute('aria-label', tr('Tu colección'));
  for (const [index, color] of spectrum.entries()) {
    const owned = s.colors.includes(index);
    const shard = node('li', String(index + 1), owned ? 'table-filled' : undefined);
    shard.style.setProperty('--card-tint', prismColors[index]);
    shard.setAttribute('aria-label', color + (owned ? tr(', conseguido') : tr(', pendiente')));
    prism.append(shard);
  }
  panel.append(prism);
  if (choosing) {
    const cards = node('div', undefined, 'table-prism-cards');
    const available = s.hand ?? spectrum.map((_, index) => index);
    let seal = false;
    if (s.hand) panel.append(node('p', tr('Color destacado · ') + spectrum[s.highlight] + tr(' gana +3'), 'table-note'));
    for (const index of available) {
      const color = spectrum[index];
      const bonus = prismBonus(index, s.highlight, s.power);
      const owned = s.colors.includes(index);
      const points = index + 1 + bonus;
      const pick = action(undefined, 'lock', {}, false, committed || owned);
      pick.onclick = () => send('lock', { color: index, move: seal ? 'seal' : undefined });
      pick.className = 'table-pick';
      pick.classList.toggle('table-picked', s.selection === index);
      pick.setAttribute('aria-label', color + ' · ' + points + tr(' puntos') + (owned ? tr(' · conseguido') : ''));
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
      const message = node('p', spent ? tr('Vida usada. Tu prisma sigue en juego.') : power.effect);
      message.setAttribute('aria-live', 'polite');
      content.append(message);
      if (s.power === 'seal') {
        const button = node('button', tr('Activar bloqueo'));
        button.type = 'button';
        button.setAttribute('aria-pressed', 'false');
        button.onclick = () => {
          seal = !seal;
          button.setAttribute('aria-pressed', String(seal));
          button.textContent = seal ? tr('Cancelar bloqueo') : tr('Activar bloqueo');
          cards.classList.toggle('table-sealing', seal);
          message.textContent = seal ? tr('Ahora elige el color que quieres proteger.') : power.effect;
        };
        content.append(button);
      } else if (s.power === 'triple' && !s.extra) {
        content.append(action(tr('Usar Roba tres'), 'lock', { move: 'triple' }));
      }
      row.append(badge, content);
      panel.append(row);
    }
    if (s.extra?.drawn?.length > 1) {
      const draws = node('p', tr('Del mazo · ') + s.extra.drawn.map(color => spectrum[color]).join(', '), 'table-note');
      panel.append(draws);
    }
    if (!committed) {
      const dec = node('div', undefined, 'table-actions');
      if (s.hand && !s.extra) dec.append(action(tr('Arriesgar una carta'), 'lock', { move: 'draw' }, true));
      dec.append(action(tr('Reservarme'), 'lock', { color: null }));
      panel.append(dec);
      if (s.hand && !s.extra && s.power !== 'life') panel.append(node('p', tr('Si repites un color de tu mano al robar, pierdes esta ronda.'), 'table-note'));
    } else if (s.extra?.bust) {
      panel.append(node('p', tr('Salió de nuevo ') + spectrum[s.extra.color] + tr(' · Prisma saturado'), 'table-alert table-shake'));
    } else panel.append(node('p', tr('Elección sellada'), 'table-note'));
  } else {
    panel.append(recapRows(s, s.recap, row => {
      if (row.complete) return tr('Prisma completo · ') + spectrum[row.color];
      if (row.bust) return tr('Prisma saturado');
      const result = row.color === null ? tr('Pasó')
        : (row.collision ? tr('Chocó · ') : row.sealed ? tr('Protegido · ') : '') + spectrum[row.color];
      return row.saved ? result + tr(' · Vida extra') : result;
    }));
    if (s.recap.some(row => row.complete)) panel.classList.add('table-prism-flare');
  }
  return panel;
}

function scoreboard(s) {
  const panel = node('section', undefined, 'table-stage');
  panel.append(node('h2', tr('Marcador final')));
  const list = node('ol', undefined, 'table-recap');
  const sorted = [...s.players].sort((a, b) => b.score - a.score);
  const leaders = sorted.filter(player => player.score === sorted[0].score);
  const headline = leaders.length === sorted.length && leaders[0].score <= 0 ? tr('Sin ganador')
    : leaders.length === 1 ? tr('Gana ') + leaders[0].name : tr('Empate en cabeza');
  panel.append(node('p', headline, 'table-note'));
  for (const player of sorted) {
    const row = node('li');
    if (leaders.includes(player) && headline !== tr('Sin ganador')) row.className = 'is-leader';
    row.append(mobile.avatar(player.profile || player), node('strong', player.name), node('b', player.score + ' pts'));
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
  const label = tr('Ronda ') + state.round + (state.rounds ? '/' + state.rounds : '') + ' · ' + progress + seconds + ' s';
  if ($('game-status').textContent !== label) $('game-status').textContent = label;
}

function render(s) {
  const previousState = state;
  state = s;
  if (s.serverNow) serverOffset = s.serverNow - performance.now();
  $('home').hidden = true;
  $('room').hidden = false;
  document.querySelector('[data-room-code]').textContent = s.code;
  $('room-intro').hidden = s.phase !== 'lobby';
  const playingDeal = s.mode === 'deal' && !s.matchClosed && ['deal', 'result'].includes(s.phase);
  const seated = playingDeal || gameId === 'totem-relampago' && ['prepare', 'duel', 'result'].includes(s.phase) && !s.matchClosed;
  $('players').hidden = seated;
  if (!playingDeal) {
    closePicker();
    roster(s);
  }
  clock();
  const key = JSON.stringify([s.match, s.round, s.phase, s.matchClosed, s.host, s.players.length,
    s.players.every(player => player.online), s.drawn?.length, s.harvest?.length, s.selection, s.pressed, s.dropped, s.extra, s.power, playingDeal && [s.rev, s.players.map(player => player.online)]]);
  if (sceneKey === key) return;
  sceneKey = key;
  const previous = document.activeElement?.dataset.dealMove;
  const controls = $('controls');
  controls.replaceChildren();
  if (s.phase === 'lobby') {
    const enough = s.players.length >= definition.min;
    const online = s.players.every(player => player.online);
    $('game-status').textContent = enough ? online ? tr('Todo listo para jugar') : tr('Esperando conexión') : tr('Se necesitan al menos dos jugadores.');
    $('scene').replaceChildren();
    if (s.host === s.me) {
      controls.append(action(tr('Empezar partida'), 'start', {}, true, !enough || !online));
      if (gameId === 'espectro-7') controls.append(action(tr('Jugar al modo Prisma'), 'start', { mode: 'colors' }, false, !enough || !online));
    }
    return;
  }
  if (s.matchClosed || s.phase === 'finished') {
    $('game-status').textContent = s.matchClosed ? tr('Partida cerrada') : tr('Partida terminada');
    $('scene').replaceChildren(s.matchClosed ? node('p', tr('Alguien salió de la mesa.'), 'game-panel') : scoreboard(s));
    if (s.host === s.me) {
      controls.append(action(tr('Volver a la sala'), 'reset', {}, true));
      controls.lastChild.classList.add('hab-own-again');
    }
    return;
  }
  const scene = playingDeal ? dealScene(s, send, previousState) : scenes[gameId](s, previousState);
  $('scene').replaceChildren(scene);
  if (previous === 'hit') $('scene').querySelector('[data-deal-move=hit]')?.focus({ preventScroll: true });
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
