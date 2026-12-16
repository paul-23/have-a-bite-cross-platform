import { strokeCell } from './stroke.js';
import { tr } from '../mobile-utils.js';
import { strokeFeedback, trackSwitchStroke, usesSystemSwitch } from '../web-haptics.js';
import { node, figure } from '../table/elements.js';
import { cats, silhouette, portrait } from './cats.js';
import { stampPaw, eraseCross, sparkle, collectCat, sweepDelay, waveDelay, crownHeading, celebrate } from './effects.js';

const cross = '<g stroke="currentColor" stroke-width="10" stroke-linecap="round"><path d="M37 37 83 83"/><path d="M83 37 37 83"/></g>';
const heart = '<path d="M60 106 18 65C-13 30 33-5 60 27C87-5 133 30 102 65Z" fill="currentColor"/>';
export function button(text, onClick, classes) {
  const b = node('button', text, classes);
  b.type = 'button';
  b.onclick = onClick;
  return b;
}

// A mobile browser can swallow the first click after a fast swipe.
// Handle a short, stationary touch on the note tools at release. Cancel
// only its compatibility click; scrolling, keyboard and mouse stay native.
function noteTool(text, action) {
  const tool = button(text, action);
  let start;
  tool.addEventListener('touchstart', event => {
    start = event.touches.length === 1 ? event.touches[0] : null;
  }, { passive: true });
  tool.addEventListener('touchend', event => {
    const end = event.changedTouches[0];
    if (!start || !event.cancelable || event.touches.length || tool.disabled ||
        end.identifier !== start.identifier || Math.hypot(end.clientX - start.clientX, end.clientY - start.clientY) > 8) return;
    event.preventDefault();
    action();
  }, { passive: false });
  return tool;
}

function blocked(a, b, n, regions) {
  const dx = Math.abs(a % n - b % n);
  const dy = Math.abs(Math.floor(a / n) - Math.floor(b / n));
  return !dx || !dy || (dx === 1 && dy === 1) || regions[a] === regions[b];
}

