const test=require('node:test'),assert=require('node:assert/strict'),g=require('./game');
test('mazo y reparto',()=>{assert.equal(g.deck().length,68);const r={players:[{id:'a'},{id:'b'}]};g.start(r);assert.equal(r.deck.length,62);assert.equal(r.players[0].hand.length,3)});
test('multicolor neutraliza la capa correcta',()=>{const p={id:'a',name:'A',hand:[],body:[]},q={id:'b',name:'B',hand:[],body:[{id:'o',type:'organ',color:'red',layers:[{type:'medicine',color:'wild'}]}]};assert.equal(g.targets({players:[p,q]},p,{type:'virus',color:'blue'}).length,1)});
test('descarte repone y pasa turno',()=>{const r={players:[{id:'a'},{id:'b'}]};g.start(r);const p=r.players[0];g.discard(r,p,[p.hand[0].id]);assert.equal(p.hand.length,3);assert.equal(r.turn,1)});

test('la inmunidad protege al órgano individual y se conserva al intercambiar cuerpos', () => {
  const immune = {id:'immune', type:'organ', color:'red', layers:[{type:'medicine', color:'red'}, {type:'medicine', color:'wild'}]};
  const infected = {id:'infected', type:'organ', color:'green', layers:[{type:'virus', color:'wild'}]};
  const healthy = {id:'healthy', type:'organ', color:'blue', layers:[]};
  const error = {id:'error', type:'error', color:'purple'};
  const a = {id:'a', name:'Ana', body:[infected], hand:[error]};
  const b = {id:'b', name:'Beto', body:[immune, healthy], hand:[]};
  const room = {players:[a, b], phase:'play', turn:0, seq:0, deck:[], discard:[]};
  for (const type of ['virus','medicine','thief','transplant','contagion']) {
    const options = g.targets(room, a, {type, color:'wild'});
    assert.ok(options.length, type);
    assert.ok(options.every(option => option.a?.organ !== immune.id && option.b?.organ !== immune.id
      && !option.moves?.some(move => move.from === immune.id || move.to.organ === immune.id)), type);
  }
  assert.deepEqual(g.targets(room, a, error), [{label:'Beto', player:b.id}]);
  g.play(room, a, error.id, 0);
  assert.deepEqual(a.body, [immune, healthy]);
  assert.deepEqual(b.body, [infected]);
});
