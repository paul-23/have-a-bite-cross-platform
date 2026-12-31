import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createFeedback } from '../src/feedback.js';
import { strokeFeedback, trackSwitchStroke, usesSystemSwitch } from '../src/web-haptics.js';

test('Michi Club celebra una vez por victoria y conserva el sonido de los demás juegos', t => {
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; });
  const cues = [];
  const host = { feedback: { play: type => cues.push(type) } };
  for (const game of ['michi-club', 'secuencia']) {
    const socket = new EventEmitter();
    createFeedback(null, true, host).bind(game, socket);
    const state = won => socket.emit('state', { code: 'ROOM', phase: won ? 'finished' : 'play', won });
    state(true); // Reopening an already finished game.
    state(false);
    state(true);
    state(true);
  }
  assert.deepEqual(cues, ['michi-win', 'win']);
});

test('Las vibraciones de Michi Club distinguen el trazo, el gato y la victoria con el sonido apagado', t => {
  const pulses = [];
  globalThis.document = new EventTarget();
  navigator.vibrate = pattern => pulses.push(pattern);
  t.after(() => {
    delete globalThis.document;
    delete navigator.vibrate;
  });
  const settings = { sound: false, haptics: true };
  const feedback = createFeedback({ get: key => settings[key] }, false);
  for (const type of ['michi-mark', 'michi-erase', 'michi-found', 'michi-win']) feedback.play(type);
  assert.equal(pulses.length, 4);
  assert.equal(pulses[0], pulses[1]);
  assert.notDeepEqual(pulses[0], pulses[2]);
  assert.notDeepEqual(pulses[2], pulses[3]);
  feedback.play('michi-slide');
  feedback.play('michi-wipe');
  assert.equal(pulses[4], pulses[5]);
  assert.ok(pulses[0] > pulses[4] && pulses[0] < 48);
  settings.haptics = false;
  feedback.play('michi-slide');
  feedback.play('michi-mark');
  feedback.play('michi-win');
  assert.equal(pulses.length, 6);
});

test('El navegador reintenta al soltar solo si rechazó la vibración durante el trazo', t => {
  const pulses = [];
  globalThis.document = new EventTarget();
  navigator.vibrate = pattern => {
    pulses.push(pattern);
    return pulses.length !== 1;
  };
  t.after(() => {
    delete globalThis.document;
    delete navigator.vibrate;
  });
  const feedback = createFeedback({ get: key => key === 'haptics' }, false);
  assert.equal(feedback.play('michi-mark'), false);
  assert.equal(feedback.play('michi-release'), true);
  feedback.play('michi-erase');
  feedback.play('michi-release');
  assert.equal(pulses.length, 3);
  assert.equal(pulses[0], pulses[1]);
  document.hidden = true;
  feedback.play('michi-win');
  assert.equal(pulses.length, 3);
});

test('Una marca rechazada conserva su pulso solo hasta el clic del mismo gesto', t => {
  const pulses = [];
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  globalThis.document = new EventTarget();
  navigator.vibrate = pattern => { pulses.push(pattern); return false; };
  t.after(() => {
    delete globalThis.document;
    delete navigator.vibrate;
  });
  const feedback = createFeedback({ get: key => key === 'haptics' }, false);
  feedback.play('michi-mark');
  now = 30;
  feedback.play('michi-release');
  feedback.play('michi-release');
  assert.deepEqual(pulses, [36, 36]);
  feedback.play('michi-erase');
  now = 850;
  feedback.play('michi-release');
  assert.deepEqual(pulses, [36, 36, 36]);
});

test('Solo se usan interruptores del sistema en la web táctil sin vibración programable', t => {
  globalThis.HTMLInputElement = class {};
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  t.after(() => {
    delete globalThis.HTMLInputElement;
    delete navigator.maxTouchPoints;
    delete navigator.vibrate;
  });
  assert.equal(usesSystemSwitch(false), false);
  HTMLInputElement.prototype.switch = false;
  assert.equal(usesSystemSwitch(false), true);
  assert.equal(usesSystemSwitch(true), false);
  navigator.vibrate = () => true;
  assert.equal(usesSystemSwitch(false), false);
  delete navigator.vibrate;
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 0 });
  assert.equal(usesSystemSwitch(false), false);
});

test('Sin vibración programable, una llamada de JavaScript no indica que el teléfono haya vibrado', t => {
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; });
  const feedback = createFeedback({ get: key => key === 'haptics' }, false);
  assert.equal(feedback.play('test-haptics'), false);
  assert.equal(feedback.play('michi-release'), false);
  assert.equal(feedback.play('michi-win'), false);
});

