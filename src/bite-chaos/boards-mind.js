import { tr } from '../mobile-utils.js';
import { icon, symbolNames } from './icons.js';
import { bindTap, button, faceName, fill, gameButton, node, pips, press, replay, slotRow, tileFace } from './kit.js';
import { colors, cupAt, cupsAnswer, games, reactorTurns, directions, seriesAnswer } from './microgames.js';

// Retos de varias rondas: cada respuesta buena pasa a la siguiente y una mala lo termina.
export function series(root, id, card, api) {
  const { steps } = card;
  const progress = pips(steps.length);
  const clue = node('div', undefined, 'chaos-clue');
  const grid = node('div', undefined, 'chaos-choices');
  root.append(progress.group, clue, grid);
  let keys = [];

  function prompt(step) {
    switch (id) {
      case 'color': {
        const word = node('strong', colors[step.word].name, 'chaos-stroop');
        word.style.color = colors[step.ink].fill;
        return [node('span', tr('Lee la palabra'), 'chaos-caption'), word];
      }
      case 'math': return [node('strong', step.expression, 'chaos-expression')];
      case 'parity': return [node('span', tr('Busca un número'), 'chaos-caption'), node('strong', step.parity ? tr('Impar') : tr('Par'))];
      case 'compare': return [node('span', tr('¿Qué lado vale más?'), 'chaos-caption')];
      default: return [node('span', tr('¿Cuál es distinto?'), 'chaos-caption')];
    }
  }

  function option(step, value, index) {
    if (id === 'color') {
      const key = node('button', undefined, 'chaos-color');
      key.style.setProperty('--swatch', colors[value].fill);
      key.append(node('span', colors[value].name));
      key.setAttribute('aria-label', colors[value].name);
      return key;
    }
    if (id === 'compare') {
      const key = node('button', undefined, 'chaos-duel');
      key.append(node('strong', value), node('kbd', index ? '→' : '←', 'chaos-shortcut'));
      return key;
    }
    const key = node('button', undefined, 'chaos-tile');
    key.append(tileFace(value, id !== 'odd'));
    key.setAttribute('aria-label', String(faceName(value)));
    return key;
  }

  function show(index) {
    const step = steps[index];
    clue.replaceChildren(...prompt(step));
    const values = id === 'compare' ? step.sides : step.options;
    grid.className = 'chaos-choices chaos-grid-' + (id === 'compare' ? 'duel' : values.length);
    keys = values.map((value, i) => {
      const key = option(step, value, i);
      key.type = 'button';
      const choice = id === 'odd' || id === 'compare' ? i : value;
      bindTap(key, () => answer(index, choice, key));
      if (values.length <= 9 && id !== 'compare') {
        const shortcut = node('kbd', i + 1, 'chaos-shortcut');
        shortcut.setAttribute('aria-hidden', 'true');
        key.append(shortcut);
      }
      return key;
    });
    grid.replaceChildren(...keys);
    replay(clue, 'chaos-step-in');
    replay(grid, 'chaos-step-in');
  }

  function answer(index, choice, key) {
    if (api.trace.length !== index || !api.record(choice)) return;
    const right = choice === seriesAnswer(id, steps[index]);
    progress.mark(index, right ? 'done' : 'wrong');
    if (!right) {
      key.classList.add('chaos-wrong');
      api.bad(key);
      return api.submit();
    }
    key.classList.add('chaos-right');
    api.good(key);
    if (index + 1 === steps.length) return api.submit();
    setTimeout(() => api.trace.length === index + 1 && show(index + 1), 140);
  }

  show(0);
  return {
    choice: i => press(keys[i]),
    direction: d => id === 'compare' && (d === 1 || d === 3) && press(keys[d === 3 ? 0 : 1])
  };
}

