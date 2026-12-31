// Dibujos de Anticuerpos. Los comparten la mesa, la portada del lobby, la guía y la imagen de los enlaces.
// Trazo fino, volumen con degradados y brillos; nada tiene cara. Cada pieza vive en un lienzo de 100 × 100 y cada carta en uno de 120 × 168.
const ink = '#1f1733', white = '#fff';
let paints = new Map(), prefix = 'an';
const paint = (key, markup) => {
  if (!paints.has(key)) paints.set(key, markup(prefix + key));
  return `url(#${prefix}${key})`;
};
const hex = colors => colors.map(color => color.replace('#', '')).join('');
const stops = colors => colors.map((color, i) => `<stop offset="${+(i / (colors.length - 1)).toFixed(3)}" stop-color="${color}"/>`).join('');
// Degradados: de arriba abajo, en diagonal y de bola.
const fade = (...colors) => paint('v' + hex(colors), id => `<linearGradient id="${id}" x2="0" y2="1">${stops(colors)}</linearGradient>`);
const slant = (...colors) => paint('d' + hex(colors), id => `<linearGradient id="${id}" x2="1" y2="1">${stops(colors)}</linearGradient>`);
const ball = (...colors) => paint('b' + hex(colors), id => `<radialGradient id="${id}" cx=".36" cy=".3" r=".78">${stops(colors)}</radialGradient>`);
const glow = (color, alpha = .6) => paint('g' + hex([color]) + alpha * 100, id =>
  `<radialGradient id="${id}"><stop stop-color="${color}" stop-opacity="${alpha}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`);

const line = (d, color = ink, width = 2.2, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"${extra}/>`;
const shape = (d, fill, width = 2.2) => `<path d="${d}" fill="${fill}" stroke="${ink}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"/>`;
const flat = (d, fill, opacity = 1) => `<path d="${d}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
const dot = (x, y, r, fill, opacity = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"${opacity < 1 ? ` opacity="${opacity}"` : ''}/>`;
const ring = (x, y, r, fill, width = 2.2) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${ink}" stroke-width="${width}"/>`;
const shine = (d, width = 3.4, alpha = .8) => line(d, white, width, ` opacity="${alpha}"`);
const at = (x, y, turn, size, art) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${size})">${art}</g>`;
// Un objeto de 100 × 100 colocado por su centro.
const put = (x, y, turn, size, art) => at(x, y, turn, size, `<g transform="translate(-50 -50)">${art}</g>`);
// Un tubo: el mismo trazo tres veces, contorno, color y brillo.
const tube = (d, fill, width, light = '#ffffff66') => line(d, ink, width + 4.2) + line(d, fill, width) + line(d, light, width * .28);
const spark = (x, y, r, fill = '#fff3b0') => flat(`M${x} ${y - r}q${r * .14} ${r * .86} ${r} ${r}-${r * .86} ${r * .14}-${r} ${r}-${r * .14}-${r * .86}-${r}-${r} ${r * .86}-${r * .14} ${r}-${r}Z`, fill);
const polar = (x, y, r, turn) => [x + r * Math.cos(turn), y + r * Math.sin(turn)].map(value => +value.toFixed(1));

export const hues = {
  red: ['#ffb3a8', '#ff5f6b', '#c41f45', '#6d1034'], green: ['#d9f7a0', '#7fd455', '#2f9450', '#0f4a3a'],
  blue: ['#bfeaff', '#5cb4fa', '#2a67cf', '#152f7a'], yellow: ['#fff0b0', '#ffc93c', '#e88a17', '#7d3f08'],
  wild: ['#f4e6ff', '#c79bff', '#7d4fe0', '#38206f'], purple: ['#d8bcff', '#9a63f0', '#5a2bb5', '#2a1260']
};
const four = ['red', 'yellow', 'green', 'blue'];

