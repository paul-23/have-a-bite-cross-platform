import { face as lastFace } from '../src/ultima/art.js';
import { face as potFace } from '../src/guindilla/art.js';
import { face as denFace } from '../src/madriguera/art.js';
import { face as sparkFace } from '../src/spark/art.js';
import { vault } from './escape-art.mjs';
import { foreheads } from './alter-ego-art.mjs';
import { dreams } from './duermevela-art.mjs';
import { orbitDial } from './orbit-art.mjs';
import { robotWorkshop } from './ahorcado-art.mjs';
import { cats, portrait } from '../src/michi-club/cats.js';
import { creatureColors, motitaShape, prismColors, prismShape, runeShape, totemShape } from '../src/table/figures.js';

export const showcaseSize = [360, 240];

const font = 'system-ui, sans-serif';
const place = (x, y, angle, art) => `<g transform="translate(${x} ${y}) rotate(${angle})">${art}</g>`;
const piece = (name, art) => `<g class="showcase-${name}">${art}</g>`;
const spark = (x, y, size, color) => `<path d="M0-10 2.7-2.7 10 0 2.7 2.7 0 10-2.7 2.7-10 0-2.7-2.7Z" transform="translate(${x} ${y}) scale(${size})" fill="${color}"/>`;
const text = (x, y, size, ink, value, options = '') => `<text x="${x}" y="${y}" font-family="${font}" font-size="${size}" font-weight="850" fill="${ink}" ${options}>${value}</text>`;
const label = (x, y, ink, value) => text(x, y, 9.5, ink, value, 'text-anchor="middle" letter-spacing="1.25"');
const centered = (x, y, size, ink, value) => text(x, y, size, ink, value, 'text-anchor="middle"');

function card(width, height, face, edge, ink, body) {
  return `<rect x="1" y="6" width="${width}" height="${height}" rx="10" fill="#14111b" opacity=".34"/>
    <rect width="${width}" height="${height}" rx="10" fill="${face}" stroke="${edge}" stroke-width="2"/>
    <g fill="${ink}">${body}</g>`;
}

function chaos() {
  const aim = card(99, 132, '#86e5f3', '#cefbff', '#194760', `
    ${label(49, 18, '#194760', 'PULSA')}
    <circle cx="49" cy="68" r="30" fill="#4ab7ce"/>
    <circle cx="49" cy="68" r="21" fill="none" stroke="#dcfbff" stroke-width="2"/>
    <circle cx="49" cy="68" r="11" fill="#eaff8e" stroke="#194760" stroke-width="2"/>
    <path d="M49 32v9m0 54v9M13 68h9m54 0h9" fill="none" stroke="#226b81" stroke-width="2" stroke-linecap="round"/>
    <path d="M17 114h14m-14 5h9" stroke="#226b81" stroke-width="2" stroke-linecap="round"/>`);
  const swipe = card(100, 133, '#c5a5fa', '#f0dfff', '#342352', `
    ${label(50, 18, '#342352', 'DESLIZA')}
    <path d="M16 45h68v49H16z" fill="#a88ae1" opacity=".64"/>
    <path d="m22 69 25-24v14h31v20H47v14Z" stroke="#d8c0ff" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M64 57h18m-15 26h15" stroke="#e9ddff" stroke-width="2" stroke-linecap="round"/>
    <path d="M70 114h14m-9 5h9" stroke="#5d427e" stroke-width="2" stroke-linecap="round"/>`);
  const clock = card(114, 152, '#ffb37c', '#ffe4b2', '#332033', `
    <rect x="8" y="8" width="98" height="136" rx="6" fill="none" stroke="#9e553d" opacity=".55"/>
    ${label(57, 25, '#562c33', 'BITE CHAOS')}
    <circle cx="57" cy="77" r="35" fill="#332038"/>
    <circle cx="57" cy="77" r="29" fill="none" stroke="#ffd394" stroke-width="2.5" stroke-dasharray="137 46" transform="rotate(-90 57 77)"/>
    ${piece('hand', '<path d="M57 77V53" stroke="#ffedac" stroke-width="3" stroke-linecap="round"/>')}
    <circle cx="57" cy="77" r="3.5" fill="#ffedac"/>
    <path d="m60 111-12 13h8l-3 10 14-14h-8Z" fill="#3c2234"/>`);
  return piece('left', place(37, 64, -18, aim))
    + piece('right', place(231, 30, 18, swipe))
    + piece('main', place(116, 35, -5, clock))
    + piece('spark', spark(302, 45, 1.2, '#ffd796') + spark(49, 180, .7, '#c5f8ff') + spark(305, 176, .55, '#eab9ff'));
}

