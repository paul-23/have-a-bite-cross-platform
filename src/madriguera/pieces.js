import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { back, face } from './art.js';

const suits = { seta: 'Setas', bellota: 'Bellotas', helecho: 'Helechos', luna: 'Lunas' };
const beasts = {
  zorro: ['Zorro', 'Gana a todo menos a la víbora'], erizo: ['Erizo', 'Gana a los números y a la víbora'],
  vibora: ['Víbora', 'Gana a los números y al zorro'], zarigueya: ['Zarigüeya', 'Tú eliges: como un erizo o como la niebla'],
  niebla: ['Niebla', 'No gana nunca']
};
const suitOrder = Object.keys(suits), beastOrder = ['niebla', 'zarigueya', 'vibora', 'erizo', 'zorro'];

export const suitName = suit => tr(suits[suit]);
export const cardName = card => card.kind ? tr(beasts[card.kind][0]) : tr(suits[card.suit]) + ' ' + card.rank;
export const cardEffect = card => card.kind ? tr(beasts[card.kind][1]) : card.suit === 'luna' ? tr('La luna gana a los otros palos') : '';
const place = card => card.kind ? 1000 + beastOrder.indexOf(card.kind) : suitOrder.indexOf(card.suit) * 100 + card.rank;
export const sorted = hand => [...hand].sort((a, b) => place(a) - place(b) || a.id - b.id);

export const signed = value => String(value).replace('-', '−');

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
export const picture = card => drawing(card ? face(card, card.kind ? cardName(card) : '') : back(), '0 0 120 168');

// Quién gana a quién, con sus dibujos.
export function guide(open, toggled) {
  const box = node('details', undefined, 'mg-guide'), list = node('ul');
  box.append(node('summary', tr('Qué gana a qué')), list);
  const row = (card, title, detail) => {
    const item = node('li'), text = node('div');
    text.append(node('strong', title), node('span', detail));
    item.append(picture(card), text);
    list.append(item);
  };
  for (const kind of [...beastOrder].reverse()) row({ kind }, tr(beasts[kind][0]), tr(beasts[kind][1]));
  row({ suit: 'luna', rank: 7 }, tr('Lunas'), tr('La luna gana a los otros palos'));
  row({ suit: 'seta', rank: 7 }, tr('Setas, bellotas y helechos'), tr('Gana la más alta del palo con el que se empieza'));
  box.open = open;
  box.ontoggle = () => toggled?.(box.open);
  return box;
}