const organs = {
  // Riñón en corte: corteza, pirámides y pelvis renal, con sus tres conductos.
  red: () => tube('M43 47Q26 42 10 45', '#e8344f', 6) + tube('M43 54Q26 54 9 58', '#4d74d8', 6) + tube('M44 60Q30 68 29 80 28 88 31 95', '#f3c47e', 5.5)
    + shape('M58 8C82 4 96 26 94 51 92 78 75 97 55 94 38 91 33 76 41 65 47 57 47 45 41 36 32 21 40 11 58 8Z', ball('#ffb0a6', '#f4495c', '#a5163f'))
    + flat('M60 17C77 14 87 31 86 51 84 72 71 87 57 85 46 83 43 74 49 66 55 57 55 44 49 34 42 24 48 19 60 17Z', fade('#ffc9b4', '#ff8f86'))
    + ['M56 20 70 22 59 37Z', 'M74 25 84 39 64 43Z', 'M86 44 85 60 65 52Z', 'M83 65 73 79 62 60Z', 'M68 82 55 83 57 67Z'].map(d =>
      `<path d="${d}" fill="${fade('#d93a55', '#9c1640')}" stroke="#9c1640" stroke-width="3" stroke-linejoin="round"/>`).join('')
    + shape('M45 46C52 45 55 42 57 37 59 43 61 45 65 46 61 49 60 51 62 55 58 57 57 60 57 65 54 60 50 58 45 58Z', fade('#fff0c9', '#f0b66a'), 1.6)
    + shine('M45 22q3-8 13-8') + shine('M89 38q3 9 1 18', 2.6, .5),
  // Intestinos: el grueso hace de marco, con sus abombamientos, y el delgado se enrosca dentro.
  green: () => {
    const thick = 'M25 88V31Q25 13 43 13H59Q77 13 77 31V63Q77 76 66 78 57 80 57 89', thin = 'M39 33H58Q64 33 64 39.5T58 46H45Q38.5 46 38.5 52.5T45 59H57Q63.5 59 63.5 65T57 71H45';
    return line(thick, ink, 20.5) + line(thick, '#1f7a45', 16.2) + line(thick, '#63c453', 12.5) + line(thick, '#a8e871', 5.5)
      + line('M17.5 78Q25 82 32.5 78M17.5 64Q25 68 32.5 64M17.5 50Q25 54 32.5 50M17.5 36Q25 40 32.5 36M37 6Q33 13 38 20M51 5.5Q47 13 51 20.5M65 7Q60 13 63 21M69.5 36Q77 40 84.5 36M69.5 50Q77 54 84.5 50M69.5 64Q77 67 84.5 66', '#14593a', 2.3)
      + line(thin, ink, 13.4) + line(thin, '#3f9e4c', 9.2) + line(thin, '#c9f58c', 5.4) + line(thin, '#f4ffd9', 1.6, ' opacity=".8"') + shine('M20.5 34Q21 19 33 13', 3) + dot(25, 88, 3.4, '#14593a');
  },
  // Pulmones: tráquea anillada y el árbol de bronquios a la vista.
  blue: () => tube('M50 7V32', '#a9dcff', 10) + line('M45 11h10M45 17h10M45 23h10M45 29h10', '#3f7fd0', 1.8) + tube('M50 32Q46 40 37 43M50 32Q54 40 63 43', '#a9dcff', 6.5)
    + shape('M39 27C28 21 15 38 9 59 4 78 6 92 15 93 25 94 38 88 43 80 46 74 45 60 45 50 45 38 46 31 39 27Z', ball('#c9efff', '#59b2f7', '#2056b8'))
    + shape('M61 27C72 21 85 38 91 59 96 78 94 92 85 93 75 94 62 88 57 80 54 74 55 60 55 50 55 38 54 31 61 27Z', ball('#c9efff', '#4ba4f2', '#1a49a6'))
    + line('M12 66Q28 60 44 67M88 56Q74 54 56 60M89 76Q74 70 57 74', '#1c4da5', 1.8)
    + line('M44 44Q34 48 30 58T21 78M31 57Q38 62 38 72M26 67Q18 66 17 60M24 73Q31 78 31 84', '#dff5ff', 2.2, ' opacity=".9"')
    + line('M56 44Q66 48 70 58T79 78M69 57Q62 62 62 71M74 67Q82 66 83 60M76 73Q69 78 69 84', '#dff5ff', 2.2, ' opacity=".9"')
    + shine('M17 49q5-12 14-17', 3.6) + shine('M71 33q6 4 10 12', 2.8, .55),
  // Ojo: globo entero con el iris ámbar, sus venas y el nervio óptico.
  yellow: () => tube('M72 62Q86 64 91 79', '#ffb52e', 9) + line('M80 63q-1 5-5 7M86 68q-2 4-6 6', '#c96a10', 1.6)
    + flat('M56 14Q78 6 90 22L78 34ZM52 86Q70 96 84 88L74 74Z', '#e8574f') + line('M56 14Q78 6 90 22L78 34M52 86Q70 96 84 88L74 74', ink, 2.2) + line('M66 15q10 3 14 13M62 86q9 0 15-8', '#b32a3e', 1.6)
    + ring(46, 50, 38, ball('#ffffff', '#fff3d2', '#e9b968')) + line('M82 44q-10 0-14-6M83 54q-9 3-15 0M76 27q-8 3-9 8M75 74q-8-2-10-8M72 40q-2-5-6-6M70 56q-3 4-6 4', '#e0555a', 1.4)
    + ring(37, 49, 21, ball('#ffe67a', '#ffae1f', '#b9500a'))
    + Array.from({ length: 16 }, (_, i) => { const turn = i * Math.PI / 8, [a, b] = polar(37, 49, 11.5, turn), [c, d] = polar(37, 49, 18, turn); return line(`M${a} ${b} ${c} ${d}`, i % 2 ? '#fff0a3' : '#a8480a', 1.5, ' opacity=".75"'); }).join('')
    + dot(37, 49, 10, '#1b1026') + dot(31, 42, 5, white) + dot(43, 56, 2.2, white, .85) + shine('M16 34q5-11 16-16', 3.6),
  // Célula madre: puede ser cualquier cosa, y por eso lleva los cuatro colores.
  wild: () => Array.from({ length: 22 }, (_, i) => { const turn = i * Math.PI / 11, [x, y] = polar(50, 50, 43, turn); return ring(x, y, 3.4, hues[four[i % 4]][1], 1.5); }).join('')
    + ring(50, 50, 40, slant('#ff8f98', '#ffd968', '#97e277', '#6cc1ff', '#c08cff')) + dot(50, 50, 35, ball('#ffffff', '#f3ecff', '#cbb8f5'), .84)
    + at(30, 34, -30, 1, shape('M-9-5H9a5 5 0 0 1 0 10H-9a5 5 0 0 1 0-10Z', fade(...hues.red.slice(0, 3)), 1.6) + line('M-7 0 -4-3 -1 3 2-3 5 3 8 0', '#8d1538', 1.4))
    + at(27, 62, 40, 1, shape('M-8-5H8a5 5 0 0 1 0 10H-8a5 5 0 0 1 0-10Z', fade(...hues.green.slice(0, 3)), 1.6) + line('M-6 0 -3-3 0 3 3-3 6 0', '#125039', 1.4))
    + at(70, 30, 32, 1, shape('M-8-5H8a5 5 0 0 1 0 10H-8a5 5 0 0 1 0-10Z', fade(...hues.blue.slice(0, 3)), 1.6) + line('M-6 0 -3-3 0 3 3-3 6 0', '#16357f', 1.4))
    + at(66, 77, -14, 1, shape('M-8-5H8a5 5 0 0 1 0 10H-8a5 5 0 0 1 0-10Z', fade(...hues.yellow.slice(0, 3)), 1.6) + line('M-6 0 -3-3 0 3 3-3 6 0', '#8a4508', 1.4))
    + ring(53, 54, 16, ball('#f6dcff', '#b56cf2', '#5a22b0')) + line('M44 52q5-8 10-1t9-2M45 59q6-6 10 0t8-1', '#f3d9ff', 1.8) + ring(58, 59, 3.8, '#3d1485', 1.2)
    + shine('M19 40q5-15 20-20', 3.8) + dot(42, 78, 2.4, '#9d78e0', .8) + dot(77, 55, 2.8, '#9d78e0', .7) + dot(48, 24, 2.2, '#9d78e0', .7)
};

