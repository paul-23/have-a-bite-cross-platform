import assert from 'node:assert/strict';
import test from 'node:test';
import { once } from 'node:events';
import { setTimeout as delay } from 'node:timers/promises';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { openStore } from '../platform/store.js';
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
    current:{id:'snow',year:2026}, total:3, unlocked:['snow']
  });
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
  assert.deepEqual(await store.festival(a.id),{current:{id:'snow',year:2027},total:0,unlocked:['snow']});
  assert.equal((await store.exportProfile(a.id)).festivals.length,3);
  await store.deleteProfile(a.id);
  assert.deepEqual((await store.festival(a.id)).unlocked,[]);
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
  await action(host,'start',{rev:room.rev,expedition:true});
  const playing = await state(host,s=>s.phase==='escape');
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
  const restored = await state(back,s=>s.phase==='escape');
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
  const joined = await state(rejoin,s=>s.phase==='escape');
  assert.equal(joined.me,playing.me);
  assert.equal(joined.players.length,2);
  assert.equal(joined.match,playing.match);
});
