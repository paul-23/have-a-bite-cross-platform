const {test}=require('node:test'),assert=require('node:assert/strict'),{Game,deck}=require('../../platform/engines/secuencia/game');
function setup(n=2){const g=new Game(),{r,p}=g.create('Uno');for(let i=1;i<n;i++)g.join(r.code,'Jugador '+i);g.start(r,p);return {g,r,p,q:r.players[1]}}
function ready(g,r){for(const p of r.players)g.ready(r,p)}
function play(g,r,p,card){g.play(r,p,{card,epoch:r.epoch})}
test('mazo único y completo',()=>assert.deepEqual(deck().sort((a,b)=>a-b),Array.from({length:100},(_,i)=>i+1)));
test('configuración oficial y manos privadas',()=>{for(const n of [2,3,4]){const {g,r,p}=setup(n);assert.equal(r.max,16-2*n);assert.equal(r.lives,n);assert.equal(r.stars,1);assert.equal(p.hand.length,1);assert.ok(g.state(r,p).players.every(x=>!('hand'in x)&&!('token'in x)))}});
test('sin turnos, orden y siguiente nivel',()=>{const {g,r,p,q}=setup();p.hand=[80];q.hand=[3];ready(g,r);play(g,r,q,3);play(g,r,p,80);assert.equal(r.phase,'level');g.next(r,p);assert.equal(p.hand.length,2);assert.equal(r.phase,'focus')});
test('varias cartas omitidas cuestan una vida',()=>{const {g,r,p,q}=setup();p.hand=[50,80];q.hand=[10,20,90];ready(g,r);play(g,r,p,50);assert.equal(r.lives,1);assert.deepEqual(r.discard,[10,20]);assert.deepEqual(q.hand,[90]);assert.equal(r.phase,'play');assert.equal(r.effect.type,'life');assert.throws(()=>play(g,r,p,80),/reanudará/);r.effect.until=0;play(g,r,p,80);assert.deepEqual(r.pile,[50,80])});
test('no se permite jugar otra carta ni eventos obsoletos',()=>{const {g,r,p}=setup();p.hand=[10,20];ready(g,r);assert.throws(()=>play(g,r,p,20));assert.throws(()=>g.play(r,p,{card:10,epoch:r.epoch-1}));assert.deepEqual(p.hand,[10,20])});
test('estrella unánime descarta hasta la mayor de las mínimas, inclusive',()=>{
 const {g,r,p,q}=setup(4), third=r.players[2], empty=r.players[3];
 p.hand=[40,50,69,90];q.hand=[55,56,71];third.hand=[70,80];empty.hand=[];
 ready(g,r);g.star(r,p,{epoch:r.epoch});g.vote(r,q,{epoch:r.epoch,yes:true});
 assert.equal(r.stars,1);g.vote(r,third,{epoch:r.epoch,yes:true});g.vote(r,empty,{epoch:r.epoch,yes:true});
 assert.equal(r.stars,0);assert.deepEqual(r.discard,[40,50,55,56,69,70]);
 assert.deepEqual(r.players.map(player=>player.hand),[[90],[71],[80],[]]);assert.equal(r.phase,'play');assert.equal(r.effect.type,'star');r.effect.until=0;play(g,r,q,71);assert.deepEqual(r.pile,[71]);
});
test('rechazar estrella no consume recurso',()=>{const {g,r,p,q}=setup();ready(g,r);g.star(r,p,{epoch:r.epoch});g.vote(r,q,{epoch:r.epoch,yes:false});assert.equal(r.stars,1);assert.equal(r.phase,'play')});
test('recompensas y límites',()=>{const {g,r}=setup();for(const [level,stars,lives] of [[2,2,2],[3,2,3],[5,3,3],[6,3,4],[8,3,4],[9,3,5]]){r.level=level;r.players.forEach(p=>p.hand=[]);g.complete(r);assert.equal(r.stars,stars);assert.equal(r.lives,lives)}});
test('modo ciego conserva recursos y oculta pila',()=>{const {g,r,p,q}=setup();r.phase='won';g.blind(r,p);p.hand=[90];q.hand=[10];ready(g,r);play(g,r,p,90);assert.deepEqual(g.state(r,q).pile,[null]);assert.equal(r.lives,2);play(g,r,q,10);assert.equal(r.lives,1);assert.equal(r.phase,'level');assert.deepEqual(g.state(r,q).pile,[90,10])});
test('desconexión pausa y sesión recuperable',()=>{const {g,r,p,q}=setup();ready(g,r);g.disconnect(r,q);assert.equal(r.phase,'focus');assert.equal(g.resume(r.code,q.token).p,q);assert.throws(()=>g.resume(r.code,'fake'));q.online=true;ready(g,r);assert.equal(r.phase,'play');g.leave(r,p);assert.equal(r.host,q.id);assert.equal(r.phase,'lobby')});
test('derrota y victoria',()=>{const {g,r,p,q}=setup();r.lives=1;p.hand=[90];q.hand=[10];ready(g,r);play(g,r,p,90);assert.equal(r.phase,'lost');g.start(r,p);r.level=r.max;p.hand=[10];q.hand=[20];ready(g,r);play(g,r,p,10);play(g,r,q,20);assert.equal(r.phase,'won')});

test('una estrella deja la mayor descartada sobre la mesa y conserva el historial jugado', () => {
 const {g,r,p,q}=setup();
 r.level=2;p.hand=[33,54,70];q.hand=[40,80];
 ready(g,r);play(g,r,p,33);
 g.star(r,p,{epoch:r.epoch});g.vote(r,q,{epoch:r.epoch,yes:true});
 assert.equal(g.state(r,p).tableCard,54);
 assert.deepEqual(g.state(r,p).discard,[40,54]);
 assert.deepEqual(g.state(r,p).pile,[33]);
 r.effect.until=0;
 play(g,r,p,70);
 assert.equal(g.state(r,p).tableCard,70);
 assert.deepEqual(g.state(r,p).pile,[33,70]);
});