test('El trazo táctil sigue ambos ejes sin cambiar la marca ni simular clics', () => {
  for (const checked of [false, true]) {
    const input = {
      checked,
      style: { removeProperty(key) { delete this[key === 'direction' ? key : 'writingMode']; } }
    };
    const stroke = trackSwitchStroke(input, performance.now() - 300);
    stroke.step(0, 0);
    assert.equal(input.style.direction, undefined);
    stroke.step(1, 0);
    assert.equal(input.style.direction, checked ? 'rtl' : 'ltr');
    assert.equal(input.style.writingMode, 'horizontal-tb');
    stroke.step(2, 0);
    assert.equal(input.style.direction, checked ? 'ltr' : 'rtl');
    stroke.step(0, -1);
    assert.equal(input.style.writingMode, 'vertical-lr');
    assert.equal(input.style.direction, checked ? 'ltr' : 'rtl');
    stroke.end();
    assert.equal(input.checked, checked);
    assert.equal(input.style.direction, undefined);
    assert.equal(input.style.writingMode, undefined);
  }
});

test('El deslizamiento rápido prepara el primer pulso hasta que WebKit sigue el dedo', () => {
  const input = { checked: false, style: {} };
  const stroke = trackSwitchStroke(input, 0);
  stroke.step(1, 0, 40);
  stroke.step(2, 0, 80);
  assert.equal(input.style.direction, 'ltr');
  stroke.step(3, 0, 210);
  assert.equal(input.style.direction, 'ltr');
  stroke.step(4, 0, 225);
  assert.equal(input.style.direction, 'rtl');
  const second = trackSwitchStroke(input, 300);
  second.step(1, 0, 400);
  second.move(510);
  second.step(2, 0, 540);
  assert.equal(input.style.direction, 'rtl');
});

test('Un barrido en una sola muestra conserva pulsos separados y acotados al soltar', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const pulses = [];
  let now = 0;
  t.mock.method(performance, 'now', () => now);
  const stroke = strokeFeedback(() => pulses.push(now));
  stroke.step(14);
  assert.equal(stroke.end(), true);
  for (let i = 0; i < 6; i++) {
    now += 48;
    t.mock.timers.tick(48);
  }
  assert.deepEqual(pulses, [0, 48, 96, 144, 192]);
});

test('Los trazos lentos conservan cada pulso y cancelar descarta los pendientes', t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let now = 0, count = 0;
  t.mock.method(performance, 'now', () => now);
  const stroke = strokeFeedback(() => count++);
  for (let i = 0; i < 6; i++) {
    stroke.step();
    now += 60;
    t.mock.timers.tick(60);
  }
  assert.equal(count, 6);
  for (let i = 0; i < 8; i++) stroke.step();
  stroke.cancel();
  t.mock.timers.tick(200);
  assert.equal(count, 7);
});

test('El reparto y el resultado se anuncian una vez y cerrar una partida no cuenta como derrota', t => {
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; });
  const cues = [];
  const socket = new EventEmitter();
  createFeedback(null, true, { feedback: { play: cue => cues.push(cue) } }).bind('organos', socket);
  const emit = (phase, match, matchClosed = false) => socket.emit('state', { code:'MES123', phase, match, matchClosed });
  emit('lobby');
  emit('play', 'a');
  emit('play', 'a');
  emit('finished', 'a');
  // Anticuerpos enseña antes la jugada que gana: el resultado suena cuando corona a alguien, y una sola vez.
  assert.deepEqual(cues, ['deal']);
  document.dispatchEvent(new Event('hab:finale'));
  document.dispatchEvent(new Event('hab:finale'));
  emit('finished', 'a');
  emit('lobby');
  emit('play', 'b');
  emit('finished', 'b', true);
  assert.deepEqual(cues, ['deal', 'result', 'deal']);
});

test('Lo que ya ha vibrado con algo propio no suma el toque de los botones', t => {
  const pulses = [];
  let now = 1000;
  t.mock.method(performance, 'now', () => now);
  globalThis.document = new EventTarget();
  navigator.vibrate = pattern => pulses.push(pattern);
  t.after(() => {
    delete globalThis.document;
    delete navigator.vibrate;
  });
  const feedback = createFeedback({ get: key => key === 'haptics' }, false);
  feedback.play('deal');
  feedback.play('select');
  assert.equal(pulses.length, 1);
  now += 200;
  feedback.play('select');
  feedback.play('select');
  assert.equal(pulses.length, 3);
});
