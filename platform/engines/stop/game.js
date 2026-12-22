const {randomInt,randomUUID}=require('node:crypto');
const {valid,same}=require('./words.js');
const CATEGORIES=['Nombre','Apellido','Animal','Ciudad o país','Fruta o verdura','Color','Objeto','Profesión','Comida','Marca','Deporte','Película','Serie','Famoso','Instrumento musical','Prenda de ropa','Parte del cuerpo','Bebida','Flor o planta','Vehículo','Canción','Grupo musical','Cosa de la playa','Cosa de la cocina','Superhéroe','Verbo','Adjetivo','Cosa del colegio','Postre','Insecto','Herramienta','Videojuego','Personaje ficticio','Cosa que da miedo','Regalo','Mueble','Idioma','Árbol','Cosa del baño','Lugar de trabajo'];
const LETTERS=[...'ABCDEFGH IJLMNOPRSTUVZ'.replace(/ /g,'')];
const clean=(v,n=60)=>typeof v==='string'?v.normalize('NFC').replace(/[\p{Cc}\p{Cf}]/gu,' ').trim().slice(0,n):'';
const norm=v=>clean(v).toLowerCase().replace(/ñ/g,'\u0001').normalize('NFD').replace(/\p{M}/gu,'').replace(/\u0001/g,'ñ').replace(/\s+/g,' ');
const fail=m=>{throw Error(m)};
const GRACE_MS = 300;
// Lo que alguien escribía justo cuando otra persona canta ¡alto! (o se acaba el tiempo) aún cuenta durante este margen.
const LATE_MS = 900;
class Game{
 constructor(){this.rooms=new Map()}
 create(name){let code;do{code=Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('')}while(this.rooms.has(code));const r={code,players:[],phase:'lobby',round:0,settings:{categories:CATEGORIES.slice(0,7),rounds:5,seconds:60,timed:true,bonus:false},used:[],history:[],last:Date.now()};this.rooms.set(code,r);try{return this.join(code,name)}catch(e){this.rooms.delete(code);throw e}}
 join(code,name){const r=this.rooms.get(clean(code).toUpperCase());name=clean(name,20);if(!r||r.phase!=='lobby')fail('Sala inexistente o partida iniciada.');if(!name||r.players.some(p=>norm(p.name)===norm(name)))fail('Nombre vacío o repetido.');if(r.players.length>=12)fail('Sala llena.');const p={id:randomUUID(),token:randomUUID(),name,online:true,score:0,answers:[]};r.players.push(p);r.host??=p.id;return {r,p}}
 resume(code,token){const r=this.rooms.get(clean(code).toUpperCase()),p=r?.players.find(p=>p.token===token);if(!p)fail('Sesión caducada.');return {r,p}}
 host(r,p,phase){if(r.host!==p.id||r.phase!==phase)fail('Acción no permitida.')}
 configure(r,p,d){this.host(r,p,'lobby');const cats=Array.isArray(d.categories)?[...new Map(d.categories.map(x=>clean(x,40)).filter(Boolean).map(x=>[norm(x),x])).values()]:r.settings.categories;if(cats.length<3||cats.length>12)fail('Selecciona de 3 a 12 categorías.');const integer=(v,min,max,old)=>Number.isInteger(v)&&v>=min&&v<=max?v:old;r.settings={categories:cats,rounds:integer(d.rounds,1,15,r.settings.rounds),seconds:integer(d.seconds,20,180,r.settings.seconds),timed:typeof d.timed==='boolean'?d.timed:r.settings.timed!==false,bonus:typeof d.bonus==='boolean'?d.bonus:r.settings.bonus}}
 start(r,p){this.host(r,p,'lobby');if(r.players.length<2||r.players.some(x=>!x.online))fail('Se necesitan al menos dos jugadores conectados.');r.round=0;r.used=[];r.history=[];r.players.forEach(p=>p.score=0);this.begin(r)}
 begin(r){const pool=LETTERS.filter(l=>!r.used.includes(l));r.letter=pool[randomInt(pool.length)];r.used.push(r.letter);r.round++;r.phase='write';r.deadline=r.settings.timed===false?null:Date.now()+r.settings.seconds*1000;r.stopper=null;r.players.forEach(p=>{p.answers=r.settings.categories.map(()=>'');p.filled=0});r.ballots={};r.results=[]}
 // Las respuestas llegan como copia completa (answers) o, desde versiones anteriores de la app, una a una.
 write(r,p,d){const n=r.settings.categories.length;if(Array.isArray(d.answers)){if(d.answers.length!==n)fail('Respuesta no válida.');d.answers.forEach((text,i)=>{p.answers[i]=clean(text,60)})}else if(Number.isInteger(d.index)&&d.index>=0&&d.index<n)p.answers[d.index]=clean(d.text,60);else fail('Respuesta no válida.');p.filled=p.answers.filter(a=>valid(a,r.letter)).length}
 answer(r,p,d,receivedAt=Date.now()){if(d.round!==r.round)fail('La ronda ha terminado.');
  const late=r.phase==='review'&&receivedAt<r.closedAt+LATE_MS&&!Object.keys(r.ballots).length;
  if(!late&&(r.phase!=='write'||(r.deadline&&receivedAt>=r.deadline+GRACE_MS)))fail('La ronda ha terminado.');
  this.write(r,p,d);
  if(late)for(const e of r.entries)if(e.player===p.id){e.text=p.answers[e.index];e.valid=valid(e.text,r.letter)}}
 stop(r,p,d,receivedAt=Date.now()){if(r.phase!=='write'||(r.deadline&&receivedAt>=r.deadline+GRACE_MS)||d.round!==r.round)fail('La ronda ha terminado.');if(d.answers!==undefined)this.write(r,p,d);if(!p.answers.every(a=>valid(a,r.letter)))fail('Completa todas las categorías con la letra indicada.');r.stopper=p.name;this.review(r)}
 review(r){if(r.phase!=='write')return;r.phase='review';r.closedAt=Date.now();r.deadline=null;r.reviewAfter=null;r.ballots={};r.entries=r.players.flatMap(p=>p.answers.map((text,index)=>({id:randomUUID(),player:p.id,index,text,valid:valid(text,r.letter)})))}
 vote(r,p,d){if(r.phase!=='review'||d.round!==r.round)fail('Revisión cerrada.');if(r.ballots[p.id])fail('Ya has confirmado.');if(!Array.isArray(d.reject))fail('Voto inválido.');r.reviewAfter??=Date.now()+90000;r.ballots[p.id]=[...new Set(d.reject.filter(id=>r.entries.some(e=>e.id===id&&e.player!==p.id&&e.valid)))];if(r.players.every(x=>r.ballots[x.id]))this.finish(r)}
 closeReview(r,p,d,receivedAt=Date.now()){
  if(r.phase!=='review'||d.round!==r.round||!r.ballots[p.id]||!r.reviewAfter||receivedAt<r.reviewAfter||
    r.players.filter(x=>r.ballots[x.id]).length*2<r.players.length)fail('Espera a que voten los demás.');
  this.finish(r);
 }
 finish(r){if(r.phase!=='review')return;const entries=r.entries.filter(e=>r.players.some(p=>p.id===e.player));const accepted=entries.filter(e=>e.valid&&Object.entries(r.ballots).filter(([id,ids])=>r.players.some(p=>p.id===id)&&ids.includes(e.id)).length<= (r.players.length-1)/2);r.results=entries.map(e=>{let points=0;if(accepted.includes(e)){const col=accepted.filter(x=>x.index===e.index);points=col.filter(x=>same(x.text)===same(e.text)).length>1?5:r.settings.bonus&&col.length===1?20:10}return {...e,points}});for(const p of r.players)p.score+=r.results.filter(e=>e.player===p.id).reduce((a,e)=>a+e.points,0);r.history.push({round:r.round,letter:r.letter,scores:r.players.map(p=>({name:p.name,points:r.results.filter(e=>e.player===p.id).reduce((a,e)=>a+e.points,0)}))});r.phase=r.round>=r.settings.rounds?'finished':'results';r.deadline=null}
 next(r,p){this.host(r,p,'results');if(r.players.length<2||r.players.some(x=>!x.online))fail('Esperando jugadores conectados.');this.begin(r)}
 restart(r,p){this.host(r,p,'finished');r.phase='lobby';r.round=0;r.deadline=null;r.players.forEach(p=>{p.score=0;p.answers=[]});r.history=[];r.entries=[];r.results=[];r.ballots={};r.used=[];r.letter=null;r.stopper=null}
 leave(r,p){r.players=r.players.filter(x=>x!==p);if(!r.players.length){this.rooms.delete(r.code);return}if(r.host===p.id)r.host=r.players.find(x=>x.online)?.id||r.players[0].id;if(r.phase==='write'||r.phase==='review'||r.phase==='results'){if(r.players.length<2){r.phase='lobby';r.deadline=null;r.round=0;r.players.forEach(x=>{x.score=0;x.answers=[]});r.entries=[];r.results=[];r.ballots={};r.history=[]}else if(r.phase==='review'&&r.players.every(x=>r.ballots[x.id]))this.finish(r)}}
 tick(r,now=Date.now()){if(r.phase!=='write'||!r.deadline||now<r.deadline)return false;this.review(r);return true}
 state(r,p){return {code:r.code,host:r.host,me:p.id,phase:r.phase,round:r.round,settings:r.settings,letter:r.letter,deadline:r.deadline,serverNow:Date.now(),reviewAfter:r.phase==='review'?r.reviewAfter:null,stopper:r.stopper,players:r.players.map(x=>({id:x.id,name:x.name,online:x.online,score:x.score,filled:x.filled??x.answers.filter(Boolean).length,ready:!!r.ballots?.[x.id]})),answers:r.phase==='write'?p.answers:[],entries:r.phase==='review'?(r.entries||[]).filter(e=>r.players.some(x=>x.id===e.player)):[],results:['results','finished'].includes(r.phase)?r.results:[],voted:!!r.ballots?.[p.id],rejected:r.ballots?.[p.id]||[],history:r.history}}
}
module.exports={Game,GRACE_MS,CATEGORIES,norm,valid,LETTERS};
