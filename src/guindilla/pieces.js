import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { back, face, glass } from './art.js';

// Nombre, efecto y rótulo de cada carta especial.
const cards = {
  more1: ['Ración extra', 'Los demás roban una carta', 'Otros roban 1'], more2: ['Ración doble', 'Los demás roban dos cartas', 'Otros roban 2'],
  pass: ['Solo olerla', 'Pasas el turno', 'Paso'], skip: ['Salto', 'La siguiente persona pierde el turno', 'Salta turno'],
  reverse: ['Al revés', 'Cambia el sentido', 'Cambia sentido'], set0: ['Olla limpia', 'La olla vuelve a 0', 'Olla a 0'],
  set10: ['Fuego medio', 'La olla se pone a 10', 'Olla a 10'], set21: ['Al rojo vivo', 'La olla se pone a 21', 'Olla a 21'],
  redeal: ['Menú nuevo', 'Se reparten todas las manos otra vez', 'Reparte todo'], bomb: ['Guindilla bomba', 'Los demás echan pan o beben un vaso', 'Pan o bebes']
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
export const picture = card => drawing(card ? face(card, isSpecial(card) ? tr(cards[card.rank][2]) : '') : back(), '0 0 120 168');

// Todas las cartas con efecto, dibujadas y explicadas.
export function guide(open, toggled) {
  const box = node('details', undefined, 'gd-guide'), list = node('ul');
  box.append(node('summary', tr('Qué hace cada carta')), list);
  for (const rank of [...Object.keys(cards), 0]) {
    const card = { rank }, item = node('li'), text = node('div');
    text.append(node('strong', cardName(card)), node('span', cardEffect(card)));
    item.append(picture(card), text);
    list.append(item);
  }
  box.open = open;
  box.ontoggle = () => toggled?.(box.open);
  return box;
}

// Fila de vasos. Conserva los que ya hay para que solo se anime el que se acaba de beber.
export function pourGlasses(row, full, all) {
  while (row.children.length > all) row.lastChild.remove();
  while (row.children.length < all) row.append(drawing(glass, '0 0 40 50', 'gd-glass'));
  [...row.children].forEach((item, i) => item.classList.toggle('empty', i >= full));
  row.setAttribute('role', 'img');
  row.setAttribute('aria-label', tr('Vasos de leche') + ': ' + full + '/' + all);
}
