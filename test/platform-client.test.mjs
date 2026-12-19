import test from 'node:test';
import assert from 'node:assert/strict';
import { platformClient } from '../src/platform-client.js';

function browser(t, fetch) {
  const events = [];
  const globals = {
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    dispatchEvent: event => { events.push(event.type); }, fetch
  };
  for (const [name, value] of Object.entries(globals)) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, name);
    Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });
    t.after(() => previous ? Object.defineProperty(globalThis, name, previous) : delete globalThis[name]);
  }
  return events;
}

test('Sin conexión el aviso se entiende, se distingue de un rechazo y no deja nada pendiente', async t => {
  const events = browser(t, async () => { throw TypeError('Load failed'); });
  await assert.rejects(platformClient('https://example.test').api('/auth/google/complete', 'POST', {}), error => {
    assert.equal(error.message, 'No se pudo conectar con Have a Bite.');
    assert.equal(error.unreachable, true);
    return true;
  });
  assert.equal(events.at(-1), 'hab-awake');
});

test('Un rechazo del servidor conserva su explicación', async t => {
  browser(t, async () => Response.json({ error: 'La solicitud de Google ya se ha usado o ha caducado.' }, { status: 400 }));
  await assert.rejects(platformClient('https://example.test').api('/auth/google/complete', 'POST', {}), error => {
    assert.match(error.message, /caducado/);
    assert.equal(error.unreachable, undefined);
    return true;
  });
});