// Primero se mira y luego se responde: Pieza perdida y Recuento fugaz.
export function recall(root, id, card, api) {
  const { reveal } = games[id];
  const clue = node('div', undefined, 'chaos-clue chaos-recall');
  const label = node('span', tr('Memoriza'), 'chaos-caption');
  const view = node('div', undefined, id === 'count' ? 'chaos-sky-grid' : 'chaos-pattern');
  clue.append(label, view);
  const grid = node('div', undefined, 'chaos-choices chaos-grid-' + card.options.length);
  let looking;
  const flashes = id === 'count' ? card.flashes.map(({ cell }) => {
    const spark = icon('✦', 'chaos-flash');
    spark.style.gridArea = (Math.floor(cell / 4) + 1) + ' / ' + (cell % 4 + 1);
    view.append(spark);
    return spark;
  }) : [];
  const keys = card.options.map((value, i) => {
    const key = button(undefined, null, 'chaos-tile');
    key.append(tileFace(value), node('kbd', i + 1, 'chaos-shortcut'));
    key.setAttribute('aria-label', String(faceName(value)));
    key.disabled = true;
    bindTap(key, () => {
      if (!api.record(value)) return;
      const right = id === 'count' ? value === card.count : card.shown.includes(value) && !card.remaining.includes(value);
      key.classList.add(right ? 'chaos-right' : 'chaos-wrong');
      api[right ? 'good' : 'bad'](key);
      api.submit();
    });
    return key;
  });
  grid.append(...keys);
  root.append(clue, grid);

  function paint(faces, missing) {
    view.replaceChildren(...faces.map(value => {
      const tile = node('span', undefined, 'chaos-pattern-tile');
      tile.setAttribute('aria-label', symbolNames[value]);
      tile.append(tileFace(value));
      return tile;
    }));
    if (missing) view.append(node('span', '?', 'chaos-pattern-tile chaos-missing'));
  }

  return {
    choice: i => press(keys[i]),
    frame(elapsed) {
      flashes.forEach((spark, i) => {
        const age = elapsed - card.flashes[i].at;
        spark.toggleAttribute('data-on', age >= 0 && age < 300);
      });
      const now = elapsed < reveal;
      if (now === looking) return;
      looking = now;
      keys.forEach(key => { key.disabled = now; });
      clue.classList.toggle('chaos-memorizing', now);
      if (id === 'count') {
        label.textContent = now ? tr('Cuenta los destellos') : tr('¿Cuántos han salido?');
        view.classList.toggle('chaos-dark', !now);
        return;
      }
      label.textContent = now ? tr('Memoriza') : tr('¿Cuál falta?');
      paint(now ? card.shown : card.remaining, !now);
      replay(view, 'chaos-step-in');
    }
  };
}

// Simón: los símbolos se encienden uno a uno y luego se repiten.
export function simon(root, card, api) {
  const { reveal } = games.memory;
  const status = node('span', tr('Mira la secuencia'), 'chaos-caption');
  const { group, slots } = slotRow(card.sequence.length);
  const head = node('div', undefined, 'chaos-clue chaos-memorizing');
  head.append(status, group);
  const ring = node('div', undefined, 'chaos-simon');
  const keys = card.options.map((value, i) => {
    const key = button(undefined, null, 'chaos-simon-key');
    key.style.setProperty('--slot', i);
    key.append(tileFace(value), node('kbd', i + 1, 'chaos-shortcut'));
    key.setAttribute('aria-label', symbolNames[value]);
    key.disabled = true;
    bindTap(key, () => {
      const index = api.trace.length;
      if (!api.record(value)) return;
      replay(key, 'chaos-lit');
      fill(slots[index], tileFace(value));
      if (value !== card.sequence[index]) {
        slots[index].classList.add('chaos-wrong');
        api.bad(key);
        return api.submit();
      }
      api.good(slots[index]);
      if (index + 1 === card.sequence.length) api.submit();
    });
    ring.append(key);
    return key;
  });
  root.append(head, ring);
  let shown = -1, open;
  return {
    choice: i => press(keys[i]),
    frame(elapsed) {
      const step = Math.floor((elapsed - 350) / 480), on = elapsed >= 350 && (elapsed - 350) % 480 < 360;
      const lit = elapsed < reveal && on ? step : -1;
      if (lit !== shown) {
        keys.forEach(key => key.classList.remove('chaos-lit'));
        if (lit >= 0 && lit < card.sequence.length) keys[card.options.indexOf(card.sequence[lit])].classList.add('chaos-lit');
        shown = lit;
      }
      const ready = elapsed >= reveal;
      if (ready === open) return;
      open = ready;
      keys.forEach(key => { key.disabled = !ready; });
      head.classList.toggle('chaos-memorizing', !ready);
      status.textContent = ready ? tr('¡Tu turno! Repite el orden') : tr('Mira la secuencia');
    }
  };
}

