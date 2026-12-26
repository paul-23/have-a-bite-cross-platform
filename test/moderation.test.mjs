import { test } from 'node:test';
import assert from 'node:assert/strict';
import { gameIconIds, gameIconSvg } from '../src/game-icons.js';
import { createGames, gameIds } from '../platform/games.js';
import { noticeIcon, noticeLink } from '../src/notice-icons.js';
import { once } from 'node:events';
import { randomUUID } from 'node:crypto';
import { createTrail } from '../platform/trail.js';
import sharp from 'sharp';
import { maskFields, maskText, offensive, offensiveCode, requireCleanName } from '../platform/moderation.js';
import { acceptFriend, action, fixture, profile, state } from './support/platform-fixture.mjs';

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
  await f.api('/profile', 'POST', { name: 'Gilipollas' }, undefined, 400);
  await f.api('/profile', 'POST', { name: 'Ana', username: 'puto_amo' }, undefined, 400);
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
    name: 'Molesto', email: 'molesto@example.test', password: 'contraseña de prueba'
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
  assert.match((await f.api('/admin/reports/' + fromRoom.id, 'GET', undefined, admin.token)).content, /Molesto/);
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

test('el panel de administración ordena y oculta juegos, publica avisos y gestiona perfiles', async t => {
  const f = await fixture(t, { adminProfiles: 'PENDIENTE' });
  const admin = await profile(f, 'Moderación');
  const player = await profile(f, 'Pepa Molona');
  await f.restartWith({ adminProfiles: admin.id });

  await f.api('/admin/overview', 'GET', undefined, player.token, 403);
  const overview = await f.api('/admin/overview', 'GET', undefined, admin.token);
  assert.equal(overview.counts.profiles, 2);
  assert.ok(overview.games.includes('ultima'));
  assert.deepEqual(overview.lobby, { order: [], hidden: [] });

  // Las apps nativas envían el PUT desde otro origen: la comprobación previa tiene que permitirlo.
  const preflight = await f.page('/api/admin/lobby', { method: 'OPTIONS', headers: { Origin: 'capacitor://localhost', 'Access-Control-Request-Method': 'PUT' } });
  assert.match(preflight.headers.get('access-control-allow-methods'), /\bPUT\b/);
  await f.api('/admin/lobby', 'PUT', { order: ['ultima', 'inventado'], hidden: [] }, admin.token, 400);
  // Cada lobby abierto recibe el cambio al momento.
  const lobby = await f.peer('lobby');
  const live = once(lobby, 'hab:config');
  await f.api('/admin/lobby', 'PUT', { order: ['ultima', 'frases'], hidden: ['organos'] }, admin.token);
  assert.deepEqual((await live)[0].lobby, { order: ['ultima', 'frases'], hidden: ['organos'] });
  const config = await f.api('/config');
  assert.deepEqual(config.lobby, { order: ['ultima', 'frases'], hidden: ['organos'] });
  const host = await f.peer('organos', player);
  const refused = await action(host, 'create', { name: 'Pepa' }, false);
  assert.match(refused.error, /desactivado/);

  await f.api('/admin/notice', 'PUT', { text: '  Mantenimiento   a las 22:00 ', tone: 'warning', icon: 'game:stop', link: 'bite-escape', hours: 2 }, admin.token);
  const { notice } = await f.api('/config');
  assert.equal(notice.text, 'Mantenimiento a las 22:00');
  assert.equal(notice.tone, 'warning');
  assert.equal(notice.icon, 'game:stop');
  assert.equal(notice.link, 'bite-escape');
  assert.ok(notice.until > Date.now());
  await f.restartWith({ adminProfiles: admin.id });
  assert.equal((await f.api('/config')).notice.text, 'Mantenimiento a las 22:00', 'se conserva al reiniciar');
  assert.deepEqual((await f.api('/config')).lobby.hidden, ['organos']);
  await f.api('/admin/notice', 'PUT', { text: '' }, admin.token);
  assert.equal((await f.api('/config')).notice, null);

  const [found] = await f.api('/admin/profiles?q=molona', 'GET', undefined, admin.token);
  assert.equal(found.id, player.id);
  assert.equal((await f.api('/admin/profiles?q=' + player.id, 'GET', undefined, admin.token))[0].id, player.id);
  assert.deepEqual(await f.api('/admin/profiles?q=%25', 'GET', undefined, admin.token), []);
  assert.deepEqual((await f.api('/admin/profiles', 'GET', undefined, admin.token)).map(item => item.id).sort(), [admin.id, player.id].sort());
  await f.api('/admin/profiles/' + admin.id, 'POST', { action: 'suspend' }, admin.token, 400);
  await f.api('/admin/profiles/' + player.id, 'POST', { action: 'suspend' }, admin.token, 204);
  await f.api('/profile', 'GET', undefined, player.token, 401);
  assert.equal((await f.api('/admin/overview', 'GET', undefined, admin.token)).counts.suspended, 1);
  assert.deepEqual((await f.api('/admin/profiles?view=suspended', 'GET', undefined, admin.token)).map(item => item.id), [player.id]);
  await f.api('/admin/profiles/' + player.id, 'POST', { action: 'unsuspend' }, admin.token, 204);
  await f.api('/admin/profiles/%25', 'POST', { action: 'suspend' }, admin.token, 404);

  // Las direcciones antiguas abren la sección correspondiente del panel en el lobby.
  for (const [path, section] of [['/admin/estadisticas', 'stats'], ['/admin/reportes', 'reports'], ['/admin', 'stats']]) {
    const response = await f.page(path, { redirect: 'manual' });
    assert.equal(response.status, 302);
    assert.equal(response.headers.get('location'), '/?admin=' + section);
  }

  // Estado del servidor y registro de lo que ha hecho la administración, del más reciente al más antiguo.
  await f.api('/admin/system', 'GET', undefined, (await profile(f, 'Curiosa')).token, 403);
  const system = await f.api('/admin/system', 'GET', undefined, admin.token);
  assert.equal(system.healthy, true);
  assert.equal(typeof system.push.web, 'boolean');
  assert.deepEqual(system.loaded, { rooms: 0, seats: 0 });
  assert.deepEqual(system.log.map(entry => entry.action),
    ['unsuspend', 'suspend', 'notice-removed', 'notice', 'lobby']);
  assert.equal(system.log[0].targetName, 'Pepa Molona');
  assert.equal(system.log[0].adminName, 'Moderación');
});

