import { tr } from '../mobile-utils.js';
import { icon, symbolColors, symbolNames } from './icons.js';
import {
  aligned, colors, directions, games, laneAt, orbitAngle, playMs, reactorTurns, stepMaze, sweep, timingWindows, tower
} from './microgames.js';

const compass = [0, 1, 2, 3];
const laneLabels = [tr('Izquierda'), tr('Centro'), tr('Derecha')];
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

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

function bindPress(target, press) {
  let touched = false;
  target.addEventListener('pointerdown', () => { touched = false; });
  target.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch' || !event.isPrimary || target.disabled) return;
    const rect = target.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return;
    touched = true;
    press();
  });
  target.onclick = event => {
    if (touched && event.detail > 0) touched = false;
    else press();
  };
}

function gameButton(text, press, classes) {
  const target = button(text, null, classes);
  bindPress(target, press);
  return target;
}

function arrow(direction) {
  const picture = icon('arrow');
  picture.style.rotate = direction * 90 + 'deg';
  return picture;
}

function pad(input) {
  const group = node('div', undefined, 'chaos-pad');
  group.setAttribute('role', 'group');
  group.setAttribute('aria-label', tr('Dirección'));
  for (const index of compass) {
    const key = gameButton(undefined, () => input(index), 'chaos-control');
    key.setAttribute('aria-label', directions[index]);
    key.append(arrow(index));
    group.append(key);
  }
  return group;
}

function trackPointer(area, { move, release }) {
  let drag;
  area.classList.add('chaos-swipe');
  area.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || event.target.closest('button')) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    area.setPointerCapture(event.pointerId);
  });
  area.addEventListener('pointermove', event => {
    if (drag?.id === event.pointerId) move?.(event, drag);
  });
  area.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const finished = drag;
    drag = null;
    release(event, finished);
  });
  area.addEventListener('lostpointercapture', event => {
    if (event.target === area && drag?.id === event.pointerId) drag = null;
  });
  area.addEventListener('pointercancel', event => {
    if (drag?.id === event.pointerId) drag = null;
  });
}

function slide(event, start, threshold) {
  const dx = event.clientX - start.x, dy = event.clientY - start.y;
  if (Math.max(Math.abs(dx), Math.abs(dy)) < threshold) return null;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 1 : 3) : (dy > 0 ? 2 : 0);
}

export function tileFace(value, colored = true) {
  if (!Object.hasOwn(symbolNames, value)) return node('span', value, 'chaos-number');
  const picture = icon(value);
  if (colored) picture.style.color = symbolColors[value];
  return picture;
}

function slotRow(length) {
  const group = node('div', undefined, 'chaos-slots');
  const slots = Array.from({ length }, (_, i) => node('span', i + 1, 'chaos-slot'));
  group.append(...slots);
  return { group, slots };
}

function choiceClue(root, id, card) {
  if (id === 'odd' || id === 'pairs' || id === 'sort') return null;
  const clue = node('div', undefined, 'chaos-clue');
  if (id === 'color' || id === 'wire') {
    const word = node('strong', colors[card.color].name);
    if (id === 'color') word.style.color = colors[card.ink].fill;
    clue.append(node('span', id === 'color' ? tr('Lee la palabra') : tr('Corta este cable'), 'chaos-caption'), word);
  } else if (id === 'math') clue.textContent = card.expression;
  else if (id === 'parity') {
    clue.append(node('span', tr('Busca un número'), 'chaos-caption'), node('strong', card.parity ? tr('Impar') : tr('Par')));
  } else if (id === 'count') {
    const field = node('div', undefined, 'chaos-starfield');
    field.setAttribute('role', 'img');
    field.setAttribute('aria-label', card.count + tr(' destellos'));
    for (let i = 0; i < card.count; i++) {
      const spark = tileFace('✦');
      const place = (7 + i * 5 + card.count) % 16;
      spark.style.gridArea = (Math.floor(place / 4) + 1) + ' / ' + (place % 4 + 1);
      spark.style.rotate = (i % 3 - 1) * 13 + 'deg';
      field.append(spark);
    }
    clue.append(field);
  }
  root.append(clue);
  return clue;
}

