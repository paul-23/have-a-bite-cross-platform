const {test}=require('node:test'),assert=require('node:assert/strict'),{Game,norm,valid}=require('../../platform/engines/stop/game'),{problem,same}=require('../../platform/engines/stop/words');
function setup(n=3){const g=new Game(),{r,p}=g.create('Ana');for(let i=1;i<n;i++)g.join(r.code,'Jugador '+i);g.configure(r,p,{categories:['Uno','Dos','Tres'],rounds:2});g.start(r,p);return {g,r,p}}
function fill(g,r,p,words){words.forEach((text,index)=>g.answer(r,p,{round:r.round,index,text}))}
test('normalización y letra',()=>{assert.equal(norm(' ÁRBOL '),'arbol');assert.equal(norm('Ñ'),'ñ');assert.equal(valid('123','A'),false);assert.equal(valid('Árbol','A'),true)});
test('códigos y sesiones privadas',()=>{const g=new Game(),a=g.create('Ana'),b=g.create('Beto');assert.notEqual(a.r.code,b.r.code);assert.equal(g.resume(a.r.code,a.p.token).p,a.p);assert.throws(()=>g.resume(a.r.code,b.p.token))});
test('solo anfitrión configura',()=>{const g=new Game(),{r,p}=g.create('Ana'),b=g.join(r.code,'Beto').p;assert.throws(()=>g.configure(r,b,{rounds:3}));assert.throws(()=>g.configure(r,p,{categories:['Uno','uno']}))});
test('manos privadas y stop incompleto',()=>{const {g,r,p}=setup();fill(g,r,p,[r.letter+'na']);assert.throws(()=>g.stop(r,p,{round:r.round}));assert.equal(g.state(r,r.players[1]).answers[0],'');assert.deepEqual(g.state(r,r.players[1]).entries,[])});
test('stop y puntuación repetida',()=>{const {g,r,p}=setup(),l=r.letter;fill(g,r,p,[l+'na',l+'no',l+'ne']);fill(g,r,r.players[1],[l+'na',l+'ta','']);g.stop(r,p,{round:r.round});assert.equal(r.phase,'review');for(const x of r.players)g.vote(r,x,{round:r.round,reject:[]});assert.equal(p.score,25);assert.equal(r.players[1].score,15);assert.equal(r.phase,'results');const old=r.letter;g.next(r,p);assert.notEqual(r.letter,old)});
test('mayoría estricta y autovoto',()=>{const {g,r,p}=setup(),l=r.letter;fill(g,r,p,[l+'na',l+'no',l+'ne']);g.stop(r,p,{round:r.round});const id=r.entries[0].id;g.vote(r,p,{round:r.round,reject:[id]});assert.deepEqual(r.ballots[p.id],[]);g.vote(r,r.players[1],{round:r.round,reject:[id]});g.vote(r,r.players[2],{round:r.round,reject:[id]});assert.equal(p.score,20)});
test('el reloj cierra la escritura y la revisión espera a todos',()=>{const {g,r,p}=setup();r.settings.rounds=1;assert.equal(g.tick(r,r.deadline),true);assert.equal(r.phase,'review');assert.equal(r.deadline,null);assert.equal(g.tick(r,Date.now()+3600000),false);for(const x of r.players)g.vote(r,x,{round:r.round,reject:[]});assert.equal(r.phase,'finished');g.restart(r,p);assert.equal(r.phase,'lobby')});
test('sin límite de escritura, el primero en completar puede decir alto',()=>{const g=new Game(),{r,p}=g.create('Ana');const rival=g.join(r.code,'Beto').p;g.configure(r,p,{categories:['Uno','Dos','Tres'],timed:false});g.configure(r,p,{seconds:75});assert.deepEqual([r.settings.seconds,r.settings.timed],[75,false]);g.start(r,p);assert.equal(r.deadline,null);assert.equal(g.tick(r,Date.now()+3600000),false);assert.throws(()=>g.stop(r,p,{round:r.round}),/Completa/);fill(g,r,rival,['no']);fill(g,r,p,['na','ne','ni'].map(word=>r.letter+word));g.stop(r,p,{round:r.round});assert.equal(r.stopper,'Ana');assert.equal(r.phase,'review');assert.throws(()=>g.stop(r,rival,{round:r.round}),/terminado/)});
test('una revisión antigua con plazo vencido acepta los votos pendientes',()=>{const {g,r,p}=setup(2);g.review(r);r.deadline=Date.now()-1;assert.equal(g.tick(r),false);g.vote(r,p,{round:r.round,reject:[]});assert.equal(r.phase,'review');g.vote(r,r.players[1],{round:r.round,reject:[]});assert.equal(r.phase,'results')});
test('desconexión permanente transfiere anfitrión',()=>{const {g,r,p}=setup();g.leave(r,p);assert.equal(r.host,r.players[0].id);g.leave(r,r.players[0]);assert.equal(r.phase,'lobby')});
test('bonus opcional y respuestas inválidas',()=>{const {g,r,p}=setup();r.settings.bonus=true;fill(g,r,p,[r.letter+'na','123','']);g.review(r);g.finish(r);assert.equal(p.score,20);assert.equal(r.results.filter(x=>x.player===p.id&&x.points===0).length,2)});
test('voto repetido y ronda antigua rechazados',()=>{const {g,r,p}=setup();assert.throws(()=>g.answer(r,p,{round:0,index:0,text:'A'}));g.review(r);g.vote(r,p,{round:r.round,reject:[]});assert.throws(()=>g.vote(r,p,{round:r.round,reject:[]}))});
test('las tildes y los signos no estropean una palabra buena',()=>{
  for(const text of ['Árbol','a\u0301rbol','¡Avatar!','¿Aló?','«Amélie»','"Alien"','...Antena','(Avión)','#Amor','Ánimo, amigo','AC/DC','Al·lèrgia','A-ha','Adán & Eva','Alien 3','101 ánades','🐝 Abeja','Amor 💜'])assert.equal(problem(text,'A'),null,text);
  assert.equal(problem('Çelik','C'),null);assert.equal(problem('Niño','N'),null);
});
test('cuenta la primera letra, no el signo que haya delante',()=>{
  for(const text of ['¡Barco!','3 barcos'])assert.equal(problem(text,'A'),'letter',text);
  assert.equal(problem('Ñandú','N'),'letter');
  // Los signos solos no son todavía una palabra: ni avisan ni valen.
  for(const text of ['','   ','¡','¿«','123','!!!','—','💜'])assert.equal(problem(text,'A'),'empty',text);
  assert.equal(valid('¡','A'),false);
});
test('una sola letra no vale aunque se repita o lleve signos',()=>{
  for(const text of ['A','á','¡A!','A.','a 7','Aaaa','A-Á'])assert.equal(problem(text,'A'),'short',text);
  const {g,r,p}=setup(),l=r.letter;fill(g,r,p,[l,l+'no',l+'ne']);
  assert.equal(g.state(r,r.players[1]).players[0].filled,2);
  assert.throws(()=>g.stop(r,p,{round:r.round}),/Completa/);
  fill(g,r,p,['¡'+l+'na!']);assert.equal(g.state(r,p).players[0].filled,3);
  g.stop(r,p,{round:r.round});assert.equal(r.phase,'review');
});
test('la misma palabra con otros signos o tildes se reparte los puntos',()=>{
  assert.equal(same('¡Coca-Cola!'),same('coca cola'));assert.equal(same('Árbol.'),same('arbol'));
  assert.notEqual(same('Alien'),same('Alien 3'));assert.notEqual(same('Año'),same('Ano'));
  const {g,r,p}=setup(2),l=r.letter;fill(g,r,p,['¡'+l+'árbol!']);fill(g,r,r.players[1],[l+'arbol']);
  g.review(r);for(const x of r.players)g.vote(r,x,{round:r.round,reject:[]});
  assert.deepEqual(r.players.map(x=>x.score),[5,5]);
});
test('una ronda empezada con la versión anterior conserva su marcador',()=>{
  const {g,r,p}=setup();p.answers=[r.letter+'na','',''];delete p.filled;assert.equal(g.state(r,p).players[0].filled,1);
});
test('¡alto! entrega todas las respuestas de golpe: lo que se ve es lo que se revisa',()=>{const {g,r,p}=setup(),l=r.letter;fill(g,r,p,[l+'na',l+'no','']);
 // La última letra aún no había salido cuando se pulsa ¡alto!: viaja con la propia orden.
 g.stop(r,p,{round:r.round,answers:[l+'na',l+'no',l+'necesito escribir esto entero']});assert.equal(r.phase,'review');
 assert.deepEqual(r.entries.filter(e=>e.player===p.id).map(e=>e.text),[l+'na',l+'no',l+'necesito escribir esto entero']);
 assert.throws(()=>g.answer(r,p,{round:r.round,answers:['a','b']}),/no válida/)});
test('lo que otra persona escribía al cantar ¡alto! llega a la revisión si entra a tiempo',()=>{const {g,r,p}=setup(),l=r.letter,rival=r.players[1];
 fill(g,r,p,[l+'na',l+'no',l+'ne']);g.answer(r,rival,{round:r.round,answers:[l+'ar','','']});g.stop(r,p,{round:r.round});const closed=r.closedAt;
 g.answer(r,rival,{round:r.round,answers:[l+'arco',l+'oso','']},closed+400);
 assert.deepEqual(r.entries.filter(e=>e.player===rival.id).map(e=>[e.text,e.valid]),[[l+'arco',true],[l+'oso',true],['',false]]);
 assert.throws(()=>g.answer(r,rival,{round:r.round,answers:[l+'x','','']},closed+5000),/terminado/);
 g.vote(r,p,{round:r.round,reject:[]});assert.throws(()=>g.answer(r,rival,{round:r.round,answers:[l+'y','','']},closed+100),/terminado/)});
