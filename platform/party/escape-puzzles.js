// Acertijos de Bite Escape. Cada uno se genera al abrir la sala y tiene una única solución que se deduce
// juntando todas las pistas. Las pistas viajan como datos; la pantalla las redacta en el idioma de cada cual.
import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

const range = n => Array.from({ length: n }, (_, i) => i);
const pick = list => list[randomInt(list.length)];
const between = (min, max) => min + randomInt(max - min + 1);
const pairs = list => list.flatMap((a, i) => list.slice(i + 1).map(b => [a, b]));
const digit = value => Number.isInteger(value) && value >= 0 && value <= 9;

function permutations(items, size = items.length) {
  if (!size) return [[]];
  return items.flatMap(item => permutations(items.filter(other => other !== item), size - 1).map(rest => [item, ...rest]));
}

// Añade pistas ciertas hasta que solo queda una solución, quita las que sobran y completa hasta que
// todo el mundo tenga al menos una. Devuelve null si el sorteo ha salido demasiado largo o corto.
export function deduce({ worlds, fits, offer, least, most, share }) {
  let left = worlds;
  const chosen = [], seen = new Set();
  const fresh = () => {
    const clue = offer(chosen), key = clue && JSON.stringify(clue);
    if (!clue || seen.has(key)) return null;
    return { clue, key };
  };
  for (let tries = 0; left.length > 1 && tries < 160; tries++) {
    const next = fresh();
    if (!next) continue;
    const rest = left.filter(world => fits(next.clue, world));
    if (rest.length === left.length) continue;
    seen.add(next.key);
    chosen.push(next.clue);
    left = rest;
  }
  if (left.length !== 1) return null;
  for (const clue of shuffled(chosen)) {
    const others = chosen.filter(item => item !== clue);
    if (worlds.filter(world => others.every(item => fits(item, world))).length === 1) chosen.splice(chosen.indexOf(clue), 1);
  }
  if (chosen.length > most) return null;
  const wanted = Math.max(least, share);
  for (let tries = 0; chosen.length < wanted && tries < 200; tries++) {
    const next = fresh();
    if (!next || chosen.some(item => JSON.stringify(item) === next.key)) continue;
    chosen.push(next.clue);
  }
  return chosen.length < wanted ? null : shuffled(chosen);
}

function draw(attempt) {
  for (let tries = 0; tries < 400; tries++) {
    const puzzle = attempt();
    if (puzzle) return puzzle;
  }
  throw Error('No se pudo preparar la sala.');
}

/* ---------- La estantería: seis objetos en su orden ---------- */
const orders = new Map();
const orderWorlds = size => {
  if (!orders.has(size)) orders.set(size, permutations(range(size)));
  return orders.get(size);
};
export function orderFits(clue, row) {
  const at = item => row.indexOf(item);
  const a = at(clue.a), b = at(clue.b);
  switch (clue.t) {
    case 'pos': return a === clue.k;
    case 'notPos': return a !== clue.k;
    case 'end': return a === 0 || a === row.length - 1;
    case 'inner': return a > 0 && a < row.length - 1;
    case 'next': return a + 1 === b;
    case 'beside': return Math.abs(a - b) === 1;
    case 'apart': return Math.abs(a - b) > 1;
    case 'left': return a < b;
    default: return Math.abs(a - b) === clue.k + 1;
  }
}
const order = {
  create(level, share) {
    const size = level ? 6 : 5;
    const kinds = [['pos', 'next', 'next', 'beside', 'left', 'end', 'gap'], ['next', 'beside', 'left', 'left', 'end', 'gap', 'apart', 'inner', 'notPos'],
      ['beside', 'left', 'left', 'gap', 'gap', 'apart', 'inner', 'notPos']][level];
    return draw(() => {
      const answer = shuffled(range(size));
      const clues = deduce({
        worlds: orderWorlds(size), fits: orderFits, least: 5, most: 8, share,
        offer(chosen) {
          const t = pick(kinds), [a, b] = shuffled(range(size)), k = t === 'gap' ? between(1, 3) : randomInt(size);
          // Una misma clase de pista no se repite más de dos veces: así la sala no suena siempre igual.
          if (chosen.filter(item => item.t === t).length > 1) return null;
          const clue = ['pos', 'notPos'].includes(t) ? { t, a, k } : ['end', 'inner'].includes(t) ? { t, a }
            : t === 'gap' ? { t, a, b, k } : { t, a, b };
          return orderFits(clue, answer) ? clue : null;
        }
      });
      if (!clues) return null;
      let row;
      do row = shuffled(range(size)); while (row.filter((item, i) => item === answer[i]).length > 1);
      return { answer, clues, board: { row } };
    });
  },
  move(puzzle, { a, b }) {
    const { row } = puzzle.board, from = row.indexOf(a), to = row.indexOf(b);
    check(from >= 0 && to >= 0 && from !== to);
    [row[from], row[to]] = [b, a];
  },
  solved: puzzle => puzzle.board.row.every((item, i) => item === puzzle.answer[i]),
  hint(puzzle) {
    const slot = pick(range(puzzle.answer.length).filter(i => !puzzle.tips.some(tip => tip.slot === i) && puzzle.board.row[i] !== puzzle.answer[i]));
    return slot === undefined ? null : { slot, value: puzzle.answer[slot] };
  }
};