// Las espigas de una corona, todas iguales salvo el color.
const crown = (count, inner, outer, colors, size = 1) => Array.from({ length: count }, (_, i) => {
  const [head, edge] = colors[i % colors.length];
  return at(50, 50, i * 360 / count, 1, line(`M0-${inner} 0-${outer - 3}`, ink, 5.6 * size) + line(`M0-${inner} 0-${outer - 3}`, edge, 2.4 * size)
    + `<path d="M${-6.5 * size}-${outer}Q0-${outer + 7 * size} ${6.5 * size}-${outer} 5-${outer - 5 * size} 0-${outer - 5 * size}-5-${outer - 5 * size}${-6.5 * size}-${outer}Z" fill="${head}" stroke="${ink}" stroke-width="1.9" stroke-linejoin="round"/>`);
}).join('');
const viruses = {
  red: () => crown(11, 24, 40, [['#ff8a80', '#ff5f6b']]) + ring(50, 50, 27, ball('#ffb9a6', '#ef3a55', '#8b0f38'))
    + [[42, 40, 5], [60, 44, 4], [48, 60, 5.5], [64, 60, 3.6], [35, 54, 3.5], [54, 32, 3]].map(([x, y, r]) => dot(x, y, r, '#8b0f38', .55) + dot(x - r * .25, y - r * .3, r * .55, '#ff9a90', .7)).join('') + shine('M31 42q4-9 13-12', 3.4),
  // Fago: cabeza tallada, cola y patas de aterrizaje.
  green: () => line('M43 68Q28 58 20 74L13 92M57 68Q72 58 80 74L87 92M46 70Q36 68 33 80L30 95M54 70Q64 68 67 80L70 95', ink, 6) + line('M43 68Q28 58 20 74L13 92M57 68Q72 58 80 74L87 92M46 70Q36 68 33 80L30 95M54 70Q64 68 67 80L70 95', '#8ede5f', 2.4)
    + shape('M44 44H56V68H44Z', fade('#c2f07e', '#3f9e4c')) + line('M44 50H56M44 56H56M44 62H56', '#17603b', 1.8) + shape('M40 42H60V47H40ZM41 67H59V72H41Z', '#e9ffba')
    + shape('M50 3 73 14V33L50 44 27 33V14Z', '#5cc04d') + flat('M50 5 71 15 50 22 29 15Z', '#dcfb9e') + flat('M29 16 49 23V42L29 32Z', '#8fdc5a') + flat('M71 16 51 23V42L71 32Z', '#2e8d48')
    + line('M50 3 50 22M27 14 50 22 73 14M50 22V44M27 33 50 22 73 33', ink, 1.7) + shine('M33 20v8', 3, .75),
  // Icosaedro con fibras: una gema afilada.
  blue: () => Array.from({ length: 6 }, (_, i) => { const turn = i * Math.PI / 3 - Math.PI / 2, [a, b] = polar(50, 50, 30, turn), [c, d] = polar(50, 50, 42, turn); return line(`M${a} ${b} ${c} ${d}`, ink, 5.4) + line(`M${a} ${b} ${c} ${d}`, '#7cc8ff', 2.2) + ring(c, d, 5.2, ball('#e4f8ff', '#4d9ff0', '#1d4aa8'), 1.8); }).join('')
    + shape('M50 17 78.5 33.5V66.5L50 83 21.5 66.5V33.5Z', '#2f74d8') + flat('M50 19 36 41H64Z', '#d3f2ff') + flat('M50 19 23 34 36 41Z', '#8bd0ff') + flat('M50 19 77 34 64 41Z', '#5aaef8') + flat('M36 41H64L50 66Z', '#4d9ff0')
    + flat('M23 35 36 41 23 65Z', '#6bbcff') + flat('M77 35 64 41 77 65Z', '#2a67cf') + flat('M36 41 50 66 24 66Z', '#3a86e6') + flat('M64 41 50 66 76 66Z', '#1f55bb') + flat('M24 67 50 66V81Z', '#2a67cf') + flat('M76 67 50 66V81Z', '#17408f')
    + line('M50 17 36 41 21.5 33.5M50 17 64 41 78.5 33.5M36 41H64L50 66ZM21.5 66.5 36 41M78.5 66.5 64 41M21.5 66.5 50 66 78.5 66.5M50 66V83', ink, 1.6) + shine('M46 26 41 34', 3),
  // Filamento: un cordón retorcido lleno de púas.
  yellow: () => {
    const d = 'M20 84C8 62 30 58 44 66 62 76 84 72 82 52 80 36 60 44 46 40 28 34 34 12 54 14 66 15 72 22 80 18';
    const barbs = [[13, 72, -80], [25, 60, -20], [41, 61, 14], [52, 74, 172], [67, 75, 160], [84, 62, 105], [84, 43, 55], [68, 37, 5], [33, 32, -110], [37, 18, -50], [51, 11, -5], [67, 13, 15], [33, 72, 168]];
    return barbs.map(([x, y, turn]) => at(x, y, turn, 1, line('M0 2V-5', ink, 5) + line('M0 2V-5', '#ffd35c', 2) + ring(0, -7, 2.9, '#fff0a8', 1.5))).join('')
      + line(d, ink, 15.5) + line(d, '#c8690f', 11.5) + line(d, '#ffc22e', 8) + line(d, '#a8500a', 8, ' stroke-dasharray=".1 7.5" opacity=".5"') + line(d, '#fff3b8', 2.4, ' opacity=".85"');
  },
  wild: () => crown(12, 24, 40, four.map(color => [hues[color][1], hues[color][0]])) + ring(50, 50, 27, ball('#e6ccff', '#8d55e8', '#2d1166'))
    + line('M34 52q4-14 13-6t11-6 9 9M37 64q6-8 13-3t14-5', '#f0dcff', 2.6) + dot(58, 36, 3.4, '#ffd35c') + dot(40, 40, 3, '#7fe08a') + dot(66, 62, 3.2, '#ff7f8c') + dot(48, 70, 2.8, '#6fc4ff') + shine('M31 42q4-9 13-12', 3.4)
};

