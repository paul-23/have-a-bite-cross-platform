import { randomInt } from 'node:crypto';
import { shuffled } from '../party/rules.js';

// Grow connected patches out of a valid set of hiding places. Give each
// patch a random identity so that its colour cannot reveal a row or column.
function layout(n) {
  const cells = [];
  function place(row, used, previous) {
    if (row === n) return true;
    for (const x of shuffled(columns)) {
      if (used & (1 << x) || Math.abs(previous - x) === 1) continue;
      cells[row] = row * n + x;
      if (place(row + 1, used | (1 << x), x)) return true;
    }
    return false;
  }
  const columns = Array.from({ length: n }, (_, i) => i);
  place(0, 0, -2);
  const regions = Array(n * n).fill(-1);
  const positions = shuffled(cells);
  const edges = positions.map(() => []);
  function paint(cell, region) {
    regions[cell] = region;
    const x = cell % n;
    if (x > 0) edges[region].push(cell - 1);
    if (x < n - 1) edges[region].push(cell + 1);
    if (cell >= n) edges[region].push(cell - n);
    if (cell < n * (n - 1)) edges[region].push(cell + n);
  }
  positions.forEach(paint);
  // A single-cell patch gives a natural opening. Limit a few more to pairs
  // on larger boards to avoid giving away too many cats.
  const active = shuffled(columns).slice(1);
  const small = new Set(active.slice(0, Math.max(0, n - 6)));
  while (active.length) {
    const index = randomInt(active.length);
    const region = active[index], queue = edges[region];
    if (!queue.length) {
      active.splice(index, 1);
      continue;
    }
    const pick = randomInt(queue.length);
    const cell = queue[pick];
    queue[pick] = queue.at(-1);
    queue.pop();
    if (regions[cell] === -1) {
      paint(cell, region);
      if (small.has(region)) active.splice(index, 1);
    }
  }
  // A small patch can seal off a corner. Extend a neighbouring region
  // into any isolated pocket before checking solutions.
  while (regions.includes(-1)) {
    const cell = regions.findIndex((zone, i) => zone === -1 && edges.some(queue => queue.includes(i)));
    const region = edges.findIndex(queue => queue.includes(cell));
    paint(cell, region);
  }
  return { n, regions, positions, given: [] };
}

// Look for a counterexample, stopping as soon as we have two solutions.
// This search uses only the information that the player can see.
export function solutions({ n, regions, given }) {
  const fixed = new Map(given.map(cell => [Math.floor(cell / n), cell % n]));
  const found = [], chosen = [];
  function visit(row, columns, patches, previous) {
    if (row === n) return found.push([...chosen]);
    const fixedX = fixed.get(row);
    for (let x = fixedX ?? 0; x <= (fixedX ?? n - 1) && found.length < 2; x++) {
      if ((columns & (1 << x)) || Math.abs(x - previous) === 1) continue;
      const cell = n * row + x, bit = 1 << regions[cell];
      if (patches & bit) continue;
      chosen[row] = cell;
      visit(row + 1, columns | (1 << x), patches | bit, x);
    }
  }
  visit(0, 0, 0, -2);
  return found;
}

export function puzzle(n) {
  if (![5, 6, 7, 8].includes(n)) throw Error('Tamaño de tablero no válido.');
  let best;
  // Limit generation time. If a board is ambiguous, add a starter cat
  // where an alternative solution differs, then prove uniqueness again.
  for (let i = 0; i < 28; i++) {
    const board = layout(n);
    const { given, positions } = board;
    while (!best || given.length < best.given.length) {
      const options = solutions(board);
      if (options.length === 1) {
        best = board;
        break;
      }
      const wrong = options.find(cells => cells.some(c => !positions.includes(c)));
      const candidates = positions.filter(cell => !wrong.includes(cell));
      given.push(candidates[randomInt(candidates.length)]);
    }
    if (!best.given.length) break;
  }
  return best;
}