function choices(root, id, card, api) {
  const definition = games[id];
  const clue = choiceClue(root, id, card);
  const pattern = definition.reveal ? node('div', undefined, 'chaos-pattern') : null;
  const phaseLabel = definition.reveal ? node('span', tr('Memoriza'), 'chaos-caption') : null;
  if (pattern) clue.append(phaseLabel, pattern);
  const length = id === 'memory' ? card.sequence.length : id === 'sort' ? card.options.length : id === 'pairs' ? 2 : 0;
  const { group, slots } = slotRow(length);
  if (length && id !== 'memory') root.append(group);
  const grid = node('div', undefined, 'chaos-choices');
  grid.classList.toggle('chaos-tiles', card.options.length >= 5);
  const keys = card.options.map((value, i) => {
    const choice = id === 'odd' || id === 'pairs' ? i : value;
    const tint = colors[value];
    const label = tint?.name ?? symbolNames[value] ?? value;
    const key = gameButton(undefined, () => {
      if (key.disabled || !api.record(choice)) return;
      key.classList.add('chaos-picked');
      if (length) {
        const slot = slots[api.trace.length - 1];
        slot.replaceChildren(tileFace(value));
        slot.setAttribute('aria-label', String(label));
        slot.classList.add('chaos-filled');
        if (id !== 'memory') key.disabled = true;
        else {
          key.classList.remove('chaos-picked');
          if (typeof key.animate === 'function' && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
            key.animate([{ scale: '.95' }, { scale: '1' }], { duration: 180, easing: 'ease-out' });
          }
        }
      }
      if (!length || api.trace.length === length) api.submit();
    }, tint ? 'chaos-color' : 'chaos-tile');
    key.setAttribute('aria-label', String(label));
    if (definition.reveal) key.disabled = true;
    if (tint) {
      key.style.setProperty('--swatch', tint.fill);
      key.append(node('span', tint.name));
    } else key.append(tileFace(value, id !== 'odd' && id !== 'pairs'));
    if (id === 'wire') {
      key.classList.add('chaos-wire');
      key.prepend(icon('cable'));
    }
    if (card.options.length <= 9) {
      const shortcut = node('kbd', i + 1, 'chaos-shortcut');
      shortcut.setAttribute('aria-hidden', 'true');
      key.setAttribute('aria-keyshortcuts', String(i + 1));
      key.append(shortcut);
    }
    grid.append(key);
    return key;
  });
  root.append(grid);
  let shown;
  return {
    choice: i => keys[i]?.click(),
    frame(elapsed) {
      if (!pattern) return;
      const looking = elapsed < definition.reveal;
      if (looking === shown) return;
      shown = looking;
      keys.forEach(key => { key.disabled = looking; });
      phaseLabel.textContent = looking ? tr('Memoriza') : id === 'memory' ? tr('Repite el orden') : tr('¿Cuál falta?');
      const faces = looking ? card.sequence : card.remaining;
      if (faces) {
        pattern.replaceChildren(...faces.map(value => {
          const tile = node('span', undefined, 'chaos-pattern-tile');
          tile.setAttribute('aria-label', symbolNames[value]);
          tile.append(tileFace(value));
          return tile;
        }));
        if (!looking) pattern.append(node('span', '?', 'chaos-pattern-tile chaos-missing'));
      } else pattern.replaceChildren(group);
      clue.classList.toggle('chaos-memorizing', looking);
    }
  };
}

function directional(root, card, api) {
  const area = node('div', undefined, 'chaos-arrow');
  const sign = arrow(card.direction);
  area.append(sign, node('span', tr('Indica la dirección contraria'), 'chaos-caption'));
  sign.setAttribute('aria-label', tr('La flecha apunta hacia ') + directions[card.direction].toLowerCase());
  sign.removeAttribute('aria-hidden');
  sign.setAttribute('role', 'img');
  function input(value) {
    if (!api.record(value)) return;
    area.dataset.move = '';
    api.submit();
  }
  trackPointer(area, {
    release: (event, start) => {
      const direction = slide(event, start, 22);
      if (direction !== null) input(direction);
    }
  });
  root.append(area, pad(input));
  return { direction: input };
}