const cross = (x, y, size, fill, edge = ink) => at(x, y, 0, size, `<path d="M-4-12H4V-4H12V4H4V12H-4V4H-12V-4H-4Z" fill="${fill}" stroke="${edge}" stroke-width="2" stroke-linejoin="round"/>`);
const medicines = {
  // Cápsula con el principio activo a la vista.
  red: () => at(50, 50, -38, 1, shape('M-24-17H0V17H-24A17 17 0 0 1-24-17Z', fade('#ff9c95', '#f0394f', '#a81640')) + shape('M0-17H24A17 17 0 0 1 24 17H0Z', fade('#ffffff', '#ffe5e2', '#f0bdbd'))
    + [[8, -8], [16, -3], [9, 3], [22, 5], [15, 10], [27, -6], [6, 11], [30, 3]].map(([x, y]) => ring(x, y, 3.2, '#ff5f6b', 1.2)).join('') + line('M0-17V17', ink, 2.4) + shine('M-28-9Q-18-12-6-11', 4) + shine('M8-12H22', 3, .9))
    + spark(82, 78, 8, '#ffd6d0') + spark(20, 22, 6, '#ffd6d0'),
  // Frasco con cuentagotas.
  green: () => shape('M44 3Q50-1 56 3L57 17H43Z', fade('#ff9f7a', '#d8502f')) + shape('M39 17H61V28H39Z', fade('#f7f4ff', '#b9b4cf')) + line('M45 18v9M50 18v9M55 18v9', '#8780a3', 1.6)
    + shape('M38 28H62V34Q78 40 78 54V86Q78 95 69 95H31Q22 95 22 86V54Q22 40 38 34Z', ball('#e3ffc0', '#7cd057', '#1f7a45')) + flat('M26 60Q38 55 50 60T74 60V85Q74 91 68 91H32Q26 91 26 85Z', fade('#46a94b', '#125a3f'), .8)
    + shape('M31 57H69V83H31Z', '#fbfff2', 1.8) + cross(50, 70, .72, '#4bb353') + shine('M28 52q2-8 10-11', 3.6),
  // Vial con tapón de aluminio.
  blue: () => shape('M36 4H64V14H36Z', fade('#8fd0ff', '#2f74d8')) + shape('M34 14H66V24H34Z', fade('#ffffff', '#b8c0d6')) + line('M40 15v8M46 15v8M54 15v8M60 15v8', '#8a93b0', 1.5) + shape('M39 24H61V32H39Z', '#dff3ff')
    + shape('M39 32H61Q74 36 74 48V86Q74 95 65 95H35Q26 95 26 86V48Q26 36 39 32Z', fade('#f4fcff', '#c6e8ff')) + flat('M29 54Q40 49 50 54T71 54V86Q71 92 65 92H35Q29 92 29 86Z', fade('#6cc0ff', '#1f57c0'))
    + dot(38, 84, 2.6, '#d5f1ff', .8) + dot(62, 80, 2, '#d5f1ff', .8) + shape('M30 60H70V80H30Z', white, 1.8) + cross(41, 70, .56, '#3a86e6') + line('M53 66h11M53 71h11M53 76h7', '#a9b8d8', 2) + shine('M32 48q1-7 8-10', 3.4),
  // Jeringuilla cargada.
  yellow: () => at(50, 50, 45, 1, line('M0-60V-34', ink, 4) + line('M0-60V-34', '#dfe6f2', 1.6) + shape('M-6-37H6L8-28H-8Z', fade('#fff0b0', '#e8a02a'))
    + shape('M-13-28H13V24H-13Z', fade('#fffdf4', '#ffeec0')) + flat('M-11-26H11V8H-11Z', fade('#ffe27a', '#f0951a')) + line('M4-19h7M7-12h4M4-5h7M7 2h4M4 9h7M7 16h4', '#8a4b0c', 1.6)
    + shape('M-11 7H11V14H-11Z', '#4a4160') + shape('M-20 24H20V31H-20Z', fade('#fff0b0', '#e8a02a')) + shape('M-5 31H5V48H-5Z', fade('#ffffff', '#c9c4da')) + shape('M-14 48H14V55H-14Z', fade('#fff0b0', '#e8a02a')) + shine('M-7-22V2', 3.2)) + spark(86, 38, 6, '#fff0b0'),
  // Matraz con las cuatro capas.
  wild: () => shape('M38 4H62V12H38Z', fade('#ffffff', '#c9b6ee')) + shape('M42 12H58V38L85 84Q89 95 78 95H22Q11 95 15 84L42 38Z', fade('#ffffff', '#ece2ff'))
    + flat('M39 48H61L67.5 59H32.5Z', '#ff7480') + flat('M32.5 59H67.5L73.5 69.5H26.5Z', '#ffd04a') + flat('M26.5 69.5H73.5L79.5 80H20.5Z', '#83d95f') + flat('M20.5 80H79.5L82 85Q84 92 77 92H23Q16 92 18 85Z', '#55acf6')
    + line('M39 48q5.5-4 11 0t11 0', white, 2.4) + cross(50, 72, .78, white) + dot(36, 86, 2.6, white, .7) + dot(67, 64, 2.2, white, .7) + dot(48, 28, 2.6, '#c79bff') + dot(53, 20, 1.9, '#c79bff') + shine('M45 17V37', 2.8) + shine('M38 54 26 76', 3, .7)
};

