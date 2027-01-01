import { tr } from '../mobile-utils.js';
import { icon } from '../icons.js';
import { filled, make } from '../party/dom.js';
import { medal, symbol } from './art.js';
import { metals, shapes, symbols } from './themes.js';

const chip = (cls, ...content) => make('span', 'es-chip ' + (cls || ''), ...content);
const count = (n, one, many) => n === 1 ? one : filled(many, { n: String(n) }).join('');
const say = (text, values) => make('p', 'es-clue-text', ...filled(text, values));

export function glyph(index) {
  const [name] = symbols[index];
  const item = make('span', 'es-glyph', symbol(index));
  item.setAttribute('role', 'img');
  item.setAttribute('aria-label', name);
  return item;
}

function orderClue(clue, theme) {
  const item = index => chip('es-chip--item', make('i', '', icon(theme.items[index][0])), theme.items[index][1]);
  const values = { a: item(clue.a), b: clue.b === undefined ? '' : item(clue.b), k: String((clue.k ?? 0) + (clue.t === 'gap' ? 0 : 1)) };
  const text = {
    pos: tr('{a} va en el hueco {k}.'),
    notPos: tr('{a} no va en el hueco {k}.'),
    end: tr('{a} está en una de las dos puntas.'),
    inner: tr('{a} no está en ninguna punta.'),
    next: tr('{a} va justo a la izquierda de {b}.'),
    beside: tr('{a} y {b} van uno al lado del otro.'),
    apart: tr('{a} y {b} no van juntos.'),
    left: tr('{a} está en algún sitio a la izquierda de {b}.'),
    gap: clue.k === 1 ? tr('Entre {a} y {b} hay justo un objeto.') : tr('Entre {a} y {b} hay justo {k} objetos.')
  }[clue.t];
  return [say(text, values)];
}

function codeClue({ guess, well, near }) {
  const row = make('div', 'es-try', ...guess.map(value => make('b', '', String(value))));
  const notes = make('ul', 'es-try-notes');
  if (!well && !near) notes.append(make('li', 'is-none', tr('Ninguna de estas cifras está en la combinación.')));
  if (well) notes.append(make('li', 'is-well', count(well, tr('1 correcta y en su sitio'), tr('{n} correctas y en su sitio'))));
  if (near) notes.append(make('li', 'is-near', count(near, tr('1 correcta, pero en otro sitio'), tr('{n} correctas, pero en otro sitio'))));
  return [row, notes];
}

function sumClue({ t, s, k }) {
  const sign = { times: '×', minus: '−' }[t] ?? '+';
  return [make('div', 'es-sum', ...s.flatMap((index, i) => [i ? make('b', '', sign) : null, glyph(index)]), make('b', '', '='), make('strong', '', String(k)))];
}

function leverClue({ t, l, k }) {
  const [a, b, c] = (l ?? []).map(i => chip('es-chip--num', String(i + 1)));
  const values = { a, b, c, k: make('b', '', String(k)) };
  switch (t) {
    case 'is': return [say(k ? tr('La palanca {a} va arriba.') : tr('La palanca {a} va abajo.'), values)];
    case 'same': return [say(tr('Las palancas {a} y {b} van igual: las dos arriba o las dos abajo.'), values)];
    case 'differ': return [say(tr('Las palancas {a} y {b} van al revés: una arriba y otra abajo.'), values)];
    case 'total': return [say(tr('En todo el cuadro hay {k} palancas arriba.'), values)];
    default: return [say(k === 0 ? tr('De {a}, {b} y {c}, ninguna va arriba.') : k === 3 ? tr('{a}, {b} y {c} van las tres arriba.')
      : k === 1 ? tr('De {a}, {b} y {c}, solo una va arriba.') : tr('De {a}, {b} y {c}, dos van arriba.'), values)];
  }
}

const gemText = n => count(n, tr('1 gema'), tr('{n} gemas'));
const gemChip = n => chip('', make('i', 'es-gem', '◆'), gemText(n));
function trait({ f, v }) {
  if (f === 'metal') {
    const dot = make('i', 'es-dot');
    dot.style.background = metals[v][1];
    return chip('', dot, metals[v][0]);
  }
  if (f === 'shape') return chip('', medal({ shape: v, metal: 1, gems: 0 }), shapes[v]);
  return f === 'gems' ? gemChip(v) : chip('', make('i', '', icon('ribbon')), tr('cinta'));
}
function medalClue(clue) {
  switch (clue.t) {
    case 'is': return [say(tr('El auténtico tiene {a}.'), { a: trait(clue) })];
    case 'not': return [say(tr('El auténtico no tiene {a}.'), { a: trait(clue) })];
    case 'either': return [say(tr('El auténtico tiene {a} o {b}.'), { a: trait({ f: clue.f, v: clue.v[0] }), b: trait({ f: clue.f, v: clue.v[1] }) })];
    case 'more': return [say(tr('El auténtico tiene más de {a}.'), { a: gemChip(clue.v) })];
    case 'less': return [say(tr('El auténtico tiene menos de {a}.'), { a: gemChip(clue.v) })];
    default: return [say(tr('El auténtico tiene {a} o {b}, pero no las dos cosas a la vez.'), { a: trait(clue.one), b: trait(clue.two) })];
  }
}

export function clueContent(type, clue, theme) {
  switch (type) {
    case 'order': return orderClue(clue, theme);
    case 'code': return codeClue(clue);
    case 'sums': return sumClue(clue);
    case 'levers': return leverClue(clue);
    default: return medalClue(clue);
  }
}