export function makeBoard(initial, send, storage, feedback) {
  let s = initial, focus = -1, pointer, tap;
  const { n, regions } = initial;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const autoKey = 'michi-auto-crosses';
  const key = 'michi-notes:' + s.code;
  const stamp = [s.me, s.match, s.round].join(':');
  let saved, autoCrosses = false, switches = false;
  try {
    switches = usesSystemSwitch(window.mobile.isNative) && storage?.get('haptics', true) !== false;
    saved = storage?.get(key);
    autoCrosses = storage?.get(autoKey) === true;
  } catch {}
  let marks = new Set(saved?.stamp === stamp && Array.isArray(saved.cells) ? saved.cells : []);
  const history = [];
  const root = node('div', undefined, 'mc-arena');
  if (n > 8) root.classList.add('mc-large');
  const field = node('section', undefined, 'mc-field');
  const hud = node('div', undefined, 'mc-hud');
  const progress = node('strong');
  const lives = node('span', undefined, 'mc-lives');
  const hearts = [0, 1, 2].map(() => figure(heart));
  lives.append(...hearts);
  const clock = node('strong', undefined, 'mc-clock');
  hud.append(lives, progress, clock);
  const grid = node('div', undefined, 'mc-grid');
  grid.setAttribute('role', 'group');
  grid.setAttribute('aria-label', tr('Tablero de gatos'));
  const sidebar = node('section', undefined, 'mc-side');
  const heading = node('h2');
  const note = node('p');
  const deck = node('div', undefined, 'mc-deck');
  const clear = noteTool(tr('Borrar cruces'), () => {
    remember(); marks.clear(); save(); paint();
  });
  const undo = noteTool(tr('Deshacer'), () => {
    tap = null;
    marks = history.pop() || marks;
    save(); paint();
  });
  const hint = button(tr('Pista'), () => { tap = null; send('guess', { hint: true }); }, 'mc-light');
  const tools = node('div', undefined, 'mc-tools');
  tools.append(undo, clear, hint);
  const viewport = node('div', undefined, 'mc-viewport');
  viewport.style.setProperty('--n', n);
  viewport.append(grid);
  let zoomed = false;
  function setZoom(value) {
    zoomed = value;
    viewport.classList.toggle('zoomed', value);
    zoom.setAttribute('aria-pressed', String(value));
    zoom.setAttribute('aria-label', tr(value ? 'Ver tablero completo' : 'Ampliar tablero'));
    zoom.textContent = value ? '−' : '+';
    viewport.scrollTo(0, 0);
    describe();
  }
  const zoom = button('+', () => setZoom(!zoomed), 'mc-zoom');
  if (n > 8) { tools.append(zoom); setZoom(false); }
  const autoSwitch = button(tr('Cruces automáticas'), () => {
    tap = null;
    autoCrosses = !autoCrosses;
    autoSwitch.setAttribute('aria-checked', String(autoCrosses));
    try { storage?.set(autoKey, autoCrosses); } catch {}
    paint(autoCrosses ? s.found : null);
  }, 'mc-auto-crosses');
  autoSwitch.setAttribute('role', 'switch');
  autoSwitch.setAttribute('aria-checked', String(autoCrosses));
  autoSwitch.append(node('span'));
  deck.style.setProperty('--n', n);
  const tray = node('div', undefined, 'mc-tray');
  tray.append(tools, deck, autoSwitch);
  field.append(hud, viewport);
  sidebar.append(heading, note, tray);
  root.append(field, sidebar);
  let strokeStart = -1, ticks, retryMark = false;
  const released = new Map();
  // A new interaction always supersedes the tail of the previous stroke.
  root.addEventListener('pointerdown', () => ticks?.cancel(), true);
  root.addEventListener('keydown', () => ticks?.cancel(), true);
  // The same ink is used for up to 196 squares on a daily board.
  const ink = figure(cross);
  const labels = { found: tr('Encontrado'), answer: tr('Solución'), miss: tr('Fallo'), cross: tr('Marcada'),
    excluded: tr('Descartada'), empty: tr('Sin marcar') };
  const controls = [];
  const cells = regions.map((zone, i) => {
    const b = node(switches ? 'label' : 'button', undefined, 'mc-tile');
    if (switches) {
      // A touch on the switch lets WebKit track the drag. The label
      // remains the tap target while zoomed so the board can pan.
      const input = node('input');
      input.type = 'checkbox';
      input.setAttribute('switch', '');
      input.onchange = () => {
        if (pointer?.drag || (!zoomed && pointer?.start === i)) return;
        // The native click still activates the iOS switch. A touch already
        // committed at release must not count twice or trigger a search.
        const releaseTime = released.get(i);
        released.delete(i);
        if (releaseTime !== undefined && performance.now() - releaseTime < 500) paintCell(i);
        else tapCell(i);
      };
      b.onclick = event => {
        // Safari can dispatch the switch click before or after pointerup.
        // The stroke already applied the first mark in both cases.
        if (strokeStart === i && event.isTrusted && !pointer?.drag) event.preventDefault();
      };
      controls.push(input);
      b.append(input);
    } else {
      b.type = 'button';
      b.onclick = e => {
        // Keyboard and assistive activation without a pointer.
        if (e.detail === 0) toggle(i);
      };
      controls.push(b);
    }
    b.dataset.index = i;
    if (i < n) b.classList.add('mc-top');
    b.style.setProperty('--tile', cats[s.cats[zone]][1]);
    b.append(node('span'));
    b.onkeydown = e => {
      released.delete(i);
      strokeStart = -1;
      if (e.key === 'Enter') { e.preventDefault(); if (!e.repeat) search(i); }
      const step = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: n, ArrowUp: -n }[e.key];
      if (step) { e.preventDefault(); controls[i+step]?.focus(); }
    };
    grid.append(b);
    return b;
  });

  const cards = s.cats.map((id, zone) => {
    const b = button(undefined, () => {
      focus = focus === zone ? -1 : zone;
      paint();
    }, 'mc-card');
    b.style.setProperty('--face', cats[id][1]);
    b.setAttribute('aria-label', tr('Resaltar zona') + ' · ' + cats[id][0]);
    const shape = figure(silhouette);
    shape.setAttribute('viewBox', '0 0 100 100');
    shape.classList.add('mc-shape');
    shape.style.setProperty('--arrival', Math.round(220 * zone / n) + 'ms');
    b.append(shape);
    b.oncontextmenu = event => event.preventDefault();
    deck.append(b);
    return b;
  });

  function remember() {
    tap = null;
    history.push(new Set(marks));
    if (history.length > 50) history.shift();
  }
  function save() {
    try { storage?.set(key, s.phase === 'play' ? { stamp, cells: [...marks] } : null); } catch {}
  }
  function active() { return s.phase === 'play' && s.misses.length < 3 && s.found.length < n; }
  function editable(i) { return active() && !s.misses.includes(i) && !s.found.includes(i); }
  function toggle(i) {
    if (!editable(i)) return;
    remember();
    mark(i, marks.has(i));
    save(); updateTools();
  }
  function search(i) {
    tap = null;
    if (!editable(i)) return;
    // Exclusions are visual hints. A fresh guess always goes to the
    // server, even on a crossed square or next to a confirmed cat.
    feedback('michi-release');
    if (!reduced.matches) stampPaw(cells[i]);
    send('guess', { cell: i });
  }
  function mark(i, erase, activate = false) {
    if (!editable(i) || marks.has(i) !== erase) return;
    if (erase) marks.delete(i);
    else marks.add(i);
    // Some mobile WebKit versions provide feedback when activation goes
    // through the tile label. This is best effort, never proof of a buzz.
    // Leave the switch under the finger alone until the real release.
    if (activate && pointer.track && !pointer.track.held && i !== pointer.start &&
        controls[i].checked === erase) cells[i].click();
    paintCell(i);
    if (pointer?.drag && !reduced.matches) cells[i].classList.add('mc-stroke');
    if (!pointer?.drag) {
      // Only a successful manual change gets feedback. Restoring a saved
      // board, repainting hints or pressing a locked tile stays silent.
      const accepted = feedback(erase ? 'michi-erase' : 'michi-mark');
      retryMark = accepted === false && typeof navigator.vibrate === 'function';
      if (accepted === false && !reduced.matches) {
        cells[i].classList.add('mc-tick');
      }
    }
    return true;
  }
  grid.oncontextmenu = e => e.preventDefault();
  grid.addEventListener('click', event => {
    if (retryMark && event.isTrusted && event.detail > 0) {
      retryMark = false;
      feedback('michi-release');
    }
  });
  grid.onpointerdown = e => {
    const target = e.target.closest('.mc-tile');
    if (!target || pointer || e.button !== 0 || !active()) return;
    const i = Number(target.dataset.index);
    retryMark = false;
    released.delete(i);
    strokeStart = -1;
    (switches ? e.target : grid).setPointerCapture(e.pointerId);
    const erase = marks.has(i);
    ticks = strokeFeedback(() => {
      if (grid.isConnected && !document.hidden && active()) feedback(erase ? 'michi-wipe' : 'michi-slide');
    });
    const rect = grid.getBoundingClientRect();
    pointer = {
      id: e.pointerId, start: i, last: i, erase,
      x: e.clientX, y: e.clientY,
      rect, u: (e.clientX - rect.left) / rect.width, v: (e.clientY - rect.top) / rect.height,
      track: switches && !zoomed && e.pointerType === 'touch' && e.target === controls[i]
        ? trackSwitchStroke(controls[i]) : null
    };
  };
  function sample(e) {
    const { left, top, width, height } = pointer.rect;
    const u = (e.clientX - left) / width, v = (e.clientY - top) / height;
    const outside = u < 0 || v < 0 || u >= 1 || v >= 1;
    const reentry = pointer.outside && !outside;
    if (outside && pointer.outside) return 0;
    pointer.outside = outside;
    const [x, y] = strokeCell(pointer.u, pointer.v, u, v, n);
    if (!outside) {
      pointer.u = u;
      pointer.v = v;
    }
    const i = y*n+x;
    if (i === pointer.last) return 0;
    let changes = 0;
    if (!pointer.drag) {
      // A tiny wobble at a tile boundary must not swallow a double tap.
      if (e.pointerType === 'touch' && Math.hypot(e.clientX - pointer.x, e.clientY - pointer.y) < 5) return 0;
      remember();
      tap = null;
      pointer.drag = true;
      strokeStart = pointer.start;
      if (mark(pointer.start, pointer.erase)) changes++;
    }
    const fromX = pointer.last % n, fromY = Math.floor(pointer.last/n);
    // Never draw a line between two unrelated edges when re-entering.
    const steps = reentry ? 1 : Math.max(Math.abs(x-fromX), Math.abs(y-fromY));
    for (let j = 1; j <= steps; j++) {
      const cell = Math.round(fromX + (x-fromX)*j/steps) + n * Math.round(fromY + (y-fromY)*j/steps);
      if (mark(cell, pointer.erase, e.isTrusted && j === steps)) {
        changes++;
        if (steps > 1 && !reduced.matches) {
          cells[cell].style.setProperty('--sweep', sweepDelay(j, steps) + 'ms');
        }
      }
    }
    pointer.last = i;
    return changes;
  }
  function follow(e) {
    if (zoomed || !active()) return;
    // Preserve turns in the path when the browser merges several moves.
    // The final coordinates can also arrive only on pointerup.
    let changes = 0;
    for (const point of e.getCoalescedEvents?.() || []) changes += sample(point);
    changes += sample(e);
    if (!changes) return pointer.track?.move();
    ticks.step(changes);
    const { last, start, track } = pointer;
    track?.step(last % n - start % n, Math.floor(last / n) - Math.floor(start / n));
  }
  grid.onpointermove = e => {
    if (pointer?.id === e.pointerId) follow(e);
  };
  grid.onpointerup = e => {
    if (pointer?.id !== e.pointerId) return;
    follow(e);
    const { drag, start: i, track, erase } = pointer;
    track?.end();
    // Commit the starting mark while the user is still releasing the
    // switch. A held drag has already had its own native tracking.
    if (drag && track && !track.held && e.isTrusted && marks.has(i) !== erase &&
        controls[i].checked === erase) cells[i].click();
    if (switches && !zoomed && !drag && editable(i)) {
      // Commit now even if a very short touch never generates a click.
      // Keep native activation intact, then reconcile any missing change.
      const releaseTime = performance.now();
      released.set(i, releaseTime);
      tapCell(i);
      setTimeout(() => {
        if (released.get(i) === releaseTime && grid.isConnected) paintCell(i);
      }, 64);
    }
    pointer = null;
    if (drag) {
      if (ticks.end()) feedback('michi-release');
      save();
      if (switches) paintCell(i);
      updateTools();
      return;
    }
    if (!switches) tapCell(i);
  };
  function tapCell(i) {
    if (!editable(i)) return;
    const now = performance.now();
    if (tap?.cell === i && now - tap.time < 400) {
      // The first tap was a note, not a second move.
      marks = history.pop() || marks;
      save(); paint(); search(i);
    } else {
      toggle(i);
      tap = { cell: i, time: now };
    }
  }
  grid.onpointercancel = grid.onlostpointercapture = e => {
    if (pointer?.id !== e.pointerId) return;
    const { start, drag } = pointer;
    ticks.cancel();
    pointer.track?.end();
    pointer = null;
    strokeStart = start;
    if (drag) { marks = history.pop() || marks; paint(); }
  };

  grid.addEventListener('animationend', event => {
    if (event.animationName === 'mc-stroke' || event.animationName === 'mc-tick') {
      event.target.classList.remove(event.animationName);
      if (event.animationName === 'mc-stroke') event.target.style.removeProperty('--sweep');
    }
  });

  function paintCell(i, origins) {
    const b = cells[i], zone = regions[i], id = s.cats[zone];
    const kind = s.found.includes(i) ? 'found' : s.solution?.includes(i) ? 'answer'
      : s.misses.includes(i) ? 'miss' : marks.has(i) ? 'cross'
        : autoCrosses && s.found.some(c => blocked(i, c, n, regions)) ? 'excluded' : 'empty';
    b.classList.toggle('dim', focus !== -1 && zone !== focus);
    if (switches) {
      // Setting checked during a live switch drag stops WebKit's native
      // tracking. Paint the mark now and sync that switch on release.
      const control = controls[i];
      if (pointer?.start !== i && control.checked !== (kind === 'cross')) control.checked = kind === 'cross';
      const disabled = !editable(i);
      if (control.disabled !== disabled) control.disabled = disabled;
    }
    const previous = b.dataset.kind;
    if (previous === kind) return;
    const mark = b.lastElementChild;
    const reveal = origins?.length > 0 && !reduced.matches;
    // Keep the drawing style until the mark changes. Removing the short
    // press effect must not restart the ink animation underneath.
    mark.classList.toggle('mc-swept', kind === 'cross' && !!pointer?.drag);
    if (kind === 'excluded' && reveal) {
      mark.style.animationDelay = waveDelay(origins, i, n) + 'ms';
      b.classList.add('mc-wave');
    } else if (previous === 'excluded') {
      b.classList.remove('mc-wave');
      mark.style.removeProperty('animation-delay');
    }
    if (previous === 'cross' && !reduced.matches && (kind === 'empty' || kind === 'excluded')) {
      eraseCross(b, mark.firstElementChild);
    }
    b.dataset.kind = kind;
    controls[i].setAttribute('aria-label', String.fromCharCode(65 + i%n) + (1 + Math.floor(i/n)) + ' · ' + cats[id][0] + ' · ' + labels[kind]);
    if (kind === 'found' || kind === 'answer') {
      const cat = figure(portrait(id));
      if (kind === 'found') mark.style.setProperty('--sway', -(id * 1.37) + 's');
      if (kind === 'found' && reveal) {
        b.classList.add('mc-land');
        sparkle(b);
      }
      cat.setAttribute('viewBox', '0 0 100 100');
      mark.replaceChildren(cat);
    } else if (kind === 'miss' || kind === 'cross' || kind === 'excluded') mark.replaceChildren(ink.cloneNode(true));
    else mark.replaceChildren();
  }
  function paint(origins) {
    cells.forEach((_, i) => paintCell(i, origins));
    cards.forEach((card, zone) => {
      const solved = s.found.some(i => regions[i] === zone);
      if ((solved || s.solution) && !card.classList.contains('caught')) {
        const face = figure(portrait(s.cats[zone], 'deck'));
        face.setAttribute('viewBox', '-6 -6 112 112');
        face.classList.add('mc-front');
        card.append(face);
        card.classList.add('caught');
        if (solved && origins?.length && !reduced.matches) card.classList.add('mc-shine');
      }
      card.classList.toggle('missed', !solved && !!s.solution);
      const pressed = String(focus === zone);
      if (card.getAttribute('aria-pressed') !== pressed) card.setAttribute('aria-pressed', pressed);
    });
    updateTools();
  }
  function updateTools() {
    undo.disabled = !history.length;
    clear.disabled = !marks.size;
    hint.disabled = s.hint !== null;
  }
  function update(next) {
    const gained = next.found.length > s.found.length, missed = next.misses.length > s.misses.length;
    // While playing, both lists are append-only for this round. Other
    // players' turns only affect the roster and clock outside the grid.
    if (next !== initial && next.phase === 'play' && s.phase === 'play' &&
        next.found.length === s.found.length && next.misses.length === s.misses.length && next.hint === s.hint) {
      s = next;
      return;
    }
    // The server appends confirmed cats, including those revealed by a hint.
    // Other players' moves and restored boards must not replay the effects.
    const starter = next === initial && next.phase === 'play' && saved?.stamp !== stamp &&
      !next.misses.length && next.given.length === next.found.length;
    const origins = gained ? next.found.slice(s.found.length) : starter ? next.given : null;
    const won = next.phase === 'finished' && next.won && s.phase !== 'finished';
    s = next;
    if (gained || missed || !active()) {
      ticks?.cancel();
      if (gained && !won) feedback('michi-found');
      if (missed && !won) feedback('michi-miss');
      // A reply to a different guess can arrive between two taps.
      if (tap && !editable(tap.cell)) tap = null;
      focus = -1;
      save();
    }
    progress.textContent = s.found.length + ' / ' + n + tr(' gatos');
    hearts.forEach((heart, i) => heart.classList.toggle('lost', i >= 3 - s.misses.length));
    if (gained && !reduced.matches) {
      progress.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.14)' },
        { transform: 'scale(1)' }], 360);
      if (s.found.length === n) {
        for (const i of s.found) cells[i].style.setProperty('--step', waveDelay(origins, i, n) + 'ms');
        grid.classList.add('mc-complete');
      }
    }
    lives.setAttribute('aria-label', 3 - s.misses.length + tr(' vidas'));
    if (zoomed && !active()) setZoom(false);
    tools.hidden = autoSwitch.hidden = !active();
    grid.classList.toggle('playing', active());
    const title = s.found.length === n ? tr('¡Todos a salvo!') : s.misses.length === 3 ? tr('Sin vidas')
      : s.solution ? tr('Tiempo agotado') : tr('¿Dónde se esconden?');
    if (heading.textContent !== title) {
      heading.textContent = title;
      if (s.found.length === n) crownHeading(heading);
    }
    describe();
    paint(origins);
    if (gained && !reduced.matches && !zoomed && !(won && s.solo?.mode === 'level')) {
      const cell = origins.at(-1);
      collectCat(root, cells[cell], cards[regions[cell]]);
    }
    if (won && s.solo?.mode !== 'level' && !reduced.matches) celebrate(viewport, s.cats.map(id => cats[id][1]));
  }
  function describe() {
    note.textContent = zoomed ? tr('Desliza para mover el tablero. Vuelve a reducirlo para marcar varias casillas.')
      : active() ? tr('Un gato por fila, columna y color. No pueden tocarse ni en diagonal. Toca para marcar, arrastra para marcar varias casillas y toca dos veces para buscar.')
      : !s.solution && s.rounds === 1 ? tr('Vuelve a intentarlo en el mismo tablero.')
      : !s.solution ? tr('Espera al resto. Tus puntos están a salvo.')
      : s.found.length === n ? tr('Has reunido a toda la pandilla.') : tr('Los gatos que faltaban aparecen en gris.');
  }
  return { root, update, clock };
}
