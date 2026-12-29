import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { button, guide, pourGlasses } from './pieces.js';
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
      const info = node('div');
      info.append(node('strong'), node('span', undefined, 'gd-mini'));
      item.append(node('span', undefined, 'gd-face'), info, node('b', undefined, 'gd-count'));
      seats.set(player.id, item);
    }
    const [face, info, count] = item.children, look = JSON.stringify([player.profile, player.name]);
    if (item.dataset.look !== look) {
      item.dataset.look = look;
      face.replaceChildren(mobile.avatar(player.profile || player));
      info.firstChild.textContent = player.name;
    }
    pourGlasses(info.lastChild, player.glasses, s.settings.glasses);
    const waiting = s.waiting.includes(player.id), out = !player.glasses;
    count.textContent = !player.online ? tr('Sin conexión') : out ? tr('Fuera') : waiting ? tr('¡Pan!') : player.count;
    if (player.online && !out && !waiting) count.setAttribute('aria-label', player.count + ' ' + tr(player.count === 1 ? 'carta' : 'cartas'));
    else count.removeAttribute('aria-label');
    item.className = [player.id === s.actor && 'active', waiting && 'gd-called', out && 'gd-out', !player.online && 'gd-away', player.id === s.me && 'gd-me',
      s.phase === 'play' && player.count === 1 && !out && 'gd-last'].filter(Boolean).join(' ');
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
      return s.players.length >= 2 && s.players.every(player => player.online)
        ? tr('Todo listo para jugar') : tr('Esperando a más jugadores…');
    }
    if (s.matchClosed) return tr('Partida cerrada');
    if (s.phase === 'finished') return s.winner === s.me ? tr('¡Has ganado!') : tr('Victoria de') + ' ' + name(s.winner);
    if (s.phase === 'bomb') return tr('¡Guindilla bomba!');
    if (s.phase === 'pause') return tr('Fin de la mano');
    return (s.direction === 1 ? '↻  ' : '↺  ') + (s.actor === s.me ? tr('Tu turno') : tr('Turno de') + ' ' + name(s.actor));
  }

  // El anfitrión elige con cuántos vasos se juega y los demás lo ven en directo.
  function settingsPanel(s) {
    const host = s.host === s.me, panel = node('section', undefined, 'game-panel gd-rules');
    panel.append(node('h2', tr('Reglas de la partida')));
    const choices = node('div', undefined, 'gd-modes');
    choices.setAttribute('role', 'radiogroup');
    choices.setAttribute('aria-label', tr('Vasos de leche'));
    for (const [glasses, title, detail] of [[5, 'Cinco vasos', 'La partida completa.'], [3, 'Tres vasos', 'Para una ronda rápida.']]) {
      const option = button(undefined, 'gd-mode', () => send('configure', { glasses }));
      const picture = node('span', undefined, 'gd-mini');
      pourGlasses(picture, glasses, glasses);
      picture.setAttribute('aria-hidden', 'true');
      option.disabled = !host;
      option.setAttribute('role', 'radio');
      option.setAttribute('aria-checked', String(s.settings.glasses === glasses));
      option.append(picture, node('strong', tr(title)), node('small', tr(detail)));
      choices.append(option);
    }
    panel.append(choices);
    if (!host) panel.append(node('p', tr('Las elige quien ha creado la sala.'), 'gd-note'));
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
    row.classList.toggle('gd-seats', !lobby);
    if (lobby) {
      seats.clear();
      row.replaceChildren();
    } else syncSeats(previous, s);

    const text = heading(s, name);
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('gd-winner', finished && !s.matchClosed);
    status.classList.toggle('gd-mine', s.phase === 'play' && s.actor === s.me);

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
      const focused = [...scene.querySelectorAll('.gd-mode')].indexOf(document.activeElement);
      scene.replaceChildren(...lobby && s.settings ? [settingsPanel(s), guide(reading, open => { reading = open; })] : []);
      if (focused >= 0) scene.querySelectorAll('.gd-mode')[focused]?.focus({ preventScroll: true });
      return;
    }
    const resumed = table?.match === s.match;
    if (!resumed) {
      table?.stop();
      table = createTable(s.match, send, mobile.feedback);
      scene.replaceChildren(table.root);
    }
    table.update(s, resumed ? previous : null, name);
  }

  return { render, clear };
}
