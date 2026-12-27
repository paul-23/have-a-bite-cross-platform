import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../platform/store.js';
import { readSeasons } from '../platform/season-settings.js';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';

test('Los conjuntos se ganan por edición y juego, se verifican en el servidor y sobreviven al cambio de dispositivo', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 11, 24) });
  const dir = await mkdtemp(join(tmpdir(), 'hab-season-'));
  const file = join(dir, 'accounts.sqlite');
  let store = await openStore(file);
  t.after(async () => { store.close(); await rm(dir, { recursive:true, force:true }); });
  await store.claimRoomWriter();
  const a = await store.saveProfile(null, {name:'Ana'});
  const b = await store.claimProfileLink((await store.makeProfileLink(a.id)).code);
  const c = await store.saveProfile(null, {name:'Noa'});
  const reward = {name:'Ana', avatar:'⛄', frame:'winter', backdrop:'winter'};
  const record = (id, game, result) => store.commitRoom(game, {code:'ABCDEF'}, {
    deleted:true, finish:{id, results:new Map([[a.id,result],[c.id,null]])}
  });
  await assert.rejects(store.saveProfile(null, reward));
  await record('1','orbit',true);
  await record('2','orbit',false);
  await record('3','clue',null);
  await record('3','clue',true);
  await record('4','codicia',false);
  const linked = await store.authenticate(b.token);
  assert.equal((await store.accountOverview(linked.id)).festival.total,2);
  for (const [key,value] of Object.entries(reward).slice(1)) {
    await assert.rejects(store.saveProfile(linked.id, {name:'Ana',[key]:value}), /temporada/);
  }
  store.close();
  store = await openStore(file);
  await store.claimRoomWriter();
  t.mock.timers.setTime(Date.UTC(2027, 0, 6, 23, 59));
  await record('5','bite-party','played');
  assert.deepEqual((await store.accountOverview(a.id)).festival, {
    current:{id:'snow',season:'snow',name:'Noche de regalos',year:2026,to:'2027-01-06',challenges:[{type:'variety',target:3,value:3}]}, total:3, unlocked:['snow']
  });
  const bytes = Buffer.from('saved photo');
  const upload = await store.savePhoto(a.id, bytes);
  assert.equal(upload.avatar, 'photo');
  // Ponerse otro avatar no borra la foto: se puede volver a ella hasta que se elimina.
  const dressed = await store.saveProfile(linked.id,reward);
  assert.deepEqual([dressed.avatar, dressed.photo], ['⛄', upload.photo]);
  const seen = async () => (await store.adminProfiles('', { ids: [a.id] }))[0];
  assert.equal((await seen()).photo, null);
  const restored = await store.saveProfile(a.id,{...reward,avatar:'photo'});
  assert.deepEqual([restored.avatar, restored.photo], ['photo', upload.photo]);
  assert.equal((await seen()).photo, upload.photo);
  assert.deepEqual(Buffer.from((await store.photo(linked.id)).contents), bytes);
  await store.saveProfile(linked.id,reward);
  const other = await store.accountOverview(c.id);
  assert.equal(other.festival.total,0);
  await assert.rejects(store.saveProfile(c.id, reward));
  await assert.rejects(store.saveProfile(a.id, {...reward,frame:'summer'}));
  t.mock.timers.setTime(Date.UTC(2027, 0, 7));
  const saved = await store.accountOverview(a.id);
  assert.equal(saved.festival.current,null);
  for (const [key,value] of Object.entries(reward)) assert.equal(saved[key],value);
  t.mock.timers.setTime(Date.UTC(2027, 11, 1));
  await record('1','orbit',true);
  const next = await store.festival(a.id);
  assert.deepEqual([next.current.year, next.total, next.current.challenges[0].value, next.unlocked],[2027,0,0,['snow']]);
  assert.equal((await store.exportProfile(a.id)).festivals.length,3);
  await store.deleteProfile(a.id);
  assert.deepEqual((await store.festival(a.id)).unlocked,[]);
});

test('Los retos y las fechas de cada temporada se cambian en marcha y el premio llega a quien ya cumplía', async t => {
  t.mock.timers.enable({ apis: ['Date'], now: Date.UTC(2026, 4, 10) });
  const file = await mkdtemp(join(tmpdir(), 'hab-goals-')), store = await openStore(join(file, 'a.sqlite'));
  t.after(async () => { store.close(); await rm(file, { recursive:true, force:true }); });
  await store.claimRoomWriter();
  const ana = await store.saveProfile(null, {name:'Ana'}), leo = await store.saveProfile(null, {name:'Leo'});
  const finish = (id, game, results) => store.commitRoom(game, {code:'ABCDEF'}, { deleted:true, finish:{ id, results:new Map(results) } });
  assert.equal((await store.festival(ana.id)).current, null);
  const spring = { id:'s-1', name:'Semana del pique', gift:'bloom', from:'2026-05-01', to:'2026-05-20', yearly:false, active:true,
    challenges:[{type:'play',target:3},{type:'win',target:2,game:'orbit'}] };
  await store.saveSeasons([spring]);
  await finish('1','orbit',[[ana.id,true],[leo.id,false]]);
  await finish('2','orbit',[[ana.id,true],[leo.id,false]]);
  assert.deepEqual((await store.festival(ana.id)).current.challenges.map(item => item.value), [2,2]);
  assert.deepEqual((await store.festival(ana.id)).unlocked, []);
  await finish('3','clue',[[ana.id,false],[leo.id,true]]);
  assert.deepEqual((await store.festival(ana.id)).unlocked, ['bloom']);
  assert.deepEqual((await store.festival(leo.id)).unlocked, []);
  assert.deepEqual(await store.seasonCounts(), { 's-1': { year:2026, players:2, winners:1 } });
  // Un reto más fácil se cumple con lo que ya se había jugado; quitar la temporada no quita el premio.
  await store.saveSeasons([{ ...spring, challenges:[{type:'play',target:3}] }]);
  assert.deepEqual((await store.festival(leo.id)).unlocked, ['bloom']);
  await store.saveSeasons([]);
  assert.deepEqual([(await store.festival(ana.id)).current, (await store.festival(ana.id)).unlocked], [null, ['bloom']]);
  assert.equal((await store.saveProfile(ana.id, {name:'Ana', avatar:'🌷', frame:'bloom', backdrop:'bloom'})).frame, 'bloom');
  // Una cuenta con partidas que solo eran suyas también se puede borrar.
  await finish('4','clue',[[leo.id,true]]);
  await store.deleteProfile(leo.id);
  assert.equal(await store.profile(leo.id) ?? null, null);
});

