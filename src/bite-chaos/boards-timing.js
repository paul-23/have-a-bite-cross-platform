import { tr } from '../mobile-utils.js';
import { icon } from './icons.js';
import { actionButton, bindTap, button, node, pips, replay } from './kit.js';
import { barPosition, holdLevel, playMs, timingWindows } from './microgames.js';

const seconds = ms => (ms >= 0 ? '+' : '−') + (Math.abs(ms) / 1000).toFixed(2) + ' s';

// A cero: el contador se apaga en el último segundo.
export function zero(root, card, api) {
  const cue = node('div', undefined, 'chaos-cue chaos-zero');
  const display = node('strong', undefined, 'chaos-timing-value');
  const caption = node('span', undefined, 'chaos-caption');
  cue.append(node('div', undefined, 'chaos-zero-ring'), display, caption);
  function hit() {
    if (!api.record(0)) return;
    const delta = api.trace[0].at - card.target;
    const right = Math.abs(delta) <= timingWindows.zero;
    cue.dataset.signal = right ? 'go' : 'late';
    display.textContent = seconds(delta);
    caption.textContent = right ? tr('¡Clavado!') : delta < 0 ? tr('Pronto') : tr('Tarde');
    api[right ? 'good' : 'bad'](cue);
    api.submit();
  }
  root.append(cue, actionButton(tr('Pulsar'), hit, 'clock'));
  bindTap(cue, hit);
  let phase;
  return {
    tap: hit,
    frame(elapsed) {
      const remaining = card.target - elapsed;
      const blind = remaining < 1000;
      cue.style.setProperty('--countdown', Math.max(0, remaining) / card.target * 100 + '%');
      if (!blind) display.textContent = (remaining / 1000).toFixed(2);
      const next = blind ? 'blind' : 'wait';
      if (next === phase) return;
      phase = next;
      cue.dataset.signal = next;
      if (blind) display.textContent = '?.??';
      caption.textContent = blind ? tr('A ciegas') : tr('Cuenta atrás');
    }
  };
}

// Semáforo trampa: luces falsas antes del verde de verdad.
export function signal(root, card, api) {
  const cue = node('div', undefined, 'chaos-cue');
  const lamps = node('div', undefined, 'chaos-lamps');
  for (const color of ['red', 'amber', 'green']) lamps.append(node('span', undefined, 'chaos-lamp chaos-lamp-' + color));
  const display = node('strong', tr('Espera'), 'chaos-timing-value');
  cue.append(lamps, display);
  function hit() {
    if (!api.record(0)) return;
    const at = api.trace[0].at;
    const right = at >= card.target && at <= card.target + timingWindows.signal;
    display.textContent = right ? seconds(at - card.target).replace('+', '') : at < card.target ? tr('¡Demasiado pronto!') : tr('Tarde');
    api[right ? 'good' : 'bad'](cue);
    if (!right) replay(cue, 'chaos-shake');
    api.submit();
  }
  root.append(cue, actionButton(tr('Pulsar'), hit, 'bolt'));
  bindTap(cue, hit);
  let previous;
  return {
    tap: hit,
    frame(elapsed) {
      const decoy = card.decoys.find(({ at }) => elapsed >= at && elapsed < at + 380);
      const phase = elapsed > card.target + timingWindows.signal ? 'late' : elapsed >= card.target ? 'go'
        : decoy ? 'decoy-' + decoy.kind : elapsed >= card.target - 550 ? 'ready' : 'wait';
      if (phase === previous) return;
      previous = phase;
      cue.dataset.signal = phase;
      display.textContent = phase === 'go' ? tr('¡Ahora!') : phase === 'late' ? tr('Pasó') : phase.startsWith('decoy') ? tr('¿Seguro?') : tr('Espera');
    }
  };
}