function coin(x, y, size) {
  return `<g transform="translate(${x} ${y}) scale(${size})">
    <circle cy="3" r="25" fill="#935426" stroke="#edb860" stroke-width="1.5"/>
    <circle r="25" fill="#ffcd64" stroke="#ffe888" stroke-width="1.5"/>
    <circle r="19" fill="#ffd982" stroke="#c58d38" stroke-width="1.5"/>
    <path d="M-21-9a23 23 0 0 1 11-11" fill="none" stroke="#fff1aa" stroke-width="2" stroke-linecap="round"/>
    <path d="m0-12 8 12-8 12-8-12Z" fill="#b4752d"/>
  </g>`;
}

function codicia() {
  const pot = card(105, 140, '#ffe2a0', '#fff0c8', '#382637', `
    <rect x="7" y="7" width="91" height="126" rx="6" fill="none" stroke="#b37e46"/>
    ${label(47, 23, '#643b3e', 'BOTÍN')}
    <path d="M47 32c25 0 35 15 35 37S67 101 47 107C27 101 12 91 12 69s10-37 35-37Z" fill="#f2bc62" stroke="#ac7339"/>
    ${centered(47, 84, 37, '#57303a', '18')}
    ${label(47, 125, '#643b3e', 'MONEDAS')}`);
  const claim = card(114, 152, '#214b43', '#ffdc87', '#ffe0a2', `
    <rect x="7" y="7" width="100" height="138" rx="6" fill="none" stroke="#bca875" opacity=".7"/>
    ${label(57, 26, '#ffe0a2', 'TU PARTE')}
    <path d="m20 40 4-5 4 5-4 5Z m66 0 4-5 4 5-4 5Z m-66 72 4-5 4 5-4 5Z m66 0 4-5 4 5-4 5Z"/>
    <circle cx="57" cy="76" r="31" fill="#1b3634" stroke="#ffe0a2" stroke-width="1.5"/>
    <circle cx="57" cy="76" r="25.5" fill="none" stroke="#ffe0a2" opacity=".46" stroke-dasharray="2 3"/>
    ${centered(57, 87, 30, '#ffe0a2', '+6')}
    ${label(57, 131, '#ffe0a2', 'CUOTA SEGURA')}`);
  return piece('left', place(52, 56, -15, pot))
    + piece('main', place(150, 33, 12, claim))
    + piece('right', coin(279, 153, .86) + coin(298, 173, .64))
    + piece('spark', spark(68, 173, .82, '#ffe7a0') + spark(282, 44, 1.18, '#ffe7a0') + spark(309, 111, .55, '#fff3b7'));
}

function party() {
  const prompt = card(114, 152, '#f4aced', '#ffe3f7', '#472246', `
    ${label(57, 22, '#65315d', 'BITE PARTY')}
    <path d="M15 39h82v63H58l-15 11v-11H15Z" fill="#fae3f3" stroke="#b96ba7" stroke-width="1.3" stroke-linejoin="round"/>
    ${text(23, 58, 12, '#472246', '¿Quién')}
    ${text(23, 75, 12, '#472246', 'es más')}
    ${text(23, 92, 12, '#472246', 'probable?')}
    <circle cx="42" cy="133" r="3" fill="#7e4679"/><circle cx="57" cy="133" r="3" fill="#7e4679"/><circle cx="72" cy="133" r="3" fill="#7e4679"/>`);
  const seconds = card(118, 157, '#d7fa76', '#f4ffce', '#283429', `
    <path d="M11 33V14h19m57 0h19v19m0 91v19H87m-57 0H11v-19" fill="none" stroke="#657a35" stroke-width="1.8"/>
    ${label(59, 27, '#384827', 'BITE PARTY')}
    ${centered(59, 102, 74, '#252e2b', '5')}
    ${label(59, 128, '#384827', 'SEGUNDOS')}
    ${spark(27, 62, .55, '#536d31') + spark(94, 89, .65, '#536d31')}`);
  return piece('left', place(45, 59, -16, prompt))
    + piece('main', place(162, 34, 13, seconds))
    + piece('spark', spark(278, 42, 1.12, '#fff29f') + spark(54, 186, .87, '#f4c7ff')
      + '<path d="m303 115 3-10 4 2-3 10Zm-16 51 9-5 2 4-9 5ZM84 29l8 3-2 4-8-3Z" fill="#a8f3da"/>');
}

