import { tr } from '../mobile-utils.js';
// Reglas compartidas por la mesa y el servidor: el servidor repite cada registro de pulsaciones con estas funciones.
// Cada ronda: 3 s de cuenta atrás para leer el reto, 8,3 s de juego y el resultado.
export const introMs = 3_000;
export const playMs = 8_300;
export const revealMs = introMs + playMs + 700;
export const roundMs = revealMs + 1_500;
export const durations = [3, 4, 5];
export const roundsFor = minutes => Math.round(minutes * 60_000 / roundMs);
export const timingWindows = { zero: 250, signal: 700, rhythm: 165, hold: 6 };

export const colors = {
  amber: { name: tr('Ámbar'), fill: '#ffcb65' }, cyan: { name: tr('Cian'), fill: '#82e9fb' },
  plum: { name: tr('Violeta'), fill: '#cbadff' }, rose: { name: tr('Rosa'), fill: '#ffaac7' },
  lime: { name: tr('Lima'), fill: '#c6f57c' }
};
const inks = ['amber', 'cyan', 'plum', 'rose'];
export const symbols = ['◆', '✦', '▲', '●', '✚', '⬟', '☾', '✿'];
export const tints = ['#8beaff', '#ffd76a', '#ff9db7'];
export const arrows = ['↑', '→', '↓', '←'];
export const directions = [tr('Arriba'), tr('Derecha'), tr('Abajo'), tr('Izquierda')];
const movement = [[0,-1], [1,0], [0,1], [-1,0]];

