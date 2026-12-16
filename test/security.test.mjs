import { test } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { existsSync } from 'node:fs';
import { commonPassword, createLoginGuard } from '../platform/limits.js';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';

test('las páginas y la API envían cabeceras de seguridad', async t => {
  const f = await fixture(t);
  const paths = ['/health', '/api/config', '/frases/categories'];
  if (existsSync(new URL('../www/index.html', import.meta.url))) paths.push('/', '/michi-club/');
  for (const path of paths) {
    const response = await f.page(path);
    assert.equal(response.status, 200, path);
    const csp = response.headers.get('content-security-policy');
    assert.match(csp, /default-src 'self'/, path);
    assert.match(csp, /script-src 'self'(;|$)/, path);
    assert.match(csp, /frame-ancestors 'self'/, path);
    assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
    assert.equal(response.headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
    assert.match(response.headers.get('permissions-policy'), /camera=\(\)/);
  }
});

test('los inicios de sesión fallidos con un mismo correo esperan cada vez más', async t => {
  const guard = createLoginGuard();
  t.after(() => guard.stop());
  for (let i = 0; i < 4; i++) guard.fail('a@example.test');
  assert.equal(guard.lockedFor('a@example.test'), 0);
  guard.fail('a@example.test');
  assert.ok(guard.lockedFor('a@example.test') > 50_000);
  guard.succeed('a@example.test');
  assert.equal(guard.lockedFor('a@example.test'), 0);

  const f = await fixture(t);
  await f.api('/profile', 'POST', { name: 'Ana', email: 'bloqueo@example.test', password: 'contraseña de prueba' });
  for (let i = 0; i < 5; i++) {
    await f.api('/profile/login', 'POST', { email: 'bloqueo@example.test', password: 'incorrecta-' + i }, undefined, 401);
  }
  const locked = await f.api('/profile/login', 'POST', { email: 'bloqueo@example.test', password: 'contraseña de prueba' }, undefined, 429);
  assert.match(locked.error, /Demasiados intentos con este correo/);
});

test('se rechazan contraseñas demasiado comunes', async t => {
  assert.equal(commonPassword('1234567890'), true);
  assert.equal(commonPassword('aaaaaaaaaaaa'), true);
  assert.equal(commonPassword('martagarcia2024', 'martagarcia@example.test'), true);
  assert.equal(commonPassword('una frase larga de verdad'), false);
  const f = await fixture(t);
  const weak = await f.api('/profile', 'POST', { name: 'Ana', email: 'debil@example.test', password: 'qwertyuiop' }, undefined, 400);
  assert.match(weak.error, /demasiado fácil/);
});

test('las subidas de foto tienen un límite por hora', async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  const image = (await sharp({ create: { width: 64, height: 64, channels: 3, background: '#335577' } }).png().toBuffer()).toString('base64');
  for (let i = 0; i < 10; i++) await f.api('/profile/photo', 'POST', { image }, ana.token);
  await f.api('/profile/photo', 'POST', { image }, ana.token, 429);
});

test('una misma persona no puede llenar un juego de salas', async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  for (let i = 0; i < 10; i++) {
    const socket = await f.peer('motitas', ana);
    await action(socket, 'create', { name: 'Ana' });
    socket.disconnect();
  }
  const socket = await f.peer('motitas', ana);
  const refused = await action(socket, 'create', { name: 'Ana' }, false);
  assert.match(refused.error, /muchas salas seguidas/);
});

test('Anticuerpos no empieza con jugadores desconectados', async t => {
  const f = await fixture(t);
  const host = await f.peer('organos');
  const room = await action(host, 'create', { name: 'Ana' });
  const guest = await f.peer('organos');
  await action(guest, 'join', { code: room.code, name: 'Bruno' });
  guest.disconnect();
  await state(host, s => s.players.some(player => !player.online));
  const refused = await action(host, 'start', {}, false);
  assert.match(refused.error, /conectados/);
});