/* ---------- La caja fuerte: una combinación y varios intentos anotados ---------- */
const codes = new Map();
const codeWorlds = size => {
  if (!codes.has(size)) codes.set(size, permutations(range(10), size));
  return codes.get(size);
};
export function compare(guess, code) {
  const well = guess.filter((value, i) => value === code[i]).length;
  return [well, guess.filter(value => code.includes(value)).length - well];
}
const dials = {
  move(puzzle, { slot, value }) {
    check(Number.isInteger(slot) && slot >= 0 && slot < puzzle.answer.length && digit(value));
    puzzle.board.values[slot] = value;
  },
  solved: puzzle => puzzle.board.values.every((value, i) => value === puzzle.answer[i]),
  hint(puzzle) {
    const slot = pick(range(puzzle.answer.length).filter(i => !puzzle.tips.some(tip => tip.slot === i) && puzzle.board.values[i] !== puzzle.answer[i]));
    return slot === undefined ? null : { slot, value: puzzle.answer[slot] };
  }
};
const code = {
  ...dials,
  create(level, share) {
    const size = level ? 4 : 3;
    const worlds = codeWorlds(size);
    const fits = (clue, world) => {
      const [well, near] = compare(clue.guess, world);
      return well === clue.well && near === clue.near;
    };
    return draw(() => {
      const answer = pick(worlds);
      const clues = deduce({
        worlds, fits, least: [5, 6, 5][level], most: 7, share,
        offer(chosen) {
          const guess = pick(worlds), [well, near] = compare(guess, answer);
          if (well >= size - 1 || (!well && !near && chosen.some(item => !item.well && !item.near))) return null;
          return { t: 'try', guess, well, near };
        }
      });
      return clues && { answer: answer.slice(), clues, board: { values: range(size).map(() => 0) } };
    });
  }
};

/* ---------- El mural: cada símbolo vale una cifra ---------- */
const sumWorlds = new Map();
const valuesOf = size => {
  if (!sumWorlds.has(size)) sumWorlds.set(size, permutations(range(9).map(n => n + 1), size));
  return sumWorlds.get(size);
};
export function sumFits(clue, values) {
  const [a, b, c] = clue.s.map(symbol => values[symbol]);
  return clue.k === (clue.t === 'times' ? a * b : clue.t === 'minus' ? a - b : clue.t === 'three' ? a + b + c : a + b);
}
const sums = {
  ...dials,
  create(level, share) {
    const size = 3 + level;
    const kinds = [['twice', 'plus', 'plus', 'minus'], ['plus', 'plus', 'minus', 'times'], ['plus', 'minus', 'times', 'three']][level];
    return draw(() => {
      const answer = pick(valuesOf(size)).slice();
      const clues = deduce({
        worlds: valuesOf(size), fits: sumFits, least: [4, 5, 6][level], most: 7, share,
        offer(chosen) {
          const t = pick(kinds), mixed = shuffled(range(size));
          const s = t === 'twice' ? [mixed[0], mixed[0]] : mixed.slice(0, t === 'three' ? 3 : 2);
          if (t === 'minus' && answer[s[0]] < answer[s[1]]) s.reverse();
          if (t === 'plus' || t === 'times' || t === 'three') s.sort((x, y) => x - y);
          if ((t === 'twice' || t === 'times') && chosen.filter(item => item.t === t).length > (t === 'times' ? 1 : 0)) return null;
          const [a, b, c] = s.map(symbol => answer[symbol]);
          return { t, s, k: t === 'times' ? a * b : t === 'minus' ? a - b : t === 'three' ? a + b + c : a + b };
        }
      });
      // Los diales empiezan en 0, que nunca es una cifra válida: se ve de un vistazo lo que falta.
      return clues && { answer, clues, board: { values: range(size).map(() => 0) } };
    });
  }
};