function news() {
  const paper = card(134, 156, '#fff1db', '#fffaf0', '#322535', `
    <path d="M14 17h106m-106 28h106M14 49h106" stroke="#a8897c"/>
    <text x="67" y="38" font-family="Georgia, serif" font-size="17" font-weight="800" text-anchor="middle" fill="#382b38">LA GACETA</text>
    ${text(14, 74, 16, '#382b38', 'Boston se')}
    ${text(14, 94, 16, '#382b38', 'inundó de…')}
    <path d="M13 102h70" stroke="#be605d" stroke-width="3"/>
    <path d="M14 117h35v25H14Z" fill="#eeb598"/>
    <path d="M57 119h51m-51 7h51m-51 7h37m-37 7h46" stroke="#aa8a80" stroke-linecap="round" stroke-width="1.5"/>`);
  const answer = card(91, 121, '#ff987e', '#ffd6bd', '#522737', `
    <rect x="8" y="8" width="75" height="105" rx="5" fill="none" stroke="#9a4854" stroke-dasharray="3 2"/>
    ${label(45, 25, '#582737', 'TU VERSIÓN')}
    ${centered(45, 83, 61, '#522737', '?')}
    ${label(45, 104, '#582737', 'FAKE NEWS')}`);
  const lens = `<path d="m13 13 19 24" stroke="#482f3d" stroke-width="13" stroke-linecap="round"/>
    <path d="m14 14 18 23" stroke="#a85a52" stroke-width="6" stroke-linecap="round"/>
    <circle r="22" fill="#fff6d2" fill-opacity=".29" stroke="#482f3d" stroke-width="6"/>
    <circle r="21" fill="none" stroke="#ffce91" stroke-width="2.5"/>
    <path d="M-13 0a13 13 0 0 1 10-12" stroke="#fff8e4" fill="none" stroke-width="2.8" stroke-linecap="round"/>`;
  return piece('main', place(56, 49, -10, paper))
    + piece('right', place(197, 50, 15, answer))
    + piece('left', place(222, 166, -8, lens))
    + piece('spark', spark(305, 46, 1.02, '#ffd197') + spark(59, 167, .67, '#ffc1a8') + spark(290, 183, .6, '#ffd197'));
}

function motitas() {
  const dust = (number, family, name) => card(105, 140, creatureColors[family], '#fff0d6', '#4b3152',
    label(52, 23, '#4b3152', name) + '<g transform="translate(15 31) scale(.63)">' + motitaShape(family)
    + '</g>' + centered(52, 124, 26, '#4b3152', number));
  return piece('left', place(45, 70, -18, dust(2, 2, 'CHISPA')))
    + piece('right', place(224, 51, 15, dust(4, 1, 'BRIZNA')))
    + piece('main', place(122, 34, -6, dust(6, 0, 'NUBE')))
    + piece('spark', spark(302, 43, 1.12, '#ffc58f') + spark(63, 191, .77, '#eabfff'));
}

function totem() {
  const signal = (ink, face) => card(113, 141, face, '#f1f0ff', ink,
    label(56, 23, ink, 'RELÁMPAGO') + '<g transform="translate(18 38) scale(.64)">' + runeShape(8)
    + '</g>' + label(56, 125, ink, 'RAYO'));
  return piece('left', place(52, 64, -17, signal('#423663', '#c8b3fa')))
    + piece('right', place(201, 49, 17, signal('#214759', '#a0ebde')))
    + piece('main', place(112, 52, -2, '<g color="#b4fde1" transform="scale(1.12)">' + totemShape + '</g>'))
    + piece('spark', spark(296, 50, 1.05, '#e2ffb5') + spark(62, 197, .8, '#b7eee0'));
}

function prism() {
  const shard = (number, name, value = number) => card(102, 144, '#292949', prismColors[number - 1], '#f3e8fa',
    label(51, 22, '#f3e8fa', name) + '<g transform="translate(17 33) scale(.57)">' + prismShape(prismColors[number - 1])
    + '</g>' + centered(51, 124, 24, '#f3e8fa', value));
  return piece('left', place(54, 66, -17, shard(3, 'BONO', '+6')))
    + piece('right', place(220, 49, 16, shard(5, 'DOBLE', '×2')))
    + piece('main', place(126, 40, -5, shard(7, 'ESPECTRO')))
    + piece('spark', spark(298, 43, 1.04, '#fcda86') + spark(63, 189, .77, '#e6bdf8') + spark(293, 183, .6, '#aaffef'));
}

