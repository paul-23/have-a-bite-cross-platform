// Gráficos del panel: solo dibujan. Reciben números y textos ya preparados y no saben de juegos ni de periodos.
import { h, svg } from './kit.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// El número sube hasta su valor la primera vez y se desplaza desde el anterior en las siguientes.
export function countTo(node, value, format) {
  const from = node.amount ?? 0, start = performance.now();
  if (node.amount === value) return;
  node.amount = value;
  if (still() || document.hidden) return void (node.textContent = format(value));
  const step = now => {
    if (node.amount !== value) return;
    const t = Math.min(1, (now - start) / 650), eased = 1 - (1 - t) ** 3;
    node.textContent = format(t < 1 ? Math.round(from + (value - from) * eased) : value);
    if (t < 1) requestAnimationFrame(step);
  };
  step(start);
}

// Barras con el periodo anterior como línea. Cada punto: { value, estimated, before, label, tip() }.
export function barChart(box, { points, step: tick, format, name }) {
  const width = box.clientWidth, height = box.clientHeight, left = 44, right = width - 6, top = 14, bottom = height - 26;
  const slot = (right - left) / points.length, y = value => bottom - (bottom - top) * value / (4 * tick);
  const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': name });
  root.innerHTML = '<defs><linearGradient id="adm-bar" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#e6ff8a"/><stop offset="1" stop-color="#8fb52f"/></linearGradient>'
    + '<pattern id="adm-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0h7v7H0z" fill="#d8fa651f"/><path d="M0 0h2.5v7H0z" fill="#d8fa6599"/></pattern></defs>';
  const text = (x, at, value, anchor) => {
    const node = svg('text', { x, y: at, 'text-anchor': anchor });
    node.textContent = value;
    root.append(node);
  };
  for (let i = 0; i <= 4; i++) {
    root.append(svg('line', { x1: left, x2: right, y1: y(i * tick), y2: y(i * tick), class: i ? 'grid' : 'base' }));
    text(left - 8, y(i * tick) + 4, format(i * tick), 'end');
  }
  const wide = Math.max(2, Math.min(48, slot * .72)), stride = Math.ceil(points.length / Math.max(1, Math.floor((right - left) / 62)));
  const bars = points.map((point, i) => {
    const x = left + (i + .5) * slot, group = svg('g', { class: 'bar', style: `--i:${i / points.length}` });
    const measured = point.value ? Math.max(2, bottom - y(point.value)) : 0, guessed = bottom - y(point.value + point.estimated) - measured;
    const round = Math.min(4, wide / 2);
    if (measured) group.append(svg('path', { d: column(x - wide / 2, bottom, wide, measured, guessed > 1 ? 0 : round), fill: 'url(#adm-bar)' }));
    if (guessed > 1) group.append(svg('path', { d: column(x - wide / 2, bottom - measured, wide, guessed, round), fill: 'url(#adm-hatch)' }));
    root.append(group);
    if (i % stride === 0) text(Math.min(right - 16, Math.max(left + 12, x)), height - 6, point.label, 'middle');
    return group;
  });
  const compared = points.map((point, i) => [left + (i + .5) * slot, point.before]).filter(([, before]) => before !== null);
  if (compared.length > 1) root.append(svg('path', { d: 'M' + compared.map(([x, before]) => x.toFixed(1) + ' ' + y(before).toFixed(1)).join('L'), class: 'before' }));

  const tip = h('div.adm-tip', { hidden: true });
  let current = -1;
  const pick = i => {
    if (i === current) return;
    bars[current]?.classList.remove('is-on');
    current = i;
    tip.hidden = !points[i];
    root.classList.toggle('is-picking', !tip.hidden);
    if (tip.hidden) return;
    bars[i].classList.add('is-on');
    tip.replaceChildren(...points[i].tip());
    const x = left + (i + .5) * slot, half = tip.offsetWidth / 2;
    tip.style.left = Math.max(half, Math.min(width - half, x)) + 'px';
  };
  const at = event => Math.max(0, Math.min(points.length - 1, Math.floor((event.clientX - root.getBoundingClientRect().left - left) / slot)));
  root.onpointermove = root.onpointerdown = event => pick(at(event));
  root.onpointerleave = event => { if (event.pointerType === 'mouse') pick(-1); };
  box.onblur = () => pick(-1);
  box.onkeydown = event => {
    const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
    if (!move) return;
    event.preventDefault();
    pick(Math.max(0, Math.min(points.length - 1, current < 0 ? points.length - 1 : current + move)));
  };
  box.replaceChildren(root, tip);
}
const column = (x, base, wide, tall, round) => {
  const r = Math.min(round, tall);
  return `M${x} ${base}V${base - tall + r}Q${x} ${base - tall} ${x + r} ${base - tall}H${x + wide - r}Q${x + wide} ${base - tall} ${x + wide} ${base - tall + r}V${base}Z`;
};

