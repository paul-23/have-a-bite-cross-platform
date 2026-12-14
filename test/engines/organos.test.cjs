const test=require('node:test'),assert=require('node:assert/strict'),g=require('../../platform/engines/organos/game');
test('mazo y reparto',()=>{assert.equal(g.deck().length,68);const r={players:[{id:'a'},{id:'b'}]};g.start(r);assert.equal(r.deck.length,62);assert.equal(r.players[0].hand.length,3)});
test('una vacuna multicolor conserva el color del órgano al elegir objetivos', () => {
  const vaccine = {id:'m', type:'medicine', color:'wild'};
  const organ = {id:'o', type:'organ', color:'red', layers:[vaccine]};
  const blue = {id:'v1', type:'virus', color:'blue'};
  const red = {id:'v2', type:'virus', color:'red'};
  const wild = {id:'v3', type:'virus', color:'wild'};
  const a = {id:'a', name:'Ana', body:[], hand:[blue, red, wild]};
  const b = {id:'b', name:'Beto', body:[organ], hand:[{id:'other'}]};
  const room = {players:[a, b], phase:'play', turn:0, seq:0, deck:[{id:'draw'}], discard:[]};
  assert.deepEqual(g.targets(room, a, blue), []);
  assert.throws(() => g.play(room, a, blue.id, 0), /no válida/);
  assert.deepEqual(organ.layers, [vaccine]);
  assert.equal(g.targets(room, a, wild).length, 1);
  assert.equal(g.targets(room, a, red).length, 1);
  g.play(room, a, red.id, 0);
  assert.deepEqual(organ.layers, []);
  assert.deepEqual(room.discard, [vaccine, red]);
});

test('ningún virus puede atacar un órgano inmune aunque se fuerce la jugada', () => {
  const medicines = [{type:'medicine', color:'red'}, {type:'medicine', color:'wild'}];
  const organ = {id:'immune', type:'organ', color:'red', layers:[...medicines]};
  const hand = ['red', 'green', 'blue', 'yellow', 'wild'].map(color => ({id:color, type:'virus', color}));
  const a = {id:'a', name:'Ana', body:[], hand};
  const b = {id:'b', name:'Beto', body:[organ], hand:[]};
  const room = {players:[a, b], phase:'play', turn:0, deck:[], discard:[]};
  for (const virus of hand) {
    assert.deepEqual(g.targets(room, a, virus), []);
    assert.throws(() => g.play(room, a, virus.id, 0), /no válida/);
  }
  assert.deepEqual(organ.layers, medicines);
  assert.equal(a.hand.length, 5);
  assert.deepEqual(room.discard, []);
});

test('en un órgano multicolor vacunado se respeta el color de la medicina', () => {
  const organ = {id:'o', type:'organ', color:'wild', layers:[{type:'medicine', color:'green'}]};
  const a = {id:'a', body:[]};
  const b = {id:'b', name:'Beto', body:[organ]};
  const room = {players:[a, b]};
  assert.deepEqual(g.targets(room, a, {type:'virus', color:'blue'}), []);
  assert.equal(g.targets(room, a, {type:'virus', color:'green'}).length, 1);
  assert.equal(g.targets(room, a, {type:'virus', color:'wild'}).length, 1);
});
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
