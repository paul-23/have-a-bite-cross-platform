// Resuelve una sala de Bite Escape solo con lo que enseñan las pantallas, como haría un equipo que lo cuenta todo.
import { compare, leverFits, medalFits, orderFits, safeRoute, sumFits } from '../../platform/party/escape-puzzles.js';

const range = n => Array.from({ length: n }, (_, i) => i);
function* arrangements(items, size = items.length) {
  if (!size) { yield []; return; }
  for (const item of items) for (const rest of arrangements(items.filter(other => other !== item), size - 1)) yield [item, ...rest];
}
function only(worlds, fits, clues) {
  const found = [...worlds].filter(world => clues.every(clue => fits(clue, world)));
  if (found.length !== 1) throw Error('Hay ' + found.length + ' soluciones.');
  return found[0];
}

export function solve(views) {
  const [{ puzzle }] = views, { type, board } = puzzle;
  const clues = views.flatMap(view => view.puzzle.clues ?? []);
  switch (type) {
    case 'order': return only(arrangements(range(board.row.length)), orderFits, clues);
    case 'code': return only(arrangements(range(10), board.values.length),
      (clue, code) => compare(clue.guess, code).join() === [clue.well, clue.near].join(), clues);
    case 'sums': return only(arrangements(range(9).map(n => n + 1), board.values.length), sumFits, clues);
    case 'levers': return only(range(2 ** board.up.length).map(mask => board.up.map((_, i) => Boolean(mask & 2 ** i))), leverFits, clues);
    case 'medals': return puzzle.items.indexOf(only(puzzle.items, medalFits, clues));
    case 'floor': return safeRoute({ ...board, traps: views.flatMap(view => view.puzzle.traps.map(trap => trap.cell)) }, board.token);
    default: return puzzle.steps.map((_, i) => views.map(view => view.puzzle.steps[i].bell).find(bell => bell !== undefined));
  }
}

// Jugadas que dejan el cierre resuelto, como pares [evento, datos, índice de quien puede hacerlo].
export function moves(views) {
  const [{ puzzle }] = views, { type, board } = puzzle, answer = solve(views);
  const seat = id => views.findIndex(view => view.me === id);
  switch (type) {
    case 'order': {
      const row = board.row.slice(), list = [];
      answer.forEach((item, i) => {
        if (row[i] === item) return;
        const other = row[i], from = row.indexOf(item);
        list.push(['move', { a: other, b: item }, 0]);
        [row[i], row[from]] = [item, other];
      });
      return list;
    }
    case 'code': case 'sums': return answer.map((value, slot) => ['move', { slot, value }, slot % views.length]);
    case 'levers': return answer.map((up, lever) => ['move', { lever, up }, lever % views.length]);
    case 'medals': return puzzle.items.map((_, item) => ['move', { item, out: item !== answer }, item % views.length]);
    case 'floor': return answer.slice(1).map((cell, i) => {
      const from = answer[i], dir = { [-board.cols]: 0, 1: 1, [board.cols]: 2, [-1]: 3 }[cell - from];
      return ['step', { dir, from }, seat(puzzle.movers[dir][0])];
    });
    default: return answer.map((bell, step) => ['play', { bell, step }, seat(puzzle.bells[bell])]);
  }
}
