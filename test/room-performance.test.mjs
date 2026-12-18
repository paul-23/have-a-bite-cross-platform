import { test } from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { openStore } from '../platform/store.js';
import { mountRooms } from '../platform/rooms.js';
import { createGames } from '../platform/games.js';
import { cacheSessions, retrySnapshot } from '../platform/storage-resilience.js';
import { action, state } from './support/platform-fixture.mjs';

test('Un guardado lento no bloquea otra sala, el perfil ni el reloj y los borradores se agrupan', {timeout:8000}, async t => {
  const store = await openStore(':memory:');
  const server = createServer();
  const io = new Server(server);
  const a = await store.saveProfile(null,{name:'Marta'});
  const rooms = await mountRooms(io, store, () => {});
  const gate = Promise.withResolvers(), started = Promise.withResolvers();
  let stopped = false;
  const peers = [];
  t.after(async () => {
    gate.resolve();
    rooms.stop();
    peers.forEach(s => s.disconnect());
    await io.close();
    if (!stopped) await rooms.drain();
    store.close();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  async function peer(profile) {
    const s = connect('http://127.0.0.1:'+server.address().port+'/stop',{
      transports:['websocket'], auth:{profileToken:profile?.token}
    });
    peers.push(s);
    s.on('state', v => { s.state = v; });
    await once(s,'connect');
    return s;
  }
  const [first,second,guest,rival] = await Promise.all([peer(a),peer(),peer(),peer()]);
  const {code} = await action(first,'create',{name:'Marta'});
  const other = await action(second,'create',{name:'Anna'});
  await action(guest,'join',{code,name:'Roc'});
  await action(rival,'join',{code:other.code,name:'Pol'});
  const commit = store.commitRoom.bind(store);
  let writes = 0, held = false;
  store.commitRoom = async (id,room,options) => {
    if (room.code === code && !held) {
      started.resolve();
      held = true;
      await gate.promise;
    } else if (room.code === other.code) writes++;
    return commit(id,room,options);
  };
  const slow = action(first,'start');
  await started.promise;
  assert.equal((await rooms.activeRooms(a.id))[0].phase,'lobby');
  await action(second,'start');
  const round = await state(second,s=>s.phase==='write');
  const { room } = io.of('/stop').sockets.get(second.id).data;
  room.deadline = Date.now()+100;
  const responses = [];
  rival.on('state', s => responses.push(s));
  await Promise.all([0,1,2].map(index => action(second,'answer',{round:round.round,index,text:round.letter+'na'})));
  assert.equal(writes,1);
  await state(rival,s=>s.phase==='review');
  assert.equal(room.entries.filter(e=>e.valid).length,3);
  assert.ok(responses.filter(s=>s.phase==='write').length < 3);
  assert.ok(responses.every(s => !s.answers.some(Boolean)));
  gate.resolve();
  await slow;
  assert.equal((await rooms.activeRooms(a.id))[0].phase,'write');
  await action(first,'answer',{round:1,index:0,text:'Última respuesta'});
  rooms.stop();
  await rooms.drain();
  stopped=true;
  const saved = (await store.loadRooms()).find(([,r])=>r.code===code)[1];
  assert.equal(saved.players[0].answers[0],'Última respuesta');
});

test('El plazo usa la recepción en el servidor, con margen solo para escritura en Alto el Lápiz', () => {
  const {stop,simbolos} = createGames();
  const {r,p} = stop.newRoom({name:'Ana'});
  stop.joinRoom(r,{name:'Mar'});
  stop.actions.start(r,p,{});
  r.deadline=1000;
  stop.actions.answer(r,p,{index:0,round:1,text:'A'},1299);
  assert.equal(stop.tick(r,1299),false);
  assert.throws(()=>stop.actions.answer(r,p,{index:0,round:1,text:'B'},1300));
  assert.equal(stop.tick(r,1300),true);
  stop.actions.vote(r,p,{round:1,reject:[]});
  assert.throws(()=>stop.actions.closeReview(r,p,{round:1},r.reviewAfter-1));
  assert.throws(()=>stop.actions.closeReview(r,r.players[1],{round:1},r.reviewAfter));
  stop.actions.closeReview(r,p,{round:1},r.reviewAfter);
  assert.equal(r.phase,'results');
  assert.throws(()=>simbolos.actions.hit({phase:'play',rev:1},{cards:[{id:2}],lock:101},{rev:1,card:2},100),/Espera/);
});

test('Se reintentan fallos de red con límite, nunca una escritura rechazada por la propiedad de las salas', async () => {
  let tries=0;
  const write = () => {
    if (++tries<3) throw Error('Turso',{cause:Object.assign(Error(),{status:503})});
    return 'ok';
  };
  assert.equal(await retrySnapshot(write,async()=>{}),'ok');
  assert.equal(tries,3);
  let rejected=0;
  await assert.rejects(retrySnapshot(()=>{rejected++;throw Object.assign(Error(),{code:'SQLITE_CONSTRAINT_NOTNULL'});}));
  assert.equal(rejected,1);
  let timeouts=0;
  await assert.rejects(retrySnapshot(()=>{timeouts++;throw new DOMException('timeout','TimeoutError');},async()=>{}));
  assert.equal(timeouts,3);
});

test('La caché separa la edad del perfil público y caduca inmediatamente al editar o revocar', async t => {
  const store=cacheSessions(await openStore(':memory:'));
  t.after(()=>store.close());
  const a=await store.saveProfile(null,{name:'Anna'});
  await store.authenticate(a.token);
  await store.confirmAdult(a.id);
  const session=await store.authenticate(a.token,{includeAdult:true});
  assert.ok(session.adult);
  const profile=await store.authenticate(a.token);
  assert.equal(profile.adult,undefined);
  await store.saveProfile(a.id,{name:'Mar'});
  assert.equal((await store.authenticate(a.token)).name,'Mar');
  await store.revokeDevice(a.id,a.token);
  assert.equal(await store.authenticate(a.token),null);
});
