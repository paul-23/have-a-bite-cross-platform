// Dibujos de Madriguera: los cuatro palos del bosque, sus animales y el reverso. Los comparten la mesa, el lobby y los enlaces.
// Ninguno lleva identificadores: se repiten muchas veces en la misma página.
const ink = '#12201f';
const o = `stroke="${ink}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;
const line = (d, color = ink, width = 3.2) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, fill) => `<path d="${d}" fill="${fill}" ${o}/>`;
const shade = (d, fill, opacity = 1) => `<path d="${d}" fill="${fill}" opacity="${opacity}"/>`;
const dot = (x, y, r, fill = ink) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const at = (x, y, turn, size, art) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${art}</g>`;
const star = (x, y, r, fill = '#fff3c4') => `<path d="M${x} ${y - r}q${r * .16} ${r * .84} ${r} ${r}-${r * .84} ${r * .16}-${r} ${r}-${r * .16}-${r * .84}-${r}-${r} ${r * .84}-${r * .16} ${r}-${r}Z" fill="${fill}"/>`;

// Los palos, centrados en 0,0 y dentro de ±36.
export const suitArt = {
  seta: shape('M-9 3C-8 14-13 22-15 30-8 35 9 35 16 30 13 22 9 14 10 3Z', '#fff2dc') + shade('M3 5H9C8 14 12 22 14 29 10 32 5 32 1 32 6 22 5 12 3 5Z', '#d9bd98', .8)
    + shape('M-34 5C-35-18-18-32 1-32 20-32 35-17 34 5 24 12-23 12-34 5Z', '#e8404a') + shade('M14-28C27-22 32-9 31 3 22 9 4 9-6 8 12 2 20-12 14-28Z', '#ae2340', .75)
    + `<g fill="#fff2dc"><ellipse cx="-15" cy="-13" rx="7" ry="6" transform="rotate(-24 -15 -13)"/><ellipse cx="6" cy="-20" rx="6" ry="4.5"/><ellipse cx="19" cy="-5" rx="5.5" ry="6"/><ellipse cx="-2" cy="-1" rx="5" ry="4"/></g>`,
  bellota: shape('M-24-6C-26 12-14 25 0 34 14 25 26 12 24-6Z', '#f2a93b') + shade('M8-5H22C23 11 13 22 0 31 10 18 12 6 8-5Z', '#c6721f', .8) + line('M-15 4q1 9 7 15', '#ffe3a1', 4)
    + line('M1-27Q0-34 7-37', ink, 7) + line('M1-27Q0-34 7-37', '#8a5a34', 3) + shape('M-31-9C-31-22-17-29 0-29S31-22 31-9C20-1-20-1-31-9Z', '#9a6238')
    + line('M-20-20l9 14M-8-26l12 21M6-27l12 19M20-20l-9 14M8-26-4-5M-6-27l-12 19', '#6d3f21', 2.2),
  helecho: line('M-16 35C-12 12-2-10 20-32', ink, 7.5)
    + [[-14, 24, 15], [-10, 11, 18], [-4, -1, 17], [3, -12, 14], [11, -22, 10]].map(([x, y, size]) =>
      shape(`M${x} ${y}q${-size * .75} ${-size * .95}-${size * 1.5}-${size * .55} ${size * .35} ${size * .8} ${size * 1.5} ${size * .55}Z`, '#58bf6b') + shape(`M${x} ${y}q${size * .35}-${size * .95} ${size * 1.5}-${size * .25}-${size * .55} ${size * .85}-${size * 1.5} ${size * .25}Z`, '#3a9a56')).join('')
    + line('M-16 35C-12 12-2-10 20-32', '#d4f7b0', 2.8),
  luna: shape('M9-33C-16-36-33-17-31 4-29 26-8 37 12 30 20 27 27 20 30 12 14 18-2 8-4-8-5-18 0-28 9-33Z', '#ffe08a') + shade('M-6-30C-24-24-31-8-28 8-25 24-8 33 9 28-8 27-20 14-20-4-20-15-15-25-6-30Z', '#eeb54c', .8)
    + dot(-16, 7, 3.6, '#dba03c') + dot(-7, 20, 2.6, '#dba03c') + star(17, -12, 10, '#fff') + star(27, 3, 5.5, '#fff')
};

const spines = Array.from({ length: 19 }, (_, i) => {
  const angle = (188 + i * 10.4) * Math.PI / 180, r = i % 2 ? 37 : 28;
  return `${(6 + Math.cos(angle) * r * .98).toFixed(1)} ${(12 + Math.sin(angle) * r * 1.14).toFixed(1)}`;
}).join('L');
const coil = 'M31 28H-16C-35 28-35 9-16 9H13C30 9 29-9 12-9H2C-14-9-15-24-3-28';

