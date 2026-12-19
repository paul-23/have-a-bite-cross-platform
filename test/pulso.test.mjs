import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { parseDeepLink } from '../src/mobile-utils.js';

function setup(count = 2) {
  const game = createGames().pulso;
  const {r,p} = game.newRoom({name:'Alba'});
  for (let i=1;i<count;i++) game.joinRoom(r,{name:'Jugador '+i});
  const act = (event,data={},who=r.players[r.turn]) => game.actions[event](r,who,{rev:r.rev,...data});
  act('start',{},p);
  const view = (who=p) => game.state(r,who);
  return {game,r,p,act,view};
}
const card = (id,rank,suit=0) => ({id,rank,suit});
function prepare(count) {
  const table = setup(count);
  const {r,p} = table;
  r.colors = [0,1];
  r.tops = [card(80,4),card(81,6,1)];
  p.hand = [card(0,6),card(1,7,1),card(2,2)];
  return table;
}

test('Pulso: la mano, las opciones y el mazo son privados. El enlace apunta al juego.',()=>{
  const {r,p,act,view}=setup(8);
  assert.equal(view().stock,42);
  assert.equal(view().hand.length,6);
  assert.ok(view().tops.every(c => Number.isInteger(c.rank)));
  for(const other of view().players) {
    assert.equal(other.count,6);
    assert.ok(!('hand' in other || 'token' in other));
  }
  assert.equal(view().deck,undefined);
  assert.deepEqual(view(r.players[1]).options,{});
  assert.throws(()=>act('draw',{},r.players[1]),/turno/);
  assert.throws(()=>act('draw',{rev:r.rev-1},p),/mesa/);
  assert.throws(()=>act('play',{card:r.players[1].hand[0].id,lane:1}));
  assert.throws(()=>act('pass'));
  const origin='https://haveabiteplay.com';
  for(const path of ['/pulso/','/invite-pulso.html']) {
    assert.deepEqual(parseDeepLink(origin+path+'?room=ABC234',origin,{pulso:origin+'/pulso/'}),{game:'pulso',code:'ABC234'});
  }
});

test('Pulso: doble jugada solo en la pila opuesta y una vez por turno',()=>{
  const {r,p,act,view}=prepare();
  assert.deepEqual(view().options[0],[0,1]);
  act('play',{card:0,lane:0});
  assert.equal(r.bonus,1);
  assert.equal(r.turn,0);
  assert.equal(view().canPass,true);
  assert.throws(()=>act('draw'));
  assert.throws(()=>act('play',{card:2,lane:0}));
  act('play',{card:1,lane:1});
  assert.equal(r.turn,1);
  assert.equal(r.bonus,null);
  assert.equal(p.hand.length,1);
});

test('Pulso: se puede declinar la jugada extra y se omite si es imposible',()=>{
  const {act,r}=prepare();
  act('play',{card:0,lane:1});
  act('pass');
  assert.equal(r.turn,1);
  const t=prepare();
  t.p.hand.splice(1,1);
  t.act('play',{card:0,lane:0});
  assert.equal(t.r.turn,1);
});

test('Pulso: solo se puede echar la carta robada. Un robo incompatible cede el turno',()=>{
  const {act,r,view}=prepare();
  r.deck=[card(22,5,3),card(23,8,1)];
  act('draw');
  assert.equal(view().drawn,23);
  assert.equal(view(r.players[1]).drawn,null);
  assert.throws(()=>act('draw'));
  assert.throws(()=>act('play',{card:0,lane:1}));
  act('play',{card:23,lane:1});
  act('draw');
  assert.equal(r.turn,0);
  assert.equal(r.drawn,null);
});

test('Pulso: Giro, Salto, Aurora y Marea con reciclaje y sentido inverso',()=>{
  const {act,r,p}=prepare(3);
  p.hand=[card(3,'flip'),card(4,'skip')];
  r.players[2].hand=[card(5,'wave'),card(6,3)];
  r.players[1].hand=[card(7,'dawn',null),card(8,3)];
  r.deck=[];
  act('play',{card:3,lane:0});
  assert.equal(r.turn,2);
  assert.equal(r.direction,-1);
  act('play',{card:5,lane:0});
  assert.equal(r.turn,1);
  assert.equal(r.players[1].hand.length,4);
  assert.equal(r.used.length,0);
  assert.deepEqual(r.tops.map(c=>c.id),[5,81]);
  assert.throws(()=>act('play',{card:7,lane:1,color:4}));
  act('play',{card:7,lane:1,color:3});
  assert.equal(r.colors[1],3);
  p.hand.push(card(9,8));
  act('play',{card:4,lane:0});
  assert.equal(r.turn,1);
});

test('Pulso: Salto devuelve el turno a dos, victoria y revancha sin restos',()=>{
  const {game,r,act,p,view}=prepare();
  p.hand=[card(1,'skip'),card(2,8)];
  act('play',{card:1,lane:0});
  assert.equal(r.turn,0);
  act('play',{card:2,lane:0});
  assert.equal(r.phase,'finished');
  assert.deepEqual(game.winners(r),[p.id]);
  assert.throws(()=>act('draw'));
  act('reset');
  assert.ok(!view().hand);
  act('start');
  assert.equal(p.hand.length,6);
  assert.equal(r.used.length,0);
  assert.equal(r.winner,null);
});

test('Pulso: partidas completas de 2 a 8 jugadores conservan las 92 cartas',()=>{
  for (let count=2;count<=8;count++) {
    const {r,act,view}=setup(count);
    for(let i=0;r.phase==='play' && i<1500;i++){
      const s=view(r.players[r.turn]);
      const move=s.hand.find(c=>s.options[c.id].length);
      if(move) act('play',{card:move.id,lane:s.options[move.id][0],color:i%4});
      else act(s.canDraw?'draw':'pass');
      const cards=[...r.deck,...r.tops,...r.used,...r.players.flatMap(p=>p.hand)];
      assert.equal(cards.length,92);
      assert.equal(new Set(cards.map(c=>c.id)).size,92);
    }
    assert.equal(r.phase,'finished');
  }
});
