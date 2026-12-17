import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';
import { milestones } from '../src/rewards.js';
import { season, trackFestival } from '../src/seasons.js';

function setup(count,expedition=false) {
  const game = createGames()['bite-escape'];
  const { r, p } = game.newRoom({ name:'P0' });
  for (let i=1;i<count;i++) game.joinRoom(r, { name:'P'+i });
  game.actions.start(r,p,{ rev:0,expedition });
  return { r, p, game };
}

// Resolver únicamente a partir de las pantallas recibidas, sin leer el mazo secreto.
function solve(views) {
  const op = views.find(v => v.panel);
  const level = Math.floor((op.round - 1)/3);
  const values = op.strips.map((strip,i) => views.find(v => v.me === strip.owner).strips[i].value);
  const legend = views.find(v => v.legend)?.legend;
  if (legend) {
    const letters = values.map(v => legend[v]);
    if (level === 1) letters.reverse();
    if (level === 2) letters.push(letters.shift());
    return letters;
  }
  if (op.panel.base) return values.map((v,i) => (op.panel.base[i] + v*(level === 2 ? 2 : 1)+10)%10);
  return values.map(v => (v+4-level)%4);
}

test('Bite Escape se puede resolver con 1–6 participantes y reparte todas las pistas en privado', () => {
  assert.throws(() => setup(7));
  for (let count=1;count<=6;count++) {
    const { r, game } = setup(count);
    for(let i=0;i<9;i++) {
      const views = r.players.map(p => game.state(r,p));
      assert.equal(views.filter(s => s.panel).length,1);
      const op = r.players[i%count];
      assert.equal(views[0].operator,op.id);
      for(const v of views) {
        assert.ok(!v.answer && !v.device && !v.token && !v.panel?.key);
        assert.equal(v.manual, v.me === v.strips[0].owner);
        assert.equal(!!v.legend, i%3 === 1 && v.me === v.strips[1].owner);
        for(const strip of v.strips) assert.equal('value' in strip, strip.owner === v.me);
        if (!v.panel) assert.ok(v.strips.some(strip => strip.owner === v.me));
      }
      const data = { rev:r.rev, input:solve(views) };
      if (count > 1) assert.throws(() => game.actions.unlock(r,r.players[(i+1)%count],data));
      game.actions.unlock(r,op,data);
      assert.throws(() => game.actions.unlock(r,op,data));
    }
    assert.equal(r.phase,'finished');
    assert.equal(game.winners(r).length,count);
    assert.equal(r.deadline,null);
    game.actions.reset(r,r.players[0],{rev:r.rev});
    game.actions.start(r,r.players[0],{rev:r.rev});
    assert.equal(r.round,1);
    assert.equal(r.escaped,false);
  }
});

test('El reloj y las penalizaciones son comunes, se conserva el control al quedar un único jugador', () => {
  const {game,r,p}=setup(2);
  const end=r.deadline;
  game.actions.hint(r,p,{rev:r.rev});
  assert.equal(r.deadline,end-20_000);
  const input = solve(r.players.map(q => game.state(r,q)));
  assert.deepEqual(game.state(r,p).hint,input.slice(0,1));
  assert.throws(() => game.actions.unlock(r,p,{rev:r.rev,input:['0']}));
  game.actions.unlock(r,p,{rev:r.rev,input:input.map(v => (v+1)%4)});
  assert.equal(r.deadline,end-35_000);
  p.online=false;
  const alone=game.state(r,r.players[1]);
  assert.ok(alone.panel);
  assert.deepEqual(solve([alone]),input);
  assert.ok(game.tick(r,r.deadline));
  assert.equal(game.tick(r,end),false);
  assert.deepEqual(game.winners(r),[]);
});

