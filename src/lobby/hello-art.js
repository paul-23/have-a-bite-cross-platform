// Los dibujos de la carta de bienvenida están hechos con letras: las mismas de los titulares, a tamaño gigante. La taza es una U
// con una D de asa, el trébol son tres treses y el lazo del regalo, un ocho. Cada tema lleva fondo, color de la frase y dibujo,
// en un lienzo de 200 × 200. Las clases las anima styles.css.
import { L, box, cream, ink, move, pink, pumpkin, red, sky, sun, turned } from './letter-art.js';

const ace = (angle, x, y, fill) => turned(angle, x + 36, y + 110, box(x, y, 72, 106, 11, fill) + L('Am', x + 12, y + 21, 48, 60, ink));

export const scenes = {
  dish: ['#1f5bff', cream, L('Em', 2, 36, 42, 50, sun, -90) + box(16, 84, 14, 108, 4, sun) + move('spin', L('Ow', 48, 60, 108, 108, cream) + L('Ow', 74, 86, 56, 56, pink)) + box(170, 36, 20, 156, 6, sun)
    + move('rise', L('om', 122, 26, 26, 26, cream)) + move('rise late', L('om', 150, 6, 18, 18, cream))],
  clock: [sun, ink, move('ring', turned(-34, 50, 46, box(22, 20, 62, 38, 19, red)) + turned(34, 150, 46, box(116, 20, 62, 38, 19, red)) + box(92, 2, 16, 34, 4, ink)) + turned(32, 52, 182, box(42, 160, 20, 38, 4, ink)) + turned(-32, 148, 182, box(138, 160, 20, 38, 4, ink))
    + box(34, 42, 132, 132, 62, cream) + L('OW', 20, 30, 160, 156, ink) + L('Lm', 92, 66, 42, 54, red)],
  cards: ['#e8003f', cream, `<g transform="translate(11 6) scale(.89)">` + ace(-36, 26, 54, sun) + ace(-12, 48, 38, pink) + ace(12, 78, 38, sky) + move('hop', ace(36, 100, 54, cream)) + '</g>'],
  trophy: ['#5a24ff', cream, L('Cm', 6, 24, 66, 68, '#ff9f0a') + L('Cm', 128, 24, 66, 68, '#ff9f0a', 0, true) + turned(180, 100, 146, L('Tw', 44, 98, 112, 92, pink)) + box(60, 14, 80, 80, 8, '#ffe58a') + L('Uw', 38, 14, 124, 110, sun) + move('hop', L('1m', 84, 26, 30, 56, '#5a24ff'))],
  heart: ['#ff2f5b', cream, move('split-a', L('3w', 10, 10, 176, 86, cream, -90)) + move('split-b', turned(7, 106, 140, L('Vw', 26, 98, 158, 100, sun)))],
  bubble: ['#00985a', cream, move('hop', L('Qw', 2, 6, 130, 116, cream, 0, true) + L('!m', 58, 26, 22, 56, red)) + L('Qw', 72, 88, 126, 110, ink) + move('typing', L('.m', 102, 126, 15, 15, sun) + L('.m', 127, 126, 15, 15, sun) + L('.m', 152, 126, 15, 15, sun))],
  dice: ['#0a7bff', cream, turned(14, 130, 134, box(72, 76, 116, 116, 24, sun) + [[92, 96], [148, 96], [120, 124], [92, 152], [148, 152]].map(([x, y]) => L('.m', x, y, 20, 20, ink)).join('')) + move('roll', turned(-13, 58, 60, box(8, 10, 100, 100, 22, cream) + L('.w', 42, 44, 32, 32, '#ff2f5b')))],
  phone: ['#2a3bff', cream, box(26, 4, 104, 192, 26, ink) + box(38, 24, 80, 146, 10, pink) + move('hop', L(':m', 57, 66, 42, 17, ink, 90) + L(')m', 50, 98, 56, 24, ink, 90)) + move('wave', L(')n', 140, 74, 19, 54, sun) + L(')n', 164, 52, 27, 98, sun))],
  gym: ['#ff3b2f', cream, move('lift', turned(-16, 100, 104, box(0, 97, 200, 14, 4, ink) + [[22, 34, cream], [40, 54, sun], [136, 54, sun], [160, 34, cream]].map(([x, half, fill]) => box(x, 104 - half, fill === sun ? 24 : 18, half * 2, 6, fill)).join(''))) + move('rise', L('!m', 146, 0, 17, 40, cream)) + move('rise late', L('!m', 174, 10, 12, 28, cream))],
  clover: ['#00854a', cream, turned(-14, 100, 150, L(')n', 92, 104, 28, 94, sun)) + move('sway', L('3w', 54, 2, 92, 74, '#b6f34f', -90) + L('3w', 4, 62, 82, 86, '#b6f34f', 180) + L('3w', 114, 62, 82, 86, '#b6f34f'))],
  coffee: ['#ff4a1c', cream, move('steam', L('Sn', 50, 2, 30, 62, sun)) + move('steam late', L('Sn', 90, 2, 30, 62, sun)) + L('Dm', 122, 86, 70, 66, cream) + box(46, 86, 82, 68, 8, '#7a1f0a') + L('Uw', 20, 76, 130, 100, cream) + L('_w', 0, 182, 172, 15, ink)],
  moon: ['#1b1147', cream, turned(-28, 84, 112, L('Cw', 6, 28, 154, 166, sun)) + move('rise', L('Zw', 92, 74, 56, 48, cream)) + move('rise late', L('Zw', 142, 36, 38, 33, pink)) + move('twinkle', L('*m', 170, 4, 26, 26, sky)) + move('twinkle', L('*m', 8, 6, 24, 24, cream))],
  pizza: ['#d9142f', cream, L('Vw', 12, 44, 176, 154, '#ffb52e') + '<path d="M44 60h112L104 174h-8Z" fill="#ffd768"/>' + L('(w', 0, 2, 200, 52, '#7a2208', 90) + move('hop', L('Ow', 58, 66, 36, 34, red) + L('Ow', 108, 64, 36, 34, red) + L('Ow', 84, 108, 32, 30, red))],
  party: ['#7a19e0', cream, turned(38, 66, 146, L('Vw', 10, 84, 112, 116, sun) + '<path d="M32 96h68L70 182h-8Z" fill="#ff5fb0"/>') + move('hop', turned(28, 128, 50, L('!m', 116, 12, 26, 78, cream))) + move('twinkle', L('*w', 148, 72, 48, 48, sky)) + move('hop late', turned(-10, 90, 30, L('Sn', 78, 0, 26, 58, '#ff5fb0'))) + move('twinkle', L('+m', 160, 10, 32, 32, sun)) + turned(60, 166, 148, L('?n', 154, 124, 26, 50, sun)) + L('om', 40, 32, 24, 24, sky)],
  sofa: ['#008d99', cream, box(26, 36, 148, 110, 34, '#ff9a6b') + L('Ow', 40, 48, 58, 58, '#ff7d4d') + L('Ow', 102, 48, 58, 58, '#ff7d4d') + box(34, 104, 132, 44, 10, sun) + L('UW', 0, 84, 200, 96, red) + box(40, 140, 120, 34, 0, red) + L('.m', 24, 182, 18, 18, ink) + L('.m', 158, 182, 18, 18, ink) + move('rise', L('Zw', 146, 12, 30, 25, cream)) + move('rise late', L('Zw', 180, -8, 20, 17, cream))],
  gift: ['#e8143c', cream, box(18, 70, 164, 126, 12, pink) + L('?m', 32, 112, 40, 68, '#e8143c') + L('!m', 136, 112, 21, 68, '#e8143c') + box(84, 70, 32, 126, 0, sun) + move('lift', L('8w', 34, 2, 132, 62, sun, 90) + box(6, 56, 188, 42, 8, cream) + box(84, 56, 32, 42, 0, sun))],
  pumpkin: ['#24103f', cream, pumpkin()]
};
