import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createFeedback } from '../src/feedback.js';

test('Michi Club celebra una vez por victoria y conserva el sonido de los demás juegos', t => {
  globalThis.document = new EventTarget();
  t.after(() => { delete globalThis.document; });
  const cues = [];
  const host = { feedback: { play: type => cues.push(type) } };
  for (const game of ['michi-club', 'mind']) {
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
  settings.haptics = false;
  feedback.play('michi-mark');
  feedback.play('michi-win');
  assert.equal(pulses.length, 4);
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

test('Sin API de vibración se reutiliza el interruptor táctil y se respeta el ajuste', t => {
  let ticks = 0, mounted = 0, enabled = true;
  const body = { append(label) { mounted++; label.parentNode = this; } };
  globalThis.document = Object.assign(new EventTarget(), {
    body,
    querySelector: () => null,
    createElement(tag) {
      if (tag === 'input') return { switch: false, setAttribute(key) { this[key] = true; } };
      assert.equal(tag, 'label');
      return {
        append(input) { this.control = input; },
        click() {
          assert.equal(this.hidden, true);
          assert.equal(this.control.switch, true);
          assert.equal(this.control.type, 'checkbox');
          ticks++;
        }
      };
    }
  });
  Object.defineProperty(navigator, 'maxTouchPoints', { value: 5, configurable: true });
  t.after(() => {
    delete globalThis.document;
    delete navigator.maxTouchPoints;
  });
  const feedback = createFeedback({ get: key => key === 'haptics' && enabled }, false);
  feedback.play('test-haptics');
  feedback.play('michi-release');
  enabled = false;
  feedback.play('michi-mark');
  assert.equal(mounted, 1);
  assert.equal(ticks, 2);
});
