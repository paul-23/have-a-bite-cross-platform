import { tr } from '../mobile-utils.js';
import { icon } from './icons.js';
import { actionButton, arrow, bindTap, button, clamp, fill, node, pad, pips, replay, slide, slotRow, trackPointer } from './kit.js';
import { aligned, directions, laneAt, orbitAngle, stepMaze, sweep, tower } from './microgames.js';

const laneLabels = [tr('Izquierda'), tr('Centro'), tr('Derecha')];

// Al revés: cinco flechas en cola, siempre hacia el lado contrario.
export function directional(root, card, api) {
  const progress = pips(card.directions.length);
  const area = node('div', undefined, 'chaos-arrow');
  const main = node('div', undefined, 'chaos-arrow-main');
  const queue = node('div', undefined, 'chaos-arrow-queue');
  area.append(main, node('span', tr('Ve al lado contrario'), 'chaos-caption'), queue);
  function show(index) {
    const direction = card.directions[index];
    const sign = arrow(direction);
    sign.setAttribute('role', 'img');
    sign.removeAttribute('aria-hidden');
    sign.setAttribute('aria-label', tr('La flecha apunta hacia ') + directions[direction].toLowerCase());
    main.replaceChildren(sign);
    replay(main, 'chaos-step-in');
    queue.replaceChildren(...card.directions.slice(index + 1).map(arrow));
  }
  function input(value) {
    const index = api.trace.length;
    if (index >= card.directions.length || !api.record(value)) return;
    const right = value === (card.directions[index] + 2) % 4;
    progress.mark(index, right ? 'done' : 'wrong');
    if (!right) {
      api.bad(main);
      replay(area, 'chaos-shake');
      return api.submit();
    }
    api.good(main);
    if (index + 1 === card.directions.length) return api.submit();
    show(index + 1);
  }
  trackPointer(area, {
    release: (event, start) => {
      const direction = slide(event, start, 22);
      if (direction !== null) input(direction);
    }
  });
  show(0);
  root.append(progress.group, area, pad(input));
  return { direction: input };
}

