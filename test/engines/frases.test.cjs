const {test}=require('node:test');
const assert=require('node:assert/strict');
const {Game}=require('../../platform/engines/frases/game');
function setup(n=3,target=5){const g=new Game();const {r,p}=g.create('Uno',target);for(let i=1;i<n;i++)g.join(r.code,'Jugador '+i);g.start(r,p);return {g,r,p};}
const answer = (r, p) => ({ round: r.round, cardIds: p.hand.slice(0, r.blackCard.picks).map(card => card.id) });
function submit(g,r){for(const p of r.players)g.submit(r,p,answer(r,p));}
function vote(g,r){for(const [i,p] of r.players.entries())g.vote(r,p,{round:r.round,entryId:r.entries.find(e=>e.playerId===r.players[(i+1)%r.players.length].id).id});}
test('salas aisladas y códigos únicos',()=>{const g=new Game();const a=g.create('A',5),b=g.create('B',5);assert.notEqual(a.r.code,b.r.code);assert.equal(a.r.players.length,1);assert.throws(()=>g.join(a.r.code,'A'));});
test('12 jugadores, varias rondas, reposición, anonimato y empates',()=>{const {g,r,p}=setup(12,5);for(let round=1;round<=5;round++){assert.equal(r.round,round);assert.equal(new Set(r.players.flatMap(p=>p.hand.map(c=>c.id))).size,120);submit(g,r);assert.equal(r.phase,'vote');assert.ok(g.state(r,p).entries.every(e=>!('author'in e)));vote(g,r);assert.ok(r.players.every(p=>p.hand.length===10&&p.score===round));if(round<5)g.next(r,p);}assert.equal(r.phase,'finished');assert.equal(r.winners.length,12);g.restart(r,p);assert.equal(r.phase,'lobby');g.start(r,p);assert.equal(r.round,1);});
test('rechaza cartas ajenas, dobles envíos, autovotos y permisos',()=>{const {g,r,p}=setup();assert.throws(()=>g.submit(r,p,answer(r,r.players[1])));const d=answer(r,p);g.submit(r,p,d);assert.throws(()=>g.submit(r,p,d));for(const q of r.players.slice(1))g.submit(r,q,answer(r,q));assert.throws(()=>g.vote(r,p,{round:1,entryId:r.entries.find(e=>e.playerId===p.id).id}));assert.throws(()=>g.next(r,r.players[1]));});
test('salida durante votación elimina votos afectados y permite continuar',()=>{const {g,r,p}=setup(4);submit(g,r);const q=r.players[1];g.vote(r,p,{round:1,entryId:r.entries.find(e=>e.playerId===q.id).id});g.leave(r,q);assert.equal(r.votes.size,0);vote(g,r);assert.equal(r.phase,'results');assert.ok(r.players.every(p=>p.hand.length===10));});
test('salida con menos de tres termina sin bloquear',()=>{const {g,r,p}=setup();g.leave(r,p);assert.equal(r.phase,'finished');assert.notEqual(r.hostId,p.id);});
test('reconexión por token, configuración y cartas personalizadas',()=>{const g=new Game();const {r,p}=g.create('A',5);p.online=false;assert.equal(g.resume(r.code,p.token).p,p);assert.throws(()=>g.resume(r.code,'incorrecto'));g.configure(r,p,{targetScore:7,categories:['absurdo']});g.custom(r,p,{kind:'white',text:'Una respuesta personalizada'});assert.equal(r.custom.length,1);g.removeCustom(r,p,{index:0});assert.equal(r.custom.length,0);assert.equal(r.settings.targetScore,7);});
test('mazo reducido recicla sin perder cartas',()=>{const g=new Game();const {r,p}=g.create('A',20);g.join(r.code,'B');g.join(r.code,'C');g.configure(r,p,{targetScore:20,categories:['absurdo']});g.start(r,p);for(let i=0;i<20;i++){submit(g,r);vote(g,r);assert.ok(r.players.every(x=>x.hand.length===10));if(r.phase==='results')g.next(r,p);}assert.equal(r.phase,'finished');});

