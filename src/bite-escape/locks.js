import { icon } from '../icons.js';
import { tr } from '../mobile-utils.js';
import { filled, make, region } from '../party/dom.js';
import { medal } from './art.js';
import { glyph } from './clues.js';
import { arrows, bells, directions, metals, shapes, symbols } from './themes.js';

const text = (template, values) => filled(template, values).join('');
function tap(cls, content, onClick, label) {
  const item = make('button', cls, content);
  item.type = 'button';
  if (label) item.setAttribute('aria-label', label);
  item.onclick = onClick;
  return item;
}
const pop = node => {
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) node.animate([{ transform: 'scale(1.18)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' });
};

// Lo que acaba de tocar esta persona se ve al instante. El cambio local manda hasta que llega
// el estado posterior a la confirmación del servidor, o hasta que este lo rechaza.
function localEdits(emit, delay = 0) {
  const edits = new Map();
  return {
    value: (key, remote) => edits.has(key) ? edits.get(key).value : remote,
    set(key, value, data, repaint) {
      clearTimeout(edits.get(key)?.timer);
      const edit = { value };
      edits.set(key, edit);
      repaint();
      edit.timer = setTimeout(() => emit('move', data, ok => {
        edit.confirmed = true;
        if (ok || edits.get(key) !== edit) return;
        edits.delete(key);
        repaint();
      }), delay);
    },
    settle() { for (const [key, edit] of edits) if (edit.confirmed) edits.delete(key); }
  };
}

