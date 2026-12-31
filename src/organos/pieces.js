import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { back, colors, draw, drawings, face, specials } from './art.js';

const organNames = { red: 'Riñón', green: 'Intestinos', blue: 'Pulmones', yellow: 'Ojo', wild: 'Célula madre' };
const names = {
  virus: { red: 'Virus rojo', green: 'Virus verde', blue: 'Virus azul', yellow: 'Virus amarillo', wild: 'Virus multicolor' },
  medicine: { red: 'Medicina roja', green: 'Medicina verde', blue: 'Medicina azul', yellow: 'Medicina amarilla', wild: 'Medicina multicolor' },
  transplant: 'Cambiazo', thief: 'Manos largas', contagion: 'Estornudo', glove: 'Cuarentena', error: 'Camillas cruzadas'
};
export const effects = {
  transplant: 'Cambia de sitio dos órganos de personas distintas. Los inmunes no se mueven.',
  thief: 'Roba un órgano que no tengas. Los inmunes no se dejan.',
  contagion: 'Pasa tus virus a órganos limpios de los rivales y del mismo color.',
  glove: 'Los rivales tiran su mano y pierden el próximo turno.',
  error: 'Cambia tu cuerpo entero por el de un rival, con los inmunes incluidos.'
};
export const organName = color => tr(organNames[color]);
export const cardName = ({ type, color }) => type === 'organ' ? organName(color) : tr(names[type][color] ?? names[type]);
// Qué hace una capa de virus o medicina sobre un órgano que ya lleva otras.
export function outcome(type, organ) {
  const [layer] = organ.layers;
  if (type === 'virus') return !layer ? 'infect' : layer.type === 'virus' ? 'destroy' : 'unvaccine';
  return !layer ? 'vaccine' : layer.type === 'virus' ? 'cure' : 'immune';
}
export const chips = {
  place: 'Colocar', infect: 'Infectar', destroy: 'Destruir', unvaccine: 'Romper', cure: 'Curar', vaccine: 'Vacunar', immune: 'Blindar',
  steal: 'Robar', pick: 'Elegir', swap: 'Cambiar', sneeze: 'Contagiar', beds: 'Cambiar cuerpos'
};

export function button(text, className, click) {
  const item = node('button', text, className);
  item.type = 'button';
  if (click) item.onclick = click;
  return item;
}

const svgNS = 'http://www.w3.org/2000/svg';
function svg(viewBox, className) {
  const item = document.createElementNS(svgNS, 'svg');
  item.setAttribute('viewBox', viewBox);
  item.setAttribute('aria-hidden', 'true');
  item.setAttribute('focusable', 'false');
  if (className) item.setAttribute('class', className);
  return item;
}
// Cada dibujo se escribe una sola vez en la página; las cartas y los órganos lo reutilizan.
let sprite;
function use(id, box, className, art) {
  if (!sprite?.isConnected) {
    sprite = svg('0 0 1 1', 'an-sprite');
    document.body.append(sprite);
  }
  if (!sprite.querySelector('#' + id)) {
    const symbol = document.createElementNS(svgNS, 'symbol');
    symbol.id = id;
    symbol.setAttribute('viewBox', box);
    symbol.setAttribute('overflow', 'visible');
    symbol.innerHTML = draw(id + '-', art);
    sprite.append(symbol);
  }
  const item = svg(box, className), copy = document.createElementNS(svgNS, 'use');
  copy.setAttribute('href', '#' + id);
  item.append(copy);
  return item;
}
export const thing = (type, color, className) => use(`an-${type}-${color}`, '0 0 100 100', className, drawings[type][color]);
// Sin carta dibuja el reverso.
export const picture = card => card
  ? use(`an-card-${card.type}-${card.color}`, '0 0 120 168', 'an-picture', () => face(card, cardName(card), tr('¡ACHÍS!')))
  : use('an-back', '0 0 120 168', 'an-picture', back);
export const mark = (kind, className) => {
  const item = svg('0 0 20 20', className), path = document.createElementNS(svgNS, 'path');
  path.setAttribute('d', { plus: 'M10 4.5V15.5M4.5 10H15.5', lock: 'M5.5 9.5H14.5V16H5.5ZM7.3 9.5V7a2.7 2.7 0 0 1 5.4 0V9.5', check: 'M4.5 10.5 8.5 14.5 15.5 6', close: 'M5.5 5.5 14.5 14.5M14.5 5.5 5.5 14.5' }[kind]);
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', kind === 'lock' ? '2.2' : '3.2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  item.append(path);
  return item;
};

// Todas las cartas especiales, dibujadas y explicadas.
export function guide() {
  const list = node('ul', undefined, 'an-guide');
  for (const type of specials) {
    const card = { type, color: 'purple' }, item = node('li'), text = node('div');
    text.append(node('strong', cardName(card)), node('p', tr(effects[type])));
    item.append(picture(card), text);
    list.append(item);
  }
  return list;
}
export { colors };
