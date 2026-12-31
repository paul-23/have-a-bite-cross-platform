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

const card = (type, color = 'purple') => ({ id: Math.random().toString(36).slice(2), type, color });
const organ = (color, ...layers) => ({ ...card('organ', color), layers });
// Una mesa con la carta que se va a jugar en la mano de Ana.
function table(played, mine, theirs, others = []) {
  const a = { id: 'a', name: 'Ana', body: mine, hand: [played] }, b = { id: 'b', name: 'Beto', body: theirs, hand: [card('thief')] };
  const c = { id: 'c', name: 'Cloe', body: others, hand: [card('error')] };
  const r = { players: [a, b, c], phase: 'play', turn: 0, seq: 0, discard: [], deck: Array.from({ length: 12 }, () => card('medicine', 'red')) };
  return { r, a, b, c };
}

test('cada jugada cuenta qué ha pasado, a quién y con qué carta', () => {
  const virus = card('virus', 'red'), medicine = card('medicine', 'red');
  for (const [played, layers, effect, left] of [
    [virus, [], 'infect', 1], [virus, [card('virus', 'wild')], 'destroy', null], [virus, [card('medicine', 'red')], 'unvaccine', 0],
    [medicine, [card('virus', 'red')], 'cure', 0], [medicine, [], 'vaccine', 1], [medicine, [card('medicine', 'red')], 'immune', 2]
  ]) {
    const target = organ('red', ...layers), { r, a, b } = table(played, [], [target]);
    g.play(r, a, played.id, 0);
    assert.equal(r.last.effect, effect);
    assert.equal(r.last.by, 'a');
    assert.deepEqual(r.last.a, { player: 'b', organ: target.id, color: 'red' });
    assert.deepEqual(r.last.card, { id: played.id, type: played.type, color: 'red' });
    assert.equal(b.body[0]?.layers.length ?? null, left);
  }
  const own = card('organ', 'blue'), placed = table(own, [], []);
  g.play(placed.r, placed.a, own.id, 0);
  assert.deepEqual([placed.r.last.effect, placed.r.last.a], ['place', { player: 'a', organ: own.id, color: 'blue' }]);
});

test('las cartas especiales hacen lo de siempre y lo cuentan', () => {
  const loot = organ('red'), theft = card('thief'), stolen = table(theft, [], [loot]);
  g.play(stolen.r, stolen.a, theft.id, 0);
  assert.equal(stolen.r.last.effect, 'steal');
  assert.equal(stolen.r.last.a.player, 'b');
  assert.deepEqual([stolen.a.body, stolen.b.body], [[loot], []]);

  const x = organ('red'), y = organ('blue'), swap = card('transplant'), swapped = table(swap, [x], [y]);
  g.play(swapped.r, swapped.a, swap.id, 0);
  assert.equal(swapped.r.last.effect, 'swap');
  assert.deepEqual([swapped.r.last.a.organ, swapped.r.last.b.organ], [x.id, y.id]);
  assert.deepEqual([swapped.a.body, swapped.b.body], [[y], [x]]);

  const sick = organ('green', card('virus', 'green')), clean = organ('green'), sneeze = card('contagion'), spread = table(sneeze, [sick], [clean]);
  g.play(spread.r, spread.a, sneeze.id, 0);
  assert.equal(spread.r.last.effect, 'sneeze');
  assert.deepEqual(spread.r.last.moves, [{ from: sick.id, layer: 'green', to: { player: 'b', organ: clean.id, color: 'green' } }]);
  assert.deepEqual([sick.layers.length, clean.layers.length], [0, 1]);

  const beds = card('error'), immune = organ('yellow', card('medicine', 'yellow'), card('medicine', 'yellow')), crossed = table(beds, [], [immune]);
  g.play(crossed.r, crossed.a, beds.id, 0);
  assert.deepEqual([crossed.r.last.effect, crossed.r.last.player], ['beds', 'b']);
  assert.deepEqual([crossed.a.body, crossed.b.body], [[immune], []]);
});

test('la cuarentena dice a quién le cuesta el turno y descartar no enseña las cartas', () => {
  const glove = card('glove'), { r, a, b, c } = table(glove, [], []);
  g.play(r, a, glove.id, 0);
  assert.equal(r.last.effect, 'quarantine');
  assert.deepEqual(r.last.skipped, ['b', 'c']);
  assert.equal(r.players[r.turn], a);
  assert.deepEqual([b.hand.length, c.hand.length], [3, 3]);
  g.discard(r, a, a.hand.slice(0, 2).map(item => item.id));
  assert.deepEqual(r.last, { by: 'a', effect: 'discard', skipped: [], count: 2 });
});
