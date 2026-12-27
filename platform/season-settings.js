// Comprueba las temporadas que manda el panel antes de guardarlas. Devuelve solo los campos conocidos.
import { challengeTypes, gifts, overlap } from '../src/rewards.js';
import { gameIds } from './games.js';
import { requireCleanName } from './moderation.js';

const isDate = value => typeof value === 'string' && /^20\d\d-\d\d-\d\d$/.test(value) && new Date(value).toJSON()?.startsWith(value);
const cleanText = value => typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : '';

function readChallenge({ type, target, game } = {}) {
  if (!Object.hasOwn(challengeTypes, type ?? '')) throw Error('Elige el tipo de cada reto.');
  if (!Number.isInteger(target) || target < 1 || target > 500) throw Error('Cada reto necesita un número entre 1 y 500.');
  if (type === 'variety') {
    if (target > gameIds.length) throw Error('No hay tantos juegos distintos.');
    return { type, target };
  }
  if (game && !gameIds.includes(game)) throw Error('Elige un juego de la lista.');
  return { type, target, ...(game ? { game } : {}) };
}

export function readSeasons(list) {
  if (!Array.isArray(list) || list.length > 24) throw Error('Puedes tener hasta 24 temporadas.');
  const seasons = list.map(item => {
    const { id, gift, from, to, yearly, active, challenges } = item || {};
    const name = requireCleanName(cleanText(item?.name));
    if (!name || name.length > 40) throw Error('Ponle a la temporada un nombre de hasta 40 caracteres.');
    if (typeof id !== 'string' || !/^[a-z0-9-]{2,40}$/.test(id)) throw Error('Temporada no válida.');
    if (!Object.hasOwn(gifts, gift ?? '')) throw Error('Elige el premio de la temporada.');
    if (!isDate(from) || !isDate(to) || from > to) throw Error('Revisa las fechas: el final no puede ir antes que el principio.');
    if (Date.parse(to) - Date.parse(from) > 330 * 86_400_000) throw Error('Una temporada puede durar hasta 11 meses.');
    if (!Array.isArray(challenges) || !challenges.length || challenges.length > 6) throw Error('Cada temporada necesita entre 1 y 6 retos.');
    return { id, name, gift, from, to, yearly: yearly === true, active: active === true, challenges: challenges.map(readChallenge) };
  });
  if (new Set(seasons.map(season => season.id)).size !== seasons.length) throw Error('Temporada no válida.');
  // Solo puede haber una en marcha: es la que cuenta las partidas.
  const active = seasons.filter(season => season.active);
  if (active.some((season, i) => active.slice(i + 1).some(other => overlap(season, other)))) {
    throw Error('Hay dos temporadas activas en las mismas fechas. Cambia unas fechas o pausa una de ellas.');
  }
  return seasons;
}