test('respuesta privada y límite de texto',()=>{const {Game}=require('../../platform/engines/frases/game');const g=new Game();const {r,p}=g.create('Uno',5);const q=g.join(r.code,'Dos').p;g.join(r.code,'Tres');assert.throws(()=>g.custom(r,p,{kind:'white',text:'a'.repeat(181)}));g.custom(r,p,{kind:'white',text:'a'.repeat(180)});g.start(r,p);const card=p.hand[0];g.submit(r,p,answer(r,p));assert.equal(g.state(r,p).private.submittedText,card.text);assert.equal(g.state(r,q).private.submittedText,null);assert.equal(g.state(r,q).entries.length,0);});
test('categorías al crear, cartas personalizadas filtradas y metadatos privados',()=>{const g=new Game();const {r,p}=g.create('A',5,['absurdo']);g.join(r.code,'B');g.join(r.code,'C');assert.deepEqual(r.settings.categories,['absurdo']);assert.throws(()=>g.create('X',5,[]));assert.throws(()=>g.custom(r,p,{kind:'white',text:'Carta de prueba',category:'invalida'}));const before=g.state(r,p).capacity;g.custom(r,p,{kind:'white',text:'Carta especial de fiesta',category:'fiesta'});assert.equal(g.state(r,p).capacity,before);g.custom(r,p,{kind:'white',text:'Carta especial absurda',category:'absurdo'});assert.equal(g.state(r,p).capacity,before+1);g.start(r,p);assert.equal(g.state(r,p).blackCard.category,'absurdo');assert.ok(g.state(r,p).private.hand.every(c=>['absurdo','*'].includes(c.category)));submit(g,r);assert.ok(g.state(r,p).entries.every(e=>['absurdo','*'].includes(e.category)),'«Toma dos tazas.» sale en todas las categorías');});
test('mazo fusionado sin duplicados normalizados',()=>{const data=require('../../platform/engines/frases/cards.json');for(const kind of ['black','white']){const keys=data[kind].map(c=>c.text.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim());assert.equal(new Set(keys).size,keys.length);assert.ok(data[kind].every(c=>c.category==='*'||data.categories.some(x=>x.id===c.category)));}});
test('formato inteligente y límite final de cartas',()=>{const format=require('../../platform/engines/frases/card-format');assert.equal(format('black','Mi secreto es'),'Mi secreto es ________.');assert.equal(format('black','¿Qué pasó?'),'¿Qué pasó?');assert.equal(format('black','Mi secreto es _ _ _.'),'Mi secreto es ________.');assert.equal(format('white','Una cosa.'),'Una cosa.');const g=new Game();const {r,p}=g.create('A',5);g.custom(r,p,{kind:'black',text:'Mi secreto es'});assert.equal(r.custom[0].text,'Mi secreto es ________.');assert.throws(()=>g.custom(r,p,{kind:'black',text:'x'.repeat(180)}));});
test('configuración parcial conserva reglas y valida cambios',()=>{const g=new Game();const {r,p}=g.create('A',5,['absurdo']);g.configure(r,p,{targetScore:9});assert.deepEqual(r.settings.categories,['absurdo']);g.configure(r,p,{categories:['negro']});assert.equal(r.settings.targetScore,9);assert.throws(()=>g.configure(r,p,{categories:[]}));assert.throws(()=>g.configure(r,p,{targetScore:21}));assert.equal(r.settings.targetScore,9);});


test('dos huecos conservan el orden y admiten un solo voto por respuesta', () => {
  const { g, r, p } = setup();
  r.black = [{ text: 'Primero ________, y después ________.', category: 'negro' }];
  g.round(r);
  const [first, second] = p.hand;
  assert.equal(g.state(r, p).blackCard.picks, 2);
  assert.throws(() => g.submit(r, p, { round: r.round, cardId: first.id }), /dos cartas/);
  assert.throws(() => g.submit(r, p, { round: r.round, cardIds: [first.id, first.id] }), /distintas/);
  g.submit(r, p, { round: r.round, cardIds: [second.id, first.id] });
  assert.deepEqual(g.state(r, p).private.submittedTexts, [second.text, first.text]);
  assert.deepEqual(g.state(r, r.players[1]).entries, []);
  for (const other of r.players.slice(1)) g.submit(r, other, answer(r, other));
  const view = g.state(r, p);
  assert.deepEqual(view.entries.find(entry => entry.id === view.private.ownEntryId).texts, [second.text, first.text]);
  vote(g, r);
  assert.ok(r.players.every(player => player.hand.length === 10));
});

test('cambiar cartas conserva la mano y limita cada ronda a dos', () => {
  const { g, r, p } = setup();
  const previous = p.hand.map(card => card.id);
  const exchange = (...cardIds) => g.exchange(r, p, { round: r.round, cardIds });
  assert.throws(() => exchange(previous[0], previous[0]), /distintas/);
  assert.throws(() => exchange(r.players[1].hand[0].id), /no válida/);
  exchange(previous[0]);
  exchange(previous[1]);
  assert.equal(p.hand.length, 10);
  assert.ok(p.hand.every(card => !previous.slice(0, 2).includes(card.id)));
  assert.equal(g.state(r, p).private.exchangesLeft, 0);
  assert.throws(() => exchange(previous[2]), /hasta dos/);
  submit(g, r);
  assert.throws(() => exchange(previous[3]), /Ronda/);
  vote(g, r);
  g.next(r, p);
  assert.equal(g.state(r, p).private.exchangesLeft, 2);
});
test('«Toma dos tazas.» entra en cualquier combinación de categorías',()=>{const g=new Game();for(const category of ['absurdo','negro','fiesta','picante','cotidiano']){const {r,p}=g.create('Uno',5,[category]);g.join(r.code,'Dos');g.join(r.code,'Tres');assert.ok(g.state(r,p).capacity>0);g.start(r,p);const all=[...r.white,...r.players.flatMap(x=>x.hand)].map(c=>c.text);assert.ok(all.includes('Toma dos tazas.'),category);g.rooms.delete(r.code);}});