// Tarro de muestras con algo dentro.
const jar = (art, tint) => shape('M22 20H78V88Q78 97 69 97H31Q22 97 22 88Z', '#eaf6ffa0') + flat('M24 40H76V88Q76 95 69 95H31Q24 95 24 88Z', tint, .38) + put(50, 61, 0, .5, art)
  + line('M22 20V88Q22 97 31 97H69Q78 97 78 88V20', ink, 2.4) + shape('M18 8H82V21H18Z', fade('#fff0b8', '#e6a22f')) + line('M28 9v11M39 9v11M50 9v11M61 9v11M72 9v11', '#a8660f', 1.6) + shine('M29 30V74', 4, .75) + shine('M70 30v10', 2.6, .5);
const arrow = (d, head) => line(d, ink, 11) + shape(head, '#ffd049', 2.6) + line(d, '#ffd049', 6) + line(d, '#fff2b5', 1.8, ' opacity=".8"');
const tape = (d, width = 17) => line(d, ink, width + 3.6, ' stroke-linecap="butt"').replace('stroke-linecap="round" ', '') + line(d, '#ffce3a', width).replace('stroke-linecap="round" ', '')
  + line(d, '#2a1f3d', width, ' stroke-dasharray="7 9"').replace('stroke-linecap="round" ', '');