test('los avisos llevan un icono general o el de un juego; uno desconocido se queda con el de su tipo', () => {
  const games = ['stop', 'clue'];
  for (const [icon, tone, expected] of [['gift', 'info', 'gift'], ['game:stop', 'party', 'game:stop'], ['game:nada', 'warning', 'alert'],
    [undefined, 'party', 'sparkles'], ['constructor', 'info', 'info'], [7, 'otro', 'info']]) assert.equal(noticeIcon(icon, tone, games), expected);
});

test('un aviso solo enlaza con un juego que existe', () => {
  const games = ['stop', 'clue'];
  for (const [link, expected] of [['clue', 'clue'], ['nada', null], ['', null], [undefined, null], ['https://example.com', null]]) assert.equal(noticeLink(link, games), expected);
});

test('todos los juegos tienen su propio icono ilustrado', () => {
  assert.deepEqual([...gameIconIds].sort(), [...gameIds].sort());
  const drawings = gameIconIds.map(id => gameIconSvg(id));
  assert.equal(new Set(drawings.map(svg => svg.replace(/game-icon-\d+/g, ''))).size, gameIds.length);
  assert.ok(drawings.every(svg => svg.startsWith('<svg') && svg.endsWith('</svg>')));
});

const device = () => randomUUID();
test('quien juega sin cuenta se puede sacar, renombrar y bloquear por su dispositivo', async t => {
  const f = await fixture(t, { adminProfiles: 'PENDIENTE' });
  const admin = await profile(f, 'Moderación');
  await f.restartWith({ adminProfiles: admin.id });
  const phone = device(), host = await f.peer('ahorcado'), guest = await f.peer('ahorcado', undefined, undefined, 'es', { device: phone });
  const { code } = await action(host, 'create', { name: 'Ana' });
  await action(guest, 'join', { code, name: 'Molesto' });
  const lobby = await state(host, s => s.players.length === 2);
  const target = lobby.players.find(player => player.name === 'Molesto');
  await action(host, 'start', { rev: lobby.rev });
  const choosing = await state(host, s => s.phase === 'choose');
  await action(host, 'choose', { rev: choosing.rev, text: 'cascada' });
  await state(host, s => s.phase === 'play');
  await action(guest, 'guess', { match: guest.state.match, round: 1, letter: 'C' });
  await state(host, s => s.used === 'C');
  await action(host, 'reportPlayer', { player: target.id, reason: 'harassment' });

  const [report] = await f.api('/admin/reports', 'GET', undefined, admin.token);
  assert.equal(report.target, null);
  assert.equal(report.targetName, 'Molesto');
  assert.equal(report.reporterName, 'Ana');
  assert.match(report.device, /^[0-9A-F]{16}$/);
  assert.deepEqual(report.doing.map(({ event, data }) => [event, data]), [['join', {}], ['guess', { letter: 'C' }]]);
  assert.ok(!('content' in report) && !('head' in report));
  // El detalle trae las dos pantallas completas y todo lo que pasó en la mesa.
  const detail = await f.api('/admin/reports/' + report.id, 'GET', undefined, admin.token);
  const { view, targetView } = JSON.parse(detail.content);
  assert.equal(view.answer, 'CASCADA');
  assert.equal(targetView.answer, undefined);
  assert.equal(targetView.me, target.id);
  assert.deepEqual(detail.trail.map(item => item.who + ':' + item.event), ['Ana:create', 'Molesto:join', 'Ana:start', 'Ana:choose', 'Molesto:guess']);
  assert.equal(detail.trail[3].data.text, 'cascada');
  // Ni el identificador ni su resumen llegan a nadie de la sala.
  for (const secret of [phone, report.device]) assert.ok(!JSON.stringify([host.state, guest.state, detail.content]).includes(secret));

  const decide = (body, status = 204) => f.api('/admin/reports/' + report.id, 'POST', body, admin.token, status);
  await decide({ action: 'suspend' }, 400);
  await decide({ action: 'rename' });
  await state(host, s => s.players.some(player => player.name === 'Jugador 1'));
  const out = once(guest, 'closed');
  await decide({ action: 'kick' });
  assert.match(String((await out)[0]), /moderación/);
  await decide({ action: 'kick' }, 409);
  assert.match((await action(guest, 'join', { code, name: 'Molesto' }, false)).error, /expulsado/);
  assert.equal((await f.api('/admin/reports', 'GET', undefined, admin.token)).length, 1);

  // El bloqueo lo saca de cualquier juego, sobrevive a un reinicio y también vale si vuelve con una cuenta.
  const elsewhere = await f.peer('orbit', undefined, undefined, 'es', { device: phone });
  await action(elsewhere, 'create', { name: 'Molesto' });
  const closed = once(elsewhere, 'closed');
  await decide({ action: 'block-device', hours: 5 }, 400);
  await decide({ action: 'block-device', hours: 24 });
  assert.match(String((await closed)[0]), /dispositivo/);
  await f.restartWith({ adminProfiles: admin.id });
  const account = await profile(f, 'Otra Vez');
  const again = await f.peer('stop', account, undefined, 'es', { device: phone });
  assert.match((await action(again, 'create', { name: 'Otra' }, false)).error, /dispositivo/);
  await action(await f.peer('stop', undefined, undefined, 'es', { device: device() }), 'create', { name: 'Libre' });
  const [bar] = await f.api('/admin/devices', 'GET', undefined, admin.token);
  assert.deepEqual([bar.device, bar.name, bar.reason], [report.device, 'Molesto', 'harassment']);
  assert.ok(bar.until > Date.now() + 23 * 3_600_000);
  await f.api('/admin/devices/' + bar.device, 'DELETE', undefined, account.token, 403);
  await f.api('/admin/devices/' + bar.device, 'DELETE', undefined, admin.token, 204);
  await action(again, 'create', { name: 'Otra' });
});