/* ---------- El cuadro de palancas ---------- */
export function leverFits(clue, world) {
  const states = clue.l?.map(i => world[i]) ?? world;
  switch (clue.t) {
    case 'is': return states[0] === clue.k;
    case 'same': return states[0] === states[1];
    case 'differ': return states[0] !== states[1];
    default: return states.filter(Boolean).length === clue.k;
  }
}
const levers = {
  create(level, share) {
    const size = 5 + level;
    const worlds = range(2 ** size).map(mask => range(size).map(i => Boolean(mask & 2 ** i)));
    const kinds = [['is', 'same', 'differ', 'count', 'total'], ['same', 'differ', 'count', 'count', 'total'], ['same', 'differ', 'count', 'count', 'total']][level];
    const most = [1, 2, 2][level];
    return draw(() => {
      const answer = pick(worlds), up = answer.filter(Boolean).length;
      if (up < 2 || up > size - 2) return null;
      const clues = deduce({
        worlds, fits: leverFits, least: [5, 5, 6][level], most: 8, share,
        offer(chosen) {
          const t = pick(kinds), count = chosen.filter(item => item.t === t).length;
          if (['is', 'total'].includes(t) ? count >= 1 : ['same', 'differ'].includes(t) && count > most) return null;
          if (t === 'total') return { t, k: up };
          const l = shuffled(range(size)).slice(0, t === 'is' ? 1 : t === 'count' ? 3 : 2).sort((a, b) => a - b);
          const clue = { t, l, k: t === 'is' ? answer[l[0]] : l.filter(i => answer[i]).length };
          if (t === 'same' || t === 'differ') delete clue.k;
          return leverFits(clue, answer) ? clue : null;
        }
      });
      if (!clues) return null;
      let up2;
      do up2 = range(size).map(() => randomInt(2) === 1); while (up2.every((value, i) => value === answer[i]));
      return { answer, clues, board: { up: up2 } };
    });
  },
  move(puzzle, { lever, up }) {
    check(Number.isInteger(lever) && lever >= 0 && lever < puzzle.answer.length && typeof up === 'boolean');
    puzzle.board.up[lever] = up;
  },
  solved: puzzle => puzzle.board.up.every((value, i) => value === puzzle.answer[i]),
  hint(puzzle) {
    const lever = pick(range(puzzle.answer.length).filter(i => !puzzle.tips.some(tip => tip.lever === i) && puzzle.board.up[i] !== puzzle.answer[i]));
    return lever === undefined ? null : { lever, up: puzzle.answer[lever] };
  }
};

/* ---------- La vitrina: un medallón auténtico entre muchos ---------- */
export function medalFits(clue, medal) {
  const has = ({ f, v }) => medal[f] === v;
  switch (clue.t) {
    case 'is': return has(clue);
    case 'not': return !has(clue);
    case 'either': return clue.v.includes(medal[clue.f]);
    case 'more': return medal.gems > clue.v;
    case 'less': return medal.gems < clue.v;
    default: return has(clue.one) !== has(clue.two);
  }
}
const cabinet = range(4).flatMap(shape => range(3).flatMap(metal => range(3).flatMap(gems => [true, false].map(ribbon => ({ shape, metal, gems: gems + 1, ribbon })))));
const medals = {
  create(level, share) {
    const size = [12, 15, 18][level];
    const kinds = [['is', 'not', 'not', 'either', 'more', 'less'], ['not', 'not', 'either', 'more', 'less', 'one'], ['not', 'not', 'one', 'one', 'more', 'less']][level];
    return draw(() => {
      const items = shuffled(cabinet).slice(0, size), answer = randomInt(size), real = items[answer];
      const clues = deduce({
        worlds: items, fits: medalFits, least: [4, 5, 5][level], most: 7, share,
        offer(chosen) {
          const t = pick(kinds), f = pick(['shape', 'metal', 'gems', 'ribbon']);
          if (chosen.filter(item => item.t === t).length > (t === 'not' ? 2 : 1)) return null;
          if (t === 'more' || t === 'less') {
            const clue = { t, v: t === 'more' ? between(1, 2) : between(2, 3) };
            return medalFits(clue, real) ? clue : null;
          }
          if (t === 'one') {
            const two = pick(['shape', 'metal', 'gems'].filter(other => other !== f));
            const clue = { t, one: { f, v: f === 'ribbon' ? true : pick(items)[f] }, two: { f: two, v: pick(items)[two] } };
            return medalFits(clue, real) ? clue : null;
          }
          if (f === 'ribbon') return t === 'either' ? null : { t: real.ribbon ? 'is' : 'not', f, v: true };
          if (t === 'is') return f === 'gems' ? null : { t, f, v: real[f] };
          const other = pick(items)[f];
          if (other === real[f] || (t === 'either' && f !== 'shape')) return null;
          return t === 'not' ? { t, f, v: other } : { t, f, v: [real[f], other].sort((a, b) => a - b) };
        }
      });
      return clues && { answer, clues, items, board: { out: range(size).map(() => false) } };
    });
  },
  move(puzzle, { item, out }) {
    check(Number.isInteger(item) && item >= 0 && item < puzzle.items.length && typeof out === 'boolean');
    puzzle.board.out[item] = out;
  },
  ready: puzzle => puzzle.board.out.filter(out => !out).length === 1,
  solved: puzzle => puzzle.board.out.every((out, i) => out === (i !== puzzle.answer)),
  hint(puzzle) {
    const { out } = puzzle.board;
    const wrong = shuffled(range(puzzle.items.length).filter(i => i !== puzzle.answer && !out[i]));
    if (!wrong.length && !out[puzzle.answer]) return null;
    const removed = wrong.slice(0, Math.ceil(wrong.length / 2));
    for (const i of removed) out[i] = true;
    // Si el auténtico estaba tachado, la ayuda también lo rescata.
    const rescued = out[puzzle.answer];
    out[puzzle.answer] = false;
    return { removed: removed.length, ...(rescued ? { rescued: puzzle.answer } : {}) };
  },
  extra: puzzle => ({ items: puzzle.items })
};

