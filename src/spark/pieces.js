import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { back, face } from './art.js';

export const crew = ['robot', 'alien', 'cat', 'octopus', 'duck'];
export const names = {
  surge: 'Sobrecarga', shield: 'Escudo', nope: 'Negativo', turbo: 'Turbo', skip: 'Salto', favor: 'Préstamo',
  shuffle: 'Remolino', radar: 'Radar', robot: 'Robot', alien: 'Alien', cat: 'Gata', octopus: 'Pulpo', duck: 'Pato'
};
export const details = {
  shield: 'Te salva si robas una sobrecarga. Se usa sola.',
  nope: 'Anula la carta de otra persona con el botón «¡Negativo!».',
  turbo: 'Acabas sin robar y la siguiente persona juega dos turnos.',
  skip: 'Acabas un turno sin robar.',
  favor: 'Alguien te da la carta que elija.',
  shuffle: 'Baraja el mazo.',
  radar: 'Ves en secreto las tres próximas cartas.',
  crew: 'Junta dos iguales y roba una carta al azar.'
};
export const aimed = kind => kind === 'favor' || crew.includes(kind);
export const name = kind => tr(names[kind]);

export function button(text, className, click, enabled = true) {
  const item = node('button', text, className);
  item.type = 'button';
  item.disabled = !enabled;
  item.onclick = click;
  return item;
}

// Sin tipo dibuja el reverso.
export function picture(kind) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 120 168');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('focusable', 'false');
  svg.innerHTML = kind ? face(kind) : back();
  return svg;
}

// Una carta con su nombre en la franja inferior.
export function cardFace(kind, className = 'spark-card') {
  const item = node('div', undefined, className);
  item.dataset.kind = kind;
  item.append(picture(kind), node('span', name(kind)));
  return item;
}

// Las defensas primero, luego las acciones y al final los tripulantes, que van por parejas.
const order = ['shield', 'nope', 'turbo', 'skip', 'favor', 'shuffle', 'radar', ...crew];
export const sorted = cards => [...cards].sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.id - b.id);
