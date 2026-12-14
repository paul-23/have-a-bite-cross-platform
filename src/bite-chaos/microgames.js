import { tr } from '../mobile-utils.js';
export const roundMs = 12_000;
export const introMs = 1_500;
export const playMs = 8_300;
export const revealMs = 10_500;
export const durations = [3, 4, 5];
export const traceLimits = { choice: 1, direction: 1, timing: 1, sequence: 8, maze: 40, lanes: 24, stack: 3, freeze: 1, pulse: 2, orbit: 3, stars: 6, reactor: 16, sparks: 7 };
export const timingWindows = { zero: 430, bar: 14, signal: 950, pulse: 450 };

export const colors = {
  amber: { name: tr('Ámbar'), fill: '#ffcb65' }, cyan: { name: tr('Cian'), fill: '#82e9fb' },
  plum: { name: tr('Violeta'), fill: '#cbadff' }, rose: { name: tr('Rosa'), fill: '#ffaac7' }
};
export const symbols = ['◆', '✦', '▲', '●', '✚', '⬟', '☾', '✿'];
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

function numbers(value, random) {
  const options = new Set([value]);
  for (const delta of shuffle([-5,-4,-3,-2,-1,1,2,3,4,5], random)) {
    if (value + delta >= 0) options.add(value + delta);
    if (options.size === 4) break;
  }
  return { options: shuffle([...options], random), answer: value };
}

function colorCard(random) {
  const options = shuffle(Object.keys(colors), random);
  const index = random(options.length);
  return { options, answer: options[index], ink: options[(index + 1 + random(options.length - 1)) % options.length] };
}

function oddCard(random) {
  const [base, different] = shuffle(symbols, random);
  const answer = random(12);
  return { options: Array.from({ length: 12 }, (_, i) => i === answer ? different : base), answer };
}

function missingCard(random) {
  const options = shuffle(symbols, random).slice(0, 6);
  const sequence = options.slice(0, 5);
  return { sequence, options: shuffle(options, random), answer: sequence[random(sequence.length)] };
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
  const exits = depth.flatMap((distance, index) => distance >= 7 && distance <= 11 ? [index] : []);
  return { walls, size, exit: exits[random(exits.length)] };
}

function fallingCard(random, count) {
  return { objects: Array.from({ length: count }, (_, index) => ({
    lane: random(3), at: 1_450 + index * 1_050 + random(240)
  })) };
}

const definition = (name, instruction, kind, color, make, options = {}) => ({ name, instruction, kind, color, make, ...options });

export function orbitAngle(card, ms) {
  return (card.start + ms * 360 / card.period) % 360;
}

export function aligned(card, ms, index) {
  const offset = orbitAngle(card, ms) - card.gates[index];
  return Math.abs((offset + 540) % 360 - 180) <= 29;
}

export function reactorTurns(card, values) {
  const turns = [...card.rotors];
  for (const index of values) turns[index]++;
  return turns;
}