export function shuffle(items, random) {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = random(i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

const pick = (items, random) => items[random(items.length)];

function numbers(value, random, spread = 5) {
  const options = new Set([value]);
  const deltas = Array.from({ length: spread * 2 }, (_, i) => i < spread ? i - spread : i - spread + 1);
  for (const delta of shuffle(deltas, random)) {
    if (value + delta >= 0) options.add(value + delta);
    if (options.size === 4) break;
  }
  return { options: shuffle([...options], random), answer: value };
}

// Palabra y tinta nunca coinciden: hay que leer, no mirar el color.
function stroop(random) {
  const options = shuffle(inks, random);
  const word = pick(inks, random);
  const ink = pick(inks.filter(color => color !== word), random);
  return { word, ink, options, answer: word };
}

function oddStep(random, size) {
  const [base, different] = shuffle(symbols, random);
  const answer = random(size);
  return { options: Array.from({ length: size }, (_, i) => i === answer ? different : base), answer };
}

function mathStep(random, level) {
  const a = 2 + random(8), b = 2 + random(8), c = 2 + random(9);
  const [value, expression] = [
    [a + b + c, a + ' + ' + b + ' + ' + c],
    [a * b, a + ' × ' + b],
    [a * b - c, a + ' × ' + b + ' − ' + c]
  ][level];
  return { ...numbers(value, random, level ? 6 : 4), expression };
}

function parityStep(random) {
  const parity = random(2);
  const answer = parity + 2 + random(40) * 2;
  const rest = shuffle(Array.from({ length: 40 }, (_, i) => 3 - parity + i * 2), random).slice(0, 5);
  return { options: shuffle([answer, ...rest], random), answer, parity };
}

// Una cifra suelta frente a una operación que se le parece.
function duelStep(random) {
  const a = 3 + random(7), b = 3 + random(7), value = a * b;
  const other = value + pick([-3, -2, -1, 1, 2, 3], random);
  const left = random(2) === 0;
  const sides = left ? [a + ' × ' + b, String(other)] : [String(other), a + ' × ' + b];
  const values = left ? [value, other] : [other, value];
  return { sides, answer: values[0] > values[1] ? 0 : 1 };
}

function mazeCard(random) {
  const size = 5, cells = size * size;
  const walls = Array(cells).fill(15), depth = Array(cells).fill(-1);
  function open(cell, steps) {
    depth[cell] = steps;
    for (const direction of shuffle([0,1,2,3], random)) {
      const [dx, dy] = movement[direction];
      const x = cell % size + dx, y = Math.floor(cell / size) + dy;
      if (x < 0 || y < 0 || x >= size || y >= size) continue;
      const next = y * size + x;
      if (depth[next] >= 0) continue;
      walls[cell] &= ~(1 << direction);
      walls[next] &= ~(1 << ((direction + 2) % 4));
      open(next, steps + 1);
    }
  }
  open(0, 0);
  const far = Math.max(...depth);
  const exits = depth.flatMap((distance, index) => distance >= Math.min(9, far) && distance <= 13 ? [index] : []);
  return { walls, size, exit: exits[random(exits.length)] };
}

// Caen cada vez más deprisa. Algunas piezas ocupan dos carriles.
function rainCard(random) {
  let at = 1_000;
  return { objects: Array.from({ length: 9 }, (_, index) => {
    const lane = random(3), wide = index > 1 && random(3) === 0;
    const object = { lanes: wide ? [lane, (lane + 1 + random(2)) % 3] : [lane], at };
    at += 760 - index * 22 + random(120);
    return object;
  }) };
}

function basketCard(random) {
  const kinds = shuffle([false, false, false, false, false, false, false, true, true, true], random);
  if (kinds[0]) kinds.push(kinds.shift());
  let at = 950;
  return { objects: kinds.map((bad, index) => {
    const object = { lanes: [random(3)], at, bad };
    at += 700 - index * 18 + random(110);
    return object;
  }) };
}

function rhythmCard(random) {
  let at = 1_100;
  return { notes: Array.from({ length: 6 }, () => {
    const note = at;
    at += pick([480, 620, 780], random);
    return note;
  }) };
}

function targetsCard(random) {
  const kinds = shuffle([...Array(7).fill('target'), ...Array(3).fill('bomb')], random);
  if (kinds[0] === 'bomb') kinds.push(kinds.shift());
  let at = 700, last = -1;
  return { life: 950, pops: kinds.map(kind => {
    let cell = random(9);
    if (cell === last) cell = (cell + 1 + random(8)) % 9;
    last = cell;
    const pop = { cell, at, kind };
    at += 540 + random(160);
    return pop;
  }) };
}

function cupsCard(random) {
  const start = random(3);
  const swaps = Array.from({ length: 7 }, () => shuffle([0, 1, 2], random).slice(0, 2));
  const answer = swaps.reduce((ball, [a, b]) => ball === a ? b : ball === b ? a : ball, start);
  return { start, swaps, answer };
}

function flashesCard(random) {
  const count = 6 + random(8);
  const cells = shuffle(Array.from({ length: 16 }, (_, i) => i), random);
  const flashes = Array.from({ length: count }, (_, i) => ({ cell: cells[i % 16], at: 250 + Math.round(i * 2_350 / count) + random(90) }));
  return { ...numbers(count, random, 3), flashes, count };
}

const definition = (name, instruction, kind, color, limit, make, options = {}) => ({ name, instruction, kind, color, limit, make, ...options });

export function orbitAngle(card, ms) {
  return (card.start + ms * 360 / card.period) % 360;
}

export function aligned(card, ms, index) {
  const offset = orbitAngle(card, ms) - card.gates[index];
  return Math.abs((offset + 540) % 360 - 180) <= 27;
}

export function reactorTurns(card, values) {
  const turns = [...card.rotors];
  for (const index of values) turns[index]++;
  return turns;
}

export const games = {
  orbit: definition(tr('Salto orbital'), tr('Pulsa tres veces, una al cruzar cada arco luminoso.'), 'orbit', 'cyan', 3, random => {
    const start = random(360);
    return { start, period: 1_650 + random(401), gates: [125, 245, 365].map(angle => (angle + start + random(30)) % 360) };
  }),
  stars: definition(tr('Constelación'), tr('Une las estrellas del 1 al 7 deslizando o tocando en orden.'), 'stars', 'plum', 7,
    random => ({ options: shuffle([1,2,3,4,5,6,7], random) })),
  reactor: definition(tr('Reactor polar'), tr('Gira las cuatro flechas hasta que apunten al centro.'), 'reactor', 'amber', 16,
    random => ({ rotors: shuffle([1, 2, 3, 1 + random(3)], random) })),
  sparks: definition(tr('Luciérnagas'), tr('Atrapa siete luciérnagas. Solo vale la que está encendida.'), 'sparks', 'rose', 7, random => ({
    sequence: shuffle(Array.from({ length: 9 }, (_, i) => i), random).slice(0, 7)
  })),
  color: definition(tr('Color cruzado'), tr('Cuatro palabras seguidas: toca el color que dice cada una, no el de la tinta.'), 'series', 'rose', 4,
    random => ({ steps: Array.from({ length: 4 }, () => stroop(random)) })),
  odd: definition(tr('El infiltrado'), tr('Tres tableros, cada uno más grande: toca el único símbolo distinto.'), 'series', 'cyan', 3,
    random => ({ steps: [9, 12, 16].map(size => oddStep(random, size)) })),
  dodge: definition(tr('Lluvia de chatarra'), tr('Cambia de carril y esquiva toda la chatarra. Cada vez cae más rápido.'), 'lanes', 'rose', 30, rainCard, { ranked: false }),
  memory: definition(tr('Eco de símbolos'), tr('Mira qué símbolos se encienden y repítelos en el mismo orden.'), 'simon', 'plum', 5, random => {
    const options = shuffle(symbols, random).slice(0, 5);
    const sequence = [];
    while (sequence.length < 5) {
      const next = options[random(options.length)];
      if (next !== sequence.at(-1)) sequence.push(next);
    }
    return { options, sequence };
  }, { reveal: 2_900 }),
  zero: definition(tr('A cero'), tr('Pulsa justo en el cero. Al final el contador se apaga y vas a ciegas.'), 'timing', 'amber', 1,
    random => ({ target: 2_400 + random(1_501) })),
  opposite: definition(tr('Al revés'), tr('Cinco flechas seguidas: desliza o pulsa siempre hacia el lado contrario.'), 'direction', 'cyan', 5,
    random => ({ directions: Array.from({ length: 5 }, () => random(4)) })),
  sort: definition(tr('Orden exprés'), tr('Toca los números de menor a mayor. Ojo con los negativos.'), 'sort', 'amber', 7, random => ({
    options: shuffle(Array.from({ length: 60 }, (_, i) => i - 19).filter(value => value !== 0), random).slice(0, 7)
  })),
  bar: definition(tr('Zona dulce'), tr('Detén la barra en la franja tres veces. Cada vez va más rápida y la franja encoge.'), 'bar', 'plum', 3, random => ({
    stages: [[1_500, 13], [1_200, 11], [950, 9]].map(([period, window]) => ({ period, window, target: 22 + random(57), offset: random(period) }))
  })),
  maze: definition(tr('La escapatoria'), tr('Mueve la ficha hasta la puerta antes de que se cierre.'), 'maze', 'cyan', 40, mazeCard),
  freeze: definition(tr('¡Quieto!'), tr('No toques el botón pase lo que pase. Te lo va a poner difícil.'), 'freeze', 'rose', 1, random => ({
    tricks: shuffle(['now', 'flash', 'jump', 'alarm', 'beg', 'last'], random).slice(0, 5)
      .map((kind, i) => ({ kind, at: 900 + i * 1_400 + random(400) }))
  }), { ranked: false }),
  math: definition(tr('Cuentas que queman'), tr('Tres operaciones seguidas, cada una más difícil. Elige el resultado.'), 'series', 'amber', 3,
    random => ({ steps: [0, 1, 2].map(level => mathStep(random, level)) })),
  wire: definition(tr('Cable crítico'), tr('Corta los tres cables en el orden exacto que marca el detonador.'), 'wires', 'rose', 3, random => {
    const wires = shuffle(Object.keys(colors), random);
    return { wires, order: shuffle([0, 1, 2, 3, 4], random).slice(0, 3) };
  }),
  stack: definition(tr('Torre torpe'), tr('Suelta cuatro bloques sobre la torre sin que pierdan el apoyo.'), 'stack', 'plum', 4, random => ({
    period: 1_550 + random(351), offset: random(900)
  })),
  catch: definition(tr('Cesta cósmica'), tr('Atrapa cinco estrellas y esquiva los meteoritos.'), 'lanes', 'cyan', 30, basketCard),
  missing: definition(tr('Pieza perdida'), tr('Memoriza los seis símbolos y toca el que desaparezca.'), 'choice', 'plum', 1, random => {
    const shown = shuffle(symbols, random).slice(0, 6);
    return { shown, options: shuffle(symbols, random), answer: pick(shown, random) };
  }, { reveal: 2_200 }),
  count: definition(tr('Recuento fugaz'), tr('Los destellos aparecen y se esfuman. Cuéntalos y elige cuántos han salido.'), 'choice', 'amber', 1, flashesCard, { reveal: 2_950 }),
  parity: definition(tr('Número rebelde'), tr('Tres rondas: toca el único número con la paridad que se pide.'), 'series', 'cyan', 3,
    random => ({ steps: Array.from({ length: 3 }, () => parityStep(random)) })),
  pairs: definition(tr('Gemelos perdidos'), tr('Solo dos fichas son idénticas en forma y color. Encuéntralas.'), 'pairs', 'rose', 2, random => {
    const faces = shuffle(symbols.flatMap(symbol => tints.map((_, tint) => symbol + tint)), random);
    const options = faces.slice(0, 11);
    return { options: shuffle(options.concat(options[random(options.length)]), random) };
  }),
  signal: definition(tr('Semáforo trampa'), tr('Pulsa solo con el verde. Las luces falsas te quieren engañar.'), 'timing', 'cyan', 1, random => {
    const target = 2_000 + random(2_801);
    const decoys = Array.from({ length: 3 }, (_, i) => ({ at: 500 + Math.round((target - 900) * (i + 1) / 4) + random(200), kind: pick(['blue', 'blink', 'white'], random) }))
      .filter(decoy => decoy.at < target - 350);
    return { target, decoys };
  }),
  pulse: definition(tr('Ritmo loco'), tr('Pulsa cuando cada nota llegue al anillo. Puedes fallar una.'), 'rhythm', 'plum', 8, rhythmCard),
  targets: definition(tr('Tiro al blanco'), tr('Revienta seis dianas antes de que se escondan. Nunca toques una bomba.'), 'targets', 'amber', 14, targetsCard, { ranked: false }),
  cups: definition(tr('Trileros'), tr('Sigue la bola mientras se mezclan los vasos y toca el que la esconde.'), 'cups', 'cyan', 1, cupsCard, { reveal: 3_250 }),
  hold: definition(tr('Carga justa'), tr('Mantén pulsado para cargar y suelta dentro de la franja. Si te pasas, explota.'), 'hold', 'rose', 2, random => ({
    fill: 1_300 + random(601), target: 58 + random(28)
  })),
  mash: definition(tr('Turbina'), tr('Pulsa sin parar hasta llenar el depósito: treinta toques.'), 'mash', 'amber', 30, () => ({ taps: 30 })),
  code: definition(tr('Código secreto'), tr('Memoriza el código de cinco cifras y tecléalo cuando se borre.'), 'code', 'plum', 5, random => ({
    digits: Array.from({ length: 5 }, () => random(10))
  }), { reveal: 2_100 }),
  compare: definition(tr('Duelo de cifras'), tr('Cinco duelos seguidos: toca el lado que vale más.'), 'series', 'rose', 5,
    random => ({ steps: Array.from({ length: 5 }, () => duelStep(random)) }))
};

// La mesa no recibe las respuestas, pero puede deducirlas para reaccionar al instante.
export function evaluate(expression) {
  return expression.split(' + ').reduce((sum, term) => sum + term.split(' − ')
    .map(part => part.split(' × ').reduce((product, factor) => product * Number(factor), 1))
    .reduce((left, right) => left - right), 0);
}

export function seriesAnswer(id, step) {
  switch (id) {
    case 'color': return step.word;
    case 'odd': return step.options.findIndex(value => step.options.indexOf(value) === step.options.lastIndexOf(value));
    case 'math': return evaluate(step.expression);
    case 'parity': return step.options.find(value => value % 2 === step.parity);
    case 'compare': return evaluate(step.sides[0]) > evaluate(step.sides[1]) ? 0 : 1;
  }
}

export const cupsAnswer = card => card.swaps.reduce((ball, [a, b]) => ball === a ? b : ball === b ? a : ball, card.start);

export function makeCard(id, random) {
  return games[id].make(random);
}

export function sweep(ms, period, offset = 0) {
  const part = ((ms + offset) % period) / period;
  return 100 * (part < .5 ? 2 * part : 2 * (1 - part));
}

export function barPosition(card, stage, ms) {
  const { period, offset } = card.stages[stage];
  return sweep(ms, period, offset);
}

export function stepMaze(card, current, direction) {
  if (!Number.isInteger(direction) || direction < 0 || direction > 3 || card.walls[current] & (1 << direction)) return current;
  const [dx, dy] = movement[direction];
  return current + dy * card.size + dx;
}

export function tower(card, trace) {
  const levels = [{ left: 34, right: 66 }];
  for (const { at } of trace) {
    const center = 14 + .72 * sweep(at, card.period, card.offset + levels.length * 240);
    const base = levels[levels.length - 1];
    const left = Math.max(center - 16, base.left), right = Math.min(center + 16, base.right);
    if (right - left < 6) return { levels, dropped: true };
    levels.push({ left, right });
  }
  return { levels, dropped: false };
}

export function laneAt(trace, elapsed) {
  for (let i = trace.length - 1; i >= 0; i--) if (trace[i].at <= elapsed) return trace[i].value;
  return 1;
}

// Las partidas empezadas antes de los carriles dobles guardaban un solo carril.
const lanesOf = object => object.lanes ?? [object.lane];
export function laneContacts(card, trace) {
  return card.objects.filter(object => lanesOf(object).includes(laneAt(trace, object.at)));
}

// Cada toque se empareja con la primera nota libre que tenga cerca.
export function rhythmHits(card, trace) {
  const used = new Set();
  let hits = 0;
  for (const { at } of trace) {
    const index = card.notes.findIndex((note, i) => !used.has(i) && Math.abs(at - note) <= timingWindows.rhythm);
    if (index < 0) continue;
    used.add(index);
    hits++;
  }
  return hits;
}

export function targetHits(card, trace) {
  const hit = new Set();
  let bombs = 0;
  for (const { at, value } of trace) {
    const pop = card.pops[value];
    if (!pop || at < pop.at || at > pop.at + card.life) continue;
    if (pop.kind === 'bomb') bombs++;
    else hit.add(value);
  }
  return { hits: hit.size, bombs };
}

export function cupAt(card, ms) {
  const index = Math.floor((ms - 900) / 330);
  return { swap: index >= 0 && index < card.swaps.length ? index : -1, progress: ((ms - 900) % 330) / 330 };
}

export const holdLevel = (card, ms) => ms / card.fill * 100;

export function passes(id, card, trace) {
  const definition = games[id];
  const values = trace.map(input => input.value);
  const first = trace[0];
  const revealed = !definition.reveal || first?.at >= definition.reveal;
  switch (definition.kind) {
    case 'orbit': return trace.length === 3 && trace.every(({ at }, i) => aligned(card, at, i));
    case 'stars': return values.length === card.options.length && values.every((value, i) => card.options[value] === i + 1);
    case 'sparks': return values.length === card.sequence.length && values.every((value, i) => value === card.sequence[i]);
    case 'reactor': return values.every(value => Number.isInteger(value) && value >= 0 && value < 4)
      && reactorTurns(card, values).every(turn => turn % 4 === 0);
    case 'series': return values.length === card.steps.length && values.every((value, i) => value === card.steps[i].answer);
    case 'choice': case 'cups': return trace.length === 1 && first.value === card.answer && revealed;
    case 'simon': return revealed && values.length === card.sequence.length && values.every((value, i) => value === card.sequence[i]);
    case 'code': return revealed && values.length === card.digits.length && values.every((value, i) => value === card.digits[i]);
    case 'direction': return values.length === card.directions.length && values.every((value, i) => value === (card.directions[i] + 2) % 4);
    case 'sort': return values.length === card.options.length && [...card.options].sort((a, b) => a - b).every((value, i) => value === values[i]);
    case 'pairs': return trace.length === 2 && values.every(value => Number.isInteger(value) && value >= 0 && value < card.options.length)
      && values[0] !== values[1] && card.options[values[0]] === card.options[values[1]];
    case 'wires': return values.length === 3 && values.every((value, i) => value === card.order[i]);
    case 'timing':
      if (trace.length !== 1) return false;
      if (id === 'signal') return first.at >= card.target && first.at <= card.target + timingWindows.signal;
      return Math.abs(first.at - card.target) <= timingWindows.zero;
    case 'bar': return trace.length === 3 && trace.every(({ at }, i) => Math.abs(barPosition(card, i, at) - card.stages[i].target) <= card.stages[i].window);
    case 'rhythm': {
      const hits = rhythmHits(card, trace);
      return hits >= card.notes.length - 1 && trace.length - hits <= 1;
    }
    case 'targets': {
      const { hits, bombs } = targetHits(card, trace);
      return hits >= 6 && bombs === 0;
    }
    case 'hold': return trace.length === 2 && values[0] === 1 && values[1] === 0
      && Math.abs(holdLevel(card, trace[1].at - first.at) - card.target) <= timingWindows.hold;
    case 'mash': return trace.length === card.taps && trace.every(({ at }, i) => !i || at - trace[i - 1].at >= 40);
    case 'maze': return values.reduce((position, move) => stepMaze(card, position, move), 0) === card.exit;
    case 'freeze': return trace.length === 0;
    case 'stack': return trace.length === 4 && !tower(card, trace).dropped;
    case 'lanes': {
      const contacts = laneContacts(card, trace);
      if (id === 'dodge') return contacts.length === 0;
      return !contacts.some(object => object.bad) && contacts.length >= 5;
    }
    default: return false;
  }
}
