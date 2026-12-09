import {test} from 'node:test';
import assert from 'node:assert/strict';
import {invitationUrl,roomCodeFromUrl} from '../src/mobile-utils.js';
const base='https://hdp-online.onrender.com/';
test('enlace público',()=>assert.equal(invitationUrl(base,'ABC234'),base+'?room=ABC234'));
test('código y enlace pegado',()=>{assert.equal(roomCodeFromUrl('abc234',base),'ABC234');assert.equal(roomCodeFromUrl(base+'?room=abc234',base),'ABC234');});
test('rechaza entradas inválidas',()=>{assert.equal(roomCodeFromUrl('https://evil.example/?room=ABC234',base),null);assert.equal(roomCodeFromUrl('OOOOOO',base),null);assert.throws(()=>invitationUrl('http://localhost','ABC234'));});
test('deslizamiento desde el borde',()=>assert.equal(shouldCommitSwipe({x:10,y:100,time:0},{x:150,y:110,time:300,velocity:0},390),true));
test('ignora desplazamientos verticales, lentos y fuera del borde',()=>{for(const [a,b] of [[{x:30,y:0,time:0},{x:160,y:0,time:200}],[{x:10,y:0,time:0},{x:150,y:120,time:200}],[{x:10,y:0,time:0},{x:50,y:0,time:900,velocity:0}]])assert.equal(shouldCommitSwipe(a,b,390),false)});
import {parseDeepLink,appInvitationUrl} from '../src/mobile-utils.js';
const origin='https://have-a-bite.onrender.com',games={hdp:base,virus:'https://virus-online-3hni.onrender.com/',dobble:'https://dobble-online-wb3s.onrender.com/',mind:'https://the-mind-9y2n.onrender.com',stop:'https://alto-el-lapiz.onrender.com/'};
test('enlaces nativos de los cinco juegos',()=>{for(const game of Object.keys(games)){const url=appInvitationUrl(origin,game,'ABC234',games);assert.deepEqual(parseDeepLink(url,origin,games),{game,code:'ABC234'});}});
test('invitaciones web originales siguen siendo compatibles',()=>{for(const [game,url] of Object.entries(games))assert.deepEqual(parseDeepLink(invitationUrl(url,'ABC234'),origin,games),{game,code:'ABC234'});});
test('rechaza dominios ajenos, rutas falsas y juegos no registrados',()=>{for(const url of ['https://evil.example/invite.html?game=hdp&room=ABC234',origin+'/fake?game=hdp&room=ABC234',origin+'/invite.html?game=constructor&room=ABC234',origin+'/invite.html?game=hdp&room=ABC234&room=XYZ234',origin+'/invite.html?game=hdp&game=virus&room=ABC234',origin+'/invite.html?game=hdp&room=OOOOOO','http://have-a-bite.onrender.com/invite.html?game=hdp&room=ABC234'])assert.equal(parseDeepLink(url,origin,games),null);});
import {shouldCommitSwipe,sharePayload,connectionLabel} from '../src/mobile-utils.js';
test('retroceso lento pero intencionado y gesto rápido corto',()=>{
 const start={x:7,y:120,time:0};
 assert.equal(shouldCommitSwipe(start,{x:160,y:126,time:1200,velocity:0},390),true);
 assert.equal(shouldCommitSwipe(start,{x:58,y:124,time:100,velocity:.8},390),true);
 assert.equal(shouldCommitSwipe(start,{x:58,y:124,time:400,velocity:0},390),false);
 assert.equal(shouldCommitSwipe(start,{x:180,y:270,time:300,velocity:1},390),false);
 assert.equal(shouldCommitSwipe({...start,x:100},{x:330,y:120,time:300,velocity:1},390),false);
});
test('invita a cada juego con mensaje y ruta propios',()=>{
 const texts=new Set();for(const game of Object.keys(games)){const url=appInvitationUrl(origin,game,'ABC234',games);const data=sharePayload(game,'ABC234',url);assert.equal(new URL(url).pathname,`/invite-${game}.html`);assert.equal(data.url,url);assert.match(data.text,/ABC234/);assert.match(data.title,/Have a Bite/);assert.ok(data.dialogTitle.startsWith('Invitar a '));texts.add(data.text);}assert.equal(texts.size,5);
 assert.throws(()=>sharePayload('fake','ABC234',base));assert.throws(()=>sharePayload('hdp','BAD',base));assert.throws(()=>sharePayload('hdp','ABC234','http://localhost'));
});
test('invitación central antigua y nuevas rutas estrictas',()=>{
 assert.deepEqual(parseDeepLink(origin+'/invite.html?game=hdp&room=ABC234',origin,games),{game:'hdp',code:'ABC234'});
 assert.equal(parseDeepLink(origin+'/invite-hdp.html?game=virus&room=ABC234',origin,games),null);
 assert.equal(parseDeepLink(origin+'/invite-hdp.html?room=ABC234&room=DEF234',origin,games),null);
 assert.equal(parseDeepLink(origin+'/invite-otro.html?room=ABC234',origin,games),null);
});
test('mismos textos de conexión para todos los juegos',()=>{assert.equal(connectionLabel('online'),'En línea');assert.equal(connectionLabel('connecting'),'Conectando…');assert.equal(connectionLabel('reconnecting'),'Reconectando…');assert.equal(connectionLabel('offline'),'Sin conexión');});

test('los tres juegos originales tienen enlaces nativos y contenido para compartir', () => {
  const local = Object.fromEntries(['spark', 'clue', 'orbit'].map(id => [id, origin + '/' + id + '/']));
  for (const id of Object.keys(local)) {
    const url = appInvitationUrl(origin, id, 'ABC234', local);
    assert.deepEqual(parseDeepLink(url, origin, local), { game: id, code: 'ABC234' });
    assert.match(sharePayload(id, 'ABC234', url).text, /ABC234/);
  }
  assert.equal(parseDeepLink(origin + '/invite-orbit.html?game=clue&room=ABC234', origin, local), null);
});
