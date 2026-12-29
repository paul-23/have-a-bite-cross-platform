import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { button } from './pieces.js';
import { createTable } from './table.js';

// Estado de la sala, asientos y controles. La mesa en sí vive en table.js.
export function createBoard(send, mobile) {
  const $ = id => document.getElementById(id);
  const scene = $('scene'), controls = $('controls'), status = $('game-status'), seats = $('players');
  let state = null, table = null;

  function seat(s, player) {
    const playing = s.phase === 'play', active = playing && player.id === s.actor;
    const item = node('li', undefined, [active && 'active', player.out && 'spark-out'].filter(Boolean).join(' '));
    item.dataset.key = player.id;
    const info = node('div');
    info.append(node('strong', player.name + (s.me === player.id ? tr(' (tú)') : '')));
    const detail = s.phase === 'lobby' ? tr('En sala') : player.out ? tr('Fuera de la nave')
      : player.count + ' ' + tr(player.count === 1 ? 'carta' : 'cartas');
    info.append(node('small', player.online ? detail : tr('Sin conexión')));
    item.append(mobile.avatar(player.profile || player), info);
    if (active && s.turns > 1) item.append(node('b', '×' + s.turns, 'spark-tag'));
    return item;
  }

  function followTurn(previous, s) {
    const current = seats.querySelector('.active');
    if (!current || previous?.actor === s.actor || seats.scrollWidth <= seats.clientWidth) return;
    const row = seats.getBoundingClientRect(), box = current.getBoundingClientRect();
    seats.scrollLeft += box.left - row.left - (row.width - box.width) / 2;
  }

  function heading(s, name) {
    if (s.phase === 'lobby') {
      return s.players.length >= 2 && s.players.every(player => player.online)
        ? tr('Todo listo para despegar') : tr('Esperando a más jugadores…');
    }
    if (s.matchClosed) return tr('Partida cerrada');
    if (s.phase === 'finished') return s.winner === s.me ? tr('¡Sigues a bordo! Has ganado') : tr('Victoria de') + ' ' + name(s.winner);
    const extra = s.turns > 1 ? ' · ' + tr('2 turnos') : '';
    return (s.actor === s.me ? tr('Tu turno') : tr('Turno de') + ' ' + name(s.actor)) + extra;
  }

  function clear() {
    state = table = null;
    scene.replaceChildren();
    controls.replaceChildren();
  }

  function render(s) {
    const previous = state;
    state = s;
    const lobby = s.phase === 'lobby', finished = s.phase === 'finished';
    const name = id => s.players.find(player => player.id === id)?.name || tr('Jugador');

    $('room-intro').hidden = !lobby;
    const { scrollLeft } = seats;
    seats.classList.toggle('spark-seats', !lobby);
    seats.replaceChildren(...s.players.map(player => seat(s, player)));
    seats.scrollLeft = scrollLeft;
    followTurn(previous, s);

    const text = heading(s, name);
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('spark-winner', finished && !s.matchClosed);
    status.classList.toggle('spark-mine', s.phase === 'play' && s.actor === s.me);

    controls.replaceChildren();
    if (s.host === s.me && (lobby || finished)) {
      const ready = !lobby || s.players.length >= 2 && s.players.every(player => player.online);
      controls.append(button(lobby ? tr('Empezar partida') : tr('Volver a la sala'), 'primary',
        () => send(lobby ? 'start' : 'reset'), ready));
      controls.lastChild.classList.toggle('hab-own-again', finished);
    }
    if (lobby || s.matchClosed) {
      table = null;
      scene.replaceChildren();
      return;
    }
    const resumed = table?.match === s.match;
    if (!resumed) {
      table = createTable(s.match, send, mobile.feedback);
      scene.replaceChildren(table.root);
    }
    table.update(s, resumed ? previous : null, name);
  }

  return { render, clear };
}
