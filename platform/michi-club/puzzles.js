import { createHash, randomBytes } from 'node:crypto';

// A stable stream keeps a challenge identical across restarts and devices.
// Free play uses a new seed on every board.
export function generator(seed = randomBytes(16)) {
  let state = createHash('sha256').update(seed).digest().readUInt32LE();
  const pick = limit => {
    state = (state + 0x6d2b79f5) | 0;
    let x = Math.imul(state ^ state >>> 15, 1 | state);
    x ^= x + Math.imul(x ^ x >>> 7, 61 | x);
    return Math.floor(((x ^ x >>> 14) >>> 0) * limit / 0x100000000);
  };
  function shuffle(items) {
    const result = items.slice();
    for (let i = result.length - 1; i > 0; i--) {
      const j = pick(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    return result;
  }
  return { pick, shuffle };
}

// Grow connected patches out of a valid set of hiding places. Give each
// patch a random identity so that its colour cannot reveal a row or column.
function layout(n, { pick, shuffle }) {
  const cells = [];
  function place(row, used, previous) {
    if (row === n) return true;
    for (const x of shuffle(columns)) {
      if (used & (1 << x) || Math.abs(previous - x) === 1) continue;
      cells[row] = row * n + x;
      if (place(row + 1, used | (1 << x), x)) return true;
    }
    return false;
  }
  const columns = Array.from({ length: n }, (_, i) => i);
  place(0, 0, -2);
  const regions = Array(n * n).fill(-1);
  const positions = shuffle(cells);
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
  const active = shuffle(columns).slice(1);
  const small = new Set(active.slice(0, Math.max(0, n - 6)));
  while (active.length) {
    const index = pick(active.length);
    const region = active[index], queue = edges[region];
    if (!queue.length) {
      active.splice(index, 1);
      continue;
    }
    const j = pick(queue.length);
    const cell = queue[j];
    queue[j] = queue.at(-1);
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

// Branch on the region with the fewest legal cells. A row-by-row search
// can take millions of branches on a 14×14 grid with small isolated patches.
export function solutions({ n, regions, given }) {
  const zones = Array.from({ length: n }, () => []);
  regions.forEach((zone, cell) => zones[zone].push(cell));
  for (const cell of given) zones[regions[cell]] = [cell];
  const found = [], chosen = Array(n).fill(-1);
  function visit(remaining, rows, columns) {
    if (!remaining) return found.push([...chosen]);
    let best, which;
    for (let mask = remaining; mask; mask &= mask - 1) {
      const bit = mask & -mask;
      const options = [];
      for (const cell of zones[31 - Math.clz32(bit)]) {
        const y = Math.floor(cell / n), x = cell % n;
        if (rows & (1 << y) || columns & (1 << x)) continue;
        if (y && chosen[y-1] >= 0 && Math.abs(chosen[y-1] % n - x) === 1) continue;
        if (y+1 < n && chosen[y+1] >= 0 && Math.abs(chosen[y+1] % n - x) === 1) continue;
        options.push(cell);
        if (best && options.length >= best.length) break;
      }
      if (!options.length) return;
      if (!best || options.length < best.length) { best = options; which = bit; }
    }
    for (const cell of best) {
      const y = Math.floor(cell / n);
      chosen[y] = cell;
      visit(remaining ^ which, rows | (1 << y), columns | (1 << (cell % n)));
      chosen[y] = -1;
      if (found.length === 2) break;
    }
  }
  visit((1 << n) - 1, 0, 0);
  return found;
}

export function puzzle(n, random = generator()) {
  if (!Number.isInteger(n) || n < 5 || n > 14) throw Error('Tamaño de tablero no válido.');
  let best;
  // If a board is ambiguous, add a starter cat where an alternative
  // solution differs, then prove uniqueness again.
  for (let i = 0; i < (n <= 8 ? 28 : 10); i++) {
    const board = layout(n, random);
    const { given, positions } = board;
    while (!best || given.length < best.given.length) {
      const options = solutions(board);
      if (options.length === 1) {
        best = board;
        break;
      }
      const wrong = options.find(cells => cells.some(c => !positions.includes(c)));
      const candidates = positions.filter(cell => !wrong.includes(cell));
      given.push(candidates[random.pick(candidates.length)]);
    }
    if (!best.given.length) break;
  }
  return best;
}
