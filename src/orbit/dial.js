import { tr } from '../mobile-utils.js';
import { make } from '../party/dom.js';
import { bands } from './rules.js';

// Todo parte del mismo centro. El valor 0 está a −120° de las doce y el 100, a 120°.
const center = { x: 200, y: 188 }, track = 132, reach = 120;
export const angleOf = value => value * 2.4 - reach;
const point = (angle, radius) => {
  const radians = (angle - 90) * Math.PI / 180;
  return [center.x + radius * Math.cos(radians), center.y + radius * Math.sin(radians)];
};
const at = (angle, radius) => point(angle, radius).map(n => n.toFixed(2)).join(' ');
const arc = (from, to, radius = track) => `M${at(from, radius)}A${radius} ${radius} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to, radius)}`;

// Lo que no cambia nunca se escribe una sola vez.
const ticks = Array.from({ length: 41 }, (_, i) => {
  const angle = i * 6 - reach;
  return `M${at(angle, 111)}L${at(angle, i % 10 ? i % 2 ? 107 : 104 : 99)}`;
}).join('');
const numbers = [0, 25, 50, 75, 100].map(value => {
  const [x, y] = point(angleOf(value), 86);
  return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}">${value}</text>`;
}).join('');
const stars = [[128, 150, 1.2], [262, 128, 1.5], [160, 112, .9], [236, 236, 1.1], [150, 226, 1.4], [277, 196, 1], [226, 104, .8], [120, 196, .9]]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('');
const face = `<defs>
    <linearGradient id="ob-spectrum" gradientUnits="userSpaceOnUse" x1="68" y1="0" x2="332" y2="0"><stop stop-color="#5fd8ff"/><stop offset=".5" stop-color="#a08bff"/><stop offset="1" stop-color="#ff8ec7"/></linearGradient>
    <radialGradient id="ob-space" cx=".5" cy=".42" r=".6"><stop stop-color="#3b2f77"/><stop offset="1" stop-color="#171336"/></radialGradient>
    <radialGradient id="ob-planet" cx=".34" cy=".28" r=".85"><stop stop-color="#cfc2ff"/><stop offset=".5" stop-color="#7f68dc"/><stop offset="1" stop-color="#3b2a86"/></radialGradient>
    <linearGradient id="ob-beam" gradientUnits="userSpaceOnUse" x1="0" y1="${center.y}" x2="0" y2="${center.y - track}"><stop stop-color="#d8ffb0" stop-opacity="0"/><stop offset="1" stop-color="#d8ffb0"/></linearGradient>
  </defs>
  <g class="ob-ring"><circle cx="${center.x}" cy="${center.y}" r="158"/><circle class="ob-moon" cx="${center.x}" cy="${center.y - 158}" r="4.5"/></g>
  <circle cx="${center.x}" cy="${center.y}" r="150" class="ob-shell"/>
  <circle cx="${center.x}" cy="${center.y}" r="115" fill="url(#ob-space)"/>
  <g class="ob-stars">${stars}</g>
  <path d="${arc(-reach, reach)}" class="ob-track"/>
  <path d="${ticks}" class="ob-ticks"/>`;
const needle = `<g class="ob-needle"><path d="M${center.x - 13} ${center.y}L${center.x - 2} ${center.y - 116}h4L${center.x + 13} ${center.y}z" fill="url(#ob-beam)"/>
  <circle class="ob-knob-halo" cx="${center.x}" cy="${center.y - track}" r="21"/><circle class="ob-knob" cx="${center.x}" cy="${center.y - track}" r="13"/><circle class="ob-knob-core" cx="${center.x}" cy="${center.y - track}" r="4.5"/></g>`;
const planet = `<g class="ob-planet"><circle cx="${center.x}" cy="${center.y}" r="37" fill="url(#ob-planet)"/>
  <path d="M${center.x - 33} ${center.y - 12}q30 11 64-3M${center.x - 35} ${center.y + 13}q36 12 68-2" fill="none" stroke="#fff" stroke-opacity=".16" stroke-width="5" stroke-linecap="round"/>
  <text class="ob-value" x="${center.x}" y="${center.y + 10}"></text></g>`;

// Franjas de puntos alrededor del objetivo, recortadas en los extremos del dial.
function zone(target) {
  let inner = 0;
  const parts = bands.map(({ within, points }, i) => {
    const outer = within + .5, sides = inner ? [[target - outer, target - inner], [target + inner, target + outer]] : [[target - outer, target + outer]];
    inner = outer;
    return `<g class="ob-band ob-band--${points}" style="--i:${i}">` + sides.map(([from, to]) => {
      const start = Math.max(0, from), end = Math.min(100, to);
      if (end - start < .6) return '';
      const [x, y] = point(angleOf((start + end) / 2), track);
      return `<path d="${arc(angleOf(start), angleOf(end))}"/>` + (end - start > 2.4 ? `<text x="${x.toFixed(1)}" y="${(y + 5).toFixed(1)}">${points}</text>` : '');
    }).join('') + '</g>';
  }).join('');
  return `<g class="ob-zone" style="transform-origin:${at(angleOf(target), track).replace(' ', 'px ')}px">${parts}</g>`;
}