export function maze(root, card, api) {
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
  area.append(piece);
  const status = node('p', tr('Desliza o toca una casilla contigua.'), 'chaos-assist');
  const place = () => {
    piece.style.setProperty('--x', position % card.size);
    piece.style.setProperty('--y', Math.floor(position / card.size));
  };
  place();
  cells[0].classList.add('chaos-visited');
  function input(move) {
    const next = stepMaze(card, position, move);
    if (next === position) {
      replay(cells[position], 'chaos-wall-hit');
      status.textContent = tr('Hay una pared. Prueba otra salida.');
      return;
    }
    if (!api.record(move)) return;
    position = next;
    cells[next].classList.add('chaos-visited');
    place();
    status.textContent = tr('Pasos · ') + api.trace.length;
    if (next === card.exit) {
      api.good(cells[next]);
      area.classList.add('chaos-complete');
      return api.submit();
    }
    if (api.trace.length === 40) {
      status.textContent = tr('Se agotaron los movimientos.');
      api.submit();
    }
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

const fallMs = 950;
const lanesOf = object => object.lanes ?? [object.lane];

// Carriles: la nave esquiva la chatarra y la cesta atrapa estrellas sin tocar meteoritos.
export function lanes(root, id, card, api) {
  const dodge = id === 'dodge';
  const required = dodge ? card.objects.length : 5;
  const falling = node('div', undefined, 'chaos-falling');
  const laneButtons = node('div', undefined, 'chaos-lanes');
  let current = 1, resolved = 0, tally = 0;
  const controls = laneLabels.map((label, index) => {
    const control = button(label, null, 'chaos-control');
    bindTap(control, () => input(index));
    control.setAttribute('aria-pressed', String(index === current));
    falling.append(node('span', undefined, 'chaos-lane'));
    laneButtons.append(control);
    return control;
  });
  const sprites = card.objects.map(object => lanesOf(object).map(lane => {
    const sprite = icon(dodge ? 'rock' : object.bad ? 'rock' : '✦', 'chaos-faller' + (object.bad ? ' chaos-meteor' : ''));
    sprite.style.setProperty('--lane', lane);
    sprite.style.setProperty('--spin', (lane * 97 + object.at) % 360 + 'deg');
    falling.append(sprite);
    return sprite;
  }));
  const piece = icon(dodge ? 'ship' : 'basket', 'chaos-lane-piece');
  falling.append(piece, node('span', undefined, 'chaos-landing'));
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
  let meteors = 0;
  const showTally = () => {
    counter.textContent = label + ' · ' + tally + '/' + required + (dodge ? '' : ' · ' + tr('Meteoritos') + ' · ' + meteors);
  };
  showTally();
  const caught = new Set();
  function frame(elapsed) {
    card.objects.forEach((object, index) => {
      const remaining = object.at - elapsed;
      for (const sprite of sprites[index]) {
        const visible = remaining <= fallMs && remaining >= -260 && !caught.has(index);
        sprite.toggleAttribute('data-dropping', visible);
        if (visible) sprite.style.setProperty('--drop', (-8 + (1 - remaining / fallMs) * 84) + '%');
      }
    });
    while (card.objects[resolved]?.at <= elapsed) {
      const object = card.objects[resolved++];
      const touched = lanesOf(object).includes(laneAt(api.trace, object.at));
      if (touched && !dodge) caught.add(resolved - 1);
      if (dodge) {
        if (touched) {
          api.bad(piece);
          replay(falling, 'chaos-crash');
        } else if (tally < required) fill(slots[tally++], icon('check'));
      } else if (touched && object.bad) {
        meteors++;
        api.bad(piece);
        replay(falling, 'chaos-crash');
      } else if (touched) {
        if (tally < required) fill(slots[tally], icon('✦'));
        tally++;
        api.good(piece);
      }
      showTally();
    }
  }
  return { frame, direction, waitForEnd: true };
}

// Tiro al blanco: las dianas asoman un instante; las bombas, mejor ni tocarlas.
export function targets(root, card, api) {
  const arena = node('div', undefined, 'chaos-targets');
  const counter = node('p', undefined, 'chaos-assist');
  let hits = 0;
  const taken = new Set();
  const cells = Array.from({ length: 9 }, (_, cell) => {
    const hole = button(undefined, null, 'chaos-hole');
    hole.setAttribute('aria-label', tr('Hueco ') + (cell + 1));
    const target = icon('target', 'chaos-pop'), bomb = icon('bomb', 'chaos-pop chaos-bomb-pop');
    hole.append(target, bomb, node('i', undefined, 'chaos-fuse'));
    bindTap(hole, () => shoot(cell));
    arena.append(hole);
    return hole;
  });
  const active = (cell, elapsed) => card.pops.findIndex((pop, i) => pop.cell === cell && !taken.has(i)
    && elapsed >= pop.at && elapsed <= pop.at + card.life);
  const show = () => { counter.textContent = tr('Dianas') + ' · ' + Math.min(hits, 6) + '/6'; };
  function shoot(cell) {
    const index = active(cell, api.now());
    if (index < 0 || !api.record(index)) return;
    taken.add(index);
    const hole = cells[cell];
    if (card.pops[index].kind === 'bomb') {
      hole.dataset.state = 'boom';
      replay(arena, 'chaos-crash');
      api.bad(hole);
    } else {
      hits++;
      hole.dataset.state = 'hit';
      api.good(hole);
      show();
    }
  }
  show();
  root.append(arena, counter);
  return {
    choice: i => cells[i] && shoot(i),
    waitForEnd: true,
    frame(elapsed) {
      cells.forEach((hole, cell) => {
        const index = active(cell, elapsed);
        const pop = card.pops[index];
        const kind = pop?.kind ?? '';
        if (hole.dataset.kind !== kind || hole.dataset.pop !== String(index)) {
          hole.dataset.kind = kind;
          hole.dataset.pop = index;
          if (kind) {
            delete hole.dataset.state;
            hole.style.setProperty('--life', card.life - (elapsed - pop.at) + 'ms');
            replay(hole, 'chaos-up');
          } else hole.classList.remove('chaos-up');
        }
      });
    }
  };
}

export function orbit(root, card, api) {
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
  root.append(ring, actionButton(tr('Saltar'), hit, 'ship'));
  bindTap(ring, hit);
  function hit() {
    if (!api.record(0)) return;
    const i = api.trace.length - 1;
    const correct = aligned(card, api.trace[i].at, i);
    gates[i].classList.add(correct ? 'caught' : 'missed');
    score.textContent = correct ? (i + 1) + ' / 3' : tr('¡Fuera!');
    api[correct ? 'good' : 'bad'](needle);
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

const floors = 5;
export function stack(root, card, api) {
  const area = node('div', undefined, 'chaos-tower');
  const support = node('span', undefined, 'chaos-support');
  const levels = Array.from({ length: floors }, (_, i) => {
    const block = node('div', undefined, 'chaos-block');
    block.style.bottom = (6 + i * 17) + '%';
    area.append(block);
    return block;
  });
  area.append(support);
  const status = node('p', tr('Bloques colocados · 0/4'), 'chaos-assist');
  let arrangement = tower(card, []);
  const hit = () => {
    if (!api.record(0)) return;
    arrangement = tower(card, api.trace);
    const placed = arrangement.levels.length - 1;
    status.textContent = arrangement.dropped ? tr('¡El bloque perdió el apoyo!') : tr('Bloques colocados · ') + placed + '/4';
    area.classList.toggle('chaos-stack-dropped', arrangement.dropped);
    frame(api.trace.at(-1).at);
    if (arrangement.dropped) api.bad(levels[placed + 1] ?? area);
    else {
      replay(levels[placed], 'chaos-landed');
      api.good(levels[placed]);
    }
    if (api.trace.length === 4 || arrangement.dropped) api.submit();
  };
  root.append(area, actionButton(tr('Soltar bloque'), hit, 'blocks'), status);
  bindTap(area, hit);
  function frame(elapsed) {
    const { levels: placed, dropped } = arrangement;
    levels.forEach((block, i) => {
      const moving = i === placed.length && !dropped;
      block.hidden = i >= placed.length && !moving && !(dropped && i === placed.length);
      if (block.hidden) return;
      if (moving || dropped && i === placed.length) {
        const center = 14 + .72 * sweep(moving ? elapsed : api.trace.at(-1).at, card.period, card.offset + i * 240);
        block.style.left = (center - 16) + '%';
        block.style.width = '32%';
      } else {
        block.style.left = placed[i].left + '%';
        block.style.width = (placed[i].right - placed[i].left) + '%';
      }
      block.classList.toggle('chaos-moving-block', moving);
      block.classList.toggle('chaos-falling-block', dropped && i === placed.length);
      block.classList.toggle('chaos-block-placed', i > 0 && !moving);
    });
    const base = placed.at(-1);
    support.style.left = base.left + '%';
    support.style.width = (base.right - base.left) + '%';
    support.style.bottom = (6 + placed.length * 17) + '%';
    support.hidden = dropped || placed.length >= floors;
  }
  return { frame, tap: hit };
}

