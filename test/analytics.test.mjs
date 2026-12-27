import {test} from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {randomUUID} from 'node:crypto';
import {openStore} from '../platform/store.js';
import {createAnalytics,localTime,validPeriod} from '../platform/analytics.js';
import {legacyGameIds,legacyTitles,titles} from '../platform/games.js';
import {trafficSource} from '../src/mobile-utils.js';
import {action,fixture,profile,state} from './support/platform-fixture.mjs';

test('País y tráfico sin URL, fecha de Madrid, primer plano y una sola vista tras reconectar',async t=>{
  const store=await openStore(':memory:');
  let time=Date.parse('2026-07-04T22:30:00Z');
  const stats=createAnalytics(store,{now:()=>time,trustEdge:true});
  t.after(async()=>{await stats.close();store.close();});
  assert.deepEqual(localTime(time),{day:'2026-07-05',hour:'00'});
  const conn={};
  function open(game,page) {
    const socket=Object.assign(new EventEmitter(),{conn,connected:true,data:{},handshake:{
      auth:{page},headers:{'cf-ipcountry':'ES','cf-ray':'example','referer':'https://example.test/secret'}
    }});
    stats.watch(socket,game);
    return socket;
  }
  const lobby=open('lobby',{source:'direct',device:'mobile',nonce:randomUUID()});
  const data={source:'https://example.test/secret',device:'android',visible:false,nonce:randomUUID()};
  const game=open('stop',data);
  game.emit('page:visible',true);
  assert.equal(stats.live().online,1);
  game.emit('disconnect');
  const again=open('stop',{...data,visible:true});
  again.emit('page:visible',false);
  lobby.emit('page:visible',false);
  assert.equal(stats.live().online,0);
  time+=86400000;
  const other=open('orbit',{source:'invite',device:'ios',nonce:randomUUID()});
  lobby.emit('page:visible',true);
  again.emit('page:visible',true);
  other.data={room:{phase:'play',match:{id:'match'}},player:{online:true}};
  assert.equal(stats.live().online,2);
  assert.equal(stats.live().playing,1);
  const h=await stats.history('2026-07-05','2026-07-06','');
  assert.deepEqual(h.days.map(row=>row.views),[2,1]);
  assert.equal(h.breakdown.find(row=>row.label==='ES').total,3);
  assert.ok(!JSON.stringify(h).includes('secret'));
  assert.ok(!JSON.stringify(h).includes(data.nonce));
  assert.equal((await stats.history('2026-07-05','2026-07-05','stop')).games[0].views,1);
  assert.ok(!validPeriod('2026-02-31','2026-04-04','2026-05-01'));
  assert.ok(!validPeriod('2024-01-01','2026-04-04','2026-05-01'));
});

test('El panel exige administrador. Inicio, reanudación, cierre y reinicio conservan los contadores',async t=>{
  const f=await fixture(t);
  const admin=await profile(f,'Nora'), user=await profile(f,'Pau');
  await f.restartWith({adminProfiles:admin.id});
  const path='/admin/estadisticas';
  const today=localTime(Date.now()).day;
  const query=path+'?from='+today+'&to='+today+'&game=stop';
  for(const endpoint of [query,path+'/directo']){
    await f.api(endpoint,'GET',undefined,undefined,401);
    await f.api(endpoint,'GET',undefined,user.token,403);
  }
  assert.equal((await f.api('/profile','GET',undefined,admin.token)).admin,true);
  await f.api(query+'2','GET',undefined,admin.token,400);
  const get=route=>f.api(route,'GET',undefined,admin.token);
  const first=await f.peer('stop',user), second=await f.peer('stop');
  const {code}=await action(first,'create',{name:'Pau'});
  await action(second,'join',{code,name:'Roc'});
  assert.equal((await get(path+'/directo')).waiting,2);
  await action(first,'start');
  const live=await get(path+'/directo');
  assert.equal(live.playing,2);
  assert.equal(live.rooms,1);
  for (const secret of [code,user.id,user.name,user.token]) assert.ok(!JSON.stringify(live).includes(secret));
  await f.restartWith({adminProfiles:admin.id});
  assert.equal((await get(path+'/directo')).online,0);
  const returning=await f.peer('stop',user);
  await action(returning,'resume',{code,byProfile:true});
  await state(returning,s=>s.phase==='write');
  await action(returning,'leave');
  const history=await get(query);
  assert.deepEqual(history.games[0],{game:'stop',views:3,seconds:history.games[0].seconds,starts:1,created:1,started:1,seats:2,finished:0,closed:1,timed:0,lasted:0});
  assert.ok(!JSON.stringify(history).includes(user.id));
});

