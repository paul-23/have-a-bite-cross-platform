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
    const playing = s.phase === 'play';
    const item = node('li', undefined, playing && player.id === s.actor ? 'active' : '');
    item.dataset.key = player.id;
    const info = node('div');
    info.append(node('strong', player.name + (s.me === player.id ? tr(' (tú)') : '')));
    const detail = s.phase === 'lobby' ? tr('En sala') : player.count + ' ' + tr(player.count === 1 ? 'carta' : 'cartas');
    info.append(node('small', player.online ? detail : tr('Sin conexión')));
    item.append(mobile.avatar(player.profile || player), info);
    if (playing && ['called', 'open'].includes(player.alert)) {
      item.classList.add('ultima-' + player.alert);
      item.append(node('b', player.alert === 'called' ? tr('¡Última!') : tr('¡No ha cantado!'), 'ultima-tag'));
    }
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
        ? tr('Todo listo para jugar') : tr('Esperando a más jugadores…');
    }
    if (s.matchClosed) return tr('Partida cerrada');
    if (s.phase === 'finished') return s.winner === s.me ? tr('¡Has ganado!') : tr('Victoria de') + ' ' + name(s.winner);
    return (s.direction === 1 ? '↻  ' : '↺  ') + (s.actor === s.me ? tr('Tu turno') : tr('Turno de') + ' ' + name(s.actor));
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
    seats.classList.toggle('ultima-seats', !lobby);
    seats.replaceChildren(...s.players.map(player => seat(s, player)));
    seats.scrollLeft = scrollLeft;
    followTurn(previous, s);

    const text = heading(s, name);
    if (status.textContent !== text) status.textContent = text;
    status.classList.toggle('ultima-winner', finished && !s.matchClosed);
    status.classList.toggle('ultima-mine', s.phase === 'play' && s.actor === s.me);

    controls.replaceChildren();
    if (s.host === s.me && (lobby || finished)) {
      const ready = !lobby || s.players.length >= 2 && s.players.every(player => player.online);
      controls.append(button(lobby ? tr('Empezar partida') : tr('Volver a la sala'), 'primary',
        () => send(lobby ? 'start' : 'reset'), ready));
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