const bed = (sheet, light) => [[-13, -39], [13, -39], [-13, 39], [13, 39]].map(([x, y]) => ring(x * 1.35, y, 4.2, '#59516f', 1.8)).join('')
  + `<rect x="-17" y="-43" width="34" height="86" rx="7" fill="${fade('#ffffff', '#c3cbe0')}" stroke="${ink}" stroke-width="2.2"/><rect x="-13.5" y="-39" width="27" height="78" rx="5" fill="#f7f9ff"/>`
  + shape('M-10-36H10Q12-28 10-22H-10Q-12-28-10-36Z', fade('#ffffff', '#d3e2ff'), 1.7) + shape('M-13.5-14Q0-19 13.5-14V35Q13.5 39 9 39H-9Q-13.5 39-13.5 35Z', sheet, 1.9) + flat('M-13-13Q0-18 13-13V-6Q0-11-13-6Z', light) + line('M-13 10H13M-13 25H13', ink, 1.5, ' opacity=".4"') + shine('M-9 1V30', 2.4, .55);

// Una mano enguantada y su manga de rayas, las de quien entra a robar.
const finger = d => tube(d, '#fdfbff', 10.5, '#ffffff');
const sleeve = (d, width) => line(d, ink, width + 4.4) + line(d, '#f7f2ff', width) + line(d, '#41335f', width, ' stroke-dasharray="7 9"').replace('stroke-linecap="round" ', '');
// Abierta, vista por el dorso y con los dedos hacia abajo: la que cruza la mesa.
const hand = () => finger('M34 46Q28 66 31 84') + finger('M46 48Q44 72 45 91') + finger('M58 48Q59 72 59 90') + finger('M69 46Q74 64 73 82') + finger('M70 34Q87 40 90 57')
  + shape('M30 26Q50 18 72 26 80 34 77 50 74 61 52 62 29 61 27 49 25 34 30 26Z', ball('#ffffff', '#f3edff', '#c3b4e2')) + flat('M33 50Q52 60 72 50L70 58Q52 64 34 58Z', '#f3edff') + line('M42 38v11M52 37v13M62 38v11', '#9a88c4', 2.2)
  + shape('M30 12H72Q76 12 76 19T72 26H30Q26 26 26 19T30 12Z', fade('#ff8f98', '#c41f45')) + shine('M33 17H48', 2.6);

