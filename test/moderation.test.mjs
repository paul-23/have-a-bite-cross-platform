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
  assert.deepEqual(overview.lobby, { order: [], hidden: [], today: null });

  // Las apps nativas envían el PUT desde otro origen: la comprobación previa tiene que permitirlo.
  const preflight = await f.page('/api/admin/lobby', { method: 'OPTIONS', headers: { Origin: 'capacitor://localhost', 'Access-Control-Request-Method': 'PUT' } });
  assert.match(preflight.headers.get('access-control-allow-methods'), /\bPUT\b/);
  await f.api('/admin/lobby', 'PUT', { order: ['ultima', 'inventado'], hidden: [] }, admin.token, 400);
  // Cada lobby abierto recibe el cambio al momento.
  const lobby = await f.peer('lobby');
  const live = once(lobby, 'hab:config');
  await f.api('/admin/lobby', 'PUT', { order: ['ultima', 'frases'], hidden: ['organos'] }, admin.token);
  assert.deepEqual((await live)[0].lobby, { order: ['ultima', 'frases'], hidden: ['organos'], today: null });
  const config = await f.api('/config');
  assert.deepEqual(config.lobby, { order: ['ultima', 'frases'], hidden: ['organos'], today: null });
  // «El de hoy»: se valida, llega a todos y un cambio de orden de una versión anterior del panel no lo borra.
  const until = Date.now() + 3_600_000;
  for (const today of [{ game: 'inventado', until: null }, { game: 'stop' }, { game: 'stop', until: 'siempre' }, 'stop']) await f.api('/admin/lobby', 'PUT', { ...config.lobby, today }, admin.token, 400);
  await f.api('/admin/lobby', 'PUT', { ...config.lobby, today: { game: 'stop', until } }, admin.token);
  await f.api('/admin/lobby', 'PUT', { order: ['ultima', 'frases'], hidden: ['organos'] }, admin.token);
  assert.deepEqual((await f.api('/config')).lobby.today, { game: 'stop', until });
  await f.api('/admin/lobby', 'PUT', { ...config.lobby, today: false }, admin.token);
  assert.equal((await f.api('/config')).lobby.today, false);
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
  assert.equal((await f.api('/config')).lobby.today, false, 'sigue apagado al reiniciar');
  await f.api('/admin/notice', 'PUT', { text: 'Hola', texts: { ca: ' Bon   dia ', en: '', fr: 'Bonjour' } }, admin.token);
  const translated = (await f.api('/config')).notice;
  assert.deepEqual([translated.text, translated.texts], ['Hola', { ca: 'Bon dia' }]);
  await f.api('/admin/notice', 'PUT', { text: 'Hola', texts: 'no' }, admin.token);
  assert.equal((await f.api('/config')).notice.texts, undefined);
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
    ['unsuspend', 'suspend', 'notice-removed', 'notice', 'notice', 'notice', 'lobby', 'lobby', 'lobby', 'lobby']);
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

test('el panel cambia temporadas y logotipo y lo reparte a todos los lobbies', async t => {
  const f = await fixture(t, { adminProfiles: 'PENDIENTE' });
  const admin = await profile(f, 'Moderación'), player = await profile(f, 'Pepa');
  await f.restartWith({ adminProfiles: admin.id });
  const call = (route, method, body, status) => f.api('/admin' + route, method, body, admin.token, status);

  await f.api('/admin/seasons', 'GET', undefined, player.token, 403);
  await f.api('/admin/brand', 'GET', undefined, player.token, 403);
  const { seasons } = await call('/seasons');
  assert.deepEqual(seasons.map(season => season.id), ['snow', 'spooky', 'sun']);
  const extra = { id: 's-1', name: 'Semana del pique', gift: 'party', from: '2030-03-01', to: '2030-03-08', yearly: false, active: true, challenges: [{ type: 'win', target: 4, game: 'orbit' }] };
  const lobby = await f.peer('lobby'), live = once(lobby, 'hab:config');
  await call('/seasons', 'PUT', { seasons: [...seasons.map(season => ({ ...season, active: season.id !== 'sun' })), extra] });
  assert.deepEqual((await live)[0].seasons.map(season => season.id), ['snow', 'spooky', 's-1'], 'solo se reparten las activas');
  assert.match((await call('/seasons', 'PUT', { seasons: [extra, { ...extra, id: 's-2' }] }, 400)).error, /mismas fechas/);

  await call('/brand', 'PUT', { web: 'custom', mobile: 'auto' }, 400);
  assert.match((await call('/brand/image', 'POST', { image: 'bm8=' }, 400)).error, /imagen/);
  const logo = await sharp({ create: { width: 300, height: 200, channels: 4, background: '#33aa77' } }).png().toBuffer();
  const { image } = await call('/brand/image', 'POST', { image: logo.toString('base64') });
  assert.deepEqual(await call('/brand', 'PUT', { web: 'custom', mobile: 'bite' }), { web: 'custom', mobile: 'bite', image });
  await f.restart();
  const config = await f.api('/config');
  assert.deepEqual(config.brand, { web: 'custom', mobile: 'bite', image }, 'se conserva al reiniciar');
  assert.equal(config.seasons.length, 3);
  for (const [name, size] of [['mark.png', 256], ['icon-192.png', 192], ['maskable.png', 512]]) {
    const file = await f.page(`/api/brand/${image}/${name}`);
    assert.equal(file.headers.get('content-type'), 'image/png');
    const { width, height } = await sharp(Buffer.from(await file.arrayBuffer())).metadata();
    assert.deepEqual([width, height], [size, size], name);
  }
  assert.equal((await f.page(`/api/brand/${image}/otro.png`)).status, 404);
  assert.deepEqual(await call('/brand/image', 'DELETE'), { web: 'auto', mobile: 'bite', image: null });
  const actions = (await call('/system')).log.map(entry => entry.action);
  assert.ok(actions.includes('seasons') && actions.includes('brand'));
});

