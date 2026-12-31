import { tr } from '../mobile-utils.js';
import { organName } from './pieces.js';

// Cada frase en cinco casos: tú a alguien, alguien a ti, alguien a alguien, tú a ti y alguien a sí mismo.
const lines = {
  infect: ['Infectas a {b}', '{a} te infecta', '{a} infecta a {b}', 'Te infectas', '{a} se infecta'],
  destroy: ['Destruyes un órgano de {b}', '{a} destruye un órgano tuyo', '{a} destruye un órgano de {b}', 'Destruyes un órgano tuyo', '{a} destruye un órgano suyo'],
  unvaccine: ['Rompes la vacuna de {b}', '{a} rompe tu vacuna', '{a} rompe la vacuna de {b}', 'Rompes tu vacuna', '{a} rompe su vacuna'],
  cure: ['Curas a {b}', '{a} te cura', '{a} cura a {b}', 'Te curas', '{a} se cura'],
  vaccine: ['Vacunas a {b}', '{a} te vacuna', '{a} vacuna a {b}', 'Te vacunas', '{a} se vacuna'],
  immune: ['Blindas a {b}', '{a} te blinda', '{a} blinda a {b}', 'Te blindas', '{a} se blinda'],
  steal: ['Le robas un órgano a {b}', '{a} te roba un órgano', '{a} roba un órgano a {b}'],
  beds: ['Cambias de cuerpo con {b}', '{a} te cambia el cuerpo', '{a} cambia de cuerpo con {b}'],
  place: ['Colocas un órgano', '{a} coloca un órgano'],
  swap: ['Haces un cambiazo', '{a} hace un cambiazo'],
  sneeze: ['Estornudas y contagias', '{a} estornuda y contagia'],
  quarantine: ['Cuarentena: los demás pierden el turno', 'Cuarentena de {a}: los demás pierden el turno'],
  discard: ['Descartas y robas', '{a} descarta y roba']
};
const fill = (text, a, b) => tr(text).replace(/\{([ab])\}/g, (_mark, key) => key === 'a' ? a : b);

// Lo que ha pasado en la última jugada, contado para quien mira.
export function news(s) {
  const { last } = s;
  if (!last || !lines[last.effect]) return s.seq ? '' : tr('Reúne cuatro órganos sanos antes que nadie');
  const name = id => s.players.find(player => player.id === id)?.name ?? tr('Alguien'), target = last.a?.player ?? last.player, me = last.by === s.me, options = lines[last.effect];
  const lone = options.length === 2, kind = lone ? Number(!me) : target === last.by ? (me ? 3 : 4) : me ? 0 : target === s.me ? 1 : 2;
  const parts = [fill(options[kind], name(last.by), name(target))];
  if (last.a && last.effect !== 'swap') parts[0] += ': ' + organName(last.a.color).toLowerCase();
  if (last.effect !== 'quarantine') for (const id of last.skipped) parts.push(id === s.me ? tr('Pierdes el turno') : fill('{a} pierde el turno', name(id)));
  return parts.join('. ');
}
