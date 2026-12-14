import { tr } from '../mobile-utils.js';
const ns = 'http://www.w3.org/2000/svg';
function svg(tag, attributes = {}) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attributes)) node.setAttribute(name, value);
  return node;
}

const center = { x: 180, y: 145 };
const start = 150;
const sweep = 240;
const radius = 111;

function point(value, distance = radius) {
  const radians = (start + value * sweep / 100) * Math.PI / 180;
  return [center.x + distance * Math.cos(radians), center.y + distance * Math.sin(radians)];
}

function arc(from, to) {
  const large = (to - from) * sweep / 100 > 180 ? 1 : 0;
  return `M${point(from)} A${radius},${radius} 0 ${large} 1 ${point(to)}`;
}

export function createDial({ axes, value, target, median, interactive, change }) {
  const panel = document.createElement('section');
  panel.className = 'dial-panel';
  const face = svg('svg', { viewBox: '32 15 296 226', 'aria-hidden': 'true', class: 'dial-face' });
  face.append(svg('circle', { cx: center.x, cy: center.y, r: 90, class: 'dial-disc' }));
  face.append(svg('path', { d: arc(0, 100), class: 'dial-track' }));
  for (let i = 0; i <= 20; i++) {
    const [x1, y1] = point(i * 5, i % 5 ? 94 : 86), [x2, y2] = point(i * 5, 98);
    face.append(svg('line', { x1, y1, x2, y2, class: 'dial-tick' }));
  }
  if (typeof target === 'number') {
    face.append(svg('path', { d: arc(Math.max(0, target - 7), Math.min(100, target + 7)), class: 'dial-target' }));
    const [cx, cy] = point(target);
    face.append(svg('circle', { cx, cy, r: 5, class: 'dial-target-mark' }));
  }
  const pointer = svg('line', { x1: center.x, y1: center.y, class: 'dial-pointer' });
  const knob = svg('circle', { r: 12, class: 'dial-knob' });
  const cap = svg('circle', { cx: center.x, cy: center.y, r: 19, class: 'dial-cap' });
  const needle = svg('g');
  needle.append(pointer, knob);
  if (median !== undefined) {
    const previous = value ?? target ?? 50;
    needle.classList.add('dial-reveal');
    needle.style.setProperty('--initial-rotation', (previous - median) * sweep / 100 + 'deg');
  }
  face.append(needle, cap);
  panel.append(face);

  const poles = document.createElement('div');
  poles.className = 'dial-poles';
  for (const label of axes) {
    const node = document.createElement('span');
    node.textContent = label;
    poles.append(node);
  }
  panel.append(poles);

  const slider = interactive ? document.createElement('input') : null;
  if (slider) {
    face.classList.add('interactive');
    slider.type = 'range';
    slider.min = '0';
    slider.max = '100';
    slider.setAttribute('aria-label', tr('Posición entre ') + axes[0] + tr(' y ') + axes[1]);
    slider.addEventListener('input', () => update(Number(slider.value), true));
    panel.append(slider);
    let touch;
    function move(event) {
      const matrix = face.getScreenCTM();
      if (!matrix) return;
      const cursor = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
      const dx = cursor.x - center.x, dy = cursor.y - center.y;
      if (Math.hypot(dx, dy) < 12) return;
      let offset = (Math.atan2(dy, dx) * 180 / Math.PI - start + 720) % 360;
      if (offset > sweep) offset = offset > (sweep + 360) / 2 ? 0 : sweep;
      update(Math.round(offset * 100 / sweep), true);
    }
    face.addEventListener('pointerdown', event => {
      if (touch !== undefined || event.button !== 0) return;
      touch = event.pointerId;
      face.setPointerCapture(touch);
      move(event);
    });
    face.addEventListener('pointermove', event => { if (event.pointerId === touch) move(event); });
    face.addEventListener('lostpointercapture', () => { touch = undefined; });
  }

  const caption = document.createElement('p');
  caption.className = 'dial-reading';
  panel.append(caption);
  function update(position, notify = false) {
    const [x2, y2] = point(position, 96), [cx, cy] = point(position);
    pointer.setAttribute('x2', x2);
    pointer.setAttribute('y2', y2);
    knob.setAttribute('cx', cx);
    knob.setAttribute('cy', cy);
    if (slider) slider.value = position;
    caption.textContent = median !== undefined ? tr('Equipo ') + median + tr(' · objetivo ') + target
      : interactive ? tr('Tu posición · ') + position : target !== undefined ? tr('Tu objetivo · ') + target
        : value !== undefined ? tr('Tu posición fijada · ') + position : tr('Dial del equipo');
    if (notify) change(position);
  }
  update(median ?? value ?? target ?? 50);
  return panel;
}