test('La victoria cooperativa desbloquea el marco, que se guarda y no puede falsificarse', async t => {
  const f=await fixture(t);
  const account=await profile(f,'Nora','🌙');
  const update={name:'Nora',avatar:'🐱',frame:'vault',backdrop:'polar'};
  await f.api('/profile','POST',update,account.token,400);
  const a=await f.peer('bite-escape',account), b=await f.peer('bite-escape');
  const {code}=await action(a,'create',{name:'Nora'});
  await action(b,'join',{name:'Biel',code});
  const ready=await state(a,s=>s.players.length===2);
  await action(a,'start',{rev:ready.rev});
  for(let n=1;n<=9;n++) {
    const views=await Promise.all([a,b].map(peer=>state(peer,s=>s.round===n && s.phase==='escape')));
    const op=views[0].panel ? a : b;
    await action(op,'unlock',{rev:views[0].rev,input:solve(views)});
  }
  await state(a,s=>s.phase==='finished' && s.won);
  await state(b,s=>s.phase==='finished' && s.won);
  const profileData=await f.api('/profile','GET',undefined,account.token);
  assert.deepEqual(milestones(profileData.stats).filter(item=>item.earned).map(item=>item.id),['bite','star','key']);
  await f.api('/profile','POST',update,account.token);
  await f.restart();
  const saved=await f.api('/profile','GET',undefined,account.token);
  for(const key of Object.keys(update)) assert.equal(saved[key],update[key]);
  await f.api('/profile','POST',{ ...update,frame:'crown' },account.token,400);
  await f.api('/profile','POST',{ ...update,backdrop:'evil' },account.token,400);
});

test('Los cierres no desbloquean logros y los eventos solo cuentan juegos diferentes', () => {
  assert.ok(milestones([{game:'orbit',played:4,wins:0,closed:4}]).every(m=>!m.earned));
  const winter=season(new Date(2026,11,24));
  assert.equal(winter.id,'snow');
  assert.equal(season(new Date(2027,0,6)).year,winter.year);
  assert.equal(season(new Date(2026,6,1)).id,'sun');
  assert.equal(season(new Date(2026,9,31)).id,'spooky');
  assert.equal(season(new Date(2026,4,10)),null);
  const data = new Map(), client = {get:key=>data.get(key), set:(key,value)=>data.set(key,value)};
  for(const game of ['orbit','orbit','codicia','spark']) trackFestival(client,game,winter);
  assert.equal([...data.values()][0].games.length,3);
});

test('Los cinco lectores pueden transmitir a la vez solo sus pistas al panel de esta prueba', () => {
  const {game,r,p}=setup(6);
  r.match = {id:'fuga'};
  const data = {match:'fuga', round:1, rev:r.rev};
  assert.throws(() => game.actions.transmit(r,p,data));
  assert.throws(() => game.actions.transmit(r,r.players[1],{...data, round:2}));
  for (const q of r.players.slice(1)) game.actions.transmit(r,q,data);
  assert.throws(() => game.actions.transmit(r,r.players[1],data));
  const received = game.state(r,p).strips;
  assert.ok(received.every(strip => strip.shared && Number.isInteger(strip.value)));
  assert.equal(game.state(r,r.players[2]).strips.filter(s => s.value != null).length,1);
  game.actions.unlock(r,p,{rev:r.rev,input:received.map(s => s.value)});
  assert.throws(() => game.actions.transmit(r,p,data));
  const receiver = () => game.state(r,r.players[1]);
  assert.ok(receiver().strips.every(s => !s.shared && s.value == null));
  assert.equal(receiver().legend, undefined);
  const info = {match:'fuga', round:2, rev:r.rev};
  game.actions.transmit(r,r.players[2],info);
  assert.equal(receiver().manual,true);
  assert.equal(receiver().legend, undefined);
  game.actions.transmit(r,r.players[3],info);
  assert.deepEqual(receiver().legend,game.state(r,r.players[3]).legend);
});

