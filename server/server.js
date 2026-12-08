const express=require('express');
const http=require('node:http');
const path=require('node:path');
const {Server}=require('socket.io');
const {Game}=require('./game');
const app=express(), server=http.createServer(app), io=new Server(server,{maxHttpBufferSize:32768});
const game=new Game(), sessions=new Map(), timers=new Map();
app.disable('x-powered-by');
app.use(express.static(path.join(__dirname,'public')));
app.get('/categories', (_req, res) => res.json(require('./cards.json').categories));
app.get('/health',(_req,res)=>res.json({ok:true}));
function broadcast(r){r.last=Date.now();for(const p of r.players){const s=sessions.get(p.id);if(s?.connected)s.emit('state',game.state(r,p));}}
function detach(s,permanent){const {r,p}=s.data;if(!p||sessions.get(p.id)!==s)return;sessions.delete(p.id);delete s.data.r;delete s.data.p;if(permanent){game.leave(r,p);broadcast(r);return;}p.online=false;broadcast(r);const timer=setTimeout(()=>{timers.delete(p.id);if(!p.online){game.leave(r,p);broadcast(r);}},60000);timer.unref();timers.set(p.id,timer);}
function attach(s,{r,p}){const old=sessions.get(p.id);if(old&&old!==s){old.emit('roomClosed',{message:'Sesión abierta en otro dispositivo.'});delete old.data.r;delete old.data.p;}clearTimeout(timers.get(p.id));timers.delete(p.id);sessions.set(p.id,s);s.data.r=r;s.data.p=p;p.online=true;return {ok:true,code:r.code,token:p.token};}
io.on('connection',s=>{let windowStart=Date.now(),count=0;const actions={createRoom:d=>{if(s.data.p)throw Error('Sal primero de la sala.');if(typeof d.name!=='string'||!d.name.trim())throw Error('Escribe un nombre.');return attach(s,game.create(d.name,d.targetScore,d.categories));},joinRoom:d=>{if(s.data.p)throw Error('Sal primero de la sala.');return attach(s,game.join(d.code,d.name));},resumeRoom:d=>{if(s.data.p)throw Error('Ya estás en una sala.');return attach(s,game.resume(d.code,d.token));},leaveRoom:()=>{detach(s,true);return {ok:true};},configureRoom:'configure',addCustomCard:'custom',removeCustomCard:'removeCustom',startGame:'start',submitCard:'submit',exchangeCards:'exchange',vote:'vote',nextRound:'next',restartGame:'restart'};for(const [event,action] of Object.entries(actions))s.on(event,(payload,ack)=>{if(typeof ack!=='function')return;try{if(Date.now()-windowStart>10000){windowStart=Date.now();count=0;}if(++count>40)throw Error('Demasiadas acciones.');const d=payload&&typeof payload==='object'&&!Array.isArray(payload)?payload:{};let result;if(typeof action==='function')result=action(d);else{const {r,p}=s.data;if(!r||!p||sessions.get(p.id)!==s)throw Error('No estás en una sala.');game[action](r,p,d);result={ok:true};}ack(result);if(s.data.r)broadcast(s.data.r);}catch(e){ack({ok:false,error:e.message});}});s.on('disconnect',()=>detach(s,false));});
setInterval(()=>{for(const r of game.rooms.values())if(Date.now()-r.last>3600000){for(const p of r.players){const s=sessions.get(p.id);if(s){s.emit('roomClosed',{message:'Sala cerrada por inactividad.'});delete s.data.r;delete s.data.p;}sessions.delete(p.id);clearTimeout(timers.get(p.id));timers.delete(p.id);}game.rooms.delete(r.code);}},60000).unref();
server.listen(Number(process.env.PORT)||3000,'0.0.0.0');
