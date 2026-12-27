// Piezas comunes del panel de administración: nodos, iconos, formatos y estados de carga.
import { tr } from '../mobile-utils.js';

export { tr };

// h('div.clase', {attrs, on…}, ...hijos): los textos se insertan siempre como texto, nunca como HTML.
export function h(spec, props, ...children) {
  if (props === null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) {
    if (props !== undefined) children.unshift(props);
    props = {};
  }
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag || 'div');
  if (classes.length) node.className = classes.join(' ');
  for (const [key, value] of Object.entries(props)) {
    if (value === undefined || value === null || value === false) continue;
    if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
    else if (key === 'style') for (const [name, rule] of Object.entries(value)) node.style.setProperty(name, rule);
    else if (key in node && typeof node[key] !== 'function' && !key.includes('-')) node[key] = value;
    else node.setAttribute(key, value === true ? '' : value);
  }
  node.append(...children.flat(Infinity).filter(child => child !== undefined && child !== null && child !== false));
  return node;
}

const paths = {
  stats: 'M4 20V10m6 10V4m6 16v-7m4 7H2',
  reports: 'M5 21V4m0 0h11l-2 4 2 4H5',
  games: 'M4 4h6v6H4zm10 0h6v6h-6zM4 14h6v6H4zm10 0h6v6h-6z',
  people: 'M16 20v-1.5a3.5 3.5 0 0 0-3.5-3.5h-5A3.5 3.5 0 0 0 4 18.5V20m16 0v-1.5a3.5 3.5 0 0 0-2.6-3.4M15 4.2a3.5 3.5 0 0 1 0 6.6M13.5 7.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0',
  server: 'M4 5h16v6H4zm0 8h16v6H4zm4-5h.01M8 16h.01',
  notice: 'M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1m13-2a5 5 0 0 1 0 8',
  close: 'm6 6 12 12M18 6 6 18',
  refresh: 'M20 11a8 8 0 0 0-14.6-4.5M4 4v3h3m-3 6a8 8 0 0 0 14.6 4.5M20 20v-3h-3',
  grip: 'M9 6h.01M15 6h.01M9 12h.01M15 12h.01M9 18h.01M15 18h.01',
  up: 'm6 15 6-6 6 6',
  down: 'm6 9 6 6 6-6',
  copy: 'M9 9h10v10H9zM5 15V5h10',
  search: 'm20 20-4.2-4.2M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0',
  download: 'M12 4v11m-5-5 5 5 5-5M5 20h14',
  shield: 'M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6Z m-3 9 2 2 4-4',
  check: 'm5 12 4 4L19 6',
  eye: 'M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12Zm10 3a3 3 0 1 0 0-6 3 3 0 0 0 0 6',
  arrow: 'm9 6 6 6-6 6',
  play: 'M8 5.5v13l10.5-6.5Z',
  clock: 'M12 7v5l3.5 2M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18',
  trend: 'm3 17 6-6 4 4 8-8m-6 0h6v6',
  hourglass: 'M6 3h12M6 21h12M7 3v3.5c0 3 5 4 5 5.5s-5 2.5-5 5.5V21M17 3v3.5c0 3-5 4-5 5.5s5 2.5 5 5.5V21',
  person: 'M12 11.5a4 4 0 1 0 0-8 4 4 0 0 0 0 8M4.5 20.5c.8-4 3.8-5.5 7.5-5.5s6.7 1.5 7.5 5.5',
  flame: 'M12 21c4 0 6.5-2.7 6.5-6.3 0-4.7-4-6.2-4.5-11.2-3 1.5-4 4.5-3.5 7.5-1.2-.5-2-1.5-2-3-2 1.7-3 4-3 6.7C5.5 18.3 8 21 12 21',
  plus: 'M12 5v14M5 12h14',
  trash: 'M4 7h16M9 7V4h6v3m3 0-1 13H7L6 7m4 4v5m4-5v5',
  mail: 'M4 6h16v12H4zm0 1 8 6 8-6',
  logout: 'M10 4H5v16h5m4-4 4-4-4-4m4 4H9',
  gift: 'M4 11h16v9H4zM3 7h18v4H3zm9 0v13M12 7c-5 0-5-4-2.5-4S12 7 12 7s0-4 2.5-4S17 7 12 7',
  edit: 'M4 20h4L19 9l-4-4L4 16zM13 7l4 4',
  image: 'M4 5h16v14H4zm0 11 5-5 4 4 3-3 4 4M15.5 9h.01',
  calendar: 'M4 6h16v14H4zm0 4h16M8 3v4m8-4v4',
  block: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18M5.6 5.6l12.8 12.8',
  alert: 'M12 8v5m0 3.5h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0'
};
export function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('adm-icon');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  path.setAttribute('d', paths[name]);
  svg.append(path);
  return svg;
}
export function svg(tag, attrs = {}) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
  return node;
}