function maze(root, card, api) {
  let position = 0;
  const area = node('div', undefined, 'chaos-maze');
  area.style.setProperty('--maze-size', card.size);
  const cells = card.walls.map((walls, i) => {
    const cell = node('div', undefined, 'chaos-cell');
    if (i === card.exit) {
      cell.classList.add('chaos-exit');
      cell.append(icon('door'));
    }
    for (const [bit, side] of ['top', 'right', 'bottom', 'left'].entries()) {
      if (walls & (1 << bit)) cell.style.setProperty('border-' + side + '-color', 'var(--maze-wall)');
    }
    area.append(cell);
    return cell;
  });
  const piece = icon('◆', 'chaos-maze-piece');
  const status = node('p', tr('Desliza o toca una casilla contigua.'), 'chaos-assist');
  cells[0].append(piece);
  cells[0].classList.add('chaos-visited');
  function input(move) {
    const next = stepMaze(card, position, move);
    if (next === position) {
      cells[position].classList.add('chaos-wall-hit');
      status.textContent = tr('Hay una pared. Prueba otra salida.');
      return;
    }
    if (!api.record(move)) return;
    if (api.trace.length === 40 && next !== card.exit) {
      status.textContent = tr('Se agotaron los movimientos.');
      api.submit();
      return;
    }
    cells[position].classList.remove('chaos-wall-hit');
    status.textContent = tr('Pasos · ') + api.trace.length;
    position = next;
    cells[next].classList.add('chaos-visited');
    cells[next].append(piece);
    if (next === card.exit) api.submit();
  }
  trackPointer(area, {
    move(event, drag) {
      const threshold = Math.max(19, area.clientWidth / card.size * .72);
      const direction = slide(event, drag, threshold);
      if (direction === null) return;
      drag.x = event.clientX;
      drag.y = event.clientY;
      drag.moved = true;
      input(direction);
    },
    release(event, drag) {
      if (drag.moved) return;
      const direction = slide(event, drag, 20);
      if (direction !== null) return input(direction);
      const target = document.elementFromPoint(event.clientX, event.clientY)?.closest('.chaos-cell');
      const index = cells.indexOf(target);
      if (index < 0) return;
      const dx = index % card.size - position % card.size;
      const dy = Math.floor(index / card.size) - Math.floor(position / card.size);
      if (Math.abs(dx) + Math.abs(dy) === 1) input(dx > 0 ? 1 : dx < 0 ? 3 : dy > 0 ? 2 : 0);
    }
  });
  root.append(area, pad(input), status);
  return { direction: input };
}

