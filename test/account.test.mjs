import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import sharp from 'sharp';
import { termsVersion } from '../platform/legal.js';
import { acceptFriend, action, fixture, legal, profile, remoteTestUrl, state } from './support/platform-fixture.mjs';

// Lee directamente la base de datos de la prueba para comprobar lo que queda guardado.
function database(f) {
  return createClient({ url: pathToFileURL(f.filename).href });
}

test('el alta exige aceptar los términos vigentes y confirmar la edad mínima', async t => {
  const f = await fixture(t);
  const config = await f.api('/config');
  assert.deepEqual(config.legal, { termsVersion, minimumAge: 16 });

  const missing = await f.api('/profile', 'POST', { name: 'Sin aceptar' }, undefined, 400);
  assert.match(missing.error, /Términos/);
  const outdated = await f.api('/profile', 'POST', { name: 'Antigua', acceptTerms: '2000-01-01', ageConfirmed: true }, undefined, 400);
  assert.match(outdated.error, /Términos/);
  const young = await f.api('/profile', 'POST', { name: 'Peque', acceptTerms: termsVersion, ageConfirmed: false }, undefined, 400);
  assert.match(young.error, /16 años/);
  const withEmail = await f.api('/profile', 'POST', {
    name: 'Con correo', email: 'consent@example.test', password: 'una contraseña larga'
  }, undefined, 400);
  assert.match(withEmail.error, /Términos/);

  const ana = await profile(f, 'Ana');
  const view = await f.api('/profile', 'GET', undefined, ana.token);
  assert.deepEqual(view.legal, { accepted: termsVersion, current: termsVersion, adult: false });
  // Editar el perfil de una cuenta existente no vuelve a pedir la aceptación.
  await f.api('/profile', 'POST', { name: 'Ana María' }, ana.token);
  await f.api('/profile/consent', 'POST', { acceptTerms: 'otra', ageConfirmed: true }, ana.token, 400);
  await f.api('/profile/consent', 'POST', legal, ana.token, 204);
});

test('la edad mínima se puede configurar y las cuentas antiguas deben aceptar los términos', async t => {
  const previous = process.env.HAB_MIN_AGE;
  process.env.HAB_MIN_AGE = '14';
  t.after(() => {
    if (previous === undefined) delete process.env.HAB_MIN_AGE;
    else process.env.HAB_MIN_AGE = previous;
  });
  const f = await fixture(t);
  assert.equal((await f.api('/config')).legal.minimumAge, 14);
  const ana = await profile(f, 'Ana');
  const db = database(f);
  t.after(() => db.close());
  await db.execute({ sql: 'DELETE FROM consents WHERE profile = ?', args: [ana.id] });
  assert.equal((await f.api('/profile', 'GET', undefined, ana.token)).legal.accepted, null);
  await f.api('/profile/consent', 'POST', legal, ana.token, 204);
  assert.equal((await f.api('/profile', 'GET', undefined, ana.token)).legal.accepted, termsVersion);
});

test('la exportación incluye los datos de la cuenta sin secretos', async t => {
  const f = await fixture(t);
  const ana = await f.api('/profile', 'POST', {
    name: 'Ana', username: 'ana_export', email: 'export@example.test', password: 'contraseña de prueba', ...legal
  });
  const bruno = await profile(f, 'Bruno');
  await acceptFriend(f, ana, bruno);
  const response = await f.page('/api/profile/export', { headers: { Authorization: 'Bearer ' + ana.token } });
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-disposition'), /attachment/);
  const data = await response.json();
  assert.equal(data.profile.id, ana.id);
  assert.equal(data.profile.username, 'ana_export');
  assert.equal(data.email, 'export@example.test');
  assert.equal(data.consent.version, termsVersion);
  assert.deepEqual(data.friends.map(friend => friend.id), [bruno.id]);
  assert.equal(data.signedInDevices, 0);
  assert.ok(Number.isInteger(data.profile.created));
  const text = JSON.stringify(data);
  assert.ok(!text.includes(ana.token), 'no debe incluir el token');
  assert.ok(!/scrypt|password|secret/i.test(text), 'no debe incluir hashes ni secretos');
  await f.api('/profile/export', 'GET', undefined, undefined, 401);
});