test('Las temporadas se validan: fechas, retos posibles y ninguna encima de otra', () => {
  const one = { id:'aa', name:'Uno', gift:'love', from:'2027-02-10', to:'2027-02-20', yearly:false, active:true, challenges:[{type:'variety',target:3}] };
  assert.deepEqual(readSeasons([one]), [one]);
  for (const [change, message] of [
    [{ name:' ' }, /nombre/], [{ from:'2027-02-30' }, /fechas/], [{ to:'2027-02-01' }, /fechas/], [{ to:'2028-02-20' }, /11 meses/], [{ gift:'oro' }, /premio/],
    [{ challenges:[] }, /entre 1 y 6/], [{ challenges:[{type:'win',target:0}] }, /1 y 500/], [{ challenges:[{type:'variety',target:400}] }, /tantos juegos/],
    [{ challenges:[{type:'win',target:2,game:'nada'}] }, /juego de la lista/], [{ challenges:[{type:'robar',target:2}] }, /tipo/]
  ]) assert.throws(() => readSeasons([{ ...one, ...change }]), message);
  const yearly = { ...one, id:'bb', from:'2025-02-15', to:'2025-02-25', yearly:true };
  assert.throws(() => readSeasons([one, yearly]), /mismas fechas/);
  assert.equal(readSeasons([one, { ...yearly, active:false }]).length, 2);
  assert.equal(readSeasons([one, { ...yearly, yearly:false }]).length, 2);
});

test('Sintonía conserva el turno y las cartas ante un corte breve de transporte, sin duplicar plazas', async t => {
  const f = await fixture(t,{seatGraceMs:600});
  const a = await f.peer('secuencia'), b = await f.peer('secuencia');
  const {code} = await action(a,'create',{name:'Ana'});
  const saved = await action(b,'join',{code,name:'Roc'});
  await action(a,'start');
  await action(a,'ready');
  await action(b,'ready');
  const before = await state(b,s=>s.phase==='play');
  b.io.reconnection(false);
  b.io.engine.transport.close();
  await delay(50);
  const c = await f.peer('secuencia');
  await action(c,'resume',saved);
  const current = await state(c,s=>s.phase==='play');
  assert.deepEqual(current.hand,before.hand);
  assert.equal(current.epoch,before.epoch);
  assert.equal(current.players.length,2);
  await delay(650);
  assert.equal(a.state.phase,'play');
  assert.ok(a.state.players.every(p=>p.online));
  c.io.reconnection(false);
  c.io.engine.transport.close();
  await state(a,s=>s.phase==='focus' && s.players.some(p=>!p.online));
});

test('Bite Escape se recupera tras cambiar de juego y solo resincroniza al solicitante', async t => {
  const f = await fixture(t);
  const a = await profile(f,'Mar');
  const host = await f.peer('bite-escape',a);
  const {code} = await action(host,'create',{name:a.name});
  const other = await f.peer('bite-escape');
  await action(other,'join',{name:'Leo',code});
  const room = await state(host,s=>s.players.length===2);
  await action(host,'start',{rev:room.rev});
  const playing = await state(host,s=>s.phase==='briefing');
  host.disconnect();
  await state(other,s=>s.players.some(p=>!p.online));
  const next = await f.peer('ahorcado',a);
  await action(next,'create',{name:a.name});
  const summary = await f.api('/profile','GET',undefined,a.token);
  assert.ok(summary.rooms.some(r=>r.game==='bite-escape' && r.code===code));
  const back = await f.peer('bite-escape',a);
  const denied = await action(back,'resume',{code,token:'incorrecto'},false);
  assert.equal(denied.expired,true);
  await action(back,'resume',{code,byProfile:true});
  const restored = await state(back,s=>s.phase==='briefing');
  assert.equal(restored.match,playing.match);
  assert.equal(restored.me,playing.me);
  await state(other,s=>s.players.every(p=>p.online));
  let extra = 0;
  other.on('state',()=>extra++);
  const reply = once(back,'state');
  await action(back,'hab:probe',code);
  assert.equal((await reply)[0].me,playing.me);
  await delay(50);
  assert.equal(extra,0);
  back.disconnect();
  const linked = await f.api('/profile/link','POST',{},a.token);
  const tablet = await f.api('/profile/claim','POST',linked);
  const rejoin = await f.peer('bite-escape',tablet);
  await action(rejoin,'join',{code,name:'Nuevo apodo'});
  const joined = await state(rejoin,s=>s.phase==='briefing');
  assert.equal(joined.me,playing.me);
  assert.equal(joined.players.length,2);
  assert.equal(joined.match,playing.match);
});