export const games = {
  orbit: definition(tr('Salto orbital'), tr('Pulsa tres veces, una al cruzar cada arco luminoso.'), 'orbit', 'cyan', random => {
    const start = random(360);
    return { start, period: 2100 + random(401), gates: [125, 245, 365].map(angle => (angle + start + random(30)) % 360) };
  }),
  stars: definition(tr('Constelación'), tr('Une las estrellas del 1 al 6 deslizando o tocando en orden.'), 'stars', 'plum',
    random => ({ options: shuffle([1,2,3,4,5,6], random) })),
  reactor: definition(tr('Reactor polar'), tr('Gira las cuatro flechas hasta que apunten al centro.'), 'reactor', 'amber',
    random => ({ rotors: shuffle([1, 2, 3, 1 + random(3)], random) })),
  sparks: definition(tr('Luciérnagas'), tr('Atrapa siete luciérnagas. Solo vale la que está encendida.'), 'sparks', 'rose', random => ({
    sequence: shuffle(Array.from({ length: 9 }, (_, i) => i), random).slice(0, 7)
  })),
  color: definition(tr('Color cruzado'), tr('Toca el color que nombra la palabra.'), 'choice', 'rose', colorCard),
  odd: definition(tr('El infiltrado'), tr('Toca el único símbolo distinto.'), 'choice', 'cyan', oddCard),
  dodge: definition(tr('Lluvia de chatarra'), tr('Cambia de carril y esquiva toda la chatarra.'), 'lanes', 'rose', random => fallingCard(random, 5)),
  memory: definition(tr('Eco de símbolos'), tr('Memoriza la secuencia y repítela en orden.'), 'sequence', 'plum', random => {
    const options = shuffle(symbols, random).slice(0, 5);
    return { options, sequence: Array.from({ length: 4 }, () => options[random(options.length)]) };
  }, { reveal: 2_300 }),
  zero: definition(tr('A cero'), tr('Pulsa justo cuando el contador llegue a cero.'), 'timing', 'amber', random => ({ target: 3_300 + random(2_701) })),
  opposite: definition(tr('Al revés'), tr('Desliza o pulsa en la dirección contraria a la flecha.'), 'direction', 'cyan', random => ({ direction: random(4) })),
  sort: definition(tr('Orden exprés'), tr('Toca los números de menor a mayor.'), 'sequence', 'amber', random => ({
    options: shuffle(Array.from({ length: 30 }, (_, i) => i + 1), random).slice(0, 6)
  })),
  bar: definition(tr('Zona dulce'), tr('Detén la barra dentro de la franja marcada.'), 'timing', 'plum', random => ({
    target: 26 + random(49), period: 1_600 + random(501)
  })),
  maze: definition(tr('La escapatoria'), tr('Mueve la ficha hasta la puerta.'), 'maze', 'cyan', mazeCard),
  freeze: definition(tr('¡Quieto!'), tr('Deja pasar todo el tiempo sin pulsar el botón.'), 'freeze', 'rose', () => ({})),
  math: definition(tr('Cuentas que queman'), tr('Elige el resultado de la operación.'), 'choice', 'amber', random => {
    const a = 2 + random(11), b = 2 + random(8), operator = random(3);
    const value = [a + b, Math.abs(a - b), a * b][operator];
    const expression = [a + ' + ' + b, Math.max(a, b) + ' − ' + Math.min(a, b), a + ' × ' + b][operator];
    return { ...numbers(value, random), expression };
  }),
  wire: definition(tr('Cable crítico'), tr('Corta únicamente el cable que te pide la tarjeta.'), 'choice', 'rose', colorCard),
  stack: definition(tr('Torre torpe'), tr('Para tres bloques sobre la torre sin que pierdan el apoyo.'), 'stack', 'plum', random => ({
    period: 1_700 + random(401), offset: random(900)
  })),
  catch: definition(tr('Cesta cósmica'), tr('Cambia de carril y atrapa al menos cuatro estrellas.'), 'lanes', 'cyan', random => fallingCard(random, 6)),
  missing: definition(tr('Pieza perdida'), tr('Recuerda los símbolos y toca el que desaparezca.'), 'choice', 'plum', missingCard, { reveal: 2_200 }),
  count: definition(tr('Recuento fugaz'), tr('Cuenta los destellos y elige cuántos hay.'), 'choice', 'amber', random => {
    const count = 4 + random(10);
    return { ...numbers(count, random), count };
  }),
  parity: definition(tr('Número rebelde'), tr('Toca el único número con la paridad indicada.'), 'choice', 'cyan', random => {
    const parity = random(2);
    const answer = parity + 2 + random(15) * 2;
    const rest = shuffle(Array.from({ length: 18 }, (_, i) => 3 - parity + i * 2), random).slice(0, 5);
    return { options: shuffle([answer, ...rest], random), answer, parity };
  }),
  pairs: definition(tr('Gemelos perdidos'), tr('Toca los dos símbolos idénticos.'), 'sequence', 'rose', random => {
    const options = shuffle(symbols, random).slice(0, 6);
    return { options: shuffle(options.concat(options[random(options.length)]), random) };
  }),
  signal: definition(tr('Semáforo trampa'), tr('Pulsa solo cuando aparezca la señal verde.'), 'timing', 'cyan', random => ({ target: 2_700 + random(3_801) })),
  pulse: definition(tr('Doble pulso'), tr('Pulsa en cada uno de los dos destellos.'), 'pulse', 'plum', random => ({
    beats: [2_300 + random(701), 5_300 + random(701)]
  }))
};

export function makeCard(id, random) {
  return games[id].make(random);
}

export function sweep(ms, period, offset = 0) {
  const part = ((ms + offset) % period) / period;
  return 100 * (part < .5 ? 2 * part : 2 * (1 - part));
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

export function laneContacts(card, trace) {
  return card.objects.filter(object => laneAt(trace, object.at) === object.lane);
}

export function passes(id, card, trace) {
  const { kind } = games[id];
  const values = trace.map(input => input.value);
  const first = trace[0];
  switch (kind) {
    case 'orbit': return trace.length === 3 && trace.every(({ at }, i) => aligned(card, at, i));
    case 'stars': return values.length === 6 && values.every((value, i) => card.options[value] === i + 1);
    case 'sparks': return values.length === card.sequence.length && values.every((value, i) => value === card.sequence[i]);
    case 'reactor': return values.every(value => Number.isInteger(value) && value >= 0 && value < 4)
      && reactorTurns(card, values).every(turn => turn % 4 === 0);
    case 'choice': return trace.length === 1 && first.value === card.answer && first.at >= (games[id].reveal || 0);
    case 'direction': return trace.length === 1 && first.value === (card.direction + 2) % 4;
    case 'sequence':
      if (id === 'memory') return trace.length === card.sequence.length && first.at >= games[id].reveal
        && card.sequence.every((value, i) => value === values[i]);
      if (id === 'sort') return [...card.options].sort((a,b) => a-b).every((value, i) => value === values[i])
        && values.length === card.options.length;
      return trace.length === 2 && values.every(value => Number.isInteger(value) && value >= 0 && value < card.options.length)
        && values[0] !== values[1]
        && card.options[values[0]] === card.options[values[1]];
    case 'timing':
      if (trace.length !== 1) return false;
      if (id === 'bar') return Math.abs(sweep(first.at, card.period) - card.target) <= timingWindows.bar;
      if (id === 'signal') return first.at >= card.target && first.at <= card.target + timingWindows.signal;
      return Math.abs(first.at - card.target) <= timingWindows.zero;
    case 'pulse': return trace.length === 2 && trace.every(({ at }, i) => Math.abs(at - card.beats[i]) <= timingWindows.pulse);
    case 'maze': return values.reduce((position, move) => stepMaze(card, position, move), 0) === card.exit;
    case 'freeze': return trace.length === 0;
    case 'stack': return trace.length === 3 && !tower(card, trace).dropped;
    case 'lanes': {
      const hits = laneContacts(card, trace).length;
      return id === 'dodge' ? hits === 0 : hits >= 4;
    }
    default: return false;
  }
}
