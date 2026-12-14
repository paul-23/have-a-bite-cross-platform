import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import sharp from 'sharp';
import { maskFields, maskText, offensive, offensiveCode, requireCleanName } from '../platform/moderation.js';
import { acceptFriend, action, fixture, legal, profile, state } from './support/platform-fixture.mjs';

test('el filtro detecta insultos y odio sin bloquear palabras inocentes', () => {
  for (const clean of ['Ana', 'Computadora', 'Pollastre de pagès', 'Disputa final', 'Marta_23', 'Escúter']) {
    assert.equal(offensive(clean, { strict: true }), false, clean);
  }
  for (const bad of ['puta', 'PÚÚÚTA', 'g1lip0llas', 'xx_nigger_xx', 'putoamo', 'hijo de puta', 'Sieg Heil']) {
    assert.equal(offensive(bad, { strict: true }), true, bad);
  }
  assert.throws(() => requireCleanName('El gilipollas'), /no está permitido/);
  assert.equal(requireCleanName('Laura'), 'Laura');
  assert.equal(maskText('Eres un gilipollas, tío'), 'Eres un g*********, tío');
  assert.equal(maskText('hijo de puta'), 'h*** ** ****');
  // En los juegos +18 se permiten las palabrotas, pero no el discurso de odio.
  assert.equal(maskText('qué mierda de carta', { adult: true }), 'qué mierda de carta');
  assert.equal(maskText('vaya sudaca', { adult: true }), 'vaya s*****');
  const payload = { code: 'PUTA23', id: 'mierda', text: 'una mierda', categories: ['Nombre', 'Mierda'], rev: 3 };
  assert.deepEqual(maskFields(payload), { code: 'PUTA23', id: 'mierda', text: 'una m*****', categories: ['Nombre', 'M*****'], rev: 3 });
  assert.equal(offensiveCode('PU7A42'), true);
  assert.equal(offensiveCode('K7M2QX'), false);
});

test('los nombres ofensivos se rechazan en perfiles, @usuarios y apodos de sala', async t => {
  const f = await fixture(t);
  await f.api('/profile', 'POST', { name: 'Gilipollas', ...legal }, undefined, 400);
  await f.api('/profile', 'POST', { name: 'Ana', username: 'puto_amo', ...legal }, undefined, 400);
  const ana = await profile(f, 'Ana');
  await f.api('/profile', 'POST', { name: 'Ana la zorra' }, ana.token, 400);
  const socket = await f.peer('organos', ana);
  const rejected = await action(socket, 'create', { name: 'MierdaSeca' }, false);
  assert.match(rejected.error, /apodo no está permitido/);
  await action(socket, 'create', { name: 'Ana' });
});

test('los textos de partida pasan por el filtro', async t => {
  const f = await fixture(t);
  const host = await f.peer('stop');
  const created = await action(host, 'create', { name: 'Ana' });
  await action(host, 'configure', { categories: ['Nombre', 'Animal', 'Mierda pura'] });
  const snapshot = await state(host, s => s.code === created.code && s.settings.categories.length === 3);
  assert.deepEqual(snapshot.settings.categories, ['Nombre', 'Animal', 'M***** pura']);
});

test('bloquear corta la amistad, las solicitudes, la búsqueda y la entrada en salas', async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  const bruno = await profile(f, 'Bruno');
  await acceptFriend(f, ana, bruno);
  await f.api('/blocks', 'POST', { profile: bruno.id }, ana.token, 204);
  assert.deepEqual(await f.api('/friends', 'GET', undefined, ana.token), []);
  assert.deepEqual((await f.api('/blocks', 'GET', undefined, ana.token)).map(item => item.id), [bruno.id]);

  // Bruno no recibe ningún aviso de que lo han bloqueado, pero su solicitud no llega.
  await f.api('/friends', 'POST', { code: ana.id }, bruno.token, 204);
  assert.ok(!(await f.api('/notifications', 'GET', undefined, ana.token)).some(notice => notice.type === 'friend_request'));
  await f.api('/friends/search?username=' + ana.id, 'GET', undefined, bruno.token, 404);
  assert.equal((await f.api('/friends/search?username=' + bruno.id, 'GET', undefined, ana.token)).friendship, 'blocked');
  const blocked = await f.api('/friends', 'POST', { code: bruno.id }, ana.token, 400);
  assert.match(blocked.error, /bloqueado/);

  const owner = await f.peer('organos', ana);
  const room = await action(owner, 'create', { name: 'Ana' });
  const guest = await f.peer('organos', bruno);
  const denied = await action(guest, 'join', { code: room.code, name: 'Bruno' }, false);
  assert.match(denied.error, /No puedes unirte/);

  await f.api('/blocks/' + bruno.id, 'DELETE', undefined, ana.token, 204);
  await action(guest, 'join', { code: room.code, name: 'Bruno' });
});

