import { celebrate } from './medals.js';
import { season, trackFestival } from './seasons.js';

const palettes = {
  frases:['#ffffff','#cbb1ff','?'], organos:['#86f391','#ff869c','✚'], simbolos:['#ffaf58','#db95ff','●'],
  secuencia:['#ffb661','#abb6ff','✦'], stop:['#ffcf52','#e8a4ff','A'], spark:['#8bf5e2','#f6ad64','ϟ'],
  orbit:['#af92ff','#f4e3ff','◎'], clue:['#fc9e7c','#ffd5c1','!'], codicia:['#ffb044','#fff1a0','●'],
  motitas:['#ffb5ce','#cbf6ba','✿'], 'totem-relampago':['#6ae4b7','#d1acff','ϟ'],
  'espectro-7':['#e6a3ff','#98f6c2','7'], 'fake-news':['#ff9569','#f4e3bd','?'],
  'bite-party':['#e3ff63','#ffb3cf','★'], 'bite-chaos':['#fa93c8','#5adfff','✹'],
  'michi-club':['#ffbb8b','#e2a8ff','♥'], ahorcado:['#59f2e7','#f7a94b','A'],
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

export function rosterArrival(game, state, last) {
  if (state.phase !== 'lobby' || !state.players?.length || reduced()) return;
  const old = last && last.code === state.code && last.phase === 'lobby' ? last.players || [] : [];
  const previous = new Set(old.map(p => p.id));
  const indices = state.players.flatMap((p,i) => previous.has(p.id) ? [] : [i]);
  if (!indices.length) return;
  requestAnimationFrame(() => {
    const list = document.getElementById(({ frases:'lobby-players', organos:'table' })[game] || 'players');
    indices.forEach((i,n) => list?.children[i]?.animate?.([
      {opacity:0,transform:'translateY(9px) scale(.93)'},
      {opacity:1,transform:'translateY(-2px) scale(1.015)',offset:.7},
      {opacity:1,transform:'none'}
    ],{duration:320,delay:Math.min(180,n*40),fill:'backwards',easing:'ease-out'}));
  });
}

export function completeGame(client, game, state) {
  const event = client.get('events',true) ? season() : null;
  if (state.won) confetti(game,event);
  try { trackFestival(client,game,event); } catch { /* Almacenamiento privado. */ }
  if (client.get('profile')?.token) {
    void client.api('/profile').then(profile => celebrate(client,profile,true)).catch(() => {});
  }
}