/* ---------- El suelo trampa: cada persona ve unas baldosas rotas y mueve en unas direcciones ---------- */
export const steps = [[-1, 0], [0, 1], [1, 0], [0, -1]];
const neighbours = (cell, cols, rows) => steps.map(([dy, dx], dir) => {
  const x = cell % cols + dx, y = Math.floor(cell / cols) + dy;
  return x < 0 || y < 0 || x >= cols || y >= rows ? null : { dir, cell: y * cols + x };
}).filter(Boolean);

// Camino más corto por baldosas sanas. Sirve para comprobar que hay salida y para la ayuda.
export function safeRoute({ cols, rows, traps, exit }, from) {
  const before = new Map([[from, null]]), queue = [from];
  for (const cell of queue) {
    if (cell === exit) break;
    for (const { cell: next } of neighbours(cell, cols, rows)) {
      if (before.has(next) || traps.includes(next)) continue;
      before.set(next, cell);
      queue.push(next);
    }
  }
  if (!before.has(exit)) return null;
  const route = [exit];
  while (route[0] !== from) route.unshift(before.get(route[0]));
  return route;
}
const floor = {
  live: true,
  create(level) {
    const cols = [5, 6, 6][level], rows = [5, 6, 7][level], size = cols * rows;
    return draw(() => {
      const start = size - 1 - randomInt(cols), exit = randomInt(cols);
      // Un paseo que no se toca a sí mismo: el camino serpentea y casi todo lo demás está roto.
      const path = [start];
      while (path.at(-1) !== exit) {
        const here = path.at(-1);
        const options = neighbours(here, cols, rows).filter(({ cell }) => !path.includes(cell)
          && neighbours(cell, cols, rows).filter(item => path.includes(item.cell)).length === 1);
        if (!options.length) return null;
        path.push(pick(options).cell);
      }
      if (path.length < cols + rows + level) return null;
      const spare = shuffled(range(size).filter(cell => !path.includes(cell)));
      const traps = spare.slice(0, spare.length - [3, 2, 2][level]);
      if (safeRoute({ cols, rows, traps, exit }, start).length < cols + rows - 2) return null;
      return { traps, clues: [], board: { cols, rows, start, exit, token: start, broken: [], moves: 0 } };
    });
  },
  solved: ({ board }) => board.token === board.exit,
  hint(puzzle) {
    const { board, traps } = puzzle;
    const route = safeRoute({ ...board, traps }, board.token);
    return { route: route.slice(1, 5) };
  }
};

/* ---------- La última puerta: una melodía repartida entre todos ---------- */
const ritual = {
  live: true,
  create(level) {
    const length = [6, 8, 10][level], bells = 6;
    return draw(() => {
      const melody = [];
      while (melody.length < length) {
        const bell = randomInt(bells);
        if (bell !== melody.at(-1)) melody.push(bell);
      }
      if (new Set(melody).size < Math.min(bells, length - 1)) return null;
      return { answer: melody, clues: [], board: { bells, length, played: 0 } };
    });
  },
  solved: ({ board }) => board.played === board.length,
  hint(puzzle) {
    const hidden = range(puzzle.answer.length).filter(i => !puzzle.tips.some(tip => tip.steps.includes(i)));
    return hidden.length ? { steps: hidden.slice(0, Math.ceil(puzzle.answer.length / 2)) } : null;
  }
};

export const puzzles = { order, code, sums, levers, medals, floor, ritual };
export const logicTypes = ['order', 'code', 'sums', 'levers', 'medals'];