// Separa lo justo los avatares que caerían uno encima de otro, sin cambiar su orden.
export function spread(angles, gap = 12.5) {
  const blocks = [];
  angles.forEach((angle, i) => {
    blocks.push({ sum: angle - i * gap, size: 1 });
    while (blocks.length > 1 && blocks.at(-2).sum / blocks.at(-2).size > blocks.at(-1).sum / blocks.at(-1).size) {
      const { sum, size } = blocks.pop();
      blocks.at(-1).sum += sum;
      blocks.at(-1).size += size;
    }
  });
  let i = 0;
  return blocks.flatMap(({ sum, size }) => Array.from({ length: size }, () => sum / size + i++ * gap));
}

// value: posición de la aguja. target: objetivo, si se puede ver. guesses: jugadas reveladas, con su avatar.
export function createDial({ value, target, guesses, interactive, label, change }) {
  const root = make('div', 'ob-dial'), known = target !== undefined;
  const order = guesses ? [...guesses].sort((a, b) => a.value - b.value) : [];
  const slots = spread(order.map(guess => angleOf(guess.value)));
  // La marca queda en el borde de fuera: así no tapa los puntos de cada franja.
  const pins = order.map((guess, i) => {
    const angle = angleOf(guess.value), [x, y] = point(angle, 147);
    return `<g class="ob-pin" style="--i:${i}"><path d="M${at(angle, 147)}L${at(slots[i], 166)}"/><circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4.5"/></g>`;
  }).join('');
  root.innerHTML = `<svg viewBox="0 0 400 292" aria-hidden="true">${face}${known ? zone(target) : ''}${pins}${needle}<g class="ob-numbers">${numbers}</g>${planet}</svg>`;
  const svg = root.firstElementChild, hand = svg.querySelector('.ob-needle'), text = svg.querySelector('.ob-value');
  root.append(...order.map((guess, i) => {
    const [x, y] = point(slots[i], 177), pin = make('span', 'ob-face', guess.avatar, make('b', '', '+' + guess.points));
    pin.dataset.points = guess.points;
    pin.style.cssText = `--i:${i};left:${(x / 4).toFixed(2)}%;top:${(y / 2.92).toFixed(2)}%`;
    return pin;
  }));

  let current;
  function set(next, notify) {
    const position = Math.min(100, Math.max(0, next));
    if (position === current) return;
    const crossed = Math.floor(position / 5) !== Math.floor(current / 5);
    current = position;
    hand.style.transform = `rotate(${angleOf(position)}deg)`;
    text.textContent = position;
    if (slider) slider.value = position;
    if (notify) change(position, crossed);
  }

  // Un control nativo invisible da soporte de teclado y lector de pantalla; con el dedo se gira el dial.
  const slider = interactive && make('input', 'ob-slider');
  if (slider) {
    Object.assign(slider, { type: 'range', min: 0, max: 100 });
    slider.setAttribute('aria-label', label);
    slider.oninput = () => set(slider.valueAsNumber, true);
    root.prepend(slider);
    root.classList.add('is-live');
    let touch, matrix;
    const move = event => {
      const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix);
      const dx = cursor.x - center.x, dy = cursor.y - center.y;
      if (Math.hypot(dx, dy) < 26) return;
      const angle = Math.atan2(dx, -dy) * 180 / Math.PI;
      // Por debajo del dial no hay escala: la aguja se queda en el extremo del que venía.
      set(Math.abs(angle) > reach ? current < 50 ? 0 : 100 : Math.round((angle + reach) / 2.4), true);
    };
    const release = event => {
      if (event.pointerId !== touch) return;
      touch = undefined;
      root.classList.remove('is-turning');
    };
    svg.addEventListener('pointerdown', event => {
      if (touch !== undefined || event.button) return;
      touch = event.pointerId;
      matrix = svg.getScreenCTM().inverse();
      svg.setPointerCapture(touch);
      root.classList.add('is-turning');
      move(event);
    });
    svg.addEventListener('pointermove', event => { if (event.pointerId === touch) move(event); });
    svg.addEventListener('pointerup', release);
    svg.addEventListener('pointercancel', release);
  }
  if (value === undefined) {
    hand.remove();
    text.textContent = '?';
  } else set(value);
  return { root, set, nudge: step => set(current + step, true) };
}