// Hoy, hora a hora, sobre la línea de ayer.
export function sparkline(today, yesterday) {
  const peak = Math.max(1, ...today, ...yesterday), x = hour => 4 + hour * 292 / 23, y = value => 50 - 44 * value / peak;
  const path = list => 'M' + list.map((value, hour) => x(hour).toFixed(1) + ' ' + y(value).toFixed(1)).join('L');
  const root = svg('svg', { viewBox: '0 0 300 54', preserveAspectRatio: 'none', class: 'adm-spark', 'aria-hidden': 'true' });
  root.innerHTML = '<defs><linearGradient id="adm-spark" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#63e4ca" stop-opacity=".45"/><stop offset="1" stop-color="#63e4ca" stop-opacity="0"/></linearGradient></defs>';
  root.append(svg('path', { d: path(yesterday), class: 'before' }), svg('path', { d: path(today) + `L${x(today.length - 1)} 52L4 52Z`, fill: 'url(#adm-spark)' }), svg('path', { d: path(today), class: 'line' }));
  return root;
}

// Mapa de 24 horas por fila, con el total de cada hora encima. Se recorre con el dedo, el ratón o las flechas.
export function heatmap({ rows, describe, all, label, games }) {
  const sums = Array.from({ length: 24 }, (_, hour) => rows.reduce((sum, row) => sum + row.values[hour], 0));
  const peak = Math.max(...rows.flatMap(row => row.values)), top = Math.max(...sums), cells = [];
  const cell = (tag, style, row, hour, value) => {
    const node = h(tag, { style });
    cells.push(Object.assign(node, { text: () => describe(row, hour, value) }));
    return node;
  };
  const readout = h('p.adm-readout', { 'aria-live': 'polite' });
  const grid = h('div.adm-heat' + (games ? '.is-games' : ''), { tabIndex: 0, role: 'group', 'aria-label': label }, h('span'),
    sums.map((value, hour) => cell('b', { '--v': value / top }, all, hour, value)),
    rows.map(row => [h('span.adm-heat-label', { title: row.name }, row.label),
      row.values.map((value, hour) => cell('i', { '--v': value ? (.16 + .84 * Math.sqrt(value / peak)).toFixed(3) : 0 }, row.name, hour, value))]),
    h('span'), sums.map((_, hour) => h('small', hour % 3 ? '' : String(hour))));
  let current;
  const pick = node => {
    if (!node || node === current) return;
    current?.classList.remove('is-on');
    current = node;
    node.classList.add('is-on');
    readout.textContent = node.text();
  };
  grid.onkeydown = event => {
    const move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 }[event.key];
    if (!move) return;
    event.preventDefault();
    pick(cells[cells.indexOf(current) + move]);
  };
  grid.onpointermove = grid.onpointerdown = event => {
    const node = document.elementFromPoint(event.clientX, event.clientY);
    if (node?.text && grid.contains(node)) pick(node);
  };
  pick(cells[sums.indexOf(top)]);
  return [grid, readout];
}