test('la ficha de una cuenta enseña sus datos y permite actuar sobre ella', async t => {
  const f = await fixture(t, { adminProfiles: 'PENDIENTE' });
  const admin = await profile(f, 'Moderación');
  const pepa = await f.api('/profile', 'POST', { name: 'Pepa', email: 'pepa.lista@example.test', password: 'contraseña de prueba' });
  await f.restartWith({ adminProfiles: admin.id });
  const card = () => f.api('/admin/profiles/' + pepa.id, 'GET', undefined, admin.token);
  const act = (data, status = 204) => f.api('/admin/profiles/' + pepa.id, 'POST', data, admin.token, status);

  const inbox = await f.peer('platform', pepa);
  const host = await f.peer('organos', pepa), room = await action(host, 'create', { name: 'Pepa' });
  const guest = await f.peer('organos');
  await action(guest, 'join', { code: room.code, name: 'Sin cuenta' });
  for (const socket of [host, guest]) socket.emit('page:visible', true);
  await f.api('/admin/online', 'GET', undefined, pepa.token, 403);
  let online;
  for (let i = 0; i < 40 && !(online?.accounts.length && online.guests.length); i++) {
    await new Promise(resolve => setTimeout(resolve, 25));
    online = await f.api('/admin/online', 'GET', undefined, admin.token);
  }
  assert.deepEqual(online.accounts.map(item => [item.id, item.online.game, item.online.doing, item.online.room]), [[pepa.id, 'organos', 'wait', room.code]]);
  const [seat] = online.guests;
  assert.deepEqual([seat.name, seat.room], ['Sin cuenta', room.code]);

  const full = await card();
  assert.equal(full.access.email, 'p••••••a@example.test');
  assert.ok(!JSON.stringify(full).includes('pepa.lista'), 'el correo no se enseña entero');
  assert.deepEqual([full.rooms.length, full.online.room, full.friends, full.adult === null], [1, room.code, 0, true]);
  assert.ok(!('secret' in full) && !('password' in full));

  // Quien juega sin cuenta también se puede sacar o renombrar desde la lista.
  await f.api('/admin/online', 'POST', { ...seat, action: 'rename' }, admin.token, 204);
  assert.match((await state(host, s => s.players.some(player => /^Jugador \d/.test(player.name)))).players[1].name, /^Jugador/);
  const out = once(guest, 'closed');
  await f.api('/admin/online', 'POST', { ...seat, action: 'kick' }, admin.token, 204);
  await out;
  await f.api('/admin/online', 'POST', { ...seat, action: 'kick' }, admin.token, 409);

  const notice = once(inbox, 'notification');
  await act({ action: 'message', text: '  Hola,   Pepa ' });
  const [message] = await notice;
  assert.deepEqual([message.type, message.text], ['admin', 'Hola, Pepa']);
  await act({ action: 'message', text: ' ' }, 400);
  await act({ action: 'rename', name: 'Pepa Nueva' });
  await act({ action: 'rename', name: '' }, 400);
  await act({ action: 'gift', gift: 'party' });
  assert.deepEqual((await f.api('/profile', 'GET', undefined, pepa.token)).festival.unlocked, ['party']);
  assert.deepEqual([(await card()).name, (await card()).festival.unlocked], ['Pepa Nueva', ['party']]);
  const closed = once(host, 'closed');
  await act({ action: 'kick' });
  await closed;
  await act({ action: 'logout' });
  await f.api('/profile', 'GET', undefined, pepa.token, 401);

  await act({ action: 'suspend', hours: 5 }, 400);
  await act({ action: 'suspend', hours: 24, reason: 'spam' });
  const banned = await card();
  assert.ok(banned.suspended && banned.suspendedUntil > Date.now() + 23 * 3_600_000 && banned.suspendedReason === 'spam');
  const login = status => f.api('/profile/login', 'POST', { email: 'pepa.lista@example.test', password: 'contraseña de prueba' }, undefined, status);
  assert.match((await login(403)).error, /unos días/);
  // La suspensión con fecha se levanta sola.
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 25 * 3_600_000 });
  assert.equal((await login(200)).id, pepa.id);
  t.mock.timers.reset();

  await act({ action: 'delete', confirm: 'otra' }, 400);
  await act({ action: 'inventada' }, 400);
  await act({ action: 'delete', confirm: 'pepa nueva' });
  await f.api('/admin/profiles/' + pepa.id, 'GET', undefined, admin.token, 404);
  await f.api('/admin/profiles/' + admin.id, 'POST', { action: 'delete', confirm: 'Moderación' }, admin.token, 400);
});
