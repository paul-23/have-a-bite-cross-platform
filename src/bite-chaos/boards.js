import { arrows, colors, directions, games, laneAt, playMs, stepMaze, sweep, tower } from './microgames.js';

export function node(tag, text, classes) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (classes) item.className = classes;
  return item;
}

export function button(text, click, classes) {
  const item = node('button', text, classes);
  item.type = 'button';
  item.onclick = click;
  return item;
}

function directionPad(directionsAllowed, input) {
  const pad = node('div', undefined, 'chaos-pad');
  for (const index of directionsAllowed) {
    const key = button(arrows[index], () => input(index));
    key.setAttribute('aria-label', directions[index]);
    pad.append(key);
  }
  return pad;
}

function swipe(area, input, tap) {
  let start;
  area.classList.add('chaos-swipe');
  area.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    start = [event.pointerId, event.clientX, event.clientY];
    try { area.setPointerCapture(event.pointerId); } catch { start = null; }
  });
  area.addEventListener('pointercancel', () => { start = null; });
  area.addEventListener('pointerup', event => {
    if (!start || event.pointerId !== start[0]) return;
    const dx = event.clientX - start[1], dy = event.clientY - start[2];
    start = null;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 22) { tap?.(event); return; }
    input(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0));
  });
}

function choices(root, id, card, api) {
  const definition = games[id];
  const clue = node('div', undefined, 'chaos-clue');
  if (id === 'color' || id === 'wire') {
    clue.textContent = colors[card.color].name;
    if (id === 'color') clue.style.color = colors[card.ink].fill;
  } else if (id === 'math') clue.textContent = card.expression;
  else if (id === 'parity') clue.textContent = card.parity ? 'Impar' : 'Par';
  else if (id === 'count') {
    clue.classList.add('chaos-count');
    for (let i = 0; i < card.count; i++) clue.append(node('span', '✦'));
  } else if (id === 'memory' || id === 'missing') {
    clue.classList.add('chaos-pattern');
  }
  if (clue.textContent || id === 'memory' || id === 'missing') root.append(clue);
  const grid = node('div', undefined, 'chaos-choices');
  grid.classList.toggle('chaos-tiles', card.options.length >= 5);
  const keys = card.options.map((value, i) => {
    const choice = id === 'odd' || id === 'pairs' ? i : value;
    const tint = colors[value];
    const key = button(tint?.name ?? value, () => {
      if (key.disabled || !api.record(choice)) return;
      if (id === 'memory') {
        clue.textContent = api.trace.map(move => move.value).join(' ');
        if (api.trace.length === card.sequence.length) api.submit();
      } else if (id === 'sort') {
        key.disabled = true;
        key.classList.add('chaos-picked');
        if (api.trace.length === card.options.length) api.submit();
      } else if (id === 'pairs') {
        key.disabled = true;
        key.classList.add('chaos-picked');
        if (api.trace.length === 2) api.submit();
      } else api.submit();
    }, tint ? 'chaos-color' : undefined);
    if (tint) key.style.setProperty('--swatch', tint.fill);
    if (id === 'wire') key.classList.add('chaos-wire');
    grid.append(key);
    return key;
  });
  let shown;
  const frame = elapsed => {
    if (!definition.reveal) return;
    const looking = elapsed < definition.reveal;
    if (looking === shown) return;
    shown = looking;
    keys.forEach(key => { key.disabled = looking || api.submitted(); });
    clue.textContent = looking ? card.sequence.join('  ') : (card.remaining?.join('  ') || 'Tu turno');
  };
  root.append(grid);
  return { frame };
}

function directional(root, card, api) {
  const area = node('div', arrows[card.direction], 'chaos-arrow');
  const input = value => { if (api.record(value)) api.submit(); };
  swipe(area, input);
  root.append(area, directionPad([0,1,2,3], input));
  return { direction: input };
}

function maze(root, card, api) {
  let position = 0;
  const area = node('div', undefined, 'chaos-maze');
  area.style.setProperty('--maze-size', card.size);
  const cells = card.walls.map((walls, i) => {
    const cell = node('div', i === card.exit ? '↗' : '');
    if (i === card.exit) cell.classList.add('chaos-exit');
    for (const [bit, side] of ['top', 'right', 'bottom', 'left'].entries()) {
      if (walls & (1 << bit)) cell.style.setProperty('border-' + side + '-color', 'var(--maze-wall)');
    }
    area.append(cell);
    return cell;
  });
  const piece = node('span', '◆', 'chaos-maze-piece');
  cells[0].append(piece);
  const input = move => {
    const next = stepMaze(card, position, move);
    if (next === position || !api.record(move)) return;
    position = next;
    cells[next].append(piece);
    if (next === card.exit) api.submit();
  };
  swipe(area, input);
  root.append(area, directionPad([0,1,2,3], input));
  return { direction: input };
}