export const beastArt = {
  zorro: shape('M-33-35C-35-20-33-8-27 1L-4-17C-13-27-22-33-33-35Z', '#f2762e') + shape('M33-35C35-20 33-8 27 1L4-17C13-27 22-33 33-35Z', '#f2762e')
    + shade('M-28-28C-29-18-27-10-24-4L-11-16C-16-22-21-26-28-28ZM28-28C29-18 27-10 24-4L11-16C16-22 21-26 28-28Z', '#3a2230')
    + shape('M-32 2C-25-19-13-22 0-22S25-19 32 2C24 10 12 20 5 33Q0 38-5 33C-12 20-24 10-32 2Z', '#ff8a38')
    + shade('M-29 2C-20 1-11 6-7 15-5 21-4 28-3 33-11 21-20 10-29 2ZM29 2C20 1 11 6 7 15 5 21 4 28 3 33 11 21 20 10 29 2Z', '#fff4e2')
    + shade('M-5-21Q0-4 0 6 0-4 5-21Z', '#d9541d') + line('M-20-5Q-12-8-6 0M20-5Q12-8 6 0', ink, 3.4) + shade('M-18-3Q-12-5-8 1-14 4-18-3ZM18-3Q12-5 8 1 14 4 18-3Z', '#ffe06a') + dot(-12.5, -.6, 2) + dot(12.5, -.6, 2)
    + shape('M-5.5 28Q0 25 5.5 28 4 35 0 36-4 35-5.5 28Z', ink),
  erizo: line('M-6 30v5M16 30v5', ink, 8) + line('M-6 30v5M16 30v5', '#c98b5c', 3.4)
    + `<path d="M${spines}L38 27Q20 36-16 28Z" fill="#6d4a35" ${o}/>` + line('M-4-8l5 9M9-15l3 10M21-7l-1 10M-8 5l7 7M8 2l4 9M24 7l-3 9M0 18l7 4M15 16l3 8', '#b98a63', 2.8)
    + shape('M-11-4C-22-3-30 6-39 16-38 21-33 22-28 21-22 29-8 31 0 28-6 18-4 6-11-4Z', '#f4cfa0') + shape('M-14-3C-16-11-7-14-4-7-5-2-9 0-14-3Z', '#e0a878') + dot(-20, 9, 3.2) + dot(-19, 8, 1, '#fff') + dot(-38, 17, 4) + line('M-29 21q5 0 8-3', ink, 2.4),
  vibora: line(coil, ink, 18) + line(coil, '#c9b458', 11.6) + `<path d="${coil}" fill="none" stroke="#4d3b2b" stroke-width="5" stroke-dasharray="7 6" stroke-linejoin="round"/>`
    + line('M-16-31l-9-1M-25-32l-6-4M-25-32l-6 4', '#f2565f', 2.6) + shape('M-18-31C-14-39-2-42 9-38 15-34 14-24 7-20-3-17-14-22-18-31Z', '#dcc868') + line('M-2-38q6 6 4 17', '#4d3b2b', 2.8) + dot(-6, -32, 2.8) + dot(-5.4, -33, .9, '#fff') + shape('M-13-24l1 7 4-5Z', '#fff'),
  zarigueya: shape('M-32-32C-22-38-10-32-8-22L-22-9C-32-13-37-24-32-32ZM32-32C22-38 10-32 8-22L22-9C32-13 37-24 32-32Z', '#33313f') + shade('M-28-27C-22-31-15-27-14-21L-22-14C-28-17-30-23-28-27ZM28-27C22-31 15-27 14-21L22-14C28-17 30-23 28-27Z', '#f0a3ad')
    + shape('M-26-7C-22-23-10-27 0-27S22-23 26-7C27 5 15 16 8 27Q0 34-8 27C-15 16-27 5-26-7Z', '#f6f1ec') + shade('M-22-6C-18-14-8-13-7-3-8 6-18 7-22-6ZM22-6C18-14 8-13 7-3 8 6 18 7 22-6Z', '#8a8596')
    + `<circle cx="-14" cy="-3" r="5" fill="#fff" ${o}/>` + dot(-13, -2, 2.2) + line('M10-7l8 8M18-7l-8 8', ink, 3.8) + line('M-21-13l12 4', ink, 3.4)
    + shape('M-1 29C-2 37 8 41 10 34 11 30 9 27 7 26Z', '#ff7d92') + shape('M-6 24Q0 20 6 24 5 31 0 32-5 31-6 24Z', '#ff9aa8'),
  niebla: [[-22, 4, .9], [20, 2, 1], [-2, 0, 1.25]].map(([x, y, size]) => at(x, y, 0, size, shape('M0-31 11-14H6L15 1H8L18 18H-18L-8 1H-15L-6-14H-11Z', '#2f5a56'))).join('')
    + shape('M-35 26C-40 15-30 9-23 13-19 5-7 6-5 13 2 7 13 10 13 18 21 13 34 17 32 27 30 33-31 34-35 26Z', '#e6f1f2') + line('M-24 24q8-5 15 0M2 25q9-5 18 0', '#a9c3c8', 3) + line('M-33-9h13M12-15h21M-12 2h-20', '#f4fbfb', 4.2)
};

