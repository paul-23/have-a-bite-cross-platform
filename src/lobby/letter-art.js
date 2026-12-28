// Con qué se dibuja con letras: colocar una, ponerle una caja detrás, girarla y moverla. Lo usan la portada y las temporadas.
import { letters } from './letters.js';

export const ink = '#170f2b', cream = '#fff2dc', sun = '#ffc91f', pink = '#ff8fc6', sky = '#7fe3ff', red = '#ff3d2e';
const round = value => +value.toFixed(3);
// Una letra encajada en una caja; «turn» la gira y «flip» la pone del revés.
export const L = (name, x, y, w, h, fill, turn = 0, flip = false) => {
  const [width, height, shape] = letters[name], lying = Math.abs(turn) === 90, across = lying ? h : w, along = lying ? w : h;
  return `<path fill="${fill}" transform="translate(${round(x + w / 2)} ${round(y + h / 2)})${turn ? ` rotate(${turn})` : ''} scale(${round((flip ? -1 : 1) * across / width)} ${round(along / height)}) translate(${-width / 2} ${-height / 2})" d="${shape}"/>`;
};
export const box = (x, y, w, h, r, fill) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;
export const move = (kind, shapes) => `<g class="${kind}">${shapes}</g>`;
export const turned = (angle, x, y, shapes) => `<g transform="rotate(${angle} ${x} ${y})">${shapes}</g>`;

export const pumpkin = () => L('Jm', 90, 2, 38, 52, '#b6f34f') + L('Ow', 2, 42, 116, 154, '#ff6a00') + box(24, 70, 70, 98, 30, '#ff6a00') + L('Ow', 82, 42, 116, 154, '#ff6a00') + box(106, 70, 70, 98, 30, '#ff6a00') + L('On', 58, 38, 84, 160, '#ff9f2e') + box(88, 60, 24, 116, 0, '#ff9f2e')
    + move('glow', L('Aw', 32, 78, 54, 44, ink) + L('Aw', 114, 78, 54, 44, ink) + L('Ww', 38, 132, 64, 36, ink) + L('Ww', 98, 132, 64, 36, ink));

// El dibujo de cada temporada, por su premio. Son funciones para que los juegos, que solo miran las fechas, no carguen con ellos.
export const festivals = {
  snow: () => box(86, 176, 28, 24, 3, '#c98a4a') + L('Aw', 16, 112, 168, 72, '#23b978') + L('Aw', 36, 66, 128, 64, '#3fd896') + L('Aw', 58, 28, 84, 54, '#7df0bb') + move('twinkle', L('*w', 78, 0, 44, 44, sun)),
  spooky: pumpkin,
  sun: () => move('twinkle', L('*w', 0, 0, 200, 200, '#ff8a1f')) + box(42, 42, 116, 116, 58, sun) + L('8w', 50, 74, 100, 40, ink, 90) + L(')m', 76, 124, 48, 18, ink, 90),
  love: () => move('hop', L('3w', 12, 14, 176, 86, '#ff6b9d', -90) + L('Vw', 14, 84, 172, 106, '#ff6b9d')),
  bloom: () => turned(-10, 100, 160, L(')n', 92, 110, 24, 88, '#7be07a')) + move('twinkle', L('*w', 22, 0, 156, 156, pink)) + box(72, 50, 56, 56, 28, sun),
  party: () => [[52, sky], [89, sun], [126, pink]].map(([x, fill]) => turned(180, x + 11, 50, L('!m', x, 22, 22, 56, fill))).join('') + box(18, 84, 164, 108, 14, '#c79bff') + L('Ww', 18, 84, 82, 46, cream) + L('Ww', 100, 84, 82, 46, cream) + box(18, 76, 164, 22, 8, cream)
};
