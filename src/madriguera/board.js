import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { button, guide, signed } from './pieces.js';
import { createTable } from './table.js';

// Estado de la sala, asientos y controles. La mesa en sí vive en table.js.
export function createBoard(send, mobile) {
  const $ = id => document.getElementById(id);
  const scene = $('scene'), controls = $('controls'), status = $('game-status'), row = $('players');
  const seats = new Map();
  let state = null, table = null, reading = false;

  function seat(s, player) {
    let item = seats.get(player.id);
    if (!item) {
      item = node('li');
      item.dataset.key = player.id;
      item.append(node('span', undefined, 'mg-face'), node('strong'), node('b', undefined, 'mg-tally'), node('small'));
      seats.set(player.id, item);
    }
    const [face, name, tally, score] = item.children, look = JSON.stringify([player.profile, player.name]);
    if (item.dataset.look !== look) {
      item.dataset.look = look;
      face.replaceChildren(mobile.avatar(player.profile || player));
    }
    name.textContent = player.id === s.me ? tr('Tú') : player.name;
    const bid = s.bids[player.id], open = typeof bid === 'number' && s.phase !== 'bid';
    tally.textContent = s.phase === 'bid' ? bid === undefined ? '…' : '✓' : open ? player.won + '/' + bid : '';
    tally.setAttribute('aria-label', s.phase === 'bid' ? bid === undefined ? tr('Aún no ha apostado') : tr('Ya ha apostado')
      : open ? tr('{won} de {bid}').replace('{won}', player.won).replace('{bid}', bid) + ' ' + tr('bazas') : '');
    score.textContent = player.online ? signed(player.score) : tr('Sin conexión');
    score.setAttribute('aria-label', player.online ? player.score + ' ' + tr('puntos') : tr('Sin conexión'));
    item.className = [player.id === s.actor && 'active', s.taker === player.id && 'mg-taker', !player.online && 'mg-away', s.phase === 'bid' && bid !== undefined && 'mg-ready',
      open && (player.won === bid ? 'mg-exact' : player.won > bid ? 'mg-over' : '')].filter(Boolean).join(' ');
    return item;
  }

  function syncSeats(previous, s) {
    for (const id of seats.keys()) if (!s.players.some(player => player.id === id)) seats.delete(id);
    const items = s.players.map(player => seat(s, player));
    if (items.length !== row.children.length || items.some((item, i) => row.children[i] !== item)) row.replaceChildren(...items);
    const current = seats.get(s.actor);
    if (!current || previous?.actor === s.actor || row.scrollWidth <= row.clientWidth) return;
    row.scrollTo({ left: current.offsetLeft - (row.clientWidth - current.offsetWidth) / 2, behavior: 'smooth' });
  }

  function heading(s, name) {
    if (s.phase === 'lobby') {
      return s.players.length >= 2 && s.players.every(player => player.online) ? tr('Todo listo para jugar') : tr('Esperando a más jugadores…');
    }
    if (s.matchClosed) return tr('Partida cerrada');
    if (s.phase === 'finished') {
      const best = Math.max(...s.players.map(player => player.score)), winners = s.players.filter(player => player.score === best);
      if (winners.length > 1) return tr('Empate') + ': ' + winners.map(player => player.id === s.me ? tr('Tú') : player.name).join(', ');
      return winners[0].id === s.me ? tr('¡Has ganado!') : tr('Victoria de') + ' ' + name(winners[0].id);
    }
    return tr('Ronda') + ' ' + s.round + '/' + s.rounds + (['play', 'take'].includes(s.phase) && s.cards > 1 ? ' · ' + tr('Baza') + ' ' + s.baza + '/' + s.cards : '');
  }

  // El anfitrión elige cuántas rondas se juegan y los demás lo ven en directo.
  function settingsPanel(s) {
    const host = s.host === s.me, panel = node('section', undefined, 'game-panel mg-rules'), choices = node('div', undefined, 'mg-modes');
    choices.setAttribute('role', 'radiogroup');
    choices.setAttribute('aria-label', tr('Rondas'));
    for (const [rounds, title, detail] of [[5, 'Paseo', 'Unos 10 minutos'], [7, 'Noche', 'Unos 20 minutos'], [10, 'Hasta el alba', 'Unos 40 minutos']]) {
      const option = button(undefined, 'mg-mode', () => send('configure', { rounds }));
      option.disabled = !host;
      option.setAttribute('role', 'radio');
      option.setAttribute('aria-checked', String(s.settings.rounds === rounds));
      option.append(node('b', String(rounds)), node('strong', tr(title)), node('small', tr(detail)));
      choices.append(option);
    }
    panel.append(node('h2', tr('Rondas')), choices);
    if (!host) panel.append(node('p', tr('Las elige quien ha creado la sala.'), 'mg-note'));
    return panel;
  }

  function clear() {
    table?.stop();
    state = table = null;
    seats.clear();
    row.replaceChildren();
    scene.replaceChildren();
    controls.replaceChildren();
  }

  function render(s) {
    const previous = state;
    state = s;
    const lobby = s.phase === 'lobby', finished = s.phase === 'finished';
    const name = id => s.players.find(player => player.id === id)?.name || tr('Jugador');

    $('room-intro').hidden = !lobby;
    row.classList.toggle('mg-seats', !lobby);
    if (lobby) {
      seats.clear();
      row.replaceChildren();
    } else syncSeats(previous, s);

    const text = heading(s, name);
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('mg-winner', finished && !s.matchClosed);

    controls.replaceChildren();
    if (s.host === s.me && (lobby || finished)) {
      const start = button(lobby ? tr('Empezar partida') : tr('Volver a la sala'), 'primary', () => send(lobby ? 'start' : 'reset'));
      start.classList.toggle('hab-own-again', finished);
      start.disabled = lobby && !(s.players.length >= 2 && s.players.every(player => player.online));
      controls.append(start);
    }
    if (lobby || s.matchClosed) {
      table?.stop();
      table = null;
      // Conserva el foco de la opción que se acaba de pulsar.
      const focused = [...scene.querySelectorAll('.mg-mode')].indexOf(document.activeElement);
      scene.replaceChildren(...lobby && s.settings ? [settingsPanel(s), guide(reading, open => { reading = open; })] : []);
      if (focused >= 0) scene.querySelectorAll('.mg-mode')[focused]?.focus({ preventScroll: true });
      return;
    }
    const resumed = table?.match === s.match;
    if (!resumed) {
      table?.stop();
      table = createTable(s.match, send, mobile);
      scene.replaceChildren(table.root);
    }
    table.update(s, resumed ? previous : null, name);
  }

  return { render, clear };
}
