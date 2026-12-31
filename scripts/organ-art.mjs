// Los dibujos de Anticuerpos para lo que se escribe al compilar: la puerta del juego, su guía, el lobby y la imagen de los enlaces.
import { draw, drawings, face } from '../src/organos/art.js';

export const organNames = {
  'organ.red': 'Riñón', 'organ.blue': 'Pulmones', 'virus.red': 'Virus rojo', 'virus.green': 'Virus verde', 'medicine.blue': 'Medicina azul',
  'thief.purple': 'Manos largas', 'transplant.purple': 'Cambiazo'
};
const scope = (place, id) => place + '-' + id.replace('.', '-') + '-';
// `place` distingue las copias de una misma página: los degradados se nombran con él.
export const organCard = (id, place) => {
  const [type, color] = id.split('.');
  if (!organNames[id]) throw Error('Falta el nombre de la carta ' + id);
  return `<svg viewBox="0 0 120 168" aria-hidden="true" focusable="false">${draw(scope(place, id), () => face({ type, color }, organNames[id]))}</svg>`;
};
export const organThing = (id, place) => {
  const [type, color] = id.split('.');
  return `<svg viewBox="0 0 100 100" aria-hidden="true" focusable="false">${draw(scope(place, id), drawings[type][color])}</svg>`;
};
export const organPage = html => html
  .replace(/<i data-card="([\w.]+)"><\/i>/g, (_mark, id) => organCard(id, 'hero'))
  .replace(/<i data-art="([\w.]+)"><\/i>/g, (_mark, id) => organThing(id, 'rule'));