// Escenas de las cartas especiales, en un lienzo de 120 × 124.
const scenes = {
  transplant: () => put(36, 58, -9, .62, jar(organs.red(), '#ff8f86')) + put(85, 70, 9, .62, jar(organs.blue(), '#7cc5ff'))
    + arrow('M40 21Q64 5 85 26', 'M95 18 92 40 73 30Z') + arrow('M80 110Q58 122 37 101', 'M27 110 28 88 48 97Z'),
  // Un brazo larguísimo que da la vuelta por detrás y se lleva el tarro.
  thief: () => sleeve('M-14 92C6 122 72 128 99 111 122 96 118 70 96 60', 18) + tube('M27 50Q19 55 22 64', '#fdfbff', 10, '#ffffff')
    + put(49, 54, -5, .86, jar(organs.green(), '#a8e871')) + tube('M84 33Q70 30 58 35', '#fdfbff', 10.5, '#ffffff') + tube('M87 45Q70 42 55 47', '#fdfbff', 10.5, '#ffffff') + tube('M87 57Q71 55 56 59', '#fdfbff', 10.5, '#ffffff') + tube('M83 69Q72 68 61 71', '#fdfbff', 10, '#ffffff')
    + shape('M79 26Q92 28 95 44 97 64 88 75 82 79 78 73 83 52 77 33 76 26 79 26Z', fade('#ffffff', '#d5c8ee')) + shape('M91 42Q99 38 105 44L112 61Q113 69 106 71 99 72 96 66Z', fade('#ff8f98', '#c41f45')) + shine('M98 47q4 1 6 7', 2.4)
    + spark(14, 30, 7) + spark(103, 22, 6) + spark(12, 78, 4.5) + spark(88, 10, 4),
  contagion: word => flat('M-6 128Q8 84 38 62 72 38 124 30V66Q84 76 58 96 38 112 32 130Z', '#ffffff', .16) + flat('M-4 126Q18 88 48 74 84 58 124 52V60Q84 70 54 86 28 102 18 128Z', '#ffffff', .22)
    + [[14, 100, 3.5], [44, 99, 2.6], [46, 58, 3], [84, 78, 3.2], [84, 44, 2.6], [109, 88, 3.4], [110, 42, 2.4], [30, 113, 3], [58, 90, 2.2], [106, 108, 2.6]].map(([x, y, r]) => ring(x, y, r, ball('#ffffff', '#c6ecff', '#7cbcf0'), 1.3)).join('')
    + put(33, 78, -12, .36, viruses.red()) + put(66, 64, 16, .43, viruses.green()) + put(100, 61, 8, .42, viruses.blue()) + put(80, 101, -10, .36, viruses.yellow())
    + at(47, 26, -9, 1, shape('M-42-9-34-16-26-11-15-20-6-13 6-21 13-13 26-19 30-9 42-7 36 1 43 9 30 10 25 18 14 12 4 20-5 13-17 19-23 11-36 14-34 4-44 1Z', fade('#ffffff', '#ffe9a8'), 2.4)
      + `<text y="5.5" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${word.length > 6 ? 14.5 : 16}" font-weight="900" font-style="italic" fill="#c41f45">${word}</text>`),
  glove: () => [[33, -13, '#ff8a92'], [87, 13, '#7fc4ff'], [60, 0, '#a5e27d']].map(([x, turn, fill]) => at(x, turn ? 60 : 55, turn, 1, `<rect x="-16" y="-25" width="32" height="50" rx="5.5" fill="${fade('#ffffff', fill)}" stroke="${ink}" stroke-width="2.2"/>` + cross(0, -5, .78, fill))).join('')
    + shape('M13 100V60Q13 12 60 12T107 60V100Z', '#d9f1ff3d', 2.4) + shine('M23 62Q23 34 43 24', 5, .85) + shine('M97 60q0-12-6-20', 3.2, .5) + ring(60, 9, 5.5, fade('#fff0b8', '#e6a22f')) + shape('M6 98H114V108Q114 113 109 113H11Q6 113 6 108Z', fade('#f3ecff', '#8f7cc0'))
    + tape('M2 71 118 97', 15) + tape('M2 97 118 71', 15),
  error: () => at(60, 62, 44, 1, bed(fade('#ff9aa6', '#d9365a'), '#ffd0d4')) + at(60, 62, -44, 1, bed(fade('#8fe0d2', '#1f9a92'), '#d2fff4')) + arrow('M34 14Q60 2 85 13', 'M97 21 79 24 84 5Z') + arrow('M86 111Q60 122 35 112', 'M23 104 41 101 36 120Z')
};

const card = body => `<g>${body}</g>`;
const frame = (fill, edge) => `<rect x="1.5" y="1.5" width="117" height="165" rx="13" fill="${fill}" stroke="${ink}" stroke-width="2"/>` + `<rect x="5" y="5" width="110" height="158" rx="10" fill="none" stroke="${edge}" stroke-width="1.6"/>`;
// El rótulo: una línea, o dos si el nombre es largo.
function title(name, fill, color) {
  const words = name.split(' '), lines = name.length > 13 && words.length > 1 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [name];
  const size = lines.length > 1 ? 13.5 : Math.min(17, 176 / name.length);
  return `<path d="M5 130H115V153A10 10 0 0 1 105 163H15A10 10 0 0 1 5 153Z" fill="${fill}"/>`
    + `<text x="60" text-anchor="middle" font-family="system-ui,sans-serif" font-size="${+size.toFixed(1)}" font-weight="850" fill="${color}">${lines.map((words, i) =>
      `<tspan x="60" y="${lines.length > 1 ? 143.5 + i * 14 : 146.5 + size * .36}">${words}</tspan>`).join('')}</text>`;
}
const cells = Array.from({ length: 5 }, (_, row) => Array.from({ length: 4 }, (_, column) => {
  const x = 6 + column * 34 + row % 2 * 17, y = 14 + row * 29.5;
  return `M${x} ${y - 11}l9.5 5.5v11l-9.5 5.5-9.5-5.5v-11Z`;
}).join('')).join('');
const clipped = markup => paint('clip', id => `<clipPath id="${id}"><rect x="5" y="5" width="110" height="158" rx="10"/></clipPath>`) && `<g clip-path="url(#${prefix}clip)">${markup}</g>`;