function lanes(root, id, card, api) {
  const dodge = id === 'dodge';
  const required = dodge ? card.objects.length : 4;
  const falling = node('div', undefined, 'chaos-falling');
  const laneButtons = node('div', undefined, 'chaos-lanes');
  let current = 1, resolved = 0, tally = 0;
  const controls = laneLabels.map((label, index) => {
    const control = gameButton(label, () => input(index), 'chaos-control');
    control.setAttribute('aria-pressed', String(index === current));
    falling.append(node('span', undefined, 'chaos-lane'));
    laneButtons.append(control);
    return control;
  });
  const objects = card.objects.map(({ lane }) => {
    const object = icon(dodge ? 'rock' : '✦', 'chaos-faller');
    object.style.setProperty('--lane', lane);
    falling.append(object);
    return object;
  });
  const piece = icon(dodge ? 'ship' : 'basket', 'chaos-lane-piece');
  const burst = node('span', undefined, 'chaos-burst');
  for (let i = 0; i < 8; i++) {
    const ray = node('i');
    ray.style.rotate = i * 45 + 'deg';
    burst.append(ray);
  }
  falling.append(piece, node('span', undefined, 'chaos-landing'), burst);
  function input(lane) {
    if (lane === current || !api.record(lane)) return;
    controls[current].setAttribute('aria-pressed', 'false');
    current = lane;
    controls[current].setAttribute('aria-pressed', 'true');
    piece.style.setProperty('--lane', current);
  }
  const direction = index => {
    if (index === 1 || index === 3) input(clamp(current + (index === 1 ? 1 : -1), 0, 2));
  };
  function position(event) {
    const rect = falling.getBoundingClientRect();
    input(clamp(Math.floor((event.clientX - rect.left) / rect.width * 3), 0, 2));
  }
  trackPointer(falling, { move: position, release: position });
  const counter = node('p', undefined, 'chaos-assist');
  const { group, slots } = slotRow(required);
  root.append(falling, laneButtons, group, counter);
  const label = dodge ? tr('Esquivados') : tr('Estrellas');
  function showTally() {
    counter.textContent = label + ' · ' + tally + '/' + required;
  }
  showTally();
  function frame(elapsed) {
    for (const [index, object] of card.objects.entries()) {
      const remaining = object.at - elapsed;
      const visible = remaining <= 1_240 && remaining >= 0;
      const sprite = objects[index];
      sprite.toggleAttribute('data-dropping', visible);
      if (visible) sprite.style.setProperty('--drop', (5 + (1 - remaining / 1240) * 70) + '%');
    }
    while (card.objects[resolved]?.at <= elapsed) {
      const object = card.objects[resolved++];
      const caught = laneAt(api.trace, object.at) === object.lane;
      const success = dodge ? !caught : caught;
      if (success && tally < required) {
        const slot = slots[tally++];
        slot.replaceChildren(icon(dodge ? 'check' : '✦'));
        slot.classList.add('chaos-filled');
        showTally();
      }
      burst.style.setProperty('--lane', object.lane);
      falling.dataset.impact = dodge && caught ? 'crash' : !dodge && caught ? 'catch' : '';
    }
    if (falling.dataset.impact && elapsed - card.objects[resolved - 1].at > 280) falling.dataset.impact = '';
  }
  return { frame, direction, waitForEnd: true };
}

function actionButton(label, hit, glyph) {
  const action = gameButton(undefined, hit, 'primary chaos-action');
  action.append(icon(glyph), node('strong', label), node('kbd', tr('Espacio'), 'chaos-space'));
  action.setAttribute('aria-keyshortcuts', 'Space');
  return action;
}

function timing(root, id, card, api) {
  const cue = node('div', undefined, 'chaos-cue');
  const gauge = node('div', undefined, 'chaos-gauge');
  const pointer = node('span', undefined, 'chaos-pointer');
  const caption = node('span', undefined, 'chaos-caption');
  const display = node('strong', undefined, 'chaos-timing-value');
  const lamps = node('div', undefined, 'chaos-lamps');
  let dots;
  if (id === 'bar') {
    const target = node('span', undefined, 'chaos-target');
    target.style.left = (card.target - timingWindows.bar) + '%';
    target.style.width = timingWindows.bar * 2 + '%';
    gauge.append(target, pointer);
    cue.append(node('span', tr('Zona objetivo'), 'chaos-caption'), gauge);
  } else if (id === 'pulse') {
    dots = card.beats.map(beat => {
      const zone = node('span', undefined, 'chaos-beat');
      zone.style.left = beat / playMs * 100 + '%';
      zone.style.width = timingWindows.pulse * 2 / playMs * 100 + '%';
      gauge.append(zone);
      return zone;
    });
    gauge.append(pointer);
    cue.append(icon('✦'), display, gauge);
  } else if (id === 'signal') {
    for (const color of ['red', 'amber', 'green']) {
      const lamp = node('span');
      lamp.className = 'chaos-lamp chaos-lamp-' + color;
      lamps.append(lamp);
    }
    cue.append(lamps, display);
  } else {
    cue.append(node('div', undefined, 'chaos-zero-ring'), display, caption);
  }
  const label = id === 'bar' ? tr('Detener la barra') : id === 'pulse' ? tr('Marcar pulso') : tr('Pulsar');
  let hitCount = 0;
  function hit() {
    if (!api.record(0)) return;
    hitCount++;
    if (id === 'pulse') {
      dots[hitCount - 1].classList.add('chaos-beat-marked');
      display.textContent = tr('Pulso ') + hitCount + tr(' de 2');
    }
    if (id !== 'pulse' || hitCount === 2) api.submit();
  }
  root.append(cue, actionButton(label, hit, id === 'zero' ? 'clock' : 'bolt'));
  bindPress(cue, hit);
  let previousState;
  function frame(elapsed) {
    if (id === 'zero') {
      const remaining = Math.max(0, card.target - elapsed);
      const text = (remaining / 1000).toFixed(2);
      if (display.textContent !== text) display.textContent = text;
      cue.style.setProperty('--countdown', remaining / card.target * 100 + '%');
      const phase = remaining > 0 ? 'wait' : elapsed <= card.target + timingWindows.zero ? 'go' : 'late';
      if (phase !== previousState) {
        cue.dataset.signal = phase;
        caption.textContent = phase === 'wait' ? tr('Cuenta atrás') : phase === 'go' ? tr('¡Ahora!') : tr('Tarde');
        previousState = phase;
      }
    } else if (id === 'bar') {
      pointer.style.left = sweep(elapsed, card.period) + '%';
    } else if (id === 'signal') {
      const phase = elapsed > card.target + timingWindows.signal ? 'late'
        : elapsed >= card.target ? 'go' : elapsed >= card.target - 550 ? 'ready' : 'wait';
      if (phase === previousState) return;
      cue.dataset.signal = phase;
      display.textContent = phase === 'go' ? tr('¡Ahora!') : phase === 'late' ? tr('Pasó') : tr('Espera');
      previousState = phase;
    } else {
      const bright = card.beats.some(beat => Math.abs(beat - elapsed) <= timingWindows.pulse);
      cue.classList.toggle('chaos-go', bright);
      pointer.style.left = elapsed / playMs * 100 + '%';
      if (bright === previousState) return;
      display.textContent = bright ? tr('¡Pulsa!') : hitCount ? tr('Segundo pulso') : tr('Primer pulso');
      previousState = bright;
    }
  }
  return { frame, tap: hit };
}

