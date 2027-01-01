import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer } from 'node:http2';
import { existsSync } from 'node:fs';
import { apnsSession } from '../platform/apns-session.js';
import { clientNetwork, networkKey } from '../platform/limits.js';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';

test('La confirmación de Google cierra el popup web y vuelve solo a la app que inició el flujo',async t=>{
  const f=await fixture(t,{googleOptions:{
    clientId:'example',clientSecret:'private',publicOrigin:'https://test.example',
    request:async url=>Response.json(url.includes('/token')?{access_token:'access'}:{sub:'test',name:'Ana'})
  }});
  for(const native of [false,true]){
    const flow=await f.api('/auth/google/start','POST',{native,confirm:true});
    const key=new URL(flow.url).searchParams.get('state');
    const callback='/auth/google/callback?state='+key+'&code=example-code';
    const response=await f.page(callback);
    assert.equal(response.status,200);
    const html=await response.text();
    const nonce=html.match(/<script nonce="([^"]+)"/)[1];
    assert.ok(response.headers.get('content-security-policy').includes("'nonce-"+nonce+"'"));
    assert.equal(html.includes('haveabite://open/auth/google'),native);
    assert.equal(html.includes('window.close()'),!native);
    // Si el navegador no deja cerrar la pestaña (Safari en el móvil), vuelve sola al lobby, que termina el acceso.
    assert.equal(html.includes('href="/?auth=return"'),!native);
    for(const secret of [key,flow.ticket,'example-code'])assert.ok(!html.includes(secret));
    // La app recibe por su enlace el código que demuestra que quien vuelve es quien empezó.
    const code=html.match(/open\/auth\/google\?code=(\d{6})/)?.[1];
    assert.equal(!!code,native);
    if(native)assert.deepEqual(await f.api('/auth/google/complete','POST',{ticket:flow.ticket}),{status:'confirm'});
    assert.equal((await f.api('/auth/google/complete','POST',{ticket:flow.ticket,...(code?{code}:{})})).status,'username');
    const replay=await f.page(callback);
    assert.equal(replay.status,400);
    assert.doesNotMatch(await replay.text(),/haveabite:|<script/);
  }
});

test('APNs comparte la sesión, distingue 410 y abre otra después de GOAWAY',async t=>{
  const server=createServer();
  const connections=[];
  server.on('session',s=>connections.push(s));
  server.on('stream',(stream,headers)=>{
    stream.resume();
    stream.respond({':status':Number(headers[':path'].slice(1))});
    stream.end();
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  const pool=apnsSession('http://127.0.0.1:'+server.address().port);
  t.after(()=>{pool.close();for(const s of connections)s.destroy();server.close();});
  const send=status=>pool.post({':method':'POST',':path':'/'+status},'{}');
  assert.deepEqual(await Promise.all([send(200),send(410),send(200)]),[false,true,false]);
  assert.equal(connections.length,1);
  await assert.rejects(send(503));
  const closed=once(connections[0],'close');
  connections[0].close();
  await closed;
  assert.equal(await send(200),false);
  assert.equal(connections.length,2);
});

test('El tope de reportes combina HTTP y socket y se aplica a invitados', async t=>{
  const f=await fixture(t);
  const a=await profile(f,'Ana'), b=await profile(f,'Pau');
  const host=await f.peer('secuencia',a),guest=await f.peer('secuencia');
  const {code}=await action(host,'create',{name:a.name});
  await action(guest,'join',{code,name:'Roc'});
  const players=(await state(host,s=>s.players.length===2)).players;
  const report={player:players[1].id,reason:'other'};
  await f.api('/reports','POST',{profile:b.id,reason:'other'},a.token,204);
  for(let i=0;i<19;i++)await action(host,'reportPlayer',report);
  assert.match((await action(host,'reportPlayer',report,false)).error,/reportes/);
  await f.api('/reports','POST',{profile:b.id,reason:'other'},a.token,429);
  const anonymous={...report,player:players[0].id};
  for(let i=0;i<20;i++)await action(guest,'reportPlayer',anonymous);
  assert.match((await action(guest,'reportPlayer',anonymous,false)).error,/reportes/);
});

test('Las ediciones no gastan intentos de acceso y los fallos de código se aíslan por cuenta',async t=>{
  const f=await fixture(t);
  const a=await profile(f,'Lia'),b=await profile(f,'Roc');
  for(let i=0;i<17;i++)await f.api('/profile','POST',{name:'Lia'},a.token);
  const first=await f.peer('secuencia',a),second=await f.peer('secuencia',b);
  for(let i=0;i<20;i++)await action(first,'join',{code:'ZZZZZZ',name:'Lia'},false);
  assert.match((await action(first,'join',{code:'ZZZZZZ',name:'Lia'},false)).error,/intentos/);
  const {code}=await action(first,'create',{name:'Lia'});
  await action(second,'join',{code,name:'Roc'});
});

test('IPv6 agrupa por /64 y solo confía en el último salto del proxy configurado',()=>{
  assert.equal(networkKey('::ffff:192.0.2.1'),'192.0.2.1');
  assert.equal(networkKey('2001:db8:0:1::1'),networkKey('2001:db8:0:1:abcd::2'));
  assert.notEqual(networkKey('2001:db8:0:1::1'),networkKey('2001:db8:0:2::1'));
  const headers={'x-forwarded-for':'192.0.2.1, 198.51.100.1'};
  assert.equal(clientNetwork(headers,'127.0.0.1',{}),'127.0.0.1');
  assert.equal(clientNetwork(headers,'127.0.0.1',{HAB_TRUST_PROXY:'1'}),'198.51.100.1');
});

test('Solo los recursos versionados son inmutables y el código se comprime',async t=>{
  if(!existsSync(new URL('../www/bridge.js',import.meta.url)))return t.skip('Requiere build');
  const f=await fixture(t);
  const script=await f.page('/bridge.js',{headers:{'accept-encoding':'gzip'}});
  assert.equal(script.headers.get('content-encoding'),'gzip');
  assert.match(script.headers.get('cache-control'),/no-cache/);
  await script.arrayBuffer();
  const icon=await f.page('/app-icon.png?v=a1234567890bcdef');
  assert.match(icon.headers.get('cache-control'),/immutable/);
  await icon.arrayBuffer();
  const font=await f.page('/fonts/dm-sans-latin.woff2');
  assert.match(font.headers.get('cache-control'),/604800/);
  await font.arrayBuffer();
});