test('El lote identifica un reintento sin duplicar visitas y una revancha cuenta como otra partida',async t=>{
  const store=await openStore(':memory:');
  const time=Date.parse('2026-04-03T11:00:00Z');
  const stats=createAnalytics(store,{now:()=>time});
  t.after(async()=>{await stats.close();store.close();});
  const room={players:[{},{}]};
  stats.committed('orbit',room);
  for (const id of ['one','two']){
    room.match={id};
    stats.committed('orbit',room);
    room.match.outcome='completed';
    stats.committed('orbit',room);
    stats.committed('orbit',room);
  }
  const batch={id:randomUUID(),rows:[{day:'2026-04-03',game:'orbit',dimension:'hour',label:'13',total:7}]};
  await store.saveTraffic(batch);
  await store.saveTraffic(batch);
  const result=await stats.history('2026-04-03','2026-04-03','');
  assert.deepEqual(result.games[0],{game:'orbit',views:7,seconds:0,starts:2,created:1,started:2,seats:4,finished:2,closed:0,timed:0,lasted:0});
});

test('Se mide el tiempo jugado por hora, el tamaño y la duración, sin contar pestañas ocultas ni salas paradas',async t=>{
  const store=await openStore(':memory:');
  let time=Date.parse('2026-04-03T10:59:30Z');
  const stats=createAnalytics(store,{now:()=>time});
  t.after(async()=>{await stats.close();store.close();});
  const open=(game,room,visible=true)=>{
    const socket=Object.assign(new EventEmitter(),{conn:{},connected:true,data:{room,player:{online:true}},handshake:{auth:{page:{visible}},headers:{}}});
    stats.watch(socket,game);
    return socket;
  };
  const room={phase:'lobby',players:[{profile:'A'},{},{}]};
  const first=open('orbit',room);
  open('orbit',room);
  open('orbit',room,false);
  open('lobby');
  stats.committed('orbit',room);
  time+=10_000; stats.sample();
  Object.assign(room,{phase:'clue',match:{id:'one'}});
  stats.committed('orbit',room);
  // Veinte segundos antes de las 13:00 de Madrid y diez después.
  for (let i=0;i<3;i++) { time+=10_000; stats.sample(); }
  assert.deepEqual(stats.live().tables,[{game:'orbit',players:2,seconds:30}]);
  first.emit('page:visible',false);
  time+=10_500; stats.sample();
  time+=9_500; stats.sample();
  room.match.outcome='completed';
  stats.committed('orbit',room);
  time+=10_000; stats.sample();
  // Un parón del servidor no se cuenta entero.
  time+=3_600_000; stats.sample();
  const day='2026-04-03', history=await stats.history(day,day,'');
  const [game]=history.games.filter(row=>row.game==='orbit');
  assert.deepEqual([game.started,game.seats,game.seconds,game.timed,game.lasted],[1,3,80,1,50]);
  const hours=(dimension,list=history.hours)=>Object.fromEntries(list.filter(row=>row.dimension===dimension).map(row=>[row.hour,row.total]));
  assert.deepEqual(hours('play-hour'),{12:20,13:60});
  assert.deepEqual(hours('start-hour'),{12:1});
  assert.deepEqual(hours('play-hour',history.week.filter(row=>row.weekday===5)),{12:20,13:60});
  assert.deepEqual(hours('play-hour',history.perGame.filter(row=>row.game==='orbit')),{12:20,13:60});
  const part=dimension=>Object.fromEntries(history.breakdown.filter(row=>row.dimension===dimension).map(row=>[row.label,row.total]));
  assert.deepEqual(part('size'),{3:1});
  assert.deepEqual(part('player'),{member:1,guest:2});
  assert.deepEqual(part('length'),{'0-2':1});
  assert.equal(part('stay').play,80);
  assert.equal(part('stay').wait,20);
  assert.ok(!history.breakdown.some(row=>row.dimension.startsWith('peak')));
  assert.deepEqual([history.peaks.playing.total,history.peaks.online.total],[2,3]);
  assert.equal(history.timedSince,day);
  assert.equal((await stats.history('2026-04-01','2026-04-03','orbit')).peaks,null);
  // El día siguiente se compara con este.
  time+=86_400_000;
  assert.equal((await stats.history('2026-04-04','2026-04-04','')).earlier.find(row=>row.game==='orbit').seconds,80);
});