// Zona dulce: tres paradas, cada una más rápida y con menos margen.
export function bar(root, card, api) {
  const progress = pips(3);
  const cue = node('div', undefined, 'chaos-cue');
  const gauge = node('div', undefined, 'chaos-gauge');
  const target = node('span', undefined, 'chaos-target');
  const pointer = node('span', undefined, 'chaos-pointer');
  gauge.append(target, pointer);
  const caption = node('span', tr('Parada 1 de 3'), 'chaos-caption');
  cue.append(caption, gauge);
  const zone = stage => {
    const { target: center, window } = card.stages[stage];
    target.style.left = (center - window) + '%';
    target.style.width = window * 2 + '%';
    caption.textContent = tr('Parada ') + (stage + 1) + tr(' de 3');
    replay(target, 'chaos-step-in');
  };
  function hit() {
    const stage = api.trace.length;
    if (stage >= 3 || !api.record(0)) return;
    const { target: center, window } = card.stages[stage];
    const right = Math.abs(barPosition(card, stage, api.trace[stage].at) - center) <= window;
    progress.mark(stage, right ? 'done' : 'wrong');
    api[right ? 'good' : 'bad'](pointer);
    if (!right || stage === 2) return api.submit();
    zone(stage + 1);
  }
  zone(0);
  root.append(progress.group, cue, actionButton(tr('Detener la barra'), hit, 'bolt'));
  bindTap(cue, hit);
  return {
    tap: hit,
    frame(elapsed) {
      pointer.style.left = barPosition(card, Math.min(api.trace.length, 2), elapsed) + '%';
    }
  };
}

const ahead = 1_500;
// Ritmo loco: las notas viajan hasta el anillo; cada toque busca la nota libre más cercana.
export function rhythm(root, card, api) {
  const track = node('div', undefined, 'chaos-rhythm');
  const ring = node('span', undefined, 'chaos-hit-ring');
  const combo = node('strong', '', 'chaos-combo');
  track.append(node('span', undefined, 'chaos-rhythm-line'), ring, combo);
  const notes = card.notes.map(() => {
    const note = icon('note', 'chaos-note');
    track.append(note);
    return note;
  });
  const status = node('p', '0 / ' + card.notes.length, 'chaos-assist');
  const used = new Set();
  let hits = 0, streak = 0;
  function hit() {
    if (!api.record(0)) return;
    const at = api.trace.at(-1).at;
    const index = card.notes.findIndex((note, i) => !used.has(i) && Math.abs(at - note) <= timingWindows.rhythm);
    replay(ring, 'chaos-pulse');
    if (index < 0) {
      streak = 0;
      combo.textContent = tr('¡Fuera de ritmo!');
      api.bad(ring);
    } else {
      used.add(index);
      hits++;
      streak++;
      notes[index].dataset.state = 'hit';
      combo.textContent = streak > 1 ? '×' + streak : tr('¡Bien!');
      api.good(ring);
    }
    replay(combo, 'chaos-step-in');
    status.textContent = hits + ' / ' + card.notes.length;
    if (api.trace.length === 8) api.submit();
  }
  root.append(track, actionButton(tr('Marcar ritmo'), hit, 'note'), status);
  bindTap(track, hit);
  return {
    tap: hit,
    frame(elapsed) {
      card.notes.forEach((at, i) => {
        const away = at - elapsed, note = notes[i];
        const visible = away < ahead && away > -260 && note.dataset.state !== 'hit';
        note.toggleAttribute('data-on', visible);
        if (visible) note.style.setProperty('--x', 12 + Math.max(-.08, away / ahead) * 84 + '%');
        if (!used.has(i) && away < -timingWindows.rhythm && !note.dataset.state) {
          note.dataset.state = 'miss';
          streak = 0;
        }
      });
      if (elapsed > card.notes.at(-1) + timingWindows.rhythm + 120) api.submit();
    }
  };
}

