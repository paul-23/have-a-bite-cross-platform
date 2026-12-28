// Dibujos de Guindilla: cartas, olla y vaso. Los comparten la mesa, el lobby y la imagen de los enlaces.
// Ningún dibujo de carta lleva identificadores: se repiten muchas veces en la misma página.
const ink = '#2b1224';
const o = `stroke="${ink}" stroke-width="3.4" stroke-linejoin="round" stroke-linecap="round"`;
const line = (d, color = ink, width = 3.4) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, fill) => `<path d="${d}" fill="${fill}" ${o}/>`;
const shade = (d, fill, opacity = 1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
const shine = (d, width = 4) => line(d, '#ffffffb8', width);
const at = (x, y, turn, size, art) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${art}</g>`;
const star = (x, y, r, fill = '#fff') => `<path d="M${x} ${y - r}q${r * .16} ${r * .84} ${r} ${r}-${r * .84} ${r * .16}-${r} ${r}-${r * .16}-${r * .84}-${r}-${r} ${r * .84}-${r * .16} ${r}-${r}Z" fill="${fill}"/>`;

// Las guindillas, de menos a más: cada número es una distinta. Centradas en 0,0 y dentro de ±36.
const stem = (x, y, turn = 0, size = 1) => at(x, y, turn, size, shape('M-11 6Q-10-3-3-4-4-11 2-16l5 3Q3-8 4-4 11-3 12 6 6 2 1 7-5 2-11 6Z', '#4f9b45'));
const peppers = [
  // 0 · Pan
  shape('M-31 8C-39-4-30-19-14-18-8-25 9-25 15-18 31-19 38-4 31 8L28 20Q0 27-27 20Z', '#e8a758') + shade('M-27 6Q0 14 28 6l-2 11Q0 23-25 17Z', '#c98138')
    + line('M-17-10-9-1M-2-13 5-3M13-10l7 9', '#fff0cd', 5) + shine('M-27-3q0-7 7-9'),
  // 1 · Pimiento dulce
  shape('M-3-16C-14-23-29-17-28-1-27 17-20 29-9 28-4 28-4 25 0 25S5 28 10 28C21 28 28 16 28-1 28-17 13-23 3-16Z', '#7ac24d') + shade('M7-15C18-19 27-13 26 0 25 15 19 26 10 26 5 26 14 12 7-15Z', '#4f9b45', .75)
    + line('M-7-14q-5 19-1 38', '#3d7f3a', 2.6) + shine('M-21-6q-1 9 3 17') + stem(0, -18),
  // 2 · Pimiento de freír, corto y arrugado
  at(0, 0, 22, 1, shape('M-10-20C-20-14-17-3-15 4-14 13-8 25 2 33 8 27 15 14 15 4 18-5 19-15 10-20 4-24-4-24-10-20Z', '#a6c93b') + shade('M6-20C16-15 15-6 13 3 12 14 7 24 2 31 6 14 10-2 6-20Z', '#7ba12d', .8) + line('M-9-4q5 3 10 0M-7 9q5 3 9 0', '#6d8f28', 2.6) + shine('M-10-12q-2 5-1 9') + stem(0, -21)),
  // 3 · Guindilla amarilla
  shape('M-13-21C-24-14-24 2-14 14-4 26 15 32 30 25 14 21 5 10 5-3 5-14-2-26-13-21Z', '#ffc933') + shade('M-2-19C5-10 0 2 10 13 16 20 22 23 28 24 12 30-3 24-13 13 4 17-6-4-2-19Z', '#ee9a1e', .75) + shine('M-16-9q-1 9 5 16') + stem(-9, -21, -14),
  // 4 · Farolillo naranja
  shape('M-9-18C-25-19-32-7-27 5-24 13-14 15-11 22-9 28-3 33 2 30 9 27 8 20 14 15 24 9 32-2 25-12 20-20 11-19 7-16 2-21-4-21-9-18Z', '#ff8b2e') + shade('M9-15C20-20 28-9 22 0 15 9 11 9 9 18 7 26 3 29-1 28 6 14 14 2 9-15Z', '#dd5a1c', .75)
    + line('M-8-14q-6 13 1 27M3-15q3 12-1 25', '#c44d18', 2.6) + shine('M-22-8q-1 7 3 11') + stem(0, -18),
  // 5 · Guindilla larga
  at(1, 0, 0, 1, shape('M-25-19C-31-10-23 4-9 14 5 24 22 26 34 18 20 18 9 11 1 0-6-10-13-25-25-19Z', '#f2453a') + shade('M-14-18C-8-6 0 6 13 13 20 17 26 18 31 18 19 24 4 21-9 12 2 10-14-4-14-18Z', '#b9202f', .8) + shine('M-24-9q2 8 9 14') + stem(-20, -20, -24, .95)),
  // 6 · Dos guindillas atadas
  at(-9, 2, 26, .82, shape('M-9-22C-18-12-14 6-6 18 1 28 6 34 12 38 12 22 12 2 7-14 4-24-4-28-9-22Z', '#e8352f') + shine('M-8-10q0 9 4 17') + stem(-1, -23, -4))
    + at(11, 1, -24, .82, shape('M8-22C17-12 14 6 6 18 0 28-5 34-12 38-12 22-12 2-7-14-4-24 3-28 8-22Z', '#ff5a3c') + shade('M8-19C15-8 11 7 4 18 0 25-5 31-9 34 0 18 7-2 3-22Z', '#c42a26', .7) + stem(1, -23, 4)) + line('M-9-19Q0-9 9-19', '#ffd35c', 4.5),
  // 7 · La que nadie debería probar
  shade('M-33 20C-41 3-29-5-31-20-21-15-20-6-17-3-18-19-8-27-7-38 6-30 6-18 7-11 13-16 14-23 13-30 28-19 24-8 29-4 37 8 33 22 24 28 9 36-11 36-24 29-29 27-32 23-33 20Z', '#ffb52e') + line('M-33 20C-41 3-29-5-31-20-21-15-20-6-17-3-18-19-8-27-7-38 6-30 6-18 7-11 13-16 14-23 13-30 28-19 24-8 29-4 37 8 33 22 24 28 9 36-11 36-24 29-29 27-32 23-33 20Z', ink, 3)
    + at(0, 7, 0, .92, shape('M-9-18C-25-17-27-4-21 6-17 13-9 14-6 23-5 28-1 32 5 35 3 28 6 22 10 16 19 9 28-4 19-14 13-20 7-18 4-16 0-20-5-20-9-18Z', '#a3123a') + line('M-13-5q5 4 10-1M2 1q6 3 10-2M-9 8q5 3 9-1', '#e4446a', 2.8) + stem(-2, -17))
];

const flame = (x, y, size) => at(x, y, 0, size, shape('M0-30C4-17 19-11 18 7 17 20 8 26 0 26S-18 19-17 6C-16-2-10-5-9-14-4-12-2-8-2-5 2-11 3-20 0-30Z', '#ff7a2f') + shade('M1-7C3 0 10 3 9 12 8 20 4 23 0 23S-9 19-8 12C-7 7-3 6-2 1Z', '#ffe06a'));
const pan = (soup, lid = '') => shape('M-32-6h-7a4 4 0 0 0-4 4v3a4 4 0 0 0 4 4h7ZM32-6h7a4 4 0 0 1 4 4v3a4 4 0 0 1-4 4h-7Z', '#5a4470') + shape('M-32-12H32V14Q32 26 20 26H-20Q-32 26-32 14Z', '#8c76ab') + shade('M12-10H30V13Q30 24 19 24H7Q15 8 12-10Z', '#5a4470', .6) + shine('M-24 0v11')
  + `<ellipse cy="-12" rx="32" ry="8.500" fill="${soup}" ${o}/>` + lid;
const bowl = (soup = '#ff7a2f') => shape('M-28-2H28C28 14 17 24 8 24H-8C-17 24-28 14-28-2Z', '#fff') + shade('M10 0H26C25 13 15 22 7 22H0C9 16 11 9 10 0Z', '#cdbbe0') + `<ellipse cy="-2" rx="28" ry="7.500" fill="${soup}" ${o}/>`;
const spoon = shape('M-4-6-1 34q1 4 4 3 3-1 2-5L-1-7Z', '#d9964f') + `<ellipse cx="-3" cy="-17" rx="11" ry="14" fill="#edb673" ${o}/>` + shine('M-8-20q0-5 4-7', 3);
const steam = (x, y, color = '#fff') => line(`M${x} ${y}q-7-7 0-14t0-14`, color, 5);
const chilliBomb = shape('M8-20C9-31 18-34 25-29', 'none') + line('M8-20C9-31 18-34 25-29', '#edb673', 3) + star(27, -31, 11, '#ffd23e') + shape('M-1-22h17l1 9H-3Z', '#4f9b45') + `<circle cx="3" cy="7" r="26" fill="#e02e3b" ${o}/>` + shade('M14-15A25 25 0 0 1-9 28 32 32 0 0 0 14-15Z', '#9a1233', .8) + shine('M-15 2q2-9 10-12', 5);

const specials = {
  more1: ['#6a3fb0', '#d9bcff', at(0, 2, 0, 1, bowl()) + steam(-9, -16) + steam(9, -16)],
  more2: ['#4b2c97', '#c4b0ff', at(9, -10, 0, .8, bowl('#ffc933')) + at(-6, 14, 0, .88, bowl())],
  pass: ['#2f7fae', '#b9ecff', at(4, 12, 64, 1, spoon) + line('M-19 4q-9-8 0-16t0-16M-3-2q-9-8 0-16t0-14M13 0q-8-7 0-14t0-13', '#fff', 5)],
  skip: ['#b3407c', '#ffc6e2', at(8, -8, 142, .95, shape('M-13-8H13L16 24Q16 29 11 29H-11Q-16 29-16 24Z', '#fff') + shade('M3-6H11L14 24Q14 27 10 27H4Q9 12 3-6Z', '#d9c3da') + shape('M-13-8Q-13-24 0-24T13-8Z', '#a894c4') + '<circle cx="-5" cy="-15" r="2" fill="#2b1224"/><circle cx="1" cy="-18" r="2" fill="#2b1224"/><circle cx="6" cy="-14" r="2" fill="#2b1224"/>')
    + '<g fill="#fff"><circle cx="-14" cy="14" r="2.800"/><circle cx="-20" cy="22" r="2.800"/><circle cx="-10" cy="25" r="2.800"/><circle cx="-24" cy="32" r="2.800"/><circle cx="-13" cy="35" r="2.800"/></g>'],
  reverse: ['#1d8a7a', '#b4f5e2', line('M-29 5A29 29 0 0 1 20-21M29-3A29 29 0 0 1-20 21', ink, 10) + line('M-29 5A29 29 0 0 1 20-21M29-3A29 29 0 0 1-20 21', '#fff', 4.500) + shape('M14-32 30-19 12-10ZM-14 32-30 19-12 10Z', '#fff') + at(1, -5, 24, .72, spoon)],
  set0: ['#2aa3b8', '#c8f7ff', at(0, 5, 0, .92, pan('#e8fbff')) + star(-20, -26, 10) + star(21, -29, 13) + star(2, -19, 6)],
  set10: ['#e08a1d', '#ffe7a6', at(0, -9, 0, .82, pan('#ffb52e')) + flame(-16, 25, .4) + flame(0, 24, .5) + flame(16, 25, .4)],
  set21: ['#d42f3c', '#ffc2a8', at(0, 9, 0, .88, pan('#ff4a2b')) + '<g fill="#ff6a3a" stroke="#2b1224" stroke-width="3"><circle cx="-14" cy="-9" r="8"/><circle cx="4" cy="-14" r="11"/><circle cx="19" cy="-7" r="6"/></g>' + steam(-18, -21) + steam(8, -27) + steam(25, -17)],
  redeal: ['#c25a28', '#ffd9b3', at(-9, 2, -13, 1, shape('M-17-25H17V25H-17Z', '#fff1d6') + line('M-9-14H9M-9-5H9M-9 4H4', '#c98138', 3.400)) + at(11, 4, 11, 1, shape('M-17-25H17V25H-17Z', '#fff') + line('M-8-15H8', '#e02e3b', 4) + line('M-8-4H8M-8 5H8M-8 14H3', '#b49ab0', 3.400))],
  bomb: ['#4a1230', '#ff9d86', chilliBomb]
};
const heat = ['#efd3a0', '#8fcf62', '#c4d64c', '#ffd24d', '#ffa63d', '#ff7547', '#ee4141', '#a3153f'];
const pale = ['#fff7e4', '#f2ffdf', '#fbffdc', '#fff9da', '#fff1d8', '#ffe9da', '#ffe2d6', '#ffd6cf'];

const font = `font-family="Anybody,'DM Sans',system-ui,sans-serif" font-weight="900"`;
// Señal de la esquina: se reconoce la carta aunque solo asome el borde.
const signs = {
  more1: '+1', more2: '+2', set0: '=0', set10: '=10', set21: '=21',
  pass: 'M-8 0H6M1-6l7 6-7 6', skip: 'M-9 6Q-6-7 5-3M7-10v8H-1M9 7H5', reverse: 'M-8-3H6l-4-5M8 4H-6l4 5',
  redeal: 'M-8-5h4L4 5h5M-8 5h4l3-3M2-3l2-2h5M6-8l3 3-3 3M6 2l3 3-3 3', bomb: 'M0-8V2M0 8v.01'
};
function corner(rank) {
  const sign = typeof rank === 'number' ? String(rank) : signs[rank];
  if (sign.startsWith('M')) return line(sign, ink, 8.500) + line(sign, '#fff', 3.800);
  const size = sign.length > 2 ? 18 : sign.length > 1 ? 21 : 30;
  // Los signos + y = de la fuente de títulos se empastan a este tamaño.
  const type = sign.length > 1 ? font.replace('Anybody,', '') : font;
  return `<text text-anchor="middle" y="${size * .36}" ${type} font-size="${size}" fill="#fff" stroke="${ink}" stroke-width="6" stroke-linejoin="round" paint-order="stroke">${sign}</text>`;
}

// El rótulo dice qué hace la carta, en una o dos líneas que llenan el ancho.
function banner(label) {
  const words = label.split(' ');
  let lines = [label];
  for (let cut = 1; cut < words.length; cut++) {
    const next = [words.slice(0, cut).join(' '), words.slice(cut).join(' ')];
    if (lines.length < 2 || Math.max(...next.map(text => text.length)) < Math.max(...lines.map(text => text.length))) lines = next;
  }
  const size = Math.min(20, 100 / (Math.max(...lines.map(text => text.length)) * .67)).toFixed(1);
  return `<path d="M7 112H113V150.500A10.500 10.500 0 0 1 102.500 161H17.500A10.500 10.500 0 0 1 7 150.500Z" fill="${ink}"/>
    <g ${font} font-size="${size}" fill="#fff" text-anchor="middle">${lines.map((text, i) => `<text x="60" y="${lines.length > 1 ? 131.500 + i * 20 : 143}">${text}</text>`).join('')}</g>`;
}

export function face({ rank }, label = '') {
  const number = typeof rank === 'number';
  const [tone, glow, art] = number ? [heat[rank], pale[rank], peppers[rank]] : specials[rank];
  const edge = corner(rank), sign = signs[rank], y = number ? 83 : label ? 67 : 84;
  return `<rect x="1.500" y="1.500" width="117" height="165" rx="15" fill="#fffaf0" stroke="${ink}" stroke-width="3"/>
    <rect x="7" y="7" width="106" height="154" rx="10.500" fill="${tone}"/>
    <path d="M7 118Q34 101 60 117T113 112V150.500A10.500 10.500 0 0 1 102.500 161H17.500A10.500 10.500 0 0 1 7 150.500Z" fill="${ink}" opacity=".13"/>
    ${number ? `<circle cx="60" cy="82" r="45" fill="${glow}"/>` : `<g fill="${glow}"><circle cx="60" cy="${y}" r="${label ? 41 : 45}" opacity=".28"/><circle cx="60" cy="${y}" r="${label ? 33 : 37}" opacity=".3"/></g>`}
    <g transform="translate(60 ${y}) scale(${number ? 1.12 : label ? .95 : 1.08})">${art}</g>
    <g transform="translate(${number || sign.startsWith('M') ? 22 : sign.length > 2 ? 31 : 27} 25)">${edge}</g>
    ${number ? `<g transform="translate(98 142) rotate(180)">${edge}</g>` : label && banner(label)}`;
}

export function back() {
  const small = at(0, 0, 0, .3, peppers[5]);
  const field = [[24, 28], [60, 22], [96, 28], [24, 140], [60, 146], [96, 140]].map(([x, y], i) => at(x, y, i * 47, 1, small)).join('');
  return `<rect x="1.500" y="1.500" width="117" height="165" rx="15" fill="#fffaf0" stroke="${ink}" stroke-width="3"/>
    <rect x="7" y="7" width="106" height="154" rx="10.500" fill="#8f1f3d"/><g opacity=".8">${field}</g>
    <circle cx="60" cy="84" r="37" fill="#ffd24d" ${o}/><circle cx="60" cy="84" r="29" fill="#fff3cf"/><g transform="translate(60 84) scale(.82)">${peppers[5]}</g>`;
}

// Vaso de leche: lleno es una vida; vacío, una que ya se ha bebido.
export const glass = `<path class="gd-milk" d="M8 14H32L29.500 41Q29 45 25 45H15Q11 45 10.500 41Z" fill="#fff"/><path d="M5 5H35L31 42Q30.500 47 25.500 47H14.500Q9.500 47 9 42Z" fill="#dcefff" fill-opacity=".22" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><path d="M13 20l1 14" stroke="#fff" stroke-width="2.600" stroke-linecap="round" opacity=".75"/>`;

// La olla de la mesa, de cristal para ver cuánto falta. Solo hay una por página.
export function pot() {
  const wave = 'M-240 0q30-11 60 0t60 0 60 0 60 0 60 0 60 0 60 0 60 0V190H-240Z';
  const fire = (x, size, late) => `<g transform="translate(${x} 232) scale(${size})"><g class="gd-flame${late ? ' late' : ''}">${shade('M0-30C4-17 19-11 18 7 17 20 8 26 0 26S-18 19-17 6C-16-2-10-5-9-14-4-12-2-8-2-5 2-11 3-20 0-30Z', '#ff6a2a')}${shade('M1-7C3 0 10 3 9 12 8 20 4 23 0 23S-9 19-8 12C-7 7-3 6-2 1Z', '#ffd84f')}</g></g>`;
  const bubble = (x, r, i) => `<circle class="gd-bubble" cx="${x}" cy="180" r="${r}" style="--i:${i}"/>`;
  const mark = (y, n) => `<path d="M203 ${y}h-14" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".75"/><text x="183" y="${y + 4.500}" text-anchor="end" ${font} font-size="13" fill="#fff" opacity=".8">${n}</text>`;
  return `<defs><clipPath id="gd-inside"><path d="M36 62H204V166Q204 198 172 198H68Q36 198 36 166Z"/></clipPath></defs>
    <g class="gd-fire">${fire(72, .9)}${fire(104, 1.150, true)}${fire(138, 1.200)}${fire(170, .9, true)}</g>
    <g class="gd-steam">${[86, 120, 154].map((x, i) => `<path style="--i:${i}" d="M${x} 48q-13-12 0-24t0-24" fill="none" stroke="#fff" stroke-width="9" stroke-linecap="round"/>`).join('')}</g>
    <path d="M36 86H20a9 9 0 0 0-9 9v13a9 9 0 0 0 9 9h16M204 86h16a9 9 0 0 1 9 9v13a9 9 0 0 1-9 9h-16" fill="none" stroke="#e9d9f3" stroke-width="11" stroke-linejoin="round"/>
    <path d="M36 62H204V166Q204 198 172 198H68Q36 198 36 166Z" fill="#ffffff14"/>
    <g clip-path="url(#gd-inside)"><g class="gd-level"><path class="gd-wave back" d="${wave}" transform="translate(120 -5)"/><path class="gd-wave" d="${wave}" transform="translate(120 0)"/>
      ${[58, 82, 104, 127, 149, 172, 190].map((x, i) => bubble(x, [5, 8, 4, 7, 5, 8, 4][i], i)).join('')}</g></g>
    ${mark(72, 21)}${mark(114, 14)}${mark(156, 7)}
    <path d="M54 86v66" stroke="#fff" stroke-width="7" stroke-linecap="round" opacity=".38"/>
    <path d="M36 62V166Q36 198 68 198H172Q204 198 204 166V62" fill="none" stroke="#e9d9f3" stroke-width="7" stroke-linecap="round"/>
    <path d="M28 60H212" stroke="#fff" stroke-width="10" stroke-linecap="round"/>`;
}
