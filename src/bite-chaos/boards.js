import { games } from './microgames.js';
import { node } from './kit.js';
import { directional, lanes, maze, orbit, stack, targets } from './boards-action.js';
import { code, constellation, cups, fireflies, pairs, reactor, recall, series, simon, sort, wires } from './boards-mind.js';
import { bar, freeze, hold, mash, rhythm, signal, zero } from './boards-timing.js';

export { button, node, tileFace } from './kit.js';

// Cada tipo de reto con su tablero. Todos reciben la misma API: record, submit, good, bad y now.
const boards = {
  orbit: (root, id, card, api) => orbit(root, card, api),
  stars: (root, id, card, api) => constellation(root, card, api),
  reactor: (root, id, card, api) => reactor(root, card, api),
  sparks: (root, id, card, api) => fireflies(root, card, api),
  series,
  choice: recall,
  simon: (root, id, card, api) => simon(root, card, api),
  code: (root, id, card, api) => code(root, card, api),
  cups: (root, id, card, api) => cups(root, card, api),
  sort: (root, id, card, api) => sort(root, card, api),
  pairs: (root, id, card, api) => pairs(root, card, api),
  wires: (root, id, card, api) => wires(root, card, api),
  direction: (root, id, card, api) => directional(root, card, api),
  maze: (root, id, card, api) => maze(root, card, api),
  lanes,
  targets: (root, id, card, api) => targets(root, card, api),
  stack: (root, id, card, api) => stack(root, card, api),
  timing: (root, id, card, api) => (id === 'signal' ? signal : zero)(root, card, api),
  bar: (root, id, card, api) => bar(root, card, api),
  rhythm: (root, id, card, api) => rhythm(root, card, api),
  hold: (root, id, card, api) => hold(root, card, api),
  mash: (root, id, card, api) => mash(root, card, api),
  freeze: (root, id, card, api) => freeze(root, card, api)
};

export function makeBoard(id, card, api) {
  const root = node('div', undefined, 'chaos-board');
  root.dataset.challenge = id;
  return { root, ...boards[games[id].kind](root, id, card, api) };
}
