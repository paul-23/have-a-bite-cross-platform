import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { back, face } from './art.js';

export const suits = ['Coral', 'Jade', 'Oro', 'Violeta'];
const names = { skip: 'Prohibido', reverse: 'Reversa', draw2: '+2', wild: 'Comodín', wild4: '+4' };

export const cardName = card => [
  names[card.rank] ? tr(names[card.rank]) : String(card.rank), card.suit !== null && tr(suits[card.suit])
].filter(Boolean).join(' · ');

export function button(text, className, click, enabled = true) {
  const item = node('button', text, className);
  item.type = 'button';
  item.disabled = !enabled;
  item.onclick = click;
  return item;
}

// Sin carta dibuja el reverso.
export function picture(card) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 168');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = card ? face(card) : back();
  return svg;
}

// La mano queda ordenada por color y valor. Los comodines van al final.
const order = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 'skip', 'reverse', 'draw2', 'wild', 'wild4'];
const weight = card => (card.suit ?? suits.length) * order.length + order.indexOf(card.rank);
export const sorted = cards => [...cards].sort((a, b) => weight(a) - weight(b) || a.id - b.id);