function lanes(root, id, card, api) {
  const falling = node('div', undefined, 'chaos-falling');
  const laneButtons = node('div', undefined, 'chaos-lanes');
  for (const [index, label] of ['Izquierda', 'Centro', 'Derecha'].entries()) {
    const lane = button(label, () => input(index));
    const surface = node('span', undefined, 'chaos-lane');
    surface.setAttribute('aria-hidden', 'true');
    falling.append(surface);
    laneButtons.append(lane);
  }
  const symbols = card.objects.map(({ lane }) => {
    const object = node('span', id === 'dodge' ? '⬟' : '✦', 'chaos-faller');
    object.setAttribute('aria-hidden', 'true');
    object.style.setProperty('--lane', lane);
    falling.append(object);
    return object;
  });
  const piece = node('span', id === 'dodge' ? '◆' : '▰', 'chaos-lane-piece');
  piece.setAttribute('aria-hidden', 'true');
  falling.append(piece);
  let current = 1;
  function input(lane) {
    if (lane === current || !api.record(lane)) return;
    current = lane;
    piece.style.setProperty('--lane', current);
  }
  const direction = index => {
    if (index === 1 || index === 3) input(Math.max(0, Math.min(2, current + (index === 1 ? 1 : -1))));
  };
  swipe(falling, direction, event => {
    const rect = falling.getBoundingClientRect();
    input(Math.max(0, Math.min(2, Math.floor((event.clientX - rect.left) / rect.width * 3))));
  });
  root.append(falling, laneButtons);
  const counter = node('p', id === 'dodge' ? 'Esquivados 0 / 5' : 'Estrellas 0 / 4', 'chaos-progress');
  root.append(counter);
  let previousTally = 0, impacted = false;
  function frame(elapsed) {
    let count = 0, crash = false;
    card.objects.forEach((object, index) => {
      const remaining = object.at - elapsed;
      const symbol = symbols[index];
      symbol.hidden = remaining > 1_250 || remaining < -180;
      if (!symbol.hidden) symbol.style.top = (7 + Math.min(1, 1 - remaining / 1_250) * 70) + '%';
      if (remaining > 0) return;
      const hit = laneAt(api.trace, object.at) === object.lane;
      count += Number(id === 'dodge' ? !hit : hit);
      crash ||= hit && id === 'dodge';
    });
    if (crash !== impacted) {
      impacted = crash;
      falling.classList.toggle('chaos-crash', impacted);
    }
    if (count === previousTally) return;
    previousTally = count;
    counter.textContent = id === 'dodge' ? 'Esquivados ' + count + ' / 5' : 'Estrellas ' + count + ' / 4';
  }
  return { frame, direction, waitForEnd: true };
}

function timing(root, id, card, api) {
  const cue = node('div', undefined, 'chaos-cue');
  const gauge = node('div', undefined, 'chaos-gauge');
  const pointer = node('span', undefined, 'chaos-pointer');
  if (id === 'bar') {
    const target = node('span', undefined, 'chaos-target');
    target.style.left = (card.target - 14) + '%';
    gauge.append(target, pointer);
    root.append(gauge);
  } else if (id === 'pulse') {
    for (const beat of card.beats) {
      const dot = node('span', undefined, 'chaos-beat');
      dot.style.left = beat / playMs * 100 + '%';
      gauge.append(dot);
    }
    gauge.append(pointer);
    root.append(gauge, cue);
  } else root.append(cue);
  const label = id === 'bar' ? 'Detener la barra' : id === 'pulse' ? 'Marcar pulso' : 'Pulsar';
  const hit = () => {
    if (!api.record(0)) return;
    if (id !== 'pulse' || api.trace.length === 2) api.submit();
  };
  root.append(button(label, hit, 'primary chaos-action'));
  function frame(elapsed) {
    if (id === 'zero') cue.textContent = (Math.max(0, card.target - elapsed) / 1_000).toFixed(2);
    if (id === 'bar') pointer.style.left = sweep(elapsed, card.period) + '%';
    if (id === 'signal') {
      const green = elapsed >= card.target && elapsed <= card.target + 950;
      cue.classList.toggle('chaos-go', green);
      cue.textContent = green ? '¡Ahora!' : elapsed < card.target ? 'Espera' : 'Pasó';
    }
    if (id === 'pulse') {
      const bright = card.beats.some(beat => Math.abs(beat - elapsed) <= 235);
      cue.textContent = bright ? '✦' : '·';
      cue.classList.toggle('chaos-go', bright);
      pointer.style.left = Math.min(100, elapsed / playMs * 100) + '%';
    }
  }
  return { frame, tap: hit };
}

function stack(root, card, api) {
  const area = node('div', undefined, 'chaos-tower');
  const levels = Array.from({ length: 5 }, (_, i) => {
    const bar = node('div', undefined, 'chaos-block');
    bar.style.bottom = (9 + i * 17) + '%';
    area.append(bar);
    return bar;
  });
  const hit = () => {
    if (!api.record(0)) return;
    if (api.trace.length === 3 || tower(card, api.trace).dropped) api.submit();
  };
  root.append(area, button('Soltar bloque', hit, 'primary chaos-action'));
  function frame(elapsed) {
    const { levels: placed, dropped } = tower(card, api.trace);
    levels.forEach((bar, i) => {
      const moving = i === placed.length && !dropped && i <= 3;
      bar.hidden = i >= placed.length && !moving;
      if (bar.hidden) return;
      const center = 14 + .72 * sweep(elapsed, card.period, card.offset + i * 240);
      bar.style.left = (moving ? center - 16 : placed[i].left) + '%';
      bar.style.width = (moving ? 32 : placed[i].right - placed[i].left) + '%';
      bar.classList.toggle('chaos-moving-block', moving);
    });
  }
  return { frame, tap: hit };
}

export function makeBoard(id, card, api) {
  const root = node('div', undefined, 'chaos-board');
  const { kind } = games[id];
  let view;
  switch (kind) {
    case 'choice': case 'sequence': view = choices(root, id, card, api); break;
    case 'direction': view = directional(root, card, api); break;
    case 'maze': view = maze(root, card, api); break;
    case 'lanes': view = lanes(root, id, card, api); break;
    case 'timing': case 'pulse': view = timing(root, id, card, api); break;
    case 'stack': view = stack(root, card, api); break;
    case 'freeze': {
      const tap = () => { if (api.record(0)) api.submit(); };
      root.append(button('Pulsa aquí', tap, 'chaos-trap'));
      view = { waitForEnd: true, tap };
      break;
    }
  }
  return { root, ...view };
}