const tones = { seta: ['#b92c44', '#ffdcd2'], bellota: ['#c77b1c', '#ffeebf'], helecho: ['#23764f', '#dcf7cf'], luna: ['#232c5e', '#4a5aa8'],
  zorro: ['#17595c', '#ffd27a'], erizo: ['#54387f', '#ffc7a1'], vibora: ['#8f2f3c', '#ffe7b5'], zarigueya: ['#3b4867', '#ffb9c6'], niebla: ['#527583', '#bcd9dd'] };
export const cardTone = card => tones[card.kind ?? card.suit][0];

const font = `font-family="Anybody,'DM Sans',system-ui,sans-serif" font-weight="900"`;
const number = (value, size) => `<text text-anchor="middle" y="${(size * .36).toFixed(1)}" ${font} font-size="${size}" fill="#fff" stroke="${ink}" stroke-width="${(size * .2).toFixed(1)}" stroke-linejoin="round" paint-order="stroke" letter-spacing="-1">${value}</text>`;
const frame = tone => `<rect x="1.5" y="1.5" width="117" height="165" rx="15" fill="#fffaf0" stroke="${ink}" stroke-width="3"/><rect x="7" y="7" width="106" height="154" rx="10.5" fill="${tone}"/>`;
// Lomas al pie de cada carta: el bosque sigue de una a otra.
const hills = `<path d="M7 126Q36 104 66 121T113 114V150.5A10.5 10.5 0 0 1 102.5 161H17.5A10.5 10.5 0 0 1 7 150.5Z" fill="${ink}" opacity=".2"/>`;

export function face(card, label = '') {
  const kind = card.kind ?? card.suit, [tone, glow] = tones[kind];
  if (!card.kind) {
    const top = card.rank === 13;
    return frame(tone) + hills + `<circle cx="60" cy="93" r="45" fill="${glow}"/>` + (top ? `<circle cx="60" cy="93" r="45" fill="none" stroke="#ffd24d" stroke-width="5"/>` : '')
      + at(60, 94, 0, 1.06, suitArt[kind]) + (top ? star(92, 30, 12, '#ffd24d') : '') + `<g transform="translate(${card.rank > 9 ? 35 : 28} 31)">${number(card.rank, 42)}</g>`;
  }
  const size = Math.min(21, 98 / (label.length * .66)).toFixed(1);
  return frame(tone) + `<circle cx="60" cy="69" r="44" fill="${glow}"/>` + star(20, 23, 6) + star(100, 20, 4.5) + star(103, 112, 5) + at(60, 71, 0, 1.13, beastArt[kind])
    + (label ? `<path d="M7 122H113V150.5A10.5 10.5 0 0 1 102.5 161H17.5A10.5 10.5 0 0 1 7 150.5Z" fill="${ink}"/><text x="60" y="${(142 + size * .34).toFixed(1)}" text-anchor="middle" ${font} font-size="${size}" fill="#fff">${label}</text>` : '');
}

// La boca de la madriguera, con alguien mirando desde dentro.
export const den = shape('M-41 30C-44 2-27-26 0-26S44 2 41 30Z', '#8a6240') + shape('M-29 30C-31 8-19-13 0-13S31 8 29 30Z', '#16110f') + line('M-33-10q-8-5-10-14M-15-23q-2-8-8-12M16-23q4-7 11-9M33-9q7-3 11-10', ink, 7) + line('M-33-10q-8-5-10-14M-15-23q-2-8-8-12M16-23q4-7 11-9M33-9q7-3 11-10', '#a67a50', 2.8)
  + shade('M-15 8Q-8 3-3 11-10 15-15 8ZM15 8Q8 3 3 11 10 15 15 8Z', '#ffe06a') + dot(-8.5, 9.5, 2) + dot(8.5, 9.5, 2) + shape('M-44 30q8-9 16-1 6-7 12 0 8-8 16 0 8-8 15 0 7-8 15 0 7-7 14 1v5H-44Z', '#4fae62');
export function back() {
  const field = [[24, 26], [60, 20], [96, 26], [22, 142], [60, 149], [98, 142]].map(([x, y], i) => at(x, y, i * 23 - 40, .28, suitArt[['helecho', 'seta', 'bellota'][i % 3]])).join('');
  return frame('#1d4a43') + `<g opacity=".85">${field}</g><circle cx="60" cy="84" r="43" fill="#ffd27a" ${o}/>` + at(60, 86, 0, .84, den);
}