test('el anfitrión puede expulsar y el perfil expulsado no puede volver', async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  const bruno = await profile(f, 'Bruno');
  const owner = await f.peer('organos', ana);
  const room = await action(owner, 'create', { name: 'Ana' });
  const guest = await f.peer('organos', bruno);
  await action(guest, 'join', { code: room.code, name: 'Bruno' });
  const full = await state(owner, s => s.players.length === 2);
  const brunoPlayer = full.players.find(player => player.name === 'Bruno').id;
  const anaPlayer = full.players.find(player => player.name === 'Ana').id;

  const notHost = await action(guest, 'kickPlayer', { player: anaPlayer }, false);
  assert.match(notHost.error, /Solo el anfitrión/);
  const closed = once(guest, 'closed');
  await action(owner, 'kickPlayer', { player: brunoPlayer });
  assert.match(String((await closed)[0]), /expulsado/);
  await state(owner, s => s.players.length === 1);
  const again = await f.peer('organos', bruno);
  const denied = await action(again, 'join', { code: room.code, name: 'Bruno' }, false);
  assert.match(denied.error, /expulsado/);
});

test('los reportes llegan a moderación y permiten actuar sobre la cuenta', async t => {
  const f = await fixture(t, { adminProfiles: 'PENDIENTE' });
  const admin = await profile(f, 'Moderación');
  // El primer perfil se crea antes de conocer su id; se reinicia el servidor con él como administrador.
  const offender = await f.api('/profile', 'POST', {
    name: 'Molesto', email: 'molesto@example.test', password: 'contraseña de prueba', ...legal
  });
  const victim = await profile(f, 'Víctima');
  const image = await sharp({ create: { width: 80, height: 80, channels: 3, background: '#aa4444' } }).png().toBuffer();
  await f.api('/profile/photo', 'POST', { image: image.toString('base64') }, offender.token);

  await f.restartWith({ adminProfiles: admin.id });
  const adminInbox = await f.peer('platform', admin);
  const host = await f.peer('organos', victim);
  const room = await action(host, 'create', { name: 'Víctima' });
  const other = await f.peer('organos', offender);
  await action(other, 'join', { code: room.code, name: 'Molesto' });
  const players = (await state(host, s => s.players.length === 2)).players;
  const target = players.find(player => player.name === 'Molesto');

  const incoming = once(adminInbox, 'notification');
  await action(host, 'reportPlayer', { player: target.id, reason: 'harassment', details: 'Insulta en cada ronda' });
  assert.equal((await incoming)[0].type, 'report');
  await f.api('/reports', 'POST', { profile: offender.id, reason: 'photo' }, victim.token, 204);
  await f.api('/reports', 'POST', { profile: offender.id, reason: 'inventado' }, victim.token, 400);

  await f.api('/admin/reports', 'GET', undefined, victim.token, 403);
  const open = await f.api('/admin/reports', 'GET', undefined, admin.token);
  assert.equal(open.length, 2);
  const fromRoom = open.find(report => report.kind === 'player');
  assert.equal(fromRoom.target, offender.id);
  assert.equal(fromRoom.details, 'Insulta en cada ronda');
  assert.match(fromRoom.content, /Molesto/);
  const photoReport = open.find(report => report.kind === 'photo');
  assert.ok(photoReport.targetPhoto);

  await f.api('/admin/reports/' + photoReport.id, 'POST', { action: 'remove-photo' }, admin.token, 204);
  assert.equal((await f.api('/profile', 'GET', undefined, offender.token)).photo, null);
  const kicked = once(other, 'closed');
  await f.api('/admin/reports/' + fromRoom.id, 'POST', { action: 'suspend', note: 'Acoso reiterado' }, admin.token, 204);
  await kicked;
  await f.api('/profile', 'GET', undefined, offender.token, 401);
  const login = await f.api('/profile/login', 'POST', { email: 'molesto@example.test', password: 'contraseña de prueba' }, undefined, 403);
  assert.match(login.error, /suspendida/);
  assert.equal((await f.api('/admin/reports', 'GET', undefined, admin.token)).length, 0);
  const resolved = await f.api('/admin/reports?status=resolved', 'GET', undefined, admin.token);
  assert.equal(resolved.length, 2);
  assert.ok(resolved.some(report => report.note === 'suspend: Acoso reiterado'));

  await f.api('/admin/reports/' + fromRoom.id, 'POST', { action: 'unsuspend' }, admin.token, 204);
  await f.api('/profile/login', 'POST', { email: 'molesto@example.test', password: 'contraseña de prueba' });
});
