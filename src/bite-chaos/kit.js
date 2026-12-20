import { tr } from '../mobile-utils.js';
import { icon, symbolColors, symbolNames } from './icons.js';
import { directions, tints } from './microgames.js';

// Piezas compartidas por todos los tableros: botones, gestos y efectos.
export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

export function node(tag, text, classes) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (classes) item.className = classes;
  return item;
}

export function button(text, click, classes) {
  const item = node('button', text, classes);
  item.type = 'button';
  item.onclick = click;
  return item;
}

// En pantallas táctiles responde al levantar el dedo, sin esperar al clic retrasado.
export function bindPress(target, press) {
  let touched = false;
  target.addEventListener('pointerdown', () => { touched = false; });
  target.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary || target.disabled) return;
    const rect = target.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
    touched = true;
    press(event);
  });
  target.onclick = event => {
    if (touched && event.detail > 0) touched = false;
    else press(event);
  };
}

// Para los reflejos cuenta el instante en que el dedo toca la pantalla.
export function bindTap(target, press) {
  target.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || target.disabled) return;
    event.preventDefault();
    press(event);
  });
  target.addEventListener('keydown', event => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      event.preventDefault();
      press(event);
    }
  });
}

// Atajo de teclado: el mismo efecto que tocar.
export function press(target) {
  target?.dispatchEvent(new PointerEvent('pointerdown', { isPrimary: true, button: 0, bubbles: true }));
}

export function gameButton(text, press, classes) {
  const target = button(text, null, classes);
  bindPress(target, press);
  return target;
}

export function arrow(direction) {
  const picture = icon('arrow');
  picture.style.rotate = direction * 90 + 'deg';
  return picture;
}

export function pad(input) {
  const group = node('div', undefined, 'chaos-pad');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', tr('Dirección'));
  for (const index of [0, 1, 2, 3]) {
    const key = gameButton(undefined, () => input(index), 'chaos-control');
    key.setAttribute('aria-label', directions[index]);
    key.append(arrow(index));
    group.append(key);
  }
  return group;
}

export function trackPointer(area, { move, release }) {
  let drag;
  area.classList.add('chaos-swipe');
  area.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    area.setPointerCapture(event.pointerId);
  });
  area.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId) move?.(event, drag);
  });
  area.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const finished = drag;
    drag = null;
    release(event, finished);
  });
  for (const type of ['lostpointercapture', 'pointercancel']) {
    area.addEventListener(type, event => { if (drag?.id === event.pointerId) drag = null; });
  }
}

export function slide(event, start, threshold) {
  const dx = event.clientX - start.x, dy = event.clientY - start.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
}

// Un símbolo con un dígito detrás («◆1») lleva el tono de esa posición.
export function tileFace(value, colored = true) {
  const text = String(value);
  const tinted = text.length === 2 && Object.hasOwn(symbolNames, text[0]) && /\d/.test(text[1]);
  const symbol = tinted ? text[0] : text;
  if (!Object.hasOwn(symbolNames, symbol)) return node('span', text, 'chaos-number');
  const picture = icon(symbol);
  if (colored) picture.style.color = tinted ? tints[text[1]] : symbolColors[symbol];
  return picture;
}

export const faceName = value => symbolNames[String(value)[0]] ?? String(value);

export function slotRow(length) {
  const group = node('div', undefined, 'chaos-slots');
  const slots = Array.from({ length }, (_, i) => node('span', i + 1, 'chaos-slot'));
  group.append(...slots);
  return { group, slots };
}

export function fill(slot, content) {
  slot.replaceChildren(content);
  slot.classList.add('chaos-filled');
}

// Puntos de progreso para los retos de varias rondas.
export function pips(count) {
  const group = node('div', undefined, 'chaos-pips');
  const dots = Array.from({ length: count }, () => node('i'));
  group.append(...dots);
  const mark = (index, state) => {
    dots[index]?.setAttribute('data-state', state);
    dots.forEach((dot, i) => dot.classList.toggle('current', i === index + (state === 'done' ? 1 : 0)));
  };
  dots[0].classList.add('current');
  return { group, mark };
}

export function actionButton(label, hit, glyph) {
  const action = button(undefined, null, 'primary chaos-action');
  bindTap(action, hit);
  action.append(icon(glyph), node('strong', label), node('kbd', tr('Espacio'), 'chaos-space'));
  action.setAttribute('aria-keyshortcuts', 'Space');
  return action;
}

// Repite una animación de clase aunque ya estuviera puesta.
export function replay(element, name) {
  element.classList.remove(name);
  void element.offsetWidth;
  element.classList.add(name);
}

// Estallido de chispas centrado en un elemento, dentro de `host`.
export function burst(host, target, tone = 'good', count = 10) {
  if (still() || !host.isConnected) return;
  const box = host.getBoundingClientRect(), spot = (target ?? host).getBoundingClientRect();
  const blast = node('span', undefined, 'chaos-blast ' + tone);
  blast.style.left = spot.left - box.left + spot.width / 2 + 'px';
  blast.style.top = spot.top - box.top + spot.height / 2 + 'px';
  for (let i = 0; i < count; i++) {
    const bit = node('i');
    bit.style.setProperty('--angle', i * 360 / count + (i % 2) * 11 + 'deg');
    bit.style.setProperty('--reach', 34 + (i % 3) * 14 + 'px');
    blast.append(bit);
  }
  host.append(blast);
  setTimeout(() => blast.remove(), 650);
}