test('Los registros anteriores se completan: nombres antiguos unidos y tiempo estimado aparte del medido',async t=>{
  const store=await openStore(':memory:');
  const stats=createAnalytics(store,{now:()=>Date.parse('2026-04-10T10:00:00Z')});
  t.after(async()=>{await stats.close();store.close();});
  const row=(day,game,dimension,label,total)=>({day:'2026-04-'+day,game,dimension,label,total});
  await store.saveTraffic({id:randomUUID(),rows:[
    // Antes de medir el tiempo: solo visitas y partidas, algunas con el nombre anterior.
    row('08','frentazo','hour','21',4),row('08','alter-ego','hour','21',2),row('08','frentazo','event','started',3),
    row('08','pulso','hour','20',5),row('08','stop','event','started',2),
    // Un día medido a medias y otro entero.
    row('09','alter-ego','event','started',9),row('09','alter-ego','start-hour','20',5),row('09','alter-ego','play-hour','20',3000),
    row('10','stop','event','started',1),row('10','stop','start-hour','10',1),row('10','stop','play-hour','10',60),row('10','stop','stay','play',60)
  ]});
  await store.createReport({reporter:null,target:null,game:'frentazo',room:'ABC234',kind:'player',reason:'name'});
  for (let i=0;i<2;i++) await store.claimRoomWriter(legacyGameIds,legacyTitles,titles);
  assert.equal((await store.reports('open'))[0].game,'alter-ego');
  const history=await stats.history('2026-04-08','2026-04-10','');
  assert.deepEqual(history.games.map(item=>[item.game,item.views]).sort(),[['alter-ego',6],['stop',0],['ultima',5]]);
  assert.equal(history.games.find(item=>item.game==='alter-ego').seconds,3000);
  // Alter Ego dura 600 s; Alto el Lápiz aún tiene pocas partidas medidas y usa la media de todos.
  assert.deepEqual(history.estimated.map(item=>[item.day.slice(-2),item.game,item.seconds]).sort(),
    [['08','alter-ego',1800],['08','stop',1020],['09','alter-ego',2400]]);
  assert.deepEqual((await stats.history('2026-04-10','2026-04-10','')).estimated.filter(item=>item.day==='2026-04-10'),[]);
});

test('Se clasifica la procedencia localmente y nunca se envían campañas arbitrarias',()=>{
  const source=(query,referrer='')=>trafficSource({url:new URL('https://haveabiteplay.com/'+query),referrer});
  assert.equal(source('','https://www.google.es/'),'search');
  assert.equal(source('','https://m.instagram.com/x'),'instagram');
  assert.equal(source('','https://haveabiteplay.com/'),'internal');
  assert.equal(source('?room=AAAAAA'),'invite');
  assert.equal(source('?utm_source=whatsapp'),'whatsapp');
  assert.equal(source('?utm_source=personal'),'campaign');
  assert.equal(source('','https://xinstagram.com/'),'other');
});
