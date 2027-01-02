// Dibuja los marcos de las fotos de perfil: node scripts/frame-art.mjs > src/frames.css
// Cada marco es una sola banda que ocupa el 10 % de fuera del círculo; la foto entra entera en lo que queda.
// Capas, de arriba abajo: adorno (SVG), volumen (luz y sombra de un aro redondo) y color.

const n = value => +value.toFixed(1);
const at = (angle, radius) => [n(50 + radius * Math.sin(angle * Math.PI / 180)), n(50 - radius * Math.cos(angle * Math.PI / 180))];
const around = (count, draw, from = 0) => Array.from({ length: count }, (_, i) => draw(from + i * 360 / count, i)).join('');
const dot = (angle, radius, size, fill, extra = '') => { const [x, y] = at(angle, radius); return `<circle cx='${x}' cy='${y}' r='${size}' fill='${fill}'${extra}/>`; };
const turned = (shape, angle, fill, extra = '') => `<path d='${shape}' transform='rotate(${n(angle)} 50 50)' fill='${fill}'${extra}/>`;
// Un tramo de la banda entre dos ángulos; «twist» adelanta el borde de fuera y lo deja en diagonal.
const band = (from, to, fill, twist = 0) => `<path d='M${at(from, 39)}L${at(from + twist, 51)}A51 51 0 0 1 ${at(to + twist, 51)}L${at(to, 39)}Z' fill='${fill}'/>`;
const svg = body => `url("data:image/svg+xml,${`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'>${body}</svg>`.replaceAll('#', '%23').replaceAll('<', '%3C').replaceAll('>', '%3E')}")`;

const sheen = (from, ...colors) => `conic-gradient(from ${from}deg,${[...colors, colors[0]].join(',')})`;
const star = 'M50 1 51.3 3.8 54 5 51.3 6.2 50 9 48.7 6.2 46 5 48.7 3.8Z';
const heart = 'M50 9.2C46.2 6.6 45 4.6 46.3 2.9 47.5 1.4 49.3 1.8 50 3.3 50.7 1.8 52.5 1.4 53.7 2.9 55 4.6 53.8 6.6 50 9.2Z';
const gem = (angle, [light, color, dark]) => turned('M50 .8 54.4 5 50 9.4 45.6 5Z', angle, dark) + turned('M50 1.7 53.3 5 50 8.3 46.7 5Z', angle, color) + turned('M50 1.7 53.3 5 46.7 5Z', angle, light);

const ruby = ['#ff9db0', '#f0285a', '#7d0c2c'], sea = ['#a6f0ff', '#19a5e0', '#0b4a78'];
const frames = {
  // Logros
  mint: [sheen(215, '#0b8f76', '#5ff0c9', '#eafff8', '#3fe0b4', '#0b8f76', '#35d6ad', '#c9fff0', '#1fb795')],
  sun: [sheen(200, '#ff5c7a', '#ff9a4d', '#ffe08a', '#fffbe0', '#ffc24d', '#ff7a4d', '#ff4f86', '#ffb057', '#ffe9a8', '#ff8a4a')],
  prism: [sheen(20, '#ff7ad9', '#b98bff', '#6fb4ff', '#5ff3ec', '#a5ffb0', '#fff59a', '#ffb07a'),
    around(12, a => band(a, a + 11, '#ffffff66', 7))],
  vault: [sheen(215, '#0d5a5e', '#2fc7bd', '#d5fff7', '#1f9c98', '#0d5a5e', '#27b3ab', '#a9fff0', '#14777a'),
    around(8, a => dot(a, 45, 3.5, '#6b3f0a') + dot(a, 45, 2.9, '#f7bb3d') + dot(a - .9, 46, 1.1, '#fff6cf'))],
  cat: [sheen(215, '#ff9a5c', '#ffc48a', '#ffe9cb', '#ffb877', '#ff9a5c', '#ffc088', '#ffe2bd', '#ffab69'),
    around(14, a => turned('M47.4 0h5.2L50 9.3Z', a, '#b8481f'), 12.9)],
  crown: [sheen(215, '#9a5b0c', '#f2b632', '#fff8d0', '#ffd75e', '#9a5b0c', '#eeb02e', '#fff3b8', '#c98516'),
    around(4, (a, i) => gem(a, i % 2 ? sea : ruby)) + around(8, a => dot(a, 45, 1.6, '#fffdf0'), 22.5)],
  nova: [sheen(300, '#2a1670', '#6a3df0', '#e05cff', '#6a3df0', '#1e1a78', '#1f7df0', '#6ff5ff', '#2b57e0'),
    around(5, (a, i) => turned(star, a, '#fff') + dot(a + 24, i % 2 ? 43.4 : 46.6, .9, '#fff') + dot(a + 47, i % 2 ? 46.4 : 43.8, .7, '#d9ccff'), 30)],
  // Premios de temporada
  winter: ['#fffaf2', around(12, a => band(a, a + 11, '#e8283f', 9) + band(a + 18, a + 22.5, '#1c9c62', 9))],
  halloween: [sheen(215, '#f2600c', '#ff9a2b', '#ffe08a', '#ffa63a', '#f2600c', '#ff8f24', '#ffd777', '#ff7a18'),
    around(13, a => turned('M37.6-1h24.8L50 7.8Z', a, '#35115c') + turned('M44.6.4h10.8L50 4.3Z', a, '#8b3df0'))],
  summer: [sheen(0, '#14b8d4', '#4ff0e0', '#1390d8', '#4ff0e0'),
    around(16, a => turned('M45.6 10.6 50 .8 54.4 10.6Z', a, '#ffd23f') + turned('M50 .8 54.4 10.6H50Z', a, '#ff9f2e'))],
  love: [sheen(215, '#c2185b', '#ff5c93', '#ffd0de', '#ff6f9f', '#c2185b', '#ff5c93', '#ffc2d4', '#e0336f'),
    around(8, a => turned(heart, a, '#fff'))],
  bloom: [sheen(0, '#3f9e4a', '#8ad95f', '#2f8a4a', '#8ad95f'),
    around(9, a => turned('M50 10.4C43 9.5 40.6 4.5 42.6.4 46-.6 48.6.6 50 2.4 51.4.6 54-.6 57.4.4 59.4 4.5 57 9.5 50 10.4Z', a, '#ff8ccb') + turned('M50 10.4C47.5 7 47.6 4.5 50 2.4 52.4 4.5 52.5 7 50 10.4Z', a, '#ffd1ec') + dot(a, 42.2, 1.7, '#ffe066'))],
  party: [sheen(200, '#5b2bd6', '#8b4dff', '#c04dff', '#7a3cf0'),
    around(16, (a, i) => turned('M44.6 0h10.8L50 9.2Z', a, ['#ffd23f', '#ff5c9a', '#45e6ff', '#7cf57a'][i % 4]))]
};

const volume = 'radial-gradient(closest-side,#0006 80%,#0000 83%,#fff6 88%,#fff0 92%,#0000 95%,#0005)';
process.stdout.write('/* Marcos de las fotos de perfil. Los genera scripts/frame-art.mjs: no se editan a mano. */\n'
  + Object.entries(frames).map(([id, [color, trim]]) => `[data-rim=${id}]{--ring:${[trim && svg(trim), volume, color].filter(Boolean).join(',')}}\n`).join(''));
