const { randomInt, randomUUID, randomBytes } = require('node:crypto');
const data = require('./cards.json');
const formatCard = require('./card-format');
const categories = data.categories;
const clean = (x,n=180) => typeof x === 'string' ? x.trim().replace(/\s+/g,' ').slice(0,n) : '';
const shuffle = a => { a=[...a]; for(let i=a.length-1;i>0;i--){const j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]];}return a; };
const fail = message => { throw new Error(message); };
const canonical = s => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}_]+/gu,' ').trim();
const score = n => Number.isInteger(n) && n>=1 && n<=20 ? n : 5;
const ids = categories.map(c=>c.id);
const select = a => Array.isArray(a) ? [...new Set(a.filter(x=>ids.includes(x)))] : [...ids];
const translations = require('./translations.json');
// Las cartas de categoría «*» entran sea cual sea la combinación elegida.
const inPlay = (room, card) => card.category === '*' || room.settings.categories.includes(card.category);
function cardText(room, card) {
  const language = room.language === 'ca' ? 0 : room.language === 'en' ? 1 : -1;
  return translations[card.text]?.[language] ?? card.text;
}
function pool(room, kind) {
  const enabled = card => inPlay(room, card);
  const builtIn = data[kind].filter(enabled).map(card => ({ ...card, text: cardText(room, card) }));
  const custom = room.custom.filter(card => card.kind === kind && enabled(card));
  return [...builtIn, ...custom].map(card => ({ ...card, id: randomUUID() }));
}
const exchangeLimit = 2;
const marker = /________/g;
const entryCards = entry => entry.cards || [entry.card];
const picks = room => room.blackCard?.picks || 1;
const reserve = room => (room.white?.length || 0) + (room.wDiscard?.length || 0);
function draw(deck,discard){if(!deck.length)deck.push(...shuffle(discard.splice(0)));return deck.pop();}
class Game {
 constructor(){this.rooms=new Map();}
 create(name,target,selected){if(!clean(name,18))fail('Escribe un nombre.');const cats=select(selected);if(!cats.length)fail('Activa al menos una categoría.');if(this.rooms.size>=1000)fail('Servidor ocupado.');let code;do{code=Array.from({length:6},()=> 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[randomInt(32)]).join('');}while(this.rooms.has(code));const room={code,phase:'lobby',round:0,players:[],settings:{targetScore:score(target),categories:cats},custom:[],entries:[],votes:new Map(),winners:[],last:Date.now()};this.rooms.set(code,room);return this.join(code,name);}
 join(code,name){const r=this.rooms.get(clean(code,6).toUpperCase());if(!r)fail('Sala inexistente.');if(r.phase!=='lobby')fail('La partida ya ha empezado.');name=clean(name,18);if(!name)fail('Escribe un nombre.');if(r.players.length>=12)fail('Sala llena.');if(r.players.some(p=>p.name.toLowerCase()===name.toLowerCase()))fail('Nombre en uso.');const p={id:randomUUID(),token:randomBytes(32).toString('hex'),name,score:0,hand:[],online:true};r.players.push(p);r.hostId ||= p.id;return {r,p};}
 resume(code,token){const r=this.rooms.get(code);const p=r?.players.find(p=>p.token===token);if(!p)fail('La sesión ha caducado.');p.online=true;return {r,p};}
 host(r,p,phase){if(r.hostId!==p.id)fail('Solo el anfitrión puede hacerlo.');if(phase && r.phase!==phase)fail('Acción no disponible ahora.');}
 configure(r,p,d){this.host(r,p,'lobby');const cats=d.categories===undefined?r.settings.categories:select(d.categories);if(!cats.length)fail('Activa al menos una categoría.');if(d.targetScore!==undefined&&(!Number.isInteger(d.targetScore)||d.targetScore<1||d.targetScore>20))fail('El objetivo debe estar entre 1 y 20 puntos.');r.settings={categories:cats,targetScore:d.targetScore??r.settings.targetScore};}
 custom(r,p,d){this.host(r,p,'lobby');if(typeof d.text!=='string'||d.text.length>180)fail('Máximo de 180 caracteres.');const text=formatCard(d.kind,d.text);if(text.length>180)fail('Máximo de 180 caracteres incluyendo el hueco.');if(d.kind==='black'&&(text.match(marker)?.length||0)>2)fail('Una consigna admite hasta dos huecos.');if(!['black','white'].includes(d.kind)||clean(d.text).length<5)fail('Carta no válida.');if(r.custom.length>=100)fail('Máximo de 100 cartas.');if(r.custom.some(c=>c.kind===d.kind&&canonical(c.text)===canonical(text)))fail('Carta duplicada.');const category=d.category??r.settings.categories[0];if(!ids.includes(category))fail('Categoría no válida.');if(data[d.kind].some(c=>canonical(cardText(r,c))===canonical(text)))fail('Carta duplicada en el mazo.');r.custom.push({kind:d.kind,text,category});}
 removeCustom(r,p,d){this.host(r,p,'lobby');if(!Number.isInteger(d.index)||d.index<0||d.index>=r.custom.length)fail('Carta inexistente.');r.custom.splice(d.index,1);}
 start(r,p){this.host(r,p,'lobby');if(r.players.length<3||r.players.some(p=>!p.online))fail('Se necesitan al menos tres jugadores conectados.');const w=pool(r,'white'),b=pool(r,'black');if(w.length<r.players.length*10||!b.length)fail('Activa más categorías o añade cartas: hacen falta 10 blancas por jugador y una negra.');r.white=shuffle(w);r.black=shuffle(b);r.wDiscard=[];r.bDiscard=[];r.blackCard=null;r.round=0;r.players.forEach(p=>{p.score=0;p.hand=[];this.refill(r,p);});this.round(r);}
 refill(r,p){while(p.hand.length<10){const c=draw(r.white,r.wDiscard);if(!c)break;p.hand.push(c);}}
 round(r) {
   if (r.blackCard) r.bDiscard.push(r.blackCard);
   r.blackCard = draw(r.black, r.bDiscard);
   r.blackCard.picks = Math.max(1, Math.min(2, r.blackCard.text.match(marker)?.length || 0));
   r.round++;
   r.phase = 'submit';
   r.entries = [];
   r.exchangedDiscard = [];
   r.votes = new Map();
   r.winners = [];
   r.message = '';
   for (const player of r.players) player.exchanged = 0;
 }
 checkHandAction(r, p, d) {
   if (r.phase !== 'submit' || d.round !== r.round) fail('Ronda no disponible.');
   if (r.entries.some(entry => entry.playerId === p.id)) fail('Ya has jugado.');
 }
 handCards(p, ids, count) {
   if (!Array.isArray(ids) || ids.length !== count || !count || new Set(ids).size !== count) fail('Selecciona cartas distintas.');
   const cards = ids.map(id => p.hand.find(card => card.id === id));
   if (cards.some(card => !card)) fail('Carta no válida.');
   return cards;
 }
 submit(r, p, d) {
   this.checkHandAction(r, p, d);
   const count = picks(r);
   const ids = d.cardIds ?? [d.cardId];
   if (!Array.isArray(ids) || ids.length !== count) fail(count === 2 ? 'Elige dos cartas en orden.' : 'Elige una carta.');
   const cards = this.handCards(p, ids, count);
   p.hand = p.hand.filter(card => !cards.includes(card));
   r.entries.push({ id: randomUUID(), playerId: p.id, author: p.name, card: cards[0], cards });
   this.advance(r);
 }
 exchange(r, p, d) {
   this.checkHandAction(r, p, d);
   const count = Array.isArray(d.cardIds) ? d.cardIds.length : 0;
   if (!count || count > exchangeLimit - (p.exchanged || 0)) fail('Puedes cambiar hasta dos cartas por ronda.');
   if (reserve(r) < count) fail('No quedan suficientes cartas para cambiar.');
   const cards = this.handCards(p, d.cardIds, count);
   const replacements = cards.map(() => draw(r.white, r.wDiscard));
   p.hand = [...p.hand.filter(card => !cards.includes(card)), ...replacements];
   (r.exchangedDiscard ??= []).push(...cards);
   p.exchanged = (p.exchanged || 0) + count;
 }
 vote(r,p,d){if(r.phase!=='vote'||d.round!==r.round)fail('Votación no disponible.');if(r.votes.has(p.id))fail('Ya has votado.');const e=r.entries.find(e=>e.id===d.entryId);if(!e||e.playerId===p.id)fail('No puedes votar esa carta.');r.votes.set(p.id,e.id);this.advance(r);}
 advance(r){if(r.phase==='submit'&&r.entries.length===r.players.length){r.entries=shuffle(r.entries);r.phase='vote';}if(r.phase==='vote'&&r.votes.size===r.players.length)this.finish(r);}
 recycleRound(r) {
   r.wDiscard.push(...r.entries.flatMap(entryCards), ...(r.exchangedDiscard || []));
   r.exchangedDiscard = [];
   for (const player of r.players) this.refill(r, player);
 }
 finish(r) {
   const counts = this.counts(r);
   const max = Math.max(0, ...counts.values());
   r.winners = r.entries.filter(entry => max > 0 && counts.get(entry.id) === max).map(entry => entry.playerId);
   for (const player of r.players) if (r.winners.includes(player.id)) player.score++;
   this.recycleRound(r);
   r.phase = r.players.some(player => player.score >= r.settings.targetScore) ? 'finished' : 'results';
 }
 counts(r){const m=new Map();for(const id of r.votes.values())m.set(id,(m.get(id)||0)+1);return m;}
 next(r,p){this.host(r,p,'results');if(r.players.length<3)fail('Se necesitan tres jugadores.');this.round(r);}
 restart(r,p){this.host(r,p,'finished');r.phase='lobby';r.round=0;r.entries=[];r.votes=new Map();r.winners=[];r.blackCard=null;r.message='';r.players.forEach(p=>{p.score=0;p.hand=[];});}
 leave(r, p) {
   if (!r.players.includes(p)) return;
   r.players = r.players.filter(player => player !== p);
   if (!r.players.length) {
     this.rooms.delete(r.code);
     return;
   }
   if (r.hostId === p.id) r.hostId = (r.players.find(player => player.online) || r.players[0]).id;
   if (r.phase === 'submit' || r.phase === 'vote') {
     const removed = r.entries.find(entry => entry.playerId === p.id);
     r.wDiscard.push(...p.hand, ...(removed ? entryCards(removed) : []));
     r.entries = r.entries.filter(entry => entry !== removed);
     r.votes.delete(p.id);
     if (removed) for (const [voter, entry] of r.votes) if (entry === removed.id) r.votes.delete(voter);
     if (r.players.length < 3) {
       this.recycleRound(r);
       r.phase = 'finished';
       r.message = 'Partida terminada: quedan menos de tres jugadores.';
       r.entries = [];
       r.votes.clear();
       r.winners = [];
     } else this.advance(r);
   } else if (r.phase === 'results') {
     if (r.players.length < 3) {
       r.phase = 'finished';
       r.message = 'Partida terminada: quedan menos de tres jugadores.';
     } else r.wDiscard.push(...p.hand);
   }
 }
 state(r, p) {
   const own = r.entries.find(entry => entry.playerId === p.id);
   const result = r.phase === 'results' || r.phase === 'finished';
   const reveal = result || r.phase === 'vote';
   const counts = this.counts(r);
   const exchangesLeft = exchangeLimit - (p.exchanged || 0);
   return {
     code: r.code, hostId: r.hostId, phase: r.phase, round: r.round, settings: r.settings,
     availableCategories: categories, custom: r.custom, capacity: poolCount(r, 'white'), blackCapacity: poolCount(r, 'black'),
     players: r.players.map(({ id, name, score, online }) => ({ id, name, score, online, isHost: id === r.hostId })),
     blackCard: r.blackCard ? { text: r.blackCard.text, category: r.blackCard.category, picks: picks(r) } : null,
     totalPlayers: r.players.length, submittedCount: r.entries.length, voteCount: r.votes.size,
     entries: reveal ? r.entries.map(e => ({
       id: e.id, text: e.card.text, texts: entryCards(e).map(card => card.text), category: e.card.category,
       ...(result ? { author: e.author, winner: r.winners.includes(e.playerId) } : {})
     })) : [],
     votes: result ? r.entries.map(e => ({ entryId: e.id, count: counts.get(e.id) || 0 })) : [],
     winnerNames: r.entries.filter(e => r.winners.includes(e.playerId)).map(e => e.author),
     message: r.message || '',
     private: {
       hand: p.hand.map(({ id, text, category }) => ({ id, text, category })),
       hasSubmitted: !!own, hasVoted: r.votes.has(p.id),
       submittedText: own?.card.text || null, submittedTexts: own ? entryCards(own).map(card => card.text) : [],
       exchangesLeft, exchangeAvailable: Math.min(reserve(r), exchangesLeft), ownEntryId: own?.id || null
     },
     myId: p.id
   };
 }
}
function poolCount(r,k){return data[k].filter(c=>inPlay(r,c)).length+r.custom.filter(c=>c.kind===k&&inPlay(r,c)).length;}
module.exports={Game};
