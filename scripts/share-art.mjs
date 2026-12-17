import { readFile } from 'node:fs/promises';
import { orbitArt } from './party-art.mjs';
import { card, centered, label, place, showcases, spark, text } from './showcase-art.mjs';
import { partyCatalog } from '../src/party/catalog.js';
import { classicTitles } from '../src/game-titles.js';

// Compose the cards from the same vector symbols used at the table.
const load = name => readFile(new URL('../src/' + name, import.meta.url), 'utf8');
const [organs, modules, logo] = await Promise.all(['organos/organs.svg', 'party/cards.svg', 'brand.svg'].map(load));
const inner = svg => svg.replace(/^<svg[^>]*>|<\/svg>\s*$/g, '');
const symbol = (source, id) => source.split('id="' + id + '"')[1].split('</symbol>')[0].replace(/^[^>]*>/, '');
const group = (x, y, scale, shape) => `<g transform="translate(${x} ${y}) scale(${scale})">${shape}</g>`;
const ink = '#29243b', paper = '#fff9ed', gold = '#ffdb87';
const pair = (a,b) => place(48,60,-15,a) + place(188,24,14,b);
const fan = (a,b,c) => place(33,71,-20,a) + place(224,34,19,c) + place(119,37,-4,b);
const framed = (fill, body, stroke = paper) => card(112,154,fill,stroke,ink,body);
const orbit = () => group(59,4,1.1,inner(orbitArt()));

function frases() {
  const block = (bg,color,first,second) => framed(bg,
    text(11,28,14,color,first) + text(11,47,14,color,second) + text(11,139,14,color,'LS.'), '#ecedf1');
  return pair(block('#f9f9f9','#171820','Toma','2 tazas.'),block('#15161c',paper,'Piedra,','papel o…'));
}

function organos() {
  const organ = (id, name, fill) => framed(fill,group(14,32,1.32,symbol(organs,id))
    + label(56,135,ink,name) + text(10,21,16,ink,'+'));
  return fan(organ('red','ÓRGANO','#ff8599'), organ('virus','VIRUS','#b0f779'),organ('medicine','MEDICINA','#91d6fc'));
}

function secuencia() {
  const number = value => framed('#15243e', `
    <rect x="6" y="6" width="100" height="142" rx="6" stroke="${gold}" fill="none" opacity=".55"/>
    <circle cx="56" cy="76" r="38" fill="#223051" stroke="#525472"/>` +
    label(56,26,gold,classicTitles.secuencia.toUpperCase()) + centered(56,91,44,gold,value) + spark(56,131,.72,gold), gold);
  return pair(number('27'),number('68'));
}

function stop() {
  const sheet = framed('#fff6de',label(56,21,ink,'CATEGORÍAS') +
    ['Mario','Madrid','Mono'].map((word,i) => text(14,49+i*26,13,ink,word)
      + `<path d="M12 ${54+i*26}h88" stroke="#aeacbd"/>`).join('')
    + '<rect x="24" y="119" width="64" height="24" fill="#ffc556" rx="4"/>' + centered(56,136,14,ink,'¡STOP!'));
  return pair(framed('#ffd26b',centered(56,93,64,ink,'M') + label(56,130,ink,'LETRA')), sheet)
    + place(290,85,40,'<rect x="0" y="0" width="13" height="115" rx="3" fill="#fcbd40"/><path d="M6 4v107" stroke="#ffe99d" stroke-width="4"/><path fill="#fbe0bc" d="M0 113h13l-6 21Z"/><path d="M4 126h5l-2 8Z"/><rect width="13" height="15" rx="3" fill="#f48582"/>');
}

function sparkCrew() {
  const cell = (name, title, fill, value) => framed(fill,group(7,28,.82,symbol(modules,name))
    + label(56,137,ink,title) + text(10,22,14,ink,value));
  return fan(cell('cell','CELDA','#92eedf','+1'),cell('core','NÚCLEO','#ffca84','+2'),cell('surge','SOBRECARGA','#d4b8ff','!'));
}

function clue() {
  const key = framed('#ffb08d',label(56,26,ink,'CLAVE') + group(15,35,.68,symbol(modules,'earth')) + centered(56,135,17,ink,'Volcán'));
  const words = framed('#fff1d2',label(56,26,ink,'EVITA DECIR') +
    ['Lava','Erupción','Montaña'].map((word,i)=>centered(56,58+i*23,15,ink,word)).join('')
    + centered(56,139,28,'#bf4951','×'));
  return pair(key, words);
}