/* Estantería: se tocan dos objetos, o se arrastra uno sobre otro. */
function shelf({ emit, theme, feedback }) {
  let row = [], remote = [], tips = [], held = null, waiting = null, drag;
  const list = make('ol', 'es-shelf');
  const nodes = new Map();
  const swap = (a, b) => {
    held = null;
    if (a === b) return paint();
    const from = row.indexOf(a), to = row.indexOf(b);
    row = row.slice();
    [row[from], row[to]] = [b, a];
    const mine = waiting = {};
    feedback('select');
    paint();
    emit('move', { a, b }, ok => {
      if (waiting !== mine) return;
      if (ok) mine.confirmed = true;
      else {
        waiting = null;
        row = remote.slice();
        paint();
      }
    });
  };
  function spot(x, y, own) {
    return row.find(item => {
      // El que se suelta aún está volviendo a su hueco: no cuenta como destino.
      if (item === own) return false;
      const box = nodes.get(item).getBoundingClientRect();
      return x >= box.left && x <= box.right && y >= box.top - 24 && y <= box.bottom + 24;
    });
  }
  function build(item) {
    const [picture, name] = theme.items[item];
    const node = tap('es-thing', [make('span', '', icon(picture)), make('small', '', name)], () => {
      if (drag?.moved) return;
      if (held === null) held = item;
      else return swap(held, item);
      feedback('select');
      paint();
    });
    node.addEventListener('pointerdown', event => {
      if (event.button) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    });
    node.addEventListener('pointermove', event => {
      if (drag?.id !== event.pointerId) return;
      const dx = event.clientX - drag.x, dy = event.clientY - drag.y;
      if (!drag.moved && Math.hypot(dx, dy) < 9) return;
      if (!drag.moved) {
        drag.moved = true;
        node.setPointerCapture(event.pointerId);
        node.classList.add('is-dragged');
      }
      node.style.transform = `translate(${dx}px, ${dy}px) scale(1.08)`;
    });
    const drop = event => {
      if (drag?.id !== event.pointerId) return;
      node.classList.remove('is-dragged');
      node.style.transform = '';
      if (drag.moved && event.type === 'pointerup') {
        const target = spot(event.clientX, event.clientY, item);
        if (target !== undefined) swap(item, target);
      }
      // El clic que sigue a un arrastre no cuenta como toque.
      setTimeout(() => { drag = null; });
    };
    node.addEventListener('pointerup', drop);
    node.addEventListener('pointercancel', drop);
    nodes.set(item, node);
    return node;
  }
  function paint() {
    row.forEach((item, i) => {
      const slot = list.children[i] ?? list.appendChild(make('li', '', make('span', 'es-slot'), make('b', '', String(i + 1))));
      const node = nodes.get(item) ?? build(item), place = slot.firstChild;
      if (node.parentNode !== place) {
        const before = node.isConnected ? node.getBoundingClientRect() : null;
        place.replaceChildren(node);
        const after = node.getBoundingClientRect();
        if (before && !matchMedia('(prefers-reduced-motion: reduce)').matches) node.animate(
          [{ transform: `translate(${before.left - after.left}px, ${before.top - after.top}px)` }, { transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.3,1)' });
      }
      node.setAttribute('aria-pressed', String(held === item));
      node.setAttribute('aria-label', theme.items[item][1] + '. ' + text(tr('Hueco {n}'), { n: i + 1 }));
      const tip = tips.find(entry => entry.slot === i);
      region(slot.lastChild, tip ?? null, () => tip ? [String(i + 1), make('i', 'es-known', icon(theme.items[tip.value][0]))] : String(i + 1));
      slot.classList.toggle('is-known', tip?.value === item);
    });
  }
  return { node: list, update(puzzle) {
    tips = puzzle.tips;
    remote = puzzle.board.row;
    if (waiting?.confirmed) waiting = null;
    if (!waiting) row = remote.slice();
    paint();
  } };
}

/* Ruedas de números: caja fuerte y mural. */
function wheels({ emit, type, feedback }) {
  let puzzle;
  const edits = localEdits(emit, 170);
  const box = make('div', 'es-wheels es-wheels--' + type), columns = [];
  const first = type === 'sums' ? 1 : 0;
  const turnWheel = (slot, step) => {
    const now = edits.value(slot, puzzle.board.values[slot]);
    const value = now < first ? (step > 0 ? first : 9) : now + step > 9 ? first : now + step < first ? 9 : now + step;
    feedback('select');
    edits.set(slot, value, { slot, value }, paint);
    pop(columns[slot].digit);
  };
  function build(slot) {
    const name = type === 'sums' ? symbols[slot][0] : text(tr('Cifra {n}'), { n: slot + 1 });
    const digit = make('output', 'es-digit');
    digit.setAttribute('aria-label', name);
    const up = tap('es-spin', '▲', () => turnWheel(slot, 1), name + ': ' + tr('subir'));
    const down = tap('es-spin', '▼', () => turnWheel(slot, -1), name + ': ' + tr('bajar'));
    // También se puede deslizar sobre la cifra.
    let start = null;
    digit.addEventListener('pointerdown', event => { start = event.clientY; digit.setPointerCapture(event.pointerId); });
    digit.addEventListener('pointermove', event => {
      if (start === null || Math.abs(event.clientY - start) < 24) return;
      turnWheel(slot, event.clientY < start ? 1 : -1);
      start = event.clientY;
    });
    for (const end of ['pointerup', 'pointercancel']) digit.addEventListener(end, () => { start = null; });
    const column = make('div', 'es-wheel', type === 'sums' && make('span', 'es-wheel-top', glyph(slot), make('small', '', name)), up, digit, down);
    columns[slot] = { digit, column };
    return column;
  }
  function paint() {
    puzzle.board.values.forEach((remote, slot) => {
      if (!columns[slot]) box.append(build(slot));
      const { digit, column } = columns[slot], value = String(edits.value(slot, remote));
      const shown = value < first ? '?' : value;
      if (digit.textContent !== shown) digit.textContent = shown;
      const tip = puzzle.tips.find(entry => entry.slot === slot);
      column.classList.toggle('is-known', tip?.value === Number(value));
      column.classList.toggle('is-tipped', !!tip);
      if (tip) column.dataset.tip = tip.value;
    });
  }
  return { node: box, update(next) { puzzle = next; edits.settle(); paint(); } };
}

/* Cuadro de palancas. */
function panel({ emit, feedback }) {
  let puzzle;
  const edits = localEdits(emit);
  const box = make('div', 'es-levers'), nodes = [];
  function paint() {
    puzzle.board.up.forEach((remote, lever) => {
      const up = edits.value(lever, remote);
      nodes[lever] ??= box.appendChild(tap('es-lever', [make('i', 'es-lamp-dot'), make('span', 'es-lever-slot', make('i', '')), make('b', '', String(lever + 1))], () => {
        const next = !edits.value(lever, puzzle.board.up[lever]);
        feedback('select');
        edits.set(lever, next, { lever, up: next }, paint);
      }));
      const node = nodes[lever], tip = puzzle.tips.find(entry => entry.lever === lever);
      node.setAttribute('aria-pressed', String(up));
      node.setAttribute('aria-label', text(tr('Palanca {n}'), { n: lever + 1 }) + ': ' + (up ? tr('arriba') : tr('abajo')));
      node.classList.toggle('is-known', tip?.up === up);
      region(node.lastChild, [lever, tip ?? null], () => tip ? [String(lever + 1), make('i', 'es-known', tip.up ? '↑' : '↓')] : String(lever + 1));
    });
  }
  return { node: box, update(next) { puzzle = next; edits.settle(); paint(); } };
}

/* Vitrina: se tachan los falsos. */
export const medalLabel = ({ shape, metal, gems, ribbon }) => [shapes[shape], metals[metal][0],
  gems === 1 ? tr('1 gema') : text(tr('{n} gemas'), { n: gems }), ribbon ? tr('con cinta') : tr('sin cinta')].join(', ');
function cabinet({ emit, feedback }) {
  let puzzle;
  const edits = localEdits(emit);
  const grid = make('div', 'es-medals'), left = make('p', 'es-left'), nodes = [];
  function paint() {
    const { items, board } = puzzle;
    grid.style.setProperty('--cols', String({ 12: 4, 15: 5, 18: 6 }[items.length]));
    const gone = board.out.map((remote, i) => edits.value(i, remote));
    items.forEach((item, i) => {
      nodes[i] ??= grid.appendChild(tap('es-medal', medal(item), () => {
        const out = !edits.value(i, puzzle.board.out[i]);
        feedback('select');
        edits.set(i, out, { item: i, out }, paint);
      }));
      nodes[i].setAttribute('aria-pressed', String(gone[i]));
      nodes[i].setAttribute('aria-label', medalLabel(item) + (gone[i] ? '. ' + tr('Tachado') : ''));
    });
    const remaining = gone.filter(out => !out).length;
    grid.classList.toggle('is-single', remaining === 1);
    left.textContent = remaining === 1 ? tr('¿Es este? Si estáis de acuerdo, girad las llaves.')
      : remaining ? text(tr('Quedan {n} medallones por descartar.'), { n: remaining - 1 }) : tr('Los habéis tachado todos. Recuperad uno.');
  }
  return { node: make('div', 'es-cabinet', grid, left), update(next) { puzzle = next; edits.settle(); paint(); } };
}

/* Suelo trampa. */
function ground({ emit, me, feedback, person }) {
  let puzzle, timer, group = 0;
  const grid = make('div', 'es-floor'), pad = make('div', 'es-pad'), token = make('span', 'es-token', icon('feet'));
  const cells = [], keys = [];
  const go = dir => {
    if (!puzzle.movers[dir].includes(me())) return;
    feedback('select');
    emit('step', { dir, from: puzzle.board.token });
  };
  for (const dir of [0, 3, 1, 2]) {
    keys[dir] = tap('es-arrow es-arrow--' + dir, '', () => go(dir));
    pad.append(keys[dir]);
  }
  const node = make('div', 'es-ground', grid, pad);
  const onKey = event => {
    const dir = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'].indexOf(event.key);
    if (dir < 0 || event.target.closest('input, textarea, dialog') || document.querySelector('dialog[open]')) return;
    event.preventDefault();
    if (!event.repeat) go(dir);
  };
  document.addEventListener('keydown', onKey);
  function paint() {
    const { board, traps, tips, movers, solo } = puzzle, size = board.cols * board.rows;
    grid.style.setProperty('--cols', String(board.cols));
    grid.style.setProperty('--rows', String(board.rows));
    const route = tips.at(-1)?.route ?? [];
    for (let i = 0; i < size; i++) {
      const cell = cells[i] ??= grid.insertBefore(make('span', 'es-tile'), token.parentNode === grid ? token : null);
      const trap = traps.find(item => item.cell === i), broken = board.broken.includes(i);
      cell.className = ['es-tile', i === board.start && 'is-start', i === board.exit && 'is-exit', broken && 'is-broken',
        !broken && trap && (!solo || trap.group === group) && 'is-trap', route.includes(i) && 'is-route'].filter(Boolean).join(' ');
      if (i !== board.exit) cell.replaceChildren();
      else if (!cell.firstChild) cell.append(icon('door'));
    }
    if (!token.isConnected) grid.append(token);
    token.style.setProperty('--x', String(board.token % board.cols));
    token.style.setProperty('--y', String(Math.floor(board.token / board.cols)));
    keys.forEach((key, dir) => {
      const mine = movers[dir].includes(me()), names = movers[dir].map(id => person(id)).join(', ');
      key.disabled = !mine;
      key.setAttribute('aria-label', mine ? text(tr('Mover {dir}'), { dir: directions[dir] }) : names + ': ' + directions[dir]);
      region(key, [mine, names], () => [make('b', '', arrows[dir]), make('small', '', mine ? tr('Tú') : names)]);
    });
  }
  return {
    node,
    update(next) {
      puzzle = next;
      // A solas, las baldosas rotas se iluminan por turnos: hay que ir recordándolas.
      if (puzzle.solo && !timer) timer = setInterval(() => { group = (group + 1) % 3; paint(); }, 1700);
      if (!puzzle.solo) { clearInterval(timer); timer = null; }
      paint();
    },
    stop() { clearInterval(timer); document.removeEventListener('keydown', onKey); }
  };
}

/* Melodía final. */
function chimes({ emit, me, feedback, person }) {
  let puzzle, listening = false, timers = [];
  const strip = make('ol', 'es-steps'), box = make('div', 'es-bells'), nodes = [];
  const listen = tap('es-listen', tr('▶ Escuchar la melodía'), () => play(), '');
  listen.removeAttribute('aria-label');
  const ring = bell => {
    feedback('chime-' + bell);
    nodes[bell].classList.remove('is-ringing');
    void nodes[bell].offsetWidth;
    nodes[bell].classList.add('is-ringing');
  };
  function play() {
    if (listening) return;
    listening = true;
    paint();
    puzzle.steps.forEach(({ bell }, i) => timers.push(setTimeout(() => ring(bell), 350 + i * 620)));
    timers.push(setTimeout(() => { listening = false; timers = []; paint(); }, 500 + puzzle.steps.length * 620));
  }
  function paint() {
    const { steps, board, solo } = puzzle;
    listen.hidden = !solo;
    listen.disabled = listening;
    region(strip, [steps, board.played, solo, me()], () => steps.map(({ bell, by }, i) => {
      const done = i < board.played, seen = bell !== undefined && !(solo && !done && !puzzle.tips.some(tip => tip.steps.includes(i)));
      const item = make('li', [done && 'is-done', i === board.played && 'is-next', !seen && 'is-hidden'].filter(Boolean).join(' '),
        make('small', '', String(i + 1)), make('i', '', done ? '✓' : seen ? icon('bell') : '?'),
        make('span', '', seen ? bells[bell][0] : solo ? '' : person(by)));
      if (seen) item.style.setProperty('--bell', bells[bell][1]);
      return item;
    }));
    puzzle.bells.forEach((id, bell) => {
      const mine = id === me();
      const node = nodes[bell] ??= box.appendChild(tap('es-bell', [make('span', 'es-bell-icon', icon('bell')), make('b', '', bells[bell][0]), make('small', '')], () => {
        ring(bell);
        emit('play', { bell, step: puzzle.board.played });
      }));
      node.style.setProperty('--bell', bells[bell][1]);
      node.disabled = !mine || listening;
      node.classList.toggle('is-mine', mine);
      node.lastChild.textContent = mine ? tr('Tuya') : person(id);
    });
  }
  let played = 0;
  return {
    node: make('div', 'es-ritual', strip, listen, box),
    update(next) {
      const last = puzzle;
      puzzle = next;
      paint();
      // Lo que tocan los demás también suena aquí.
      if (last && next.board.played > played && next.last !== me()) ring(next.steps[next.board.played - 1].bell);
      played = next.board.played;
    },
    stop() { timers.forEach(clearTimeout); }
  };
}

const builders = { order: shelf, code: wheels, sums: wheels, levers: panel, medals: cabinet, floor: ground, ritual: chimes };
export const createLock = (type, context) => builders[type]({ ...context, type });
