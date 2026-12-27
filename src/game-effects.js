import { tr } from './mobile-utils.js';
import { celebrate } from './medals.js';
import { season, trackFestival } from './seasons.js';

const palettes = {
  frases:['#ffffff','#cbb1ff','?'], organos:['#86f391','#ff869c','✚'], simbolos:['#ffaf58','#db95ff','●'],
  secuencia:['#ffb661','#abb6ff','✦'], stop:['#ffcf52','#e8a4ff','A'], spark:['#8bf5e2','#f6ad64','ϟ'],
  orbit:['#af92ff','#f4e3ff','◎'], clue:['#fc9e7c','#ffd5c1','!'], codicia:['#ffb044','#fff1a0','●'],
  ultima:['#71ffdf','#ffbb50','✦'], motitas:['#ffb5ce','#cbf6ba','✿'], 'totem-relampago':['#6ae4b7','#d1acff','ϟ'],
  'espectro-7':['#e6a3ff','#98f6c2','7'], 'fake-news':['#ff9569','#f4e3bd','?'],
  'bite-party':['#e3ff63','#ffb3cf','★'], 'bite-chaos':['#fa93c8','#5adfff','✹'],
  'michi-club':['#ffbb8b','#e2a8ff','♥'], ahorcado:['#59f2e7','#f7a94b','A'], 'alter-ego':['#ff86de','#8af0ff','?'], duermevela:['#ffdc8c','#b7a4ff','☾'],
  'bite-escape':['#5ff5d7','#ffe89c','◇']
};
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function confetti(game, event) {
  if (reduced() || document.hidden || !document.body.animate) return;
  const [first, second, emblem] = palettes[game] || palettes.frases;
  const layer = document.createElement('div');
  layer.className = 'hab-confetti';
  layer.setAttribute('aria-hidden','true');
  (document.querySelector('dialog[open]') || document.body).append(layer);
  const count = innerWidth < 600 ? 26 : 40;
  for (let i=0;i<count;i++) {
    const piece = document.createElement('i');
    layer.append(piece);
    const left = i%2 === 0;
    const mark = i%3 === 0;
    piece.textContent = mark ? (event && i%6 === 0 ? event.mark : emblem) : '';
    piece.style.color = [first,second,event?.ink || '#fff'][i%3];
    piece.style.left = left ? '2%' : '98%';
    const dx = (left ? 1 : -1) * (8 + 62 * Math.random());
    const height = 30 + Math.random()*32;
    piece.animate([
      {transform:'scale(.4)',opacity:0},
      {transform:`translate(${dx*.63}vw,-${height}vh) rotate(${i*21}deg)`,opacity:1,offset:.4},
      {transform:`translate(${dx}vw,38vh) rotate(${i*37}deg)`,opacity:0}
    ], {duration:1250+Math.random()*550,delay:Math.random()*160,easing:'ease-out',fill:'both'});
  }
  setTimeout(() => layer.remove(),2100);
}

const entrances = new Map();
let notice;
export function rosterArrival(game, state, last) {
  const waiting = state.phase === 'lobby';
  const same = last?.code === state.code && last?.phase === 'lobby';
  if (!waiting || !same) {
    entrances.clear();
    notice?.remove();
    notice = null;
  }
  if (!waiting) {
    if (same && !reduced()) requestAnimationFrame(() => {
      document.querySelector('main')?.animate?.([
        {opacity:.28,transform:'translateY(25px) scale(.975)'}, {opacity:1,transform:'none'}
      ],{duration:450,easing:'cubic-bezier(.16,.85,.25,1)'});
    });
    return;
  }
  if (!state.players?.length) return;
  const previous = new Map((same ? last.players : []).map(p => [p.id,p]));
  const arrivals = state.players.filter(p => p.online !== false && (!previous.has(p.id) || previous.get(p.id).online === false));
  const color = (palettes[game] || palettes.frases)[0];
  const now = performance.now();
  for (const p of arrivals) entrances.set(p.id, now);
  // Los juegos reconstruyen la lista al recibir otro estado. Mantener el
  // tiempo por jugador permite terminar la animación en el nodo nuevo.
  for (const [id,start] of entrances) {
    if (now-start > 1350 || !state.players.some(p=>p.id === id && p.online !== false)) entrances.delete(id);
  }
  if (same && arrivals.length) {
    const guest = arrivals.at(-1);
    notice?.remove();
    const card = document.createElement('div');
    notice = card;
    card.className = 'hab-arrival';
    card.style.setProperty('--arrival',color);
    card.setAttribute('role','status');
    const info = document.createElement('div');
    const name = document.createElement('strong');
    name.textContent = arrivals.map(p => p.name).join(' · ');
    const label = previous.has(guest.id) ? 'De vuelta en la sala' : 'Se une a la sala';
    info.append(name,document.createTextNode(tr(label)));
    card.append(window.mobile.avatar(guest.profile || guest),info);
    document.body.append(card);
    setTimeout(() => card.remove(),2550);
  }
  if (!entrances.size || reduced()) return;
  requestAnimationFrame(() => {
    const list = document.getElementById(({ frases:'lobby-players', organos:'table' })[game] || 'players');
    if (!list) return;
    const order = game === 'simbolos' ? [...state.players].sort((a,b)=>b.score-a.score) : state.players;
    order.forEach((p,i) => {
      const row = list.children[i];
      if (!row || !entrances.has(p.id) || row.classList.contains('hab-arriving')) return;
      row.style.setProperty('--arrival',color);
      row.style.setProperty('--elapsed',Math.min(0,entrances.get(p.id)-performance.now())+'ms');
      row.classList.add('hab-arriving');
      row.addEventListener('animationend',e=>{ if(e.animationName==='hab-chair') row.classList.remove('hab-arriving'); });
    });
  });
}
export function completeGame(client, game, state) {
  const event = client.get('events',true) ? season(client) : null;
  if (state.won) confetti(game,event);
  try {
    trackFestival(client,game,event,state.won);
    // El lobby deja mordidas las cartas de los juegos que ya se han probado.
    const tasted = client.get('tasted') || [];
    if (!tasted.includes(game)) client.set('tasted', [...tasted, game]);
  } catch { /* Almacenamiento privado. */ }
  if (client.get('profile')?.token) {
    void client.api('/profile').then(profile => celebrate(client,profile,true)).catch(() => {});
  }
}
