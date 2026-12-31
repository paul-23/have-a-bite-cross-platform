const {randomUUID,randomInt}=require('node:crypto');
const colors=['red','green','blue','yellow','wild'];
const match=(a,b)=>a===b||a==='wild'||b==='wild';
const fail=m=>{throw Error(m)};
function deck(){const d=[];const add=(type,color,n)=>{for(let i=0;i<n;i++)d.push({id:randomUUID(),type,color})};for(const c of colors){add('organ',c,c==='wild'?1:5);add('virus',c,c==='wild'?1:4);add('medicine',c,4)}for(const [t,n] of Object.entries({transplant:2,thief:3,contagion:3,glove:1,error:1}))add(t,'purple',n);for(let i=d.length-1;i>0;i--){const j=randomInt(i+1);[d[i],d[j]]=[d[j],d[i]]}return d}
const healthy=p=>p.body.filter(o=>!o.layers.some(c=>c.type==='virus')).length;
function draw(r,p){while(p.hand.length<3){if(!r.deck.length)r.deck=r.discard.splice(0).reverse();if(!r.deck.length)break;p.hand.push(r.deck.pop())}}
function start(r){if(r.players.length<2)fail('Se necesitan dos jugadores.');r.deck=deck();r.discard=[];r.players.forEach(p=>{p.body=[];p.hand=[];draw(r,p)});r.turn=0;r.phase='play';r.winners=[];r.log='Comienza la partida.';r.seq=0;r.last=null}
function advance(r){r.winners=r.players.filter(p=>healthy(p)>=4).map(p=>p.id);if(r.winners.length){r.phase='finished';return}for(let i=0;i<r.players.length;i++){r.turn=(r.turn+1)%r.players.length;const p=r.players[r.turn];if(p.hand.length)return;draw(r,p);r.last?.skipped.push(p.id);r.log+=' · '+p.name+' roba y pierde su turno.'}}
function acceptsLayer(organ, card) {
  const layer = organ.layers[0];
  const neutralizing = layer && layer.type !== card.type;
  // A multicolor vaccine never makes a colored organ vulnerable to off-color viruses.
  const color = neutralizing && (card.type === 'medicine' || organ.color === 'wild')
    ? layer.color : organ.color;
  return match(card.color, color);
}
function targets(r,p,c){const all=r.players.flatMap(q=>q.body.map(o=>({q,o})));const safe=all.filter(({o})=>o.layers.length<2);const ref=({q,o})=>({player:q.id,organ:o.id});const out=[];const add=(label,data={})=>out.push({label,...data});if(c.type==='organ'){if(!p.body.some(o=>o.color===c.color))add('Añadir a mi cuerpo');}else if(c.type==='virus'||c.type==='medicine'){for(const x of safe)if(acceptsLayer(x.o,c))add(x.q.name,{a:ref(x)})}else if(c.type==='thief'){for(const x of safe)if(x.q!==p&&!p.body.some(o=>o.color===x.o.color))add(x.q.name,{a:ref(x)})}else if(c.type==='transplant'){for(let i=0;i<safe.length;i++)for(let j=i+1;j<safe.length;j++){const a=safe[i],b=safe[j];if(a.q===b.q)continue;if(a.q.body.some(o=>o!==a.o&&o.color===b.o.color)||b.q.body.some(o=>o!==b.o&&o.color===a.o.color))continue;add(a.q.name+' ↔ '+b.q.name,{a:ref(a),b:ref(b)})}}else if(c.type==='error'){for(const q of r.players)if(q!==p)add(q.name,{player:q.id})}else if(c.type==='glove')add('Todos los rivales');else if(c.type==='contagion'){const sources=p.body.filter(o=>o.layers[0]?.type==='virus');const dest=all.filter(x=>x.q!==p&&!x.o.layers.length);let best=[];const plans=[];function walk(i,used,moves){if(i===sources.length){if(moves.length>best.length){best=moves;plans.length=0}if(moves.length===best.length&&moves.length&&plans.length<300)plans.push(moves);return}walk(i+1,used,moves);for(const x of dest)if(!used.has(x.o.id)&&match(sources[i].layers[0].color,x.o.color)){const next=new Set(used);next.add(x.o.id);walk(i+1,next,[...moves,{from:sources[i].id,to:ref(x)}])}}walk(0,new Set(),[]);for(const moves of plans)add('Transferir '+moves.length+' virus',{moves})}return out}
// Lo que acaba de pasar, para que cada pantalla lo anime y lo cuente con sus palabras.
function tell(r, p, effect, data) {
  r.last = { by: p.id, effect, skipped: [], ...data };
}
function play(r, p, id, index) {
  if (r.phase !== 'play' || r.players[r.turn] !== p) fail('No es tu turno.');
  const c = p.hand.find(item => item.id === id);
  if (!c) fail('Carta inválida.');
  const t = targets(r, p, c)[index];
  if (!t) fail('Jugada no válida.');
  const get = ref => {
    const q = r.players.find(item => item.id === ref.player);
    return [q, q.body.find(item => item.id === ref.organ)];
  };
  const told = { card: { id: c.id, type: c.type, color: c.color } };
  let effect;
  p.hand = p.hand.filter(item => item !== c);
  if (c.type === 'organ') {
    p.body.push({ ...c, layers: [] });
    effect = 'place';
    told.a = { player: p.id, organ: c.id, color: c.color };
  } else if (c.type === 'virus' || c.type === 'medicine') {
    const [q, o] = get(t.a), layer = o.layers[0];
    told.a = { player: q.id, organ: o.id, color: o.color };
    if (layer && layer.type !== c.type) {
      r.discard.push(layer, c);
      o.layers = [];
      effect = c.type === 'virus' ? 'unvaccine' : 'cure';
      told.layer = layer.color;
    } else if (layer && c.type === 'virus') {
      q.body = q.body.filter(item => item !== o);
      const { layers, ...base } = o;
      r.discard.push(base, ...layers, c);
      effect = 'destroy';
    } else {
      o.layers.push(c);
      effect = c.type === 'virus' ? 'infect' : o.layers.length === 2 ? 'immune' : 'vaccine';
    }
  } else {
    r.discard.push(c);
    if (c.type === 'thief') {
      const [q, o] = get(t.a);
      q.body = q.body.filter(item => item !== o);
      p.body.push(o);
      effect = 'steal';
      told.a = { player: q.id, organ: o.id, color: o.color };
    }
    if (c.type === 'transplant') {
      const [a, x] = get(t.a), [b, y] = get(t.b);
      a.body[a.body.indexOf(x)] = y;
      b.body[b.body.indexOf(y)] = x;
      effect = 'swap';
      told.a = { player: a.id, organ: x.id, color: x.color };
      told.b = { player: b.id, organ: y.id, color: y.color };
    }
    if (c.type === 'error') {
      const q = r.players.find(item => item.id === t.player);
      [p.body, q.body] = [q.body, p.body];
      effect = 'beds';
      told.player = q.id;
    }
    if (c.type === 'glove') {
      for (const q of r.players) if (q !== p) r.discard.push(...q.hand.splice(0));
      effect = 'quarantine';
    }
    if (c.type === 'contagion') {
      told.moves = t.moves.map(move => {
        const o = p.body.find(item => item.id === move.from), [q, dest] = get(move.to), layer = o.layers.pop();
        dest.layers.push(layer);
        return { from: o.id, layer: layer.color, to: { player: q.id, organ: dest.id, color: dest.color } };
      });
      effect = 'sneeze';
    }
  }
  tell(r, p, effect, told);
  r.log = p.name + ' ha jugado ' + c.type;
  r.seq++;
  draw(r, p);
  advance(r);
}
function discard(r,p,ids){if(r.phase!=='play'||r.players[r.turn]!==p)fail('No es tu turno.');if(!Array.isArray(ids)||!ids.length||ids.some(id=>!p.hand.some(c=>c.id===id)))fail('Selecciona cartas válidas.');const set=new Set(ids);r.discard.push(...p.hand.filter(c=>set.has(c.id)));p.hand=p.hand.filter(c=>!set.has(c.id));draw(r,p);tell(r,p,'discard',{count:set.size});r.log=p.name+' ha descartado '+set.size+' carta(s).';r.seq++;advance(r)}
module.exports={deck,start,play,discard,targets,healthy,draw};
