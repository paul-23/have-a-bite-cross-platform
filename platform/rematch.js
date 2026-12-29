// Al acabar una partida, la misma mesa puede repetir o pasar a otro juego sin crear otra sala ni volver a repartir el código.
import { gameSeo } from '../src/seo.js';
import { adultGames, gameIds } from './games.js';

const returning = { frases: 'restartGame', stop: 'restart' };
const starting = { frases: 'startGame', simbolos: 'restart' };
// Lo que quien manda eligió al empezar y no se queda guardado en los ajustes de la sala.
const remembered = ['size', 'minutes', 'mode'];

export const backEvent = (gameId, game) => returning[gameId] ?? (game.actions.reset ? 'reset' : null);

export function rememberStart(room, data) {
  const kept = remembered.filter(key => typeof data[key] === 'number' || typeof data[key] === 'string' && data[key].length < 20);
  room.startWith = Object.fromEntries(kept.map(key => [key, data[key]]));
}

// Los votos son de la partida que acaba de terminar: con la siguiente ya no valen.
export function votesOf(room) {
  if (!room.again || room.again.match !== room.match?.id) return {};
  const present = new Set(room.players.map(player => player.id));
  return Object.fromEntries(Object.entries(room.again.votes).filter(([id]) => present.has(id)));
}

export function castVote(room, player, choice) {
  const votes = votesOf(room);
  if (choice) votes[player.id] = choice;
  else delete votes[player.id];
  room.again = { match: room.match?.id, votes };
}

// A qué ha dicho que sí toda la gente que sigue conectada.
export function agreed(room) {
  const votes = votesOf(room), present = room.players.filter(player => player.online);
  const [first] = present;
  return first && votes[first.id] && present.every(player => votes[player.id] === votes[first.id]) ? votes[first.id] : null;
}

// Juegos a los que puede pasar esta mesa tal como está: caben, están activos y todo el mundo puede verlos.
export function nextGames(gameId, people, { enabled, order = [], adult }) {
  const place = id => (order.indexOf(id) + 1 || order.length + 1);
  return gameIds.filter(id => id !== gameId && enabled(id) && (adult || !adultGames.has(id))
    && people >= gameSeo[id].min && people <= gameSeo[id].max).sort((a, b) => place(a) - place(b));
}

// Vuelve a empezar con los mismos ajustes. Si falta alguien por volver, la mesa se queda en su sala de espera.
export function playAgain(gameId, game, room, now) {
  const host = room.players.find(player => player.id === (room.host ?? room.hostId));
  const run = (event, data = {}) => game.actions[event](room, host, { ...data, rev: room.rev }, now);
  const back = backEvent(gameId, game);
  if (back) run(back);
  try {
    run(starting[gameId] ?? 'start', room.startWith);
    return 'start';
  } catch (error) {
    if (!back) throw error;
    return back;
  }
}

// Sienta en la sala nueva a quien ya estaba en la mesa. Cada juego recorta los nombres a su medida: si dos chocan, se numeran.
export function seat(join, name) {
  try { return join(name); } catch (error) {
    for (let n = 2; n < 10; n++) {
      try { return join(name.slice(0, 15).trim() + ' ' + n); } catch { /* Se prueba con el siguiente. */ }
    }
    throw error;
  }
}