// Carga justa: mientras mantienes, sube; si pasa del tope, revienta.
export function hold(root, card, api) {
  const tank = node('div', undefined, 'chaos-tank');
  const level = node('span', undefined, 'chaos-tank-fill');
  const band = node('span', undefined, 'chaos-tank-band');
  band.style.bottom = (card.target - timingWindows.hold) + '%';
  band.style.height = timingWindows.hold * 2 + '%';
  const readout = node('strong', '0 %', 'chaos-tank-value');
  tank.append(band, level, readout);
  const trigger = button(undefined, null, 'primary chaos-action chaos-hold');
  trigger.append(icon('battery'), node('strong', tr('Mantén pulsado')));
  let down = null;
  function press(on) {
    if (on === (down !== null)) return;
    if (!api.record(on ? 1 : 0)) return;
    if (on) {
      down = api.trace[0].at;
      trigger.classList.add('chaos-holding');
      return;
    }
    trigger.classList.remove('chaos-holding');
    const charged = holdLevel(card, api.trace[1].at - down);
    const right = Math.abs(charged - card.target) <= timingWindows.hold;
    readout.textContent = Math.round(charged) + ' %';
    down = null;
    tank.dataset.state = right ? 'good' : charged > 100 ? 'boom' : 'bad';
    api[right ? 'good' : 'bad'](tank);
    api.submit();
  }
  trigger.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    event.preventDefault();
    trigger.setPointerCapture?.(event.pointerId);
    press(true);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) trigger.addEventListener(type, () => press(false));
  trigger.addEventListener('contextmenu', event => event.preventDefault());
  root.append(tank, trigger);
  return {
    hold: press,
    frame(elapsed) {
      if (down === null || api.trace.length > 1) return;
      const charged = holdLevel(card, elapsed - down);
      level.style.height = Math.min(100, charged) + '%';
      readout.textContent = Math.round(Math.min(charged, 100)) + ' %';
      tank.classList.toggle('chaos-in-band', Math.abs(charged - card.target) <= timingWindows.hold);
      if (charged >= 104) press(false);
    }
  };
}

// Turbina: cada toque mete combustible y el rotor gira más rápido.
export function mash(root, card, api) {
  const engine = node('div', undefined, 'chaos-engine');
  const rotor = icon('turbine', 'chaos-rotor');
  const gauge = node('span', undefined, 'chaos-fuel');
  const value = node('strong', '0 / ' + card.taps, 'chaos-fuel-value');
  engine.append(rotor, gauge, value);
  const trigger = button(undefined, null, 'primary chaos-action chaos-mash');
  trigger.append(icon('bolt'), node('strong', tr('¡Dale!')), node('kbd', tr('Espacio'), 'chaos-space'));
  function tap() {
    const last = api.trace.at(-1)?.at ?? -100;
    if (api.now() - last < 40 || !api.record(0)) return;
    const count = api.trace.length;
    engine.style.setProperty('--fuel', count / card.taps);
    value.textContent = count + ' / ' + card.taps;
    replay(trigger, 'chaos-thump');
    if (count === card.taps) {
      engine.classList.add('chaos-launch');
      api.good(engine);
      api.submit();
    } else if (count % 10 === 0) api.good(gauge);
  }
  bindTap(trigger, tap);
  bindTap(engine, tap);
  root.append(engine, trigger);
  return { tap };
}

const tricks = {
  now: () => tr('¡PULSA YA!'), flash: () => tr('¡Bonus! Toca aquí'), jump: () => tr('¡Aquí, aquí!'),
  alarm: () => tr('¡Alarma! Pulsa para apagarla'), beg: () => tr('Porfa… solo una vez'), last: () => tr('¡Último aviso!')
};
// ¡Quieto!: el botón hace de todo para que lo toques.
export function freeze(root, card, api) {
  const tap = () => {
    if (!api.record(0)) return;
    trap.classList.add('chaos-caught');
    label.textContent = tr('¡Picaste!');
    api.bad(trap);
    api.submit();
  };
  const trap = button(undefined, null, 'chaos-trap');
  const label = node('strong', tr('Pulsa aquí'));
  trap.append(icon('bolt'), label);
  bindTap(trap, tap);
  const hint = node('div', tr('Resiste hasta que acabe el tiempo.'), 'chaos-assist');
  root.append(hint, trap);
  let active;
  return {
    waitForEnd: true,
    tap,
    frame(elapsed) {
      const trick = card.tricks.find(({ at }) => elapsed >= at && elapsed < at + 1_100);
      const kind = trick?.kind ?? '';
      if (kind === active) return;
      active = kind;
      trap.dataset.trick = kind;
      trap.style.setProperty('--shift', trick ? (trick.at % 3) - 1 : 0);
      label.textContent = kind ? tricks[kind]() : tr('Pulsa aquí');
      if (elapsed > playMs - 900) hint.textContent = tr('¡Ya casi!');
    }
  };
}