export function code(root, card, api) {
  const { reveal } = games.code;
  const screen = node('div', undefined, 'chaos-clue chaos-code');
  const caption = node('span', tr('Memoriza el código'), 'chaos-caption');
  const digits = card.digits.map(() => node('span', '', 'chaos-digit'));
  const row = node('div', undefined, 'chaos-digits');
  row.append(...digits);
  screen.append(icon('lock', 'chaos-code-lock'), caption, row);
  const keypad = node('div', undefined, 'chaos-keypad');
  const keys = [1, 2, 3, 4, 5, 6, 7, 8, 9, 0].map(digit => {
    const key = button(String(digit), null, 'chaos-key');
    key.disabled = true;
    bindTap(key, () => press(digit, key));
    keypad.append(key);
    return key;
  });
  root.append(screen, keypad);
  function press(digit, key) {
    const index = api.trace.length;
    if (!api.record(digit)) return;
    digits[index].textContent = digit;
    const right = digit === card.digits[index];
    digits[index].classList.add(right ? 'chaos-right' : 'chaos-wrong');
    if (!right) {
      api.bad(key);
      replay(screen, 'chaos-shake');
      return api.submit();
    }
    api.good(digits[index]);
    if (index + 1 === card.digits.length) {
      screen.classList.add('chaos-unlocked');
      api.submit();
    }
  }
  let phase;
  return {
    digit: n => press(n, keys[(n + 9) % 10]),
    frame(elapsed) {
      const typed = elapsed < reveal - 400 ? Math.min(card.digits.length, Math.floor((elapsed + 100) / 300)) : -1;
      const next = elapsed >= reveal ? 'enter' : typed < 0 ? 'hide' : 'show' + typed;
      if (next === phase) return;
      phase = next;
      if (next === 'enter') {
        caption.textContent = tr('Teclea el código');
        digits.forEach(digit => { digit.textContent = ''; digit.classList.add('chaos-empty'); });
        keys.forEach(key => { key.disabled = false; });
      } else if (next === 'hide') {
        caption.textContent = tr('¿Lo tienes?');
        digits.forEach(digit => { digit.textContent = '•'; });
      } else digits.forEach((digit, i) => { digit.textContent = i < typed ? card.digits[i] : ''; });
    }
  };
}

// Trileros: los dos vasos que se cruzan giran alrededor de su punto medio, uno por delante
// y otro por detrás, así nunca se confunden con el tercero aunque pasen por su sitio.
export function cups(root, card, api) {
  const { reveal } = games.cups;
  const table = node('div', undefined, 'chaos-cups');
  const ball = node('span', undefined, 'chaos-ball');
  const caption = node('p', tr('Mira dónde está la bola'), 'chaos-assist');
  table.append(ball);
  const pieces = [0, 1, 2].map(i => {
    const cup = button(undefined, null, 'chaos-cup');
    cup.append(icon('cup'));
    cup.setAttribute('aria-label', tr('Vaso ') + (i + 1));
    table.append(cup);
    return cup;
  });
  root.append(table, caption);
  const answer = cupsAnswer(card);
  // Qué vaso ocupa cada hueco al terminar cada cruce.
  const layouts = [[0, 1, 2]];
  for (const [a, b] of card.swaps) {
    const next = layouts.at(-1).slice();
    [next[a], next[b]] = [next[b], next[a]];
    layouts.push(next);
  }
  const holder = layouts.at(-1);
  pieces.forEach((cup, i) => bindTap(cup, () => {
    const slot = layouts.at(-1).indexOf(i);
    if (!api.record(slot)) return;
    cup.classList.add('chaos-lifted');
    const right = slot === answer;
    ball.style.setProperty('--slot', answer);
    table.classList.add('chaos-revealed');
    api[right ? 'good' : 'bad'](cup);
    api.submit();
  }));
  let open;
  return {
    choice: i => press(pieces[holder[i]]),
    frame(elapsed) {
      const { swap, progress } = cupAt(card, elapsed);
      const done = elapsed < 900 ? 0 : swap < 0 ? card.swaps.length : swap;
      const layout = layouts[done];
      pieces.forEach((cup, i) => {
        let x = layout.indexOf(i), depth = 0;
        if (swap >= 0) {
          const [a, b] = card.swaps[swap];
          const from = layout.indexOf(i);
          if (from === a || from === b) {
            const to = from === a ? b : a, ease = (1 - Math.cos(progress * Math.PI)) / 2;
            x = from + (to - from) * ease;
            depth = Math.sin(progress * Math.PI) * (from === a ? 1 : -1);
          }
        }
        cup.style.setProperty('--x', x.toFixed(3));
        cup.style.setProperty('--depth', depth.toFixed(3));
        cup.style.zIndex = depth > .02 ? 4 : depth < -.02 ? 1 : 2;
      });
      const peek = elapsed < 750;
      table.classList.toggle('chaos-peek', peek);
      ball.style.setProperty('--slot', layouts[0].indexOf(card.start));
      pieces[card.start].classList.toggle('chaos-lifted', peek);
      const ready = elapsed >= reveal;
      if (ready === open) return;
      open = ready;
      pieces.forEach(cup => { cup.disabled = !ready; });
      caption.textContent = ready ? tr('¿Dónde está la bola?') : tr('No pierdas de vista la bola');
    }
  };
}