function stack(root, card, api) {
  const area = node('div', undefined, 'chaos-tower');
  const support = node('span', undefined, 'chaos-support');
  const levels = Array.from({ length: 4 }, (_, i) => {
    const block = node('div', undefined, 'chaos-block');
    block.style.bottom = (9 + i * 20) + '%';
    area.append(block);
    return block;
  });
  area.append(support);
  const status = node('p', tr('Bloques colocados · 0/3'), 'chaos-assist');
  let arrangement = tower(card, []);
  const hit = () => {
    if (!api.record(0)) return;
    arrangement = tower(card, api.trace);
    status.textContent = arrangement.dropped ? tr('¡El bloque perdió el apoyo!')
      : tr('Bloques colocados · ') + (arrangement.levels.length - 1) + '/3';
    area.classList.toggle('chaos-stack-dropped', arrangement.dropped);
    frame(api.trace.at(-1).at);
    if (api.trace.length === 3 || arrangement.dropped) api.submit();
  };
  root.append(area, actionButton(tr('Soltar bloque'), hit, 'blocks'), status);
  bindPress(area, hit);
  function frame(elapsed) {
    const { levels: placed, dropped } = arrangement;
    levels.forEach((block, i) => {
      const moving = i === placed.length && !dropped;
      block.hidden = i >= placed.length && !moving;
      if (block.hidden) return;
      if (moving) {
        const center = 14 + .72 * sweep(elapsed, card.period, card.offset + i * 240);
        block.style.left = (center - 16) + '%';
        block.style.width = '32%';
      } else {
        block.style.left = placed[i].left + '%';
        block.style.width = (placed[i].right - placed[i].left) + '%';
      }
      block.classList.toggle('chaos-moving-block', moving);
      block.classList.toggle('chaos-block-placed', i > 0 && !moving);
    });
    const base = placed.at(-1);
    support.style.left = base.left + '%';
    support.style.width = (base.right - base.left) + '%';
    support.style.bottom = (9 + placed.length * 20) + '%';
    support.hidden = dropped || placed.length >= 4;
  }
  return { frame, tap: hit };
}

function freeze(root, api) {
  const tap = () => { if (api.record(0)) api.submit(); };
  const trap = gameButton(undefined, tap, 'chaos-trap');
  trap.append(icon('bolt'), node('strong', tr('Pulsa aquí')));
  root.append(node('div', tr('Resiste hasta que acabe el tiempo.'), 'chaos-assist'), trap);
  return { waitForEnd: true, tap };
}

