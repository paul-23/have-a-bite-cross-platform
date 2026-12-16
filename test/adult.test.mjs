import { test } from 'node:test';
import assert from 'node:assert/strict';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';

test('el juego +18 exige confirmar la mayoría de edad y la confirmación de la cuenta sirve en otros dispositivos', async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  const minor = await f.peer('frases', ana, undefined, undefined, { adult: false });
  const denied = await action(minor, 'createRoom', { name: 'Ana' }, false);
  assert.match(denied.error, /mayores de 18/);
  assert.equal((await f.api('/profile', 'GET', undefined, ana.token)).adultConfirmed, false);
  await f.api('/profile/adult', 'POST', undefined, ana.token, 204);
  assert.equal((await f.api('/profile', 'GET', undefined, ana.token)).adultConfirmed, true);
  // Otro dispositivo de la misma cuenta ya no necesita declararlo.
  const other = await f.peer('frases', ana, undefined, undefined, { adult: false });
  await action(other, 'createRoom', { name: 'Ana' });
});

test('el tono picante de Bite Party exige que todas las personas confirmen su edad', async t => {
  const f = await fixture(t);
  const host = await f.peer('bite-party', undefined, undefined, undefined, { adult: false });
  const room = await action(host, 'create', { name: 'Ana' });
  const settings = { mode: 'never', rounds: 3, category: 'any', level: 'chill' };
  const refused = await action(host, 'configure', { ...settings, spicy: true }, false);
  assert.match(refused.error, /mayores de 18/);
  await action(host, 'confirmAdult');
  await action(host, 'configure', { ...settings, spicy: true });
  const guests = [];
  for (const name of ['Bruno', 'Carla']) {
    const guest = await f.peer('bite-party', undefined, undefined, undefined, { adult: name === 'Carla' });
    await action(guest, 'join', { code: room.code, name });
    guests.push(guest);
  }
  const snapshot = await state(host, s => s.players.length === 3);
  const blocked = await action(host, 'start', { rev: snapshot.rev }, false);
  assert.match(blocked.error, /Bruno/);
  assert.doesNotMatch(blocked.error, /Carla/);
  await action(guests[0], 'confirmAdult');
  const ready = await state(host, s => s.players.length === 3);
  await action(host, 'start', { rev: ready.rev });
});

test('el servidor puede rechazar el contenido +18 en las apps', async t => {
  const previous = process.env.HAB_APP_ADULT_CONTENT;
  process.env.HAB_APP_ADULT_CONTENT = '0';
  t.after(() => {
    if (previous === undefined) delete process.env.HAB_APP_ADULT_CONTENT;
    else process.env.HAB_APP_ADULT_CONTENT = previous;
  });
  const f = await fixture(t);
  const app = await f.peer('frases', undefined, undefined, undefined, { platform: 'ios' });
  const denied = await action(app, 'createRoom', { name: 'Ana' }, false);
  assert.match(denied.error, /no está disponible en la app/);
  const web = await f.peer('frases', undefined, undefined, undefined, { platform: 'web' });
  await action(web, 'createRoom', { name: 'Ana' });
});