// Virus y medicinas llevan en la esquina el órgano al que van.
const aim = color => ring(21, 21, 13.5, '#ffffff', 1.8) + put(21, 21, 0, .22, organs[color]());

const faces = {
  // Órgano: su color a plena luz y el plato de cultivo detrás.
  organ: (color, name) => {
    const [light, main, deep, dark] = hues[color];
    return frame(color === 'wild' ? slant('#ff9aa2', '#ffd978', '#a4e584', '#84cbff') : fade(light, main), '#ffffffb0')
      + clipped(line(cells, white, 1.3, ' opacity=".28"') + dot(60, 68, 58, glow('#ffffff', .75)) + `<circle cx="60" cy="68" r="50" fill="#ffffff52" stroke="#ffffffd0" stroke-width="2.5"/><circle cx="60" cy="68" r="43" fill="none" stroke="#ffffff80" stroke-width="1.3"/>`)
      + put(60, 68, 0, .9, organs[color]()) + title(name, color === 'wild' ? '#4b2f8f' : dark, white) + line('M6 130H114', deep, 1.5);
  },
  // Virus: a oscuras, iluminado por su propio color.
  virus: (color, name) => {
    const [light, main] = hues[color];
    return frame(fade('#2c2342', '#120d20'), main) + clipped(line(cells, main, 1.1, ' opacity=".2"') + `<circle cx="60" cy="68" r="66" fill="${glow(main, .8)}"/>`
      + [[101, 104, .2], [103, 28, .13], [16, 110, .13]].map(([x, y, size]) => `<g opacity=".55">${put(x, y, 20, size, viruses[color]())}</g>`).join(''))
      + put(60, 70, 0, .95, viruses[color]()) + aim(color) + title(name, color === 'wild' ? slant('#ff7480', '#ffd04a', '#83d95f', '#55acf6') : main, ink) + line('M6 130H114', light, 1.2);
  },
  // Medicina: limpia y blanca, con la cruz de su color.
  medicine: (color, name) => {
    const [light, main, deep] = hues[color];
    return frame(fade('#ffffff', light), main) + clipped([[100, 26], [20, 108], [100, 108]].map(([x, y]) => at(x, y, 0, .62, flat('M-4-12H4V-4H12V4H4V12H-4V4H-12V-4H-4Z', main, .3))).join('') + dot(60, 68, 54, glow('#ffffff', 1)))
      + put(60, 70, 0, .95, medicines[color]()) + aim(color) + title(name, color === 'wild' ? '#6a3fc4' : deep, white) + line('M6 130H114', main, 1.5);
  },
  // Jugarreta: violeta y oro.
  special: (type, name, word) => frame(fade('#8a4fe6', '#32156f'), '#ffd049') + clipped(Array.from({ length: 12 }, (_, i) => at(60, 66, i * 30, 1, flat('M0 0-9-120H9Z', '#ffffff', .07))).join('') + dot(60, 66, 62, glow('#ff9df5', .5)))
    + `<g transform="translate(0 4)">${clipped(scenes[type](word))}</g>` + title(name, fade('#ffe07a', '#f0a52a'), '#35135f') + line('M6 130H114', '#fff0b0', 1.5)
};
const back = () => frame(fade('#235a57', '#0e2530'), '#c8fa65') + clipped(line(cells, '#c8fa65', 1.4, ' opacity=".22"') + dot(60, 84, 62, glow('#c8fa65', .35))) + ring(60, 84, 37, '#0e2530') + `<circle cx="60" cy="84" r="33" fill="none" stroke="#c8fa65" stroke-width="1.8"/>` + put(60, 84, 0, .6, viruses.green());

// Ejecuta un dibujo y devuelve sus trazos con los degradados que ha pedido. `scope` evita choques entre lienzos de una misma página.
export function draw(scope, art) {
  const before = [paints, prefix];
  paints = new Map(); prefix = scope;
  try {
    const markup = art();
    return `<defs>${[...paints.values()].join('')}</defs>${markup}`;
  } finally { [paints, prefix] = before; }
}
export const colors = ['red', 'green', 'blue', 'yellow', 'wild'];
export const specials = Object.keys(scenes);
export const drawings = { organ: organs, virus: viruses, medicine: medicines, tool: { hand } };
// Una carta entera; `name` y `word` llegan ya traducidos.
export const face = ({ type, color }, name, word = '¡ACHÍS!') => card(scenes[type] ? faces.special(type, name, word) : faces[type](color, name));
export { back };