function michi(scope = 'cover') {
  // Three glossy puzzle tiles. Use the same cat colours and faces as the board.
  const tile = (id, x, y, angle, scale) => {
    const color = cats[id][1];
    const paint = `tile-${scope}-${id}`;
    return place(x, y, angle, `<g transform="scale(${scale}) translate(-50 -50)">
      <defs><linearGradient id="${paint}" x2=".28" y2="1">
        <stop stop-color="#fff" stop-opacity=".58"/><stop offset=".47" stop-color="#fff" stop-opacity=".06"/>
        <stop offset="1" stop-color="#6b2759" stop-opacity=".14"/>
      </linearGradient></defs>
      <rect y="6" width="100" height="100" rx="23" fill="#281132" opacity=".27"/>
      <rect y="4" width="100" height="100" rx="23" fill="${color}"/>
      <rect y="4" width="100" height="100" rx="23" fill="#4d1440" opacity=".31"/>
      <rect width="100" height="100" rx="23" fill="${color}" stroke="#fff9ef" stroke-width="2.1"/>
      <rect width="100" height="100" rx="23" fill="url(#${paint})"/>
      <path d="M7 25Q7 7 25 7h17" fill="none" stroke="#fff" opacity=".69" stroke-width="3.3" stroke-linecap="round"/>
      <g transform="translate(2 1) scale(.96)">${portrait(id, scope)}</g>
    </g>`);
  };
  return piece('left', tile(2, 89, 88, -14, 1.10))
    + piece('right', tile(1, 271, 92, 14, 1.10))
    + piece('main', tile(0, 179, 151, -4, 1.30))
    + piece('spark', spark(175, 41, 1.4, '#ffe397') + spark(198, 57, .72, '#fff0d4')
      + spark(80, 190, 1.05, '#fff3a5') + spark(283, 188, .85, '#ffdcf2'));
}

function lastCard() {
  const held = (name, x, y, angle, suit, rank) => piece(name, place(x, y, angle, '<g transform="scale(.95) translate(-60 -84)">'
    + '<rect y="7" width="120" height="168" rx="14" fill="#120c30" opacity=".43"/>' + lastFace({ suit, rank }) + '</g>'));
  return held('left', 99, 132, -19, 0, 'skip') + held('right', 261, 132, 19, 1, 'draw2') + held('main', 180, 109, -4, null, 'wild4')
    + piece('spark', spark(51, 46, 1.3, '#ffdea2') + spark(290, 35, 1, '#73ffe9') + spark(307, 55, .6, '#fff'));
}

function hotPot() {
  const held = (name, x, y, angle, rank, title) => piece(name, place(x, y, angle, '<g transform="scale(.95) translate(-60 -84)">'
    + '<rect y="7" width="120" height="168" rx="15" fill="#2b0916" opacity=".45"/>' + potFace({ rank }, title) + '</g>'));
  return held('left', 99, 132, -19, 3) + held('right', 261, 132, 19, 'bomb') + held('main', 180, 109, -4, 7)
    + piece('spark', spark(51, 46, 1.3, '#ffd796') + spark(290, 35, 1, '#ffb3a0') + spark(307, 55, .6, '#fff'));
}

function foxDen() {
  const held = (name, x, y, angle, card, title) => piece(name, place(x, y, angle, '<g transform="scale(.95) translate(-60 -84)">'
    + '<rect y="7" width="120" height="168" rx="15" fill="#06201c" opacity=".45"/>' + denFace(card, title) + '</g>'));
  return held('left', 99, 132, -19, { suit: 'luna', rank: 13 }) + held('right', 261, 132, 19, { kind: 'vibora' }, 'Víbora') + held('main', 180, 109, -4, { kind: 'zorro' }, 'Zorro')
    + piece('spark', spark(51, 46, 1.3, '#ffd796') + spark(290, 35, 1, '#a8e6a0') + spark(307, 55, .6, '#fff'));
}

