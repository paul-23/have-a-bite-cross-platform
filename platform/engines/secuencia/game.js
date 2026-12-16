const {randomInt,randomUUID}=require('node:crypto');
const requireThat=(ok,message)=>{if(!ok)throw Error(message)};
function deck(){const a=Array.from({length:100},(_,i)=>i+1);for(let i=99;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
class Game{
 constructor(){this.rooms=new Map()}
 player(name){name=typeof name==='string'?name.trim().slice(0,20):'';requireThat(name,'Escribe tu nombre.');return {id:randomUUID(),token:randomUUID(),name,online:true,hand:[]}}
 create(name){let code;do{code=Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')}while(this.rooms.has(code));const p=this.player(name),r={code,host:p.id,players:[p],phase:'lobby',level:0,max:0,lives:0,stars:0,blind:false,ready:new Set(),votes:new Set(),pile:[],discard:[],message:'',epoch:0,last:Date.now()};this.rooms.set(code,r);return {r,p}}
 join(code,name){const r=this.rooms.get(String(code).trim().toUpperCase());requireThat(r&&['lobby','lost'].includes(r.phase),'Sala no disponible.');requireThat(r.players.length<4,'Sala llena.');const p=this.player(name);requireThat(!r.players.some(x=>x.name.toLowerCase()===p.name.toLowerCase()),'Nombre en uso.');r.players.push(p);return {r,p}}
 resume(code,token){const r=this.rooms.get(code),p=r?.players.find(x=>x.token===token);requireThat(p,'Sesión caducada.');return {r,p}}
 host(r,p){requireThat(r.host===p.id,'Solo el anfitrión puede hacerlo.')}
 start(r,p){this.host(r,p);requireThat(['lobby','lost','won'].includes(r.phase)&&r.players.length>=2&&r.players.every(x=>x.online),'Se necesitan entre 2 y 4 jugadores conectados.');r.level=1;r.max=16-2*r.players.length;r.lives=r.players.length;r.stars=1;r.blind=false;this.deal(r)}
 deal(r) {
  const d=deck();
  for(const p of r.players)p.hand=d.splice(0,r.level).sort((a,b)=>a-b);
  r.pile=[];r.discard=[];delete r.tableCard;
  this.focus(r,'Todos preparados para conectar.');
 }
 focus(r,message) {
  r.phase='focus';r.ready.clear();r.votes.clear();r.message=message;r.epoch++;
  delete r.effect;
 }
 ready(r,p) {
  requireThat(r.phase==='focus','Ahora no toca.');
  r.ready.add(p.id);
  if(r.players.every(x=>x.online&&r.ready.has(x.id))){
   r.phase='play';r.message='Confía en tu intuición.';r.epoch++;
  }
 }
 active(r,d) {
  requireThat(r.phase==='play'&&r.players.every(x=>x.online)&&d.epoch===r.epoch,'La mesa ha cambiado.');
  requireThat(!r.effect||Date.now()>=r.effect.until,'La mesa se reanudará en un instante.');
 }
 continue(r,type,message) {
  r.phase='play';r.votes.clear();r.message=message;r.epoch++;
  r.effect={type,id:r.epoch,until:Date.now()+(type==='life'?1250:700)};
 }
 play(r,p,d) {
  this.active(r,d);
  requireThat(p.hand.length&&p.hand[0]===d.card,'Juega tu carta más baja.');
  const n=p.hand.shift();r.pile.push(n);r.tableCard=n;
  if(!r.blind){
   const skipped=[];
   for(const x of r.players)while(x.hand.length&&x.hand[0]<n)skipped.push(x.hand.shift());
   if(skipped.length){
    r.discard.push(...skipped.sort((a,b)=>a-b));
    r.lives--;
    this.continue(r,'life','Una vida menos');
    if(!r.lives){r.phase='lost';r.message='Se agotaron las vidas.';return;}
   }
  }
  this.complete(r);
 }
 pause(r,p,d){this.active(r,d);this.focus(r,'El equipo necesita concentrarse de nuevo.')}
 star(r,p,d){this.active(r,d);requireThat(r.stars>0,'No quedan estrellas.');r.phase='star';r.votes=new Set([p.id]);r.message='¿Usamos una estrella?';r.epoch++}
 vote(r,p,d) {
  requireThat(r.phase==='star'&&d.epoch===r.epoch&&r.players.every(x=>x.online),'Votación cerrada.');
  if(d.yes!==true){this.continue(r,'star','Estrella conservada.');return;}
  r.votes.add(p.id);
  if(!r.players.every(x=>r.votes.has(x.id)))return;
  r.stars--;
  const limit=Math.max(...r.players.filter(x=>x.hand.length).map(x=>x.hand[0]));
  const discarded=[];
  for(const x of r.players)while(x.hand.length&&x.hand[0]<=limit)discarded.push(x.hand.shift());
  discarded.sort((a,b)=>a-b);
  r.discard.push(...discarded);
  if(discarded.length)r.tableCard=discarded.at(-1);
  this.continue(r,'star','Estrella utilizada.');
  this.complete(r);
 }
 complete(r) {
  if(r.players.some(x=>x.hand.length))return;
  if(r.blind&&r.pile.some((n,i)=>i>0&&n<r.pile[i-1])){
   r.lives--;this.continue(r,'life','Secuencia incorrecta · Una vida menos');
   if(!r.lives){r.phase='lost';r.message='Secuencia incorrecta. Sin vidas.';return;}
  }
  const reward=[2,5,8].includes(r.level)?'star':[3,6,9].includes(r.level)?'life':'';
  if(reward==='star')r.stars=Math.min(3,r.stars+1);
  if(reward==='life')r.lives=Math.min(5,r.lives+1);
  r.phase=r.level===r.max?'won':'level';
  r.message=r.phase==='won'?'¡Habéis conectado!':`Nivel ${r.level} superado${reward==='star'?' · + estrella':reward==='life'?' · + vida':''}`;
  r.epoch++;
 }
 next(r,p){this.host(r,p);requireThat(r.phase==='level'&&r.players.every(x=>x.online),'No se puede avanzar.');r.level++;this.deal(r)}
 blind(r,p){this.host(r,p);requireThat(r.phase==='won'&&!r.blind&&r.players.every(x=>x.online),'Modo no disponible.');r.blind=true;r.level=1;this.deal(r)}
 leave(r,p){r.players=r.players.filter(x=>x!==p);if(!r.players.length){this.rooms.delete(r.code);return}if(r.host===p.id)r.host=r.players[0].id;if(r.phase!=='lobby'){r.phase='lobby';r.level=0;r.max=0;r.lives=0;r.stars=0;r.pile=[];r.discard=[];delete r.tableCard;r.blind=false;r.ready.clear();r.votes.clear();r.players.forEach(x=>x.hand=[]);r.message='Un jugador ha salido. Cread una nueva partida.';delete r.effect;r.epoch++}}
 disconnect(r,p){p.online=false;if(['play','star','focus'].includes(r.phase))this.focus(r,'Esperando la reconexión del equipo.')}
 state(r,p){const hidden=r.blind&&!['level','won','lost'].includes(r.phase);const top=r.tableCard??r.pile.at(-1);return {code:r.code,host:r.host,me:p.id,players:r.players.map(x=>({id:x.id,name:x.name,online:x.online,count:x.hand.length,ready:r.ready.has(x.id),voted:r.votes.has(x.id)})),phase:r.phase,level:r.level,max:r.max,lives:r.lives,stars:r.stars,blind:r.blind,hand:p.hand.slice(),pile:hidden?r.pile.map(()=>null):r.pile.slice(),tableCard:hidden&&top!==undefined?null:top,discard:r.discard.slice(),message:r.message,epoch:r.epoch,effect:r.effect,serverNow:Date.now()}}
}
module.exports={Game,deck};