export function sort(root, card, api) {
  const order = card.options.slice().sort((a, b) => a - b);
  const { group, slots } = slotRow(order.length);
  const grid = node('div', undefined, 'chaos-choices chaos-grid-' + card.options.length);
  const keys = card.options.map(value => {
    const key = button(undefined, null, 'chaos-tile');
    key.append(tileFace(value));
    bindTap(key, () => {
      const index = api.trace.length;
      if (key.disabled || !api.record(value)) return;
      key.disabled = true;
      fill(slots[index], tileFace(value));
      if (value !== order[index]) {
        slots[index].classList.add('chaos-wrong');
        api.bad(key);
        return api.submit();
      }
      api.good(slots[index]);
      if (index + 1 === order.length) api.submit();
    });
    return key;
  });
  grid.append(...keys);
  root.append(group, grid);
  return { choice: i => press(keys[i]) };
}

export function pairs(root, card, api) {
  const grid = node('div', undefined, 'chaos-choices chaos-grid-12');
  const keys = card.options.map((value, i) => {
    const key = button(undefined, null, 'chaos-tile');
    key.append(tileFace(value));
    key.setAttribute('aria-label', faceName(value));
    bindTap(key, () => {
      if (key.disabled || !api.record(i)) return;
      key.disabled = true;
      key.classList.add('chaos-picked');
      if (api.trace.length < 2) return;
      const [a, b] = api.trace.map(move => move.value);
      const right = card.options[a] === card.options[b];
      for (const index of [a, b]) keys[index].classList.add(right ? 'chaos-right' : 'chaos-wrong');
      api[right ? 'good' : 'bad'](key);
      api.submit();
    });
    return key;
  });
  grid.append(...keys);
  root.append(node('div', tr('Misma forma y mismo color'), 'chaos-assist'), grid);
  return {};
}

// Cable crítico: el detonador marca el orden y cada corte salta con chispas.
export function wires(root, card, api) {
  const panel = node('div', undefined, 'chaos-bomb');
  const order = node('div', undefined, 'chaos-order');
  const chips = card.order.map((wire, i) => {
    const chip = node('span', undefined, 'chaos-chip');
    chip.style.setProperty('--swatch', colors[card.wires[wire]].fill);
    chip.append(node('b', i + 1), node('span', colors[card.wires[wire]].name));
    order.append(chip);
    return chip;
  });
  panel.append(icon('bomb', 'chaos-bomb-icon'), order);
  const box = node('div', undefined, 'chaos-wirebox');
  const keys = card.wires.map((color, i) => {
    const wire = button(undefined, null, 'chaos-wire-line');
    wire.style.setProperty('--swatch', colors[color].fill);
    wire.style.setProperty('--wave', i % 2 ? -1 : 1);
    wire.setAttribute('aria-label', tr('Cortar ') + colors[color].name);
    wire.append(node('i'), node('i'));
    bindTap(wire, () => {
      const index = api.trace.length;
      if (wire.disabled || !api.record(i)) return;
      wire.disabled = true;
      wire.classList.add('chaos-cut');
      const right = i === card.order[index];
      if (!right) {
        panel.classList.add('chaos-boom');
        api.bad(wire);
        return api.submit();
      }
      chips[index].classList.add('chaos-done');
      api.good(wire);
      if (index === 2) {
        panel.classList.add('chaos-defused');
        api.submit();
      }
    });
    box.append(wire);
    return wire;
  });
  root.append(panel, box);
  return { choice: i => press(keys[i]) };
}