function orbit(root, card, api) {
  const ring = node('div', undefined, 'chaos-orbit');
  const needle = node('div', undefined, 'orbit-needle');
  const score = node('strong', '0 / 3');
  ring.append(needle, score);
  const gates = card.gates.map(angle => {
    const gate = node('span', undefined, 'orbit-gate');
    gate.style.rotate = angle + 'deg';
    ring.append(gate);
    return gate;
  });
  const button = actionButton(tr('Saltar'), hit, 'ship');
  root.append(ring, button);
  function hit() {
    if (!api.record(0)) return;
    const i = api.trace.length - 1;
    const correct = aligned(card, api.trace[i].at, i);
    gates[i].classList.add(correct ? 'caught' : 'missed');
    score.textContent = correct ? (i + 1) + ' / 3' : tr('¡Fuera!');
    if (!correct || i === 2) api.submit();
  }
  return {
    tap: hit,
    frame(ms) {
      needle.style.rotate = orbitAngle(card, ms) + 'deg';
      gates.forEach((gate, i) => gate.classList.toggle('current', i === api.trace.length));
    }
  };
}

function constellation(root, card, api) {
  const sky = node('div', undefined, 'chaos-sky');
  const lines = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  lines.setAttribute('viewBox', '0 0 100 100');
  lines.setAttribute('preserveAspectRatio', 'none');
  const path = document.createElementNS(lines.namespaceURI, 'polyline');
  lines.append(path);
  sky.append(lines);
  const points = [[16,22],[49,14],[84,30],[20,73],[54,59],[82,83]];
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
    path.setAttribute('points', api.trace.map(({ value }) => points[value].join(',')).join(' '));
    if (api.trace.length === 6) api.submit();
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

function reactor(root, card, api) {
  const panel = node('div', undefined, 'chaos-reactor');
  const core = icon('bolt', 'reactor-core');
  panel.append(core);
  const keys = card.rotors.map((_, i) => {
    const key = gameButton(undefined, () => {
      if (!api.record(i)) return;
      const done = paint();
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
    core.style.opacity = .3 + done * .175;
    return done === 4;
  }
  paint();
  root.append(panel);
  return { choice: i => keys[i]?.click() };
}

function fireflies(root, card, api) {
  const garden = node('div', undefined, 'chaos-garden');
  const progress = node('p', '0 / 7', 'chaos-assist');
  const keys = Array.from({ length: 9 }, (_, i) => {
    const key = gameButton(undefined, () => {
      if (!api.record(i)) return;
      if (card.sequence[api.trace.length - 1] !== i) {
        key.classList.add('missed');
        api.submit();
        return;
      }
      key.classList.remove('lit');
      key.classList.add('caught');
      progress.textContent = api.trace.length + ' / 7';
      if (api.trace.length === 7) api.submit();
      else keys[card.sequence[api.trace.length]].classList.add('lit');
    }, 'garden-fly');
    key.setAttribute('aria-label', tr('Luciérnaga ') + (i + 1));
    key.append(icon('firefly'));
    garden.append(key);
    return key;
  });
  keys[card.sequence[0]].classList.add('lit');
  root.append(garden, progress);
  return { choice: i => keys[i]?.click() };
}

export function makeBoard(id, card, api) {
  const root = node('div', undefined, 'chaos-board');
  const { kind } = games[id];
  root.dataset.challenge = id;
  let view;
  switch (kind) {
    case 'orbit': view = orbit(root, card, api); break;
    case 'stars': view = constellation(root, card, api); break;
    case 'reactor': view = reactor(root, card, api); break;
    case 'sparks': view = fireflies(root, card, api); break;
    case 'choice': case 'sequence': view = choices(root, id, card, api); break;
    case 'direction': view = directional(root, card, api); break;
    case 'maze': view = maze(root, card, api); break;
    case 'lanes': view = lanes(root, id, card, api); break;
    case 'timing': case 'pulse': view = timing(root, id, card, api); break;
    case 'stack': view = stack(root, card, api); break;
    case 'freeze': view = freeze(root, api); break;
  }
  return { root, ...view };
}