function sparkCrew() {
  const held = (name, x, y, angle, kind) => piece(name, place(x, y, angle, '<g transform="scale(.95) translate(-60 -84)">'
    + '<rect y="7" width="120" height="168" rx="14" fill="#06101f" opacity=".45"/>' + sparkFace(kind) + '</g>'));
  return held('left', 99, 132, -19, 'shield') + held('right', 261, 132, 19, 'cat') + held('main', 180, 109, -4, 'surge')
    + piece('spark', spark(51, 46, 1.3, '#ffd796') + spark(290, 35, 1, '#7ff5e2') + spark(307, 55, .6, '#fff'));
}

export const showcases = {
  ultima: { draw: lastCard, ink: '#88f4de', light: '#6655ae', shade: '#282149',
    lines: ['Vacía tu mano antes que nadie.', 'Canta «¡Última!» o te harán robar.'] },
  guindilla: { draw: hotPot, ink: '#ffc04d', light: '#b32c44', shade: '#4a1230',
    lines: ['Echa picante sin que rebose.', 'Cinco vasos de leche y una bomba.'] },
  madriguera: { draw: foxDen, ink: '#ffb066', light: '#2f7359', shade: '#10302d',
    lines: ['Di cuántas bazas vas a ganar.', 'Ni una más, ni una menos.'] },
  spark: { draw: sparkCrew, ink: '#7ff5e2', light: '#2f7486', shade: '#13233a',
    lines: ['Roba sin sacar una sobrecarga.', 'Frena, roba y quédate a bordo.'] },
  'alter-ego': { draw: foreheads, ink: '#ff86de', light: '#8b3fa0', shade: '#2b1640',
    lines: ['Todos ven tu personaje menos tú.', 'Pregunta, arriesga y descubre quién eres.'] },
  duermevela: { draw: dreams, ink: '#ffdc8c', light: '#5a4bb8', shade: '#1b1746',
    lines: ['84 cartas de sueños imposibles.', 'Una pista y una mesa dividida.'] },
  orbit: { draw: orbitDial, ink: '#cdadff', light: '#8d68bf', shade: '#493478',
    lines: ['Una pista, un dial y una zona secreta.', '¿Pensáis en la misma órbita?'] },
  'bite-escape': { draw: vault, ink: '#70f5da', light: '#248e96', shade: '#182545',
    lines: ['Cada pantalla tiene pistas distintas.', 'Hablad y abrid las seis salas.'] },
  ahorcado: { draw: robotWorkshop, ink: '#73f3e1', light: '#397c92', shade: '#24244c',
    lines: ['Elige una palabra o juega al azar.', 'Seis fallos completan el robot.'] },
  'michi-club': { draw: michi, ink: '#ffba87', light: '#95617c', shade: '#403056',
    lines: ['Un gato por fila, columna y color.', 'Juega sin reloj o compite con amigos.'] },
  motitas: { draw: motitas, ink: '#f5cda2', light: '#935e77', shade: '#4b394e',
    lines: ['Roba motitas y guárdalas a tiempo.', 'Un número repetido vacía el turno.'] },
  'totem-relampago': { draw: totem, ink: '#b2f9dc', light: '#4b7f91', shade: '#303151',
    lines: ['Busca el gemelo de tu símbolo.', 'Quien reaccione primero gana el duelo.'] },
  'espectro-7': { draw: prism, ink: '#e0b0fc', light: '#6964a3', shade: '#342743',
    lines: ['Pide otra carta o asegura tus puntos.', 'Repetir un número te deja a cero.'] },
  'bite-chaos': { draw: chaos, ink: '#ffbe92', light: '#824987', shade: '#382553',
    lines: ['Reflejos, memoria y supervivencia.', '30 microjuegos en 3–5 minutos.'] },
  codicia: { draw: codicia, ink: '#ffdb8d', light: '#776047', shade: '#302b32',
    lines: ['El botín se comparte en secreto.', 'Pedir demasiado te cuesta monedas.'] },
  'bite-party': { draw: party, ink: '#dcfa86', light: '#6961a2', shade: '#38315f',
    lines: ['Dieciséis maneras de animar la mesa.', 'Jugad a uno o barajad todos.'] },
  'fake-news': { draw: news, ink: '#ffad96', light: '#a65b66', shade: '#54303f',
    lines: ['Escribe una mentira que parezca real.', 'Luego descubre qué ocurrió de verdad.'] }
};

export function showcaseSvg(id, scope) {
  return `<svg class="showcase-art" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${showcaseSize.join(' ')}" focusable="false">${showcases[id].draw(scope)}</svg>`;
}

export { place, spark, text, label, centered, card };