test('Los tres prismas se resuelven desde las vistas de 1–6 jugadores y protegen el resto del capítulo', () => {
  for (let count=1;count<=6;count++) {
    const {game,r}=setup(count,true);
    r.match={id:'noche'};
    for (let round=1;round<=9;round++) {
      const current = () => r.players.map(player=>game.state(r,player));
      const data = {round,match:r.match.id,rev:r.rev};
      const op = r.players[(round-1)%count];
      if (round%3===1) {
        const { seal }=game.state(r,op);
        assert.equal(seal.faces.length,4+2*((round-1)/3));
        assert.ok(current().every(s=>!s.panel && !s.strips && !s.legend));
        const keeper = r.players.find(q=>q.id===seal.keeper);
        const runes = game.state(r,keeper).seal.runes;
        assert.equal(new Set(runes).size,seal.count);
        assert.throws(()=>game.actions.hint(r,op,data));
        assert.throws(()=>game.actions.unlock(r,op,{...data,input:runes}));
        if (count>1) {
          assert.equal(seal.runes,undefined);
          assert.throws(()=>game.actions.inspect(r,keeper,{...data,input:runes}));
          game.actions.transmit(r,keeper,{...data,seal:true});
          assert.deepEqual(game.state(r,op).seal.runes,runes);
        }
        const before = r.deadline;
        const wrong = [seal.faces.find(f=>!runes.includes(f)),...runes.slice(1)];
        game.actions.inspect(r,op,{...data,input:wrong});
        assert.equal(r.deadline,before-10000);
        assert.throws(()=>game.actions.inspect(r,op,{...data,input:wrong}));
        game.actions.inspect(r,op,{...data,rev:r.rev,input:runes});
        assert.throws(()=>game.actions.inspect(r,op,{...data,rev:r.rev,input:runes}));
        if (count>1) assert.throws(()=>game.actions.transmit(r,keeper,{...data,seal:true}));
      }
      const views=current();
      const answer=solve(views);
      const rev=r.rev;
      if (count>1) {
        const reader = r.players[round%count];
        game.actions.transmit(r,reader,{...data,rev});
      }
      game.actions.unlock(r,op,{...data,rev,input:answer});
    }
    assert.equal(r.phase,'finished');
    assert.equal(r.escaped,true);
    assert.equal(r.mistakes,3);
  }
});

test('Desconectar a un lector no le quita el turno al operador y una ayuda no agota el reloj', () => {
  const {game,r,p}=setup(4);
  const views=()=>r.players.map(q=>game.state(r,q));
  game.actions.unlock(r,p,{rev:r.rev,input:solve(views())});
  const operator=r.players[1], before=game.state(r,operator);
  p.online=false;
  assert.equal(game.state(r,operator).operator,operator.id);
  assert.throws(()=>game.actions.hint(r,operator,{rev:r.rev},before.deadline-20000));
  assert.equal(game.state(r,operator).deadline,before.deadline);
  assert.equal(r.hints,0);
});

test('El prisma y el panel colaborativo solo retransmiten selecciones autorizadas y de la ronda actual',async t=>{
  const f=await fixture(t);
  const connect=()=>f.peer('bite-escape',null,null,'es',{prism:true});
  const a=await connect(), b=await connect();
  const {code}=await action(a,'create',{name:'Ana'});
  await action(b,'join',{code,name:'Pau'});
  const room=await state(a,s=>s.players.length===2);
  await action(a,'start',{rev:room.rev,expedition:true});
  const scene=await state(a,s=>s.seal);
  const clue=await state(b,s=>s.seal);
  const {match,round}=scene;
  const rune=clue.seal.runes[0];
  const next=peer=>new Promise((resolve,reject)=>{
    const wait=setTimeout(()=>reject(Error('Sin eco')),1800);
    peer.once('instrument',data=>{clearTimeout(wait);resolve(data)});
  });
  const reply=next(a);
  b.emit('instrument',{match,round,rune,extra:'ignored'});
  assert.deepEqual(await reply,{match,round,reader:clue.me,operator:scene.me,rune});
  await action(a,'inspect',{rev:scene.rev,input:[rune]});
  const map=await state(a,s=>s.panel);
  const other=await state(b,s=>s.strips);
  const input=solve([map,other]).slice(0,2);
  const echo=next(b);
  a.emit('instrument',{match,round,input,extra:'ignored'});
  assert.deepEqual(await echo,{match,round,input,operator:scene.me});
  assert.equal(a.state.rev,map.rev);
});