test('borrar la cuenta elimina todo lo asociado en todas las tablas y la saca de sus salas', async t => {
  const f = await fixture(t);
  const ana = await f.api('/profile', 'POST', {
    name: 'Ana Borrable', username: 'ana_borra', email: 'borra@example.test', password: 'contraseña de prueba', ...legal
  });
  const bruno = await profile(f, 'Bruno');
  const carla = await profile(f, 'Carla');
  await acceptFriend(f, ana, bruno);
  await f.api('/friends', 'POST', { code: carla.id }, ana.token, 204);

  const image = await sharp({ create: { width: 80, height: 80, channels: 3, background: '#7744aa' } }).png().toBuffer();
  await f.api('/profile/photo', 'POST', { image: image.toString('base64') }, ana.token);
  await f.api('/profile/link', 'POST', undefined, ana.token);
  const second = await f.api('/profile/login', 'POST', { email: 'borra@example.test', password: 'contraseña de prueba' });

  // Ana crea una sala, invita a Bruno y Bruno entra en otra sala con ella.
  const owner = await f.peer('organos', ana);
  const created = await action(owner, 'create', { name: 'Ana' });
  await action(owner, 'inviteFriend', { friend: bruno.id });
  const inbox = await f.api('/notifications', 'GET', undefined, bruno.token);
  assert.ok(inbox.some(notice => notice.type === 'invite'));
  const guest = await f.peer('organos', bruno);
  await action(guest, 'join', { code: created.code, name: 'Bruno' });
  await state(guest, s => s.players.length === 2);

  const db = database(f);
  t.after(() => db.close());
  await db.execute({ sql: 'INSERT INTO subscriptions VALUES (?, ?, ?, ?)', args: ['android', 'token-de-prueba-ana-000000', ana.id, '{}'] });
  await db.execute({ sql: 'INSERT INTO michi_scores VALUES (?, 1, ?, 2, 120, 1)', args: [ana.id, '2026-12-15'] });

  const wrong = await f.api('/profile', 'DELETE', { confirm: 'otra_persona' }, ana.token, 400);
  assert.match(wrong.error, /nombre de usuario/);
  await f.api('/profile', 'DELETE', { confirm: '@ANA_BORRA' }, ana.token, 204);

  // La sesión y el segundo dispositivo dejan de valer.
  await f.api('/profile', 'GET', undefined, ana.token, 401);
  await f.api('/profile', 'GET', undefined, second.token, 401);
  await f.api('/profile/login', 'POST', { email: 'borra@example.test', password: 'contraseña de prueba' }, undefined, 401);
  // Bruno ya no la tiene como amiga ni conserva su invitación, y la sala sigue sin ella.
  assert.deepEqual(await f.api('/friends', 'GET', undefined, bruno.token), []);
  assert.ok(!(await f.api('/notifications', 'GET', undefined, bruno.token)).some(notice => notice.type === 'invite'));
  assert.ok(!(await f.api('/notifications', 'GET', undefined, carla.token)).some(notice => notice.type === 'friend_request'));
  const after = await state(guest, s => s.players.length === 1);
  assert.equal(after.players[0].name, 'Bruno');
  await f.api('/friends/search?username=ana_borra', 'GET', undefined, bruno.token, 404);

  // Ninguna tabla conserva el identificador de la cuenta.
  const tables = (await db.execute("SELECT name FROM sqlite_master WHERE type = 'table'")).rows.map(row => row.name);
  for (const table of tables) {
    for (const row of (await db.execute('SELECT * FROM ' + table)).rows) {
      for (const value of Object.values(row)) {
        const text = value instanceof ArrayBuffer ? Buffer.from(value).toString('latin1') : String(value);
        assert.ok(!text.includes(ana.id), table + ' conserva datos de la cuenta borrada');
        assert.ok(!text.includes('borra@example.test'), table + ' conserva el correo de la cuenta borrada');
      }
    }
  }
});

test('cerrar sesión en todos los dispositivos invalida cada token', async t => {
  const f = await fixture(t);
  const ana = await f.api('/profile', 'POST', {
    name: 'Ana', email: 'todos@example.test', password: 'contraseña de prueba', ...legal
  });
  const phone = await f.api('/profile/login', 'POST', { email: 'todos@example.test', password: 'contraseña de prueba' });
  await f.api('/profile/logout-all', 'POST', undefined, phone.token, 204);
  await f.api('/profile', 'GET', undefined, phone.token, 401);
  await f.api('/profile', 'GET', undefined, ana.token, 401);
  const again = await f.api('/profile/login', 'POST', { email: 'todos@example.test', password: 'contraseña de prueba' });
  assert.equal(again.id, ana.id);
});

test('la purga opcional borra solo las cuentas inactivas durante el plazo configurado', { skip: !!remoteTestUrl }, async t => {
  const f = await fixture(t, { inactiveAfterDays: 30 });
  const old = await profile(f, 'Antigua');
  const recent = await profile(f, 'Reciente');
  const db = database(f);
  t.after(() => db.close());
  await db.execute({ sql: 'UPDATE profiles SET last_seen = ? WHERE id = ?', args: [Date.now() - 31 * 86_400_000, old.id] });
  await f.purgeInactive();
  await f.api('/profile', 'GET', undefined, old.token, 401);
  assert.equal((await f.api('/profile', 'GET', undefined, recent.token)).id, recent.id);
});