// Un solo botón para todo el panel: muestra que trabaja y nunca se pulsa dos veces a la vez.
export function action(label, run, { kind = '', glyph, title } = {}) {
  const node = h('button.adm-button' + (kind ? '.' + kind : ''), { type: 'button', title }, glyph && icon(glyph), label && h('span', label));
  if (!label && title) node.setAttribute('aria-label', title);
  node.addEventListener('click', async event => {
    if (node.getAttribute('aria-busy') === 'true') return;
    node.setAttribute('aria-busy', 'true');
    try { await run(event); } finally { node.removeAttribute('aria-busy'); }
  });
  return node;
}

export const lang = () => document.documentElement.lang || 'es';
export const count = value => new Intl.NumberFormat(lang()).format(value ?? 0);
export const compact = value => new Intl.NumberFormat(lang(), { notation: 'compact' }).format(value ?? 0);
export const share = (value, total) => total
  ? new Intl.NumberFormat(lang(), { style: 'percent', maximumFractionDigits: value / total < .1 ? 1 : 0 }).format(value / total) : '—';
// Tiempo en una sola mirada: «45 s», «12 min», «3 h 20 min».
export function duration(seconds) {
  const minutes = Math.round((seconds || 0) / 60);
  if (minutes < 1) return Math.round(seconds || 0) + ' s';
  if (minutes < 60) return minutes + ' min';
  const hours = Math.floor(minutes / 60);
  return hours >= 100 || !(minutes % 60) ? count(hours) + ' h' : hours + ' h ' + minutes % 60 + ' min';
}
export const stamp = time => new Intl.DateTimeFormat(lang(), { dateStyle: 'medium', timeStyle: 'short' }).format(time);
export function ago(time) {
  const seconds = Math.round((time - Date.now()) / 1000);
  const units = [['year', 31536000], ['month', 2592000], ['week', 604800], ['day', 86400], ['hour', 3600], ['minute', 60]];
  const format = new Intl.RelativeTimeFormat(lang(), { numeric: 'auto' });
  for (const [unit, size] of units) if (Math.abs(seconds) >= size) return format.format(Math.round(seconds / size), unit);
  return format.format(0, 'minute');
}
// Sustituye {marcas} después de traducir la frase completa.
export const fill = (text, values) => tr(text).replace(/\{(\w+)\}/g, (_, key) => values[key]);

export function skeleton(rows = 3) {
  return h('div.adm-skeleton', { 'aria-hidden': 'true' }, Array.from({ length: rows }, (_, i) => h('span', { style: { '--w': [92, 68, 80, 55][i % 4] + '%' } })));
}
export function empty(text, glyph = 'check') {
  return h('div.adm-empty', icon(glyph), h('p', text));
}
// Los mensajes del servidor son para leer; los del propio código («undefined is not an object…») van a la consola.
export function failure(error, retry) {
  const readable = error?.name === 'Error' && error.message;
  if (!readable) console.error(error);
  return h('div.adm-empty.is-error', { role: 'alert' }, icon('alert'), h('p', readable || tr('No se pudo completar la acción.')),
    retry && action(tr('Reintentar'), retry, { glyph: 'refresh' }));
}
export function segmented(label, options, value, change) {
  const group = h('div.adm-segmented', { role: 'radiogroup', 'aria-label': label });
  const paint = current => {
    for (const item of group.children) {
      item.setAttribute('aria-checked', String(item.dataset.value === current));
      item.tabIndex = item.dataset.value === current ? 0 : -1;
    }
  };
  for (const [key, text] of options) {
    group.append(h('button', { type: 'button', role: 'radio', 'data-value': key, onclick: () => { paint(key); change(key); } }, text));
  }
  group.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (!step) return;
    event.preventDefault();
    const items = [...group.children].filter(item => item.offsetWidth);
    const next = items[(items.indexOf(document.activeElement) + step + items.length) % items.length];
    next.focus();
    next.click();
  });
  paint(value);
  return { node: group, set: paint };
}
// Etiqueta con su control debajo, para los formularios del panel.
export const field = (label, control, hint) => h('label.adm-field', h('span.adm-label', label), control, hint && h('small.adm-hint', hint));
export const toggle = (label, checked, change) => {
  const input = h('input.adm-switch', { type: 'checkbox', role: 'switch', checked, onchange: () => change(input.checked) });
  return h('label.adm-toggle', h('span', label), input);
};

// Ventana sobre el panel: a pantalla completa en el móvil y centrada en el ordenador.
export function viewer(mark, title, detail, body) {
  const dialog = h('dialog.adm-viewer', { 'aria-labelledby': 'adm-viewer-title' },
    h('div.adm-viewer-bar', mark, h('div', h('h2', { id: 'adm-viewer-title', tabIndex: -1, autofocus: true }, title), h('p.adm-muted', detail)),
      h('button.adm-icon-button', { type: 'button', 'aria-label': tr('Cerrar'), onclick: () => dialog.close() }, icon('close'))),
    body);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.querySelector('dialog.adm[open]').append(dialog);
  dialog.showModal();
  return dialog;
}
