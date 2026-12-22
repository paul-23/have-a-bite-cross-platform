import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { legacyGameIds, titles } from '../platform/games.js';
import { classicTitles } from '../src/game-titles.js';
import { action, fixture, profile, remoteTestUrl, state } from './support/platform-fixture.mjs';

test('los juegos clásicos ya no usan nombres de juegos comerciales', () => {
  for (const id of ['frases', 'organos', 'simbolos', 'secuencia']) assert.equal(titles[id], classicTitles[id]);
  for (const brand of ['HDP', 'Virus!', 'Dobble', 'The Mind', 'Doble Pulso', 'Frentazo']) assert.ok(!Object.values(titles).includes(brand), brand);
  assert.deepEqual(legacyGameIds, { hdp: 'frases', virus: 'organos', dobble: 'simbolos', mind: 'secuencia', pulso: 'ultima', frentazo: 'alter-ego' });
});

test('las rutas antiguas redirigen de forma permanente conservando la sala', async t => {
  const f = await fixture(t);
  const cases = {
    '/hdp/index.html?room=ABC234': '/frases/index.html?room=ABC234',
    '/virus/': '/organos/',
    '/mind': '/secuencia/',
    '/pulso/?room=ABC234': '/ultima/?room=ABC234',
    '/frentazo/?room=ABC234': '/alter-ego/?room=ABC234',
    '/invite-dobble.html?room=ABC234': '/invite-simbolos.html?room=ABC234',
    '/previews/virus.png?v=1': '/previews/organos.png?v=1',
    '/hdp/categories': '/frases/categories'
  };
  for (const [from, to] of Object.entries(cases)) {
    const response = await f.page(from, { redirect: 'manual' });
    assert.equal(response.status, 301, from);
    assert.equal(response.headers.get('location'), to, from);
  }
  assert.equal((await f.page('/frases/categories')).status, 200);
});

test('las apps antiguas siguen jugando a través del namespace anterior', async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  const legacy = await f.peer('virus', ana);
  const room = await action(legacy, 'create', { name: 'Ana' });
  const current = await f.peer('organos');
  await action(current, 'join', { code: room.code, name: 'Bruno' });
  await state(legacy, s => s.players.length === 2);
  const rooms = (await f.api('/profile', 'GET', undefined, ana.token)).rooms;
  assert.deepEqual(rooms.map(item => item.game), ['organos']);
  const oldClient = await f.page('/api/profile', { headers: { Authorization: 'Bearer ' + ana.token } });
  assert.deepEqual((await oldClient.json()).rooms.map(item => item.game), ['virus']);
});

test('las salas, partidas y avisos guardados con ids antiguos se migran al arrancar', { skip: !!remoteTestUrl }, async t => {
  const f = await fixture(t);
  const ana = await profile(f, 'Ana');
  const owner = await f.peer('organos', ana);
  const room = await action(owner, 'create', { name: 'Ana' });
  await f.restart(async () => {
    const db = createClient({ url: pathToFileURL(f.filename).href });
    await db.batch([
      { sql: "UPDATE rooms SET game = 'virus' WHERE game = 'organos'", args: [] },
      { sql: "INSERT INTO matches (id, game) VALUES ('partida-antigua', 'dobble')", args: [] },
      { sql: `INSERT INTO notifications (id, profile, key, type, text, game, room, created, read)
        VALUES ('aviso-antiguo', ?, 'invite:virus:' || ? || ':OTRO', 'invite', 'Bruno te invita a Virus!.', 'virus', ?, ?, 0)`,
        args: [ana.id, room.code, room.code, Date.now()] }
    ], 'write');
    db.close();
  });
  const resumed = await f.peer('organos', ana);
  const result = await action(resumed, 'resume', { code: room.code, byProfile: true });
  assert.equal(result.code, room.code);
  const db = createClient({ url: pathToFileURL(f.filename).href });
  t.after(() => db.close());
  assert.equal((await db.execute("SELECT count(*) AS n FROM rooms WHERE game IN ('hdp', 'virus', 'dobble', 'mind')")).rows[0].n, 0);
  assert.equal((await db.execute("SELECT game FROM matches WHERE id = 'partida-antigua'")).rows[0].game, 'simbolos');
  const notice = (await db.execute("SELECT game, key, text FROM notifications WHERE id = 'aviso-antiguo'")).rows[0];
  assert.equal(notice.game, 'organos');
  assert.equal(notice.key, 'invite:organos:' + room.code + ':OTRO');
  assert.equal(notice.text, 'Bruno te invita a Anticuerpos.');
});

test('Las invitaciones genéricas eligen la portada adecuada y rechazan parámetros ambiguos', async t => {
  const f = await fixture(t);
  for (const [old, id] of Object.entries(legacyGameIds)) {
    const res = await f.page('/invite.html?game=' + old + '&room=abc234&lang=ca', { redirect: 'manual' });
    assert.equal(res.headers.get('location'), '/invite-' + id + '.html?room=ABC234&lang=ca');
  }
  for (const params of ['game=virus&game=mind', 'game=constructor', 'game=mind&room=AAAAAA']) {
    const res = await f.page('/invite.html?room=ABC234&' + params, { redirect: 'manual' });
    assert.equal(res.headers.get('location'), null);
  }
});

test('Si dos salas tienen el mismo código al migrar, no se sobrescribe ninguna ni se desactiva el servidor anterior', async t => {
  const { openStore } = await import('../platform/store.js');
  const { legacyTitles } = await import('../platform/games.js');
  const store = await openStore(':memory:');
  t.after(() => store.close());
  await store.claimRoomWriter();
  const code = 'ABC234';
  await store.commitRoom('virus', { code, seq: 1 });
  await store.commitRoom('organos', { code, seq: 2 });
  await assert.rejects(store.claimRoomWriter(legacyGameIds, legacyTitles, titles));
  const rooms = await store.loadRooms();
  assert.deepEqual(rooms.map(([id, room]) => [id, room.seq]), [['virus', 1], ['organos', 2]]);
  await store.commitRoom('virus', { code, seq: 3 });
});
