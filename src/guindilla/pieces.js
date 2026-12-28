import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { back, face, glass } from './art.js';

// Nombre y efecto de cada carta especial.
const cards = {
  more1: ['Ración extra', 'Los demás roban una carta'], more2: ['Ración doble', 'Los demás roban dos cartas'],
  pass: ['Solo olerla', 'Pasas el turno'], skip: ['Salto', 'La siguiente persona pierde el turno'],
  reverse: ['Al revés', 'Cambia el sentido'], set0: ['Olla limpia', 'La olla vuelve a 0'],
  set10: ['Fuego medio', 'La olla se pone a 10'], set21: ['Al rojo vivo', 'La olla se pone a 21'],
  redeal: ['Menú nuevo', 'Se reparten todas las manos otra vez'], bomb: ['Guindilla bomba', 'Pan enseguida o un vaso menos']
};
const order = [0, 1, 2, 3, 4, 5, 6, 7, ...Object.keys(cards)];

export const cardName = ({ rank }) => rank === 0 ? tr('Pan') : typeof rank === 'number' ? tr('Picante') + ' ' + rank : tr(cards[rank][0]);
export const cardEffect = ({ rank }) => rank === 0 ? tr('No pica y apaga la bomba') : typeof rank === 'number' ? tr('Sube la olla') + ' ' + rank : tr(cards[rank][1]);
export const isSpecial = card => typeof card.rank !== 'number';
export const sorted = hand => [...hand].sort((a, b) => order.indexOf(a.rank) - order.indexOf(b.rank) || a.id - b.id);

export function button(text, className, click) {
  const item = node('button', text, className);
  item.type = 'button';
  item.onclick = click;
  return item;
}

export function drawing(markup, viewBox, className) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', viewBox);
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  if (className) svg.setAttribute('class', className);
  svg.innerHTML = markup;
  return svg;
}
// Sin carta dibuja el reverso.
export const picture = card => drawing(card ? face(card, isSpecial(card) ? cardName(card) : '') : back(), '0 0 120 168');

// Fila de vasos. Conserva los que ya hay para que solo se anime el que se acaba de beber.
export function pourGlasses(row, full, all) {
  while (row.children.length > all) row.lastChild.remove();
  while (row.children.length < all) row.append(drawing(glass, '0 0 40 50', 'gd-glass'));
  [...row.children].forEach((item, i) => item.classList.toggle('empty', i >= full));
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', tr('Vasos de leche') + ': ' + full + '/' + all);
}