export function constellation(root, card, api) {
  const sky = node('div', undefined, 'chaos-sky');
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.setAttribute('viewBox', '0 0 100 100');
  lines.setAttribute('preserveAspectRatio', 'none');
  const path = document.createElementNS(lines.namespaceURI, 'polyline');
  lines.append(path);
  sky.append(lines);
  const points = [[14,20],[46,12],[82,24],[18,62],[52,48],[86,62],[44,86]];
  const keys = card.options.map((number, i) => {
    const star = button(undefined, () => connect(i), 'sky-star');
    star.style.left = points[i][0] + '%';
    star.style.top = points[i][1] + '%';
    star.append(icon('✦'), node('strong', number));
    sky.append(star);
    return star;
  });
  function connect(index) {
    if (card.options[index] !== api.trace.length + 1 || !api.record(index)) return;
    keys[index].classList.add('caught');
    api.good(keys[index]);
    path.setAttribute('points', api.trace.map(({ value }) => points[value].join(',')).join(' '));
    if (api.trace.length === card.options.length) {
      sky.classList.add('chaos-complete');
      api.submit();
    }
  }
  function trail(event) {
    const key = document.elementFromPoint(event.clientX, event.clientY)?.closest('.sky-star');
    if (key) connect(keys.indexOf(key));
  }
  sky.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    sky.setPointerCapture(event.pointerId);
    trail(event);
  };
  sky.onpointermove = event => { if (sky.hasPointerCapture(event.pointerId)) trail(event); };
  root.append(sky);
  return { choice: i => connect(card.options.indexOf(i + 1)) };
}

export function reactor(root, card, api) {
  const panel = node('div', undefined, 'chaos-reactor');
  const core = icon('bolt', 'reactor-core');
  panel.append(core);
  const keys = card.rotors.map((_, i) => {
    const key = gameButton(undefined, () => {
      if (!api.record(i)) return;
      const before = key.classList.contains('caught');
      const done = paint();
      if (!before && key.classList.contains('caught')) api.good(key);
      if (done || api.trace.length >= 16) api.submit();
    }, 'reactor-rotor');
    key.style.gridArea = ['1 / 2', '2 / 3', '3 / 2', '2 / 1'][i];
    key.append(icon('arrow'));
    panel.append(key);
    return key;
  });
  function paint() {
    const turns = reactorTurns(card, api.trace.map(move => move.value));
    const done = turns.filter(value => value % 4 === 0).length;
    keys.forEach((key, i) => {
      key.firstChild.style.rotate = (turns[i] + i + 2) * 90 + 'deg';
      key.classList.toggle('caught', turns[i] % 4 === 0);
      key.setAttribute('aria-label', tr('Girar ') + directions[i] + tr(' · apunta ') + directions[(turns[i] + i + 2) % 4]);
    });
    panel.style.setProperty('--charge', done / 4);
    panel.classList.toggle('chaos-complete', done === 4);
    return done === 4;
  }
  paint();
  root.append(panel);
  return { choice: i => keys[i]?.click() };
}

export function fireflies(root, card, api) {
  const garden = node('div', undefined, 'chaos-garden');
  const progress = node('p', '0 / 7', 'chaos-assist');
  const keys = Array.from({ length: 9 }, (_, i) => {
    const key = button(undefined, null, 'garden-fly');
    bindTap(key, () => {
      if (!api.record(i)) return;
      if (card.sequence[api.trace.length - 1] !== i) {
        key.classList.add('missed');
        api.bad(key);
        api.submit();
        return;
      }
      key.classList.remove('lit');
      replay(key, 'caught');
      api.good(key);
      progress.textContent = api.trace.length + ' / 7';
      if (api.trace.length === 7) api.submit();
      else keys[card.sequence[api.trace.length]].classList.add('lit');
    });
    key.setAttribute('aria-label', tr('Luciérnaga ') + (i + 1));
    key.append(icon('firefly'));
    garden.append(key);
    return key;
  });
  keys[card.sequence[0]].classList.add('lit');
  root.append(garden, progress);
  return { choice: i => press(keys[i]) };
}