test('el rastro de una sala agrupa lo que se teclea, traduce identificadores y no crece sin límite', () => {
  const trail = createTrail(), ana = { id: 'a', name: 'Ana', hand: [{ id: 'c1', text: 'Un unicornio' }] }, leo = { id: 'b', name: 'Leo' };
  const room = { players: [ana, leo] };
  assert.deepEqual(trail.read(room, ana, { card: 'c1', player: 'b', token: 'secreto', rev: 4, deep: { ids: ['c1', 3] } }), { card: 'Un unicornio', player: 'Leo', deep: { ids: ['Un unicornio', 3] } });
  for (const value of ['P', 'Pe', 'Pera']) trail.add(room, leo, 'answer', { index: 0, value }, 1);
  trail.add(room, leo, 'answer', { index: 1, value: 'Perro' }, 2);
  assert.deepEqual(trail.of(room), [
    { at: 1, id: 'b', who: 'Leo', event: 'answer', data: { index: 0, value: 'Pera' }, times: 3 },
    { at: 2, id: 'b', who: 'Leo', event: 'answer', data: { index: 1, value: 'Perro' } }]);
  for (let i = 0; i < 200; i++) trail.add(room, i % 2 ? ana : leo, 'play', {});
  assert.equal(trail.of(room).length, 80);
});

test('ningún juego enseña a la sala los datos con los que se modera', () => {
  for (const [id, game] of Object.entries(createGames())) {
    const { r: room, p: host } = game.newRoom({ name: 'Ana' });
    const { p: guest } = game.joinRoom(room, { name: 'Leo' });
    host.device = guest.device = 'DISPOSITIVO';
    assert.ok(!JSON.stringify(game.state(room, host)).includes('DISPOSITIVO'), id);
  }
});
