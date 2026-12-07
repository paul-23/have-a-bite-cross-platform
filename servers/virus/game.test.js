const test=require('node:test'),assert=require('node:assert/strict'),g=require('./game');
test('mazo y reparto',()=>{assert.equal(g.deck().length,68);const r={players:[{id:'a'},{id:'b'}]};g.start(r);assert.equal(r.deck.length,62);assert.equal(r.players[0].hand.length,3)});
test('multicolor neutraliza la capa correcta',()=>{const p={id:'a',name:'A',hand:[],body:[]},q={id:'b',name:'B',hand:[],body:[{id:'o',type:'organ',color:'red',layers:[{type:'medicine',color:'wild'}]}]};assert.equal(g.targets({players:[p,q]},p,{type:'virus',color:'blue'}).length,1)});
test('descarte repone y pasa turno',()=>{const r={players:[{id:'a'},{id:'b'}]};g.start(r);const p=r.players[0];g.discard(r,p,[p.hand[0].id]);assert.equal(p.hand.length,3);assert.equal(r.turn,1)});
