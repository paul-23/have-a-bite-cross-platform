import test from 'node:test';
import assert from 'node:assert/strict';
import { isRecent, platformClient } from '../src/platform-client.js';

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

test('Lo de hace horas deja de estar a medias, pero su enlace sigue abriendo la plaza dos días', t => {
  browser(t, async () => Response.json({}));
  const saved = new Map(), hour = 3_600_000, now = Date.now();
  Object.assign(localStorage, { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value), removeItem: key => saved.delete(key) });
  const client = platformClient('https://example.test');
  client.set('rooms:orbit', [{ code: 'OLD', activity: now - 50 * hour }, { code: 'NIGHT', activity: now - 7 * hour }, { code: 'NOW', activity: now - 2 * hour }, { code: 'LEGACY' }]);
  assert.equal(client.session('orbit').code, 'NOW');
  assert.equal(client.session('orbit', 'NIGHT').code, 'NIGHT');
  assert.deepEqual(client.sessions('orbit').map(room => room.code), ['NIGHT', 'NOW']);
  assert.equal(client.session('orbit', 'OLD'), null);
  client.touchSession('orbit', 'NIGHT');
  assert.equal(client.session('orbit').code, 'NIGHT');
  assert.ok(isRecent({ activity: now - 20 * hour, solo: { mode: 'level' } }) && !isRecent({ activity: now - 20 * hour }));
  client.set('rooms:orbit', [{ code: 'OLD', activity: now - 50 * hour }]);
  assert.deepEqual(client.sessions('orbit'), []);
  assert.equal(client.get('rooms:orbit'), null);
});
