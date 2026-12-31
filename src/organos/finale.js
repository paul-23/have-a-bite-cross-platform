import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { organName, thing } from './pieces.js';

const fill = (text, values) => tr(text).replace(/\{(\w+)\}/g, (_mark, key) => values[key]);
const crown = '<svg viewBox="0 0 100 62" aria-hidden="true"><defs><linearGradient id="an-crown" x2="0" y2="1"><stop stop-color="#fff3b0"/><stop offset=".5" stop-color="#ffd13f"/><stop offset="1" stop-color="#e88d12"/></linearGradient></defs>'
  + '<path d="M12 54 5 17 29 32 50 5 71 32 95 17 88 54Q50 63 12 54Z" fill="url(#an-crown)" stroke="#1f1733" stroke-width="3.4" stroke-linejoin="round"/><path d="M14 45Q50 54 86 45" fill="none" stroke="#a8560a" stroke-width="2.6" stroke-linecap="round"/><path d="M20 27 30 38" stroke="#fff" stroke-width="3.4" stroke-linecap="round" opacity=".8"/>'
  + '<g stroke="#1f1733" stroke-width="2.6"><circle cx="5" cy="15" r="5" fill="#ff6d78"/><circle cx="50" cy="7" r="6" fill="#7fd9ff"/><circle cx="95" cy="15" r="5" fill="#9be070"/></g></svg>';

// Quién ha ganado y con qué cuerpo. Se queda arriba hasta la siguiente partida.
export function createFinale(s, mobile) {
  const box = node('section', undefined, 'an-win'), veil = node('div', undefined, 'an-veil'), champions = s.players.filter(player => s.winners.includes(player.id)), mine = s.winners.includes(s.me);
  box.append(node('i', undefined, 'an-rays'));
  const people = node('div', undefined, 'an-champions');
  for (const player of champions) {
    const person = node('div', undefined, 'an-champion'), top = node('span', undefined, 'an-crown');
    top.innerHTML = crown;
    person.append(mobile.avatar(player.profile || player), top);
    people.append(person);
  }
  const title = node('strong', mine ? tr('¡Has ganado!') : fill(champions.length > 1 ? '¡Ganan {name}!' : '¡Gana {name}!', { name: champions.map(player => player.name).join(tr(' y ')) }), 'an-title');
  title.setAttribute('role', 'status');
  box.append(people, title);
  // Los órganos sanos de quien gana, uno a uno.
  const prize = node('div', undefined, 'an-prize'), healthy = champions[0].body.filter(organ => organ.layers[0]?.type !== 'virus');
  prize.setAttribute('role', 'img');
  prize.setAttribute('aria-label', healthy.map(organ => organName(organ.color)).join(', '));
  for (const organ of healthy) {
    const tile = node('span', undefined, 'an-medal ' + organ.color);
    tile.dataset.color = organ.color;
    tile.append(thing('organ', organ.color));
    prize.append(tile);
  }
  if (healthy.length) box.append(prize);
  veil.setAttribute('aria-hidden', 'true');
  return { box, veil, tiles: [...prize.children], champion: champions[0].id };
}