function simbolos() {
  const star = '<path d="M0-15 4-5 15-5 7 3 10 14 0 8-10 14-7 3-15-5-4-5Z" fill="#ffb535" stroke="#ef8724" stroke-width="1.5"/>';
  const pieces = [
    '<path d="M0 13V-9M-10-4v7H9V-7" stroke="#45ab70" stroke-width="7" stroke-linecap="round" fill="none"/>',
    '<path d="M-13 0A13 13 0 0 0 13 0Z" fill="#fa6272" stroke="#57ac78" stroke-width="4"/><path d="M-5 4h1m6 2h1" stroke="#373448" stroke-width="2"/>',
    '<path d="M3-16-12 2H-2L-5 16 12-3H2Z" fill="#7753d0"/>',
    '<path d="M-12 11V-2a12 12 0 0 1 24 0v13L6 7 0 12-6 7Z" fill="#69b5ea"/><path d="M-4-3v4m8-4v4" stroke="#152247" stroke-width="3"/>',
    '<circle r="13" fill="#ee5066"/><circle r="9" fill="#fff"/><circle r="6" fill="#ee5066"/><circle r="2" fill="#fff"/>',
    '<path d="M0 13Q-21-3-10-11Q-5-14 0-7Q6-15 11-11Q22-2 0 13" fill="#db4470"/>',
    '<path d="M-6 12 0-11 6 12" fill="#f2bc7e"/><path d="M-14 1A14 14 0 1 1 14 1Z" fill="#fe6553"/><circle cy="-6" r="3" fill="white"/>',
    '<path d="M-11 11Q-12-9 10-13 18 7-11 11Z" fill="#45ad65"/><path d="M-9 10 4-4" stroke="#216245" stroke-width="2"/>',
    '<path d="M-14-12 0-4 14-12 10 0 13 12 0 5-13 12-10 0Z" fill="#9661f5"/><path d="M0-7V8" stroke="#422b5c" stroke-width="4"/>',
    '<circle r="10" fill="#ff8927"/><circle r="15" stroke="#ffb527" stroke-width="4" fill="none" stroke-dasharray="4 6"/>',
    '<path d="M-14 0Q-8-16 0 0T14 0" fill="none" stroke="#409be6" stroke-width="8" stroke-linecap="round"/>',
    '<path d="M-12-5 0-13 12-5 7 11H-7Z" fill="#ef536f"/><path d="M0-13V11" stroke="#fff" stroke-width="2"/>'
  ];
  const disc = (x,y,angle,list,center) => place(x,y,angle,
    '<circle cy="5" r="76" fill="#22143f" opacity=".4"/><circle r="76" fill="white" stroke="#ffdc8c" stroke-width="4"/>'
    + group(0,0,1.32,center) + list.map((piece,i)=> place(Math.cos(i*Math.PI/3)*48,Math.sin(i*Math.PI/3)*48,i*29,piece)).join(''));
  return disc(112,100,-18,pieces.slice(0,6),star) + disc(245,133,17,[star,...pieces.slice(6,11)],pieces[11]);
}

// Cada pieza usa la misma ilustración que el enlace del juego.
const featured = ['simbolos', 'michi-club', 'secuencia', 'organos', 'orbit', 'codicia',
  'bite-chaos', 'motitas', 'spark', 'espectro-7', 'bite-party', 'ahorcado'];
export function lobby(columns = 3) {
  return featured.map((id, i) => {
    const { draw, light, shade } = cover(id);
    const key = 'tile-' + id;
    const x = (i % columns) * 196, y = Math.floor(i / columns) * 141;
    return `<g transform="translate(${x} ${y})">
      <defs><radialGradient id="${key}" cx=".48" cy=".35" r=".75">
        <stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/>
      </radialGradient></defs>
      <rect width="184" height="129" rx="22" fill="url(#${key})" stroke="white" stroke-opacity=".15" stroke-width="2"/>
      <g transform="translate(2 5) scale(.5)">${draw(key)}</g>
    </g>`;
  }).join('');
}
export const brand = inner(logo);
const base = {
  lobby: [() => lobby(),'Have a Bite', (5 + Object.keys(partyCatalog).length) + ' juegos','Entre amigos','#d8fa65','#758f57','#1b3532','Reúne a tus amigos, elige un juego','y que empiece el caos.'],
  frases: [frases,classicTitles.frases + '.','3–12 jugadores','+18','#f0effb','#6c6976','#24232c','Completa la frase y consigue','que tu respuesta gane la ronda.'],
  organos: [organos,classicTitles.organos + '.','2–6 jugadores','Estrategia','#a9f573','#328876','#102e3a','Protege tus órganos y contagia','a tus rivales antes de que te pillen.'],
  simbolos: [simbolos,classicTitles.simbolos + '.','2–8 jugadores','Velocidad','#ffcb63','#9461d6','#402269','Dos cartas, un símbolo en común.','¿Quién lo encuentra primero?'],
  secuencia: [secuencia,classicTitles.secuencia + '.','2–4 jugadores','Cooperativo','#ffcf80','#495997','#152443','Sin hablar y sin turnos. Ordenad','las cartas leyendo a vuestro equipo.'],
  stop: [stop,'Alto el Lápiz!','2–12 jugadores','Palabras','#ffcd72','#8469bf','#342756','Una letra para todas las categorías.','Rellena la lista y grita ¡alto!'],
  spark: [sparkCrew,'Tripulación Chispa',null,null,'#97f6d8','#347e81','#17313c','Carga energía y protege tus fusibles.','¿Otra carta o te plantas?'],
  clue: [clue,'Clave Cero',null,null,'#ffb896','#a75b6d','#472135','Da pistas para que acierten la clave','sin decir las palabras prohibidas.'],
  orbit: [orbit,'Órbita',null,null,'#cdadff','#8667af','#302552','Interpreta la pista y mueve el dial.','¿Pensáis en lo mismo?']
};

export function cover(id) {
  if (showcases[id]) return { ...partyCatalog[id], ...showcases[id] };
  const [draw,title,players,genre,ink,light,shade,...lines] = base[id];
  return { title, players, genre, ...partyCatalog[id], draw, ink, light, shade, lines };
}
