// Estudio de ilustración de Duermevela: piezas SVG con luz, volumen y textura de gouache.
// Las escenas las combinan en un lienzo de 600×900; de ahí salen las cartas de src/duermevela/cards.
let uid = 0;
export const p = (d, fill = '#fff', extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
export const s = (d, color, width = 4, extra = '') => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
export const c = (x, y, r, fill = '#fff', extra = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${extra}/>`;
export const e = (x, y, rx, ry, fill = '#fff', turn = 0, extra = '') => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${fill}" ${turn ? `transform="rotate(${turn} ${x} ${y})"` : ''} ${extra}/>`;
export const r = (x, y, w, h, fill = '#fff', rx = 0, extra = '') => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rx}" fill="${fill}" ${extra}/>`;
export const at = (x, y, scale, body, turn = 0, flip = false) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${flip ? -scale : scale} ${scale})">${body}</g>`;
export const v = (...body) => `<g filter="url(#vol)">${body.join('')}</g>`; // volumen y pincelada
export const o = (opacity, ...body) => `<g opacity="${opacity}">${body.join('')}</g>`;
export const blur = (size, ...body) => `<g filter="url(#b${size})">${body.join('')}</g>`;
export const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join('');
export function random(seed) {
  let a = seed * 2654435761 >>> 0;
  return (min = 0, max = 1) => {
    a = a + 0x6d2b79f5 | 0;
    let t = Math.imul(a ^ a >>> 15, 1 | a);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return min + ((t ^ t >>> 14) >>> 0) / 4294967296 * (max - min);
  };
}
export function grad(stops, { x2 = 0, y2 = 1, radial = false } = {}) {
  const id = 'g' + ++uid, list = stops.map(([at, color, alpha = 1]) => `<stop offset="${at}" stop-color="${color}" stop-opacity="${alpha}"/>`).join('');
  return { def: radial ? `<radialGradient id="${id}">${list}</radialGradient>` : `<linearGradient id="${id}" x2="${x2}" y2="${y2}">${list}</linearGradient>`, url: `url(#${id})` };
}
export function clip(shape, ...body) {
  const id = 'c' + ++uid;
  return `<clipPath id="${id}">${shape}</clipPath><g clip-path="url(#${id})">${body.join('')}</g>`;
}

/* ---------- Ambientes ---------- */
export function sky(...colors) {
  const { def, url } = grad(colors.map((color, i) => [i / (colors.length - 1), color]));
  return def + r(-20, -20, 640, 940, url);
}
export function glow(x, y, radius, color = '#fff2c0', alpha = .8) {
  const { def, url } = grad([[0, color, alpha], [.35, color, alpha * .45], [1, color, 0]], { radial: true });
  return def + c(x, y, radius, url);
}
export function stars(count, seed = 1, maxY = 620, color = '#fff') {
  const rnd = random(seed);
  return many(count, () => {
    const x = rnd(0, 600), y = rnd(0, maxY), size = rnd(.8, 2.6);
    return size > 2.3 ? p(`M${x} ${y - size * 4}Q${x} ${y} ${x + size * 4} ${y}Q${x} ${y} ${x} ${y + size * 4}Q${x} ${y} ${x - size * 4} ${y}Q${x} ${y} ${x} ${y - size * 4}`, color, `opacity="${rnd(.6, 1)}"`) : c(x, y, size, color, `opacity="${rnd(.35, .95)}"`);
  });
}
export const moon = (x, y, radius, color = '#fdf3cf', shade = '#e4cf95') => glow(x, y, radius * 2.6, color, .5) + v(c(x, y, radius, color), o(.55, c(x - radius * .35, y - radius * .2, radius * .2, shade), c(x + radius * .3, y + radius * .3, radius * .26, shade), c(x + radius * .28, y - radius * .42, radius * .12, shade), c(x - radius * .2, y + radius * .52, radius * .13, shade)));
export const crescent = (x, y, radius, color = '#fdf0c2', turn = 0) => glow(x, y, radius * 2.4, color, .45) + v(at(x, y, radius / 50, p('M14 -48A50 50 0 1 0 46 22A40 40 0 1 1 14 -48', color), turn));
export const sun = (x, y, radius, color = '#ffd873') => glow(x, y, radius * 3, color, .75) + v(c(x, y, radius, color));
export function cloud(x, y, scale = 1, color = '#fff', alpha = 1) {
  return o(alpha, v(at(x, y, scale, p('M-96 24C-122 24-126-10-98-14C-100-44-60-56-42-38C-30-76 32-74 38-34C62-52 98-32 88-6C118-8 120 24 92 24Z', color))));
}
export function mist(y, color, alpha = .5, height = 120) {
  const { def, url } = grad([[0, color, 0], [.5, color, alpha], [1, color, 0]]);
  return def + r(-20, y, 640, height, url);
}
// Loma suave de lado a lado; las semillas cambian el perfil.
export function hill(y, color, seed = 1, height = 60, extra = '') {
  const rnd = random(seed), points = many(6, i => (i ? ' ' : '') + (-40 + i * 136) + ',' + (y - rnd(0, height))).split(' ').map(item => item.split(',').map(Number));
  let d = `M-40 940L-40 ${points[0][1]}`;
  points.slice(1).forEach(([x, py], i) => { const [px, ppy] = points[i], mx = (px + x) / 2; d += `C${mx} ${ppy} ${mx} ${py} ${x} ${py}`; });
  return v(p(d + 'L660 940Z', color, extra));
}
export function sea(y, top, bottom, foam = '#ffffff', seed = 1) {
  const { def, url } = grad([[0, top], [1, bottom]]), rnd = random(seed);
  return def + r(-20, y, 640, 940 - y, url) + many(26, i => {
    const depth = i / 26, py = y + 8 + depth * depth * (880 - y), w = 26 + depth * 90, x = rnd(-20, 600);
    return s(`M${x} ${py}q${w / 4} ${-5 - depth * 6} ${w / 2} 0t${w / 2} 0`, foam, 1.6 + depth * 2.6, `opacity="${.16 + rnd(0, .3)}"`);
  });
}
export const wave = (y, color, amp = 16, shift = 0) => v(p(`M-80 940L-80 ${y}` + many(10, i => `q${40} ${i % 2 ? amp : -amp} 80 0`) + 'L720 940Z', color, `transform="translate(${shift} 0)"`));
export const rain = (n, seed, color = '#cfe6ff', x1 = 0, x2 = 600, y1 = 0, y2 = 900, len = 26) => { const rnd = random(seed); return many(n, () => { const x = rnd(x1, x2), y = rnd(y1, y2); return s(`M${x} ${y}l-4 ${len}`, color, 2.2, `opacity="${rnd(.3, .8)}"`); }); };
export const snow = (n, seed, color = '#fff') => { const rnd = random(seed); return many(n, () => c(rnd(0, 600), rnd(0, 900), rnd(1.5, 5), color, `opacity="${rnd(.4, .95)}"`)); };
export function grass(y, color, seed = 1, n = 60, size = 22) { const rnd = random(seed); return many(n, () => { const x = rnd(-10, 610), h = rnd(size * .5, size), t = rnd(-8, 8), b = y + rnd(-4, 10); return p(`M${x - 3} ${b}Q${x} ${b - h * .6} ${x + t} ${b - h}Q${x + 2} ${b - h * .5} ${x + 3} ${b}Z`, color); }); }

/* ---------- Naturaleza y objetos ---------- */
export const pine = (x, y, scale, color = '#21493f', trunk = '#4a3327') => v(at(x, y, scale, r(-6, -24, 12, 26, trunk) + p('M0-170Q14-128 36-112Q20-112 14-114Q26-82 50-68Q32-66 22-70Q38-36 66-20Q0-6-66-20Q-38-36-22-70Q-32-66-50-68Q-26-82-14-114Q-20-112-36-112Q-14-128 0-170Z', color)));
export const roundTree = (x, y, scale, color = '#e8785a', trunk = '#5a3b2e') => v(at(x, y, scale, p('M-9 0Q-5-40-8-70L-34-98L-28-102L-4-82L0-120L8-120L8-80L30-104L36-99L10-66Q8-30 12 0Z', trunk) + p('M0-232C44-240 76-206 70-172C98-150 86-104 48-100C30-78-26-78-46-100C-88-102-98-148-70-172C-76-210-40-240 0-232Z', color)));
export const flower = (x, y, scale, color = '#ff8fa8', center = '#ffd35c', stem = '#4c8a55', h = 70) => at(x, y, scale, s(`M0 0Q6 ${-h / 2} 0 ${-h}`, stem, 4) + p(`M1 ${-h * .35}Q22 ${-h * .6} 26 ${-h * .28}Q12 ${-h * .2} 1 ${-h * .3}`, stem) + v(many(6, i => e(0, -h - 11, 7.5, 12, color, i * 60).replace(/rotate\((\d+) [^)]*\)/, `rotate($1 0 ${-h})`)) + c(0, -h, 7, center)));
export const house = (x, y, scale, wall = '#f3dcb8', roof = '#c8553d', window = '#ffd873', door = '#7a4a35') => v(at(x, y, scale, r(-40, -70, 80, 70, wall) + p('M-52-66L0-116L52-66Z', roof) + r(22, -112, 13, 30, roof) + r(-10, -34, 21, 34, door, 10) + c(6, -16, 1.8, '#ffd873') + r(-31, -54, 16, 17, window, 3) + r(17, -54, 16, 17, window, 3) + s('M-23-54v17M-31-45h16M25-54v17M17-45h16', wall, 2)));
export const balloon = (x, y, scale, color, string = '#fff8', len = 90, turn = 0) => at(x, y, scale, s(`M0 0C10 ${len * .3}-10 ${len * .6} 0 ${len}`, string, 2) + v(p('M0 0C-34-22-42-74 0-80C42-74 34-22 0 0', color) + p('M-6 6L0-3L6 6Z', color)) + e(-14, -56, 5, 11, '#fff', 20, 'opacity=".55"'), turn);
export const umbrella = (x, y, scale, a, b = a, turn = 0) => at(x, y, scale, s('M0-70V34q0 12-12 12t-12-10', '#5b3a2c', 5) + v(p('M-90-10C-88-70-44-96 0-96S88-70 90-10Q76-24 60-10Q46-24 30-10Q15-26 0-10Q-15-26-30-10Q-46-24-60-10Q-76-24-90-10Z', a) + p('M-30-10C-32-50-16-84 0-96C16-84 32-50 30-10Q15-26 0-10Q-15-26-30-10Z', b)) + s('M0-96v-12', '#5b3a2c', 5), turn);
export const boat = (x, y, scale, hull = '#c8553d', sail = '#fff6e0', flag = '#ffd35c', turn = 0) => at(x, y, scale, v(s('M0-8V-132', '#6b4632', 6) + p('M6-126Q64-84 58-26Q30-18 6-22Z', sail) + p('M-6-112Q-44-70-42-28Q-22-22-6-26Z', sail) + p('M0-148L28-138L0-128Z', flag) + p('M-66-10H70Q58 30 36 32H-34Q-58 28-66-10Z', hull) + p('M-64-2H67L64 6H-61Z', '#fff', 'opacity=".35"')), turn);
export const book = (x, y, scale, cover = '#8d3f4f', page = '#fff4dc') => v(at(x, y, scale, p('M-190 20Q-100-14 0 18Q100-14 190 20L186 44Q96 16 0 46Q-96 16-186 44Z', cover) + p('M-178 8Q-92-26 0 8Q92-26 178 8L174 28Q92 0 0 32Q-92 0-174 28Z', page) + s('M0 8V32', '#c9b48d', 3) + s('M-160 12Q-90-12-14 14M14 14Q90-12 160 12', '#d9c59d', 2)));
export const lantern = (x, y, scale, color = '#ffd36b') => at(x, y, scale, glow(0, 0, 120, color, .75) + v(s('M-12-26Q0-46 12-26', '#4d3a3a', 4) + p('M-16-26h32l6 8h-44zM-22 26h44l-6 9h-32z', '#4d3a3a') + r(-17, -18, 34, 44, '#fff3c4', 5)) + p('M0-10Q13 6 6 18Q0 24-6 18Q-13 6 0-10', '#ff9d42'));
export const key = (x, y, scale, color = '#f0c050', turn = 0) => v(at(x, y, scale, `<path fill-rule="evenodd" d="M0-60a30 30 0 1 0 .1 0zm0 17a13 13 0 1 1-.1 0z" fill="${color}"/>` + p('M-6-2H6V74H28V62H18V52H28V38H6Z', color), turn));
export const star = (x, y, size, color = '#ffe48a', turn = 0) => v(at(x, y, size / 50, p('M0-50C6-22 14-14 48-15C22 2 18 12 30 42C8 24-8 24-30 42C-18 12-22 2-48-15C-14-14-6-22 0-50Z', color), turn));
export const heart = (x, y, size, color = '#ff5d73', turn = 0) => v(at(x, y, size / 50, p('M0 46C-60 4-50-44-22-42C-8-42-2-32 0-24C2-32 8-42 22-42C50-44 60 4 0 46Z', color), turn));
export const bulb = (x, y, scale, glass = '#ffeeb0', turn = 0) => at(x, y, scale, v(p('M0-90C54-90 76-32 46 4C34 20 28 30 27 44H-27C-28 30-34 20-46 4C-76-32-54-90 0-90', glass, 'opacity=".72"') + r(-25, 44, 50, 34, '#9b8c86', 6) + s('M-25 55H25M-25 66H25', '#6d605c', 4) + p('M-12 78H12L6 88H-6Z', '#6d605c')) + e(-30, -46, 8, 22, '#fff', 24, 'opacity=".6"'), turn);
export const chair = (x, y, scale, color = '#b0503e') => v(at(x, y, scale, p('M-34-120Q0-134 34-120L32-46H-32Z', color) + r(-38, -50, 76, 15, color, 6) + s('M-32-36L-36 0M32-36L36 0', '#6b4632', 8)));
export const ladder = (x, y, h, scale = 1, color = '#a8754a', turn = 0) => v(at(x, y, scale, s(`M-22 0L-15 ${-h}M22 0L15 ${-h}`, color, 7) + many(Math.floor(h / 26), i => { const t = (i + .7) * 26, half = 22 - 7 * t / h; return s(`M${-half} ${-t}H${half}`, color, 5); }), turn));
export const door = (x, y, scale, color = '#b4483c', frame = '#f0dcb8') => v(at(x, y, scale, p('M-46 0V-120A46 46 0 0 1 46-120V0Z', frame) + p('M-37 0V-118A37 37 0 0 1 37-118V0Z', color) + s('M-20-104V-66M20-104V-66M-20-48V-14M20-48V-14', '#0003', 12) + c(27, -58, 4.5, '#ffd35c')));

/* ---------- Personas y animales. Los pies quedan en y = 0. ---------- */
const eye = (x, y, size = 2.6) => c(x, y, size, '#2b2230') + c(x + size * .35, y - size * .4, size * .34, '#fff');
const sleepy = (x, y, w = 6) => s(`M${x - w} ${y}q${w} ${w * .9} ${w * 2} 0`, '#2b2230', 2.6);
const blush = (x, y, size = 4) => e(x, y, size, size * .65, '#ff7f7f', 0, 'opacity=".45"');
export { eye, sleepy, blush };
// Figura pequeña. pose: stand, sit, up (brazos arriba), hold (un brazo alzado), walk. back: de espaldas.
export function person(x, y, scale, { coat = '#d9534a', hair = '#4a2f27', skin = '#f4c7a1', pose = 'stand', hat = '', back = false, legs = '#34304f', long = false, scarf = '' } = {}, turn = 0, flip = false) {
  const feet = { sit: s('M-9-30Q6-34 24-28L26-6M7-30Q22-32 36-26L38-4', legs, 9) + s('M24-3h9M36-1h9', '#2b2230', 7), walk: s('M-5-28L-15-3M6-28L17-5', legs, 9) + s('M-16-2h8M17-3h8', '#2b2230', 7) }[pose] ?? s('M-7-26V-3M7-26V-3', legs, 9) + s('M-9-2h7M6-2h7', '#2b2230', 7);
  const arm = (d, hx, hy) => s(d, coat, 9.5) + c(hx, hy, 5, skin);
  const arms = { up: arm('M-14-62Q-28-80-30-98', -31, -103) + arm('M14-62Q28-80 30-98', 31, -103), hold: arm('M-14-60Q-23-46-20-32', -20, -28) + arm('M13-62Q27-76 29-96', 30, -101), sit: arm('M-13-60Q-20-46-10-34', -8, -31) + arm('M13-60Q24-48 24-36', 25, -33) }[pose] ?? arm('M-14-60Q-24-46-21-32', -21, -28) + arm('M14-60Q24-46 21-32', 21, -28);
  const head = long ? p('M-22-88Q-24-60-16-52H16Q24-60 22-88Z', hair) : '';
  const face = back ? c(0, -88, 20, hair) : c(0, -88, 19, skin) + p('M-20-88C-24-116 24-118 20-86C14-98 4-101-4-101C-10-101-16-96-20-88', hair) + eye(-6, -86, 2.3) + eye(7, -86, 2.3) + s('M-3-78q4 3.5 8 0', '#8a4a3c', 1.8) + blush(-12, -80) + blush(13, -80);
  const hats = { cone: p('M-22-101Q0-92 22-101L4-152Z', '#6a4bb0') + c(4, -152, 5, '#ffd35c'), top: p('M-28-102Q0-94 28-102L19-107L21-142H-21L-19-107Z', '#2d2740') + p('M-20-110H20V-117H-20Z', '#d9534a'), beanie: p('M-21-94C-22-122 22-122 21-94Q0-102-21-94', '#e9a03b') + c(0, -117, 6.5, '#fff2dc'), crown: p('M-18-102L-22-124L-10-114L0-130L10-114L22-124L18-102Z', '#ffcf4d'), straw: e(0, -102, 32, 7, '#e9c069') + p('M-17-103C-16-124 16-124 17-103Z', '#e9c069'), sleep: p('M-21-96C-20-124 16-126 21-96C40-98 48-84 46-68L40-68C40-82 30-88 18-90Q0-100-21-96', '#7fa8e0') + c(43, -64, 6.5, '#fff') }[hat] ?? '';
  return v(at(x, y, scale, head + feet + p('M-12-70Q0-76 12-70Q22-46 24-22Q0-14-24-22Q-22-46-12-70', coat) + arms + face + hats + (scarf ? p('M-15-73Q0-64 15-73L16-64Q0-55-16-64Z', scarf) + p('M8-66L16-62L13-38L4-40Z', scarf) : ''), turn, flip));
}
export const cat = (x, y, scale, color = '#3b3550', eyes = '#ffd35c', flip = false) => v(at(x, y, scale, s('M34-10C72-6 74-48 56-62', color, 11) + p('M-32 0C-38-46-22-74 0-74C24-74 42-44 38 0Z', color) + p('M-30-72L-34-116L-12-98Q0-102 12-98L32-116L28-72C24-52-26-52-30-72', color) + e(-13, -80, 5.5, 7, eyes) + e(12, -80, 5.5, 7, eyes) + e(-13, -80, 1.8, 6, '#1b1626') + e(12, -80, 1.8, 6, '#1b1626') + p('M-4-70h7l-3.5 4z', '#ff9d9d') + s('M-34-72l-20-4M-34-66l-19 3M33-72l20-4M33-66l19 3', '#fff9', 1.6), 0, flip));
export const catAsleep = (x, y, scale, color = '#e8924a', stripe = '#c56d2c', flip = false) => v(at(x, y, scale, p('M-120 0C-128-60-60-96 14-90C86-86 130-50 122 0Z', color) + s('M20-88Q26-64 18-50M52-82Q60-60 52-44M84-68Q92-48 84-34', stripe, 9) + p('M-128-8C-140-58-108-80-78-76L-60-94L-52-70C-34-54-34-10-62 0H-112Z', color) + p('M-120-66L-118-94L-96-78Z', color) + sleepy(-108, -38, 8) + sleepy(-74, -38, 8) + p('M-94-28h8l-4 5z', '#ff9d9d') + s('M118-8C150-2 150 16 60 8C20 6-30 12-58 4', color, 17), 0, flip));
export const fox = (x, y, scale, color = '#e8703a', flip = false) => v(at(x, y, scale, p('M34-6C92 4 110-44 88-76C84-50 60-54 38-34Z', color) + p('M88-76C98-62 98-46 90-34C80-44 78-58 88-76', '#fff2e0') + p('M-28 0C-34-40-20-70 4-70C32-70 46-38 42 0Z', color) + p('M-14 0C-18-30-10-50 2-50C14-50 20-28 18 0Z', '#fff2e0') + p('M-34-116L-24-84C-34-70-14-46 2-42C20-46 38-70 28-84L38-116L14-98Q2-102-10-98Z', color) + p('M-24-82C-20-64-8-50 2-42C12-50 24-64 28-82C16-72 10-66 2-60C-6-66-12-72-24-82', '#fff2e0') + eye(-9, -76, 3) + eye(13, -76, 3) + e(2, -46, 4.5, 3.5, '#2b2230'), 0, flip));
export const bear = (x, y, scale, color = '#8a5a3c', light = '#c99a6e') => v(at(x, y, scale, p('M-50 0C-66-60-44-104 0-104C44-104 66-60 50 0Z', color) + e(0, -40, 28, 34, light) + c(-30, -156, 13, color) + c(30, -156, 13, color) + c(-30, -156, 6, light) + c(30, -156, 6, light) + c(0, -128, 39, color) + e(0, -116, 17, 13, light) + e(0, -122, 6.5, 4.5, '#2b2230') + eye(-15, -134, 3.6) + eye(15, -134, 3.6) + s('M-5-112q5 4 10 0', '#2b2230', 2.4) + e(-24, 0, 21, 10, color) + e(24, 0, 21, 10, color)));
export const whale = (x, y, scale, color = '#3f6fa8', belly = '#cfe6f2', flip = false, turn = 0) => v(at(x, y, scale, p('M-190 10C-200-60-120-104-20-98C70-94 116-50 150-34C176-24 190-46 186-78C206-72 214-56 210-42C224-56 244-58 256-50C250-26 226-10 200-8C186 44 100 84-10 82C-110 80-184 60-190 10', color) + p('M-188 18C-150 34-70 40 30 28C80 22 120 14 150 0C120 52 60 82-10 82C-110 80-180 62-188 18', belly) + s('M-150 34Q-140 56-120 68M-112 38Q-104 62-86 74M-72 38Q-64 62-48 78M-30 36Q-22 60-10 78M14 30Q22 54 30 70', '#0002', 4) + eye(-132, -2, 6) + s('M-186 22Q-160 34-124 30', '#0003', 4) + p('M-50 34C-60 70-30 104 6 106C10 74-10 46-50 34', color), turn, flip));
export const fish = (x, y, scale, color = '#ff9147', fin = '#ffc46b', flip = false, turn = 0) => v(at(x, y, scale, p('M34 0C54-30 74-32 82-28C74-10 74 10 82 28C74 32 54 30 34 0', fin) + p('M-10-26C0-50 26-50 34-40L22-18Z', fin) + p('M-54 2C-40-34 14-40 42 0C14 40-40 36-54 2', color) + s('M-6-24Q4 0-6 24M12-20Q22 0 12 20', fin, 5) + p('M-14 6Q4 16 4 30Q-12 26-20 12Z', fin) + c(-34, -6, 7, '#fff') + c(-35, -6, 3.8, '#2b2230'), turn, flip));
export const bird = (x, y, scale, color = '#4b86c9', wing = '#2f5f9c', beak = '#ffb545', flip = false) => v(at(x, y, scale, p('M20-26C44-28 62-20 74-26C66-8 44-4 28-6Z', wing) + p('M-28-34C-32-60 6-64 14-40C40-34 40-4 10 0C-18 2-28-14-28-34', color) + p('M-2-34C18-38 34-22 40-12C20-4-2-10-2-34', wing) + p('M-27-42L-46-36L-27-30Z', beak) + eye(-15, -42, 3) + s('M0 0v12M12-2v13', beak, 3), 0, flip));
export const birdFly = (x, y, scale, color = '#fff', flip = false, turn = 0) => v(at(x, y, scale, p('M-44 4C-30-10-8-12 10-4L46-10L20 10C0 20-24 18-44 4', color) + p('M-10-4C-14-34 6-56 34-62C32-40 24-18 12-2Z', color) + p('M0-2C-20-26-20-44-10-60C6-46 14-22 12-2Z', color, 'opacity=".75"') + p('M-43 2l-13 4 13 4z', '#ffb545') + c(-32, 2, 2.4, '#2b2230'), turn, flip));
export const owl = (x, y, scale, color = '#8a6248', light = '#e8cfa6') => v(at(x, y, scale, p('M-42 0C-58-50-50-96-40-122L-20-106Q0-112 20-106L40-122C50-96 58-50 42 0Z', color) + e(0, -34, 26, 34, light) + s('M-12-52q6 6 12 0t12 0M-14-36q7 6 14 0t14 0M-10-20q5 5 10 0t10 0', color, 3) + c(-18, -84, 17, light) + c(18, -84, 17, light) + c(-18, -84, 9, '#2b2230') + c(18, -84, 9, '#2b2230') + c(-15, -87, 3, '#fff') + c(21, -87, 3, '#fff') + p('M-6-76h12l-6 13z', '#ffb545') + p('M-46-70C-60-40-54-14-40-4C-38-30-40-52-46-70M46-70C60-40 54-14 40-4C38-30 40-52 46-70', '#0002') + s('M-14 0v7M-6 0v7M6 0v7M14 0v7', '#ffb545', 4)));
export const elephant = (x, y, scale, color = '#8f9cb8', ear = '#a9b5cd', flip = false) => v(at(x, y, scale, s('M108-88Q128-72 122-46', color, 6) + p('M-70 0V-60C-74-128-20-148 34-142C96-138 118-100 112-50V0H76V-40H22V0H-14L-16-40L-34-44V0Z', color) + p('M-60-140C-108-148-132-108-124-74C-122-40-134-26-146-24C-150-10-128-4-114-16C-98-32-100-54-98-62C-86-50-60-54-48-74Z', color) + p('M-62-138C-20-160 8-126 2-96C-2-66-40-56-56-78C-66-94-70-118-62-138', ear) + eye(-92, -104, 4.5) + p('M-100-66Q-112-52-108-38Q-98-48-90-62Z', '#fff8e6') + blush(-88, -86, 7), 0, flip));
export const octopus = (x, y, scale, color = '#d8567a', spots = '#f08aa4') => v(at(x, y, scale, p('M-62-40C-78-130-36-160 0-160S78-130 62-40Q0-10-62-40', color) + c(-30, -128, 8, spots) + c(24, -138, 6, spots) + c(38, -112, 9, spots) + c(-20, -82, 13, '#fff') + c(20, -82, 13, '#fff') + c(-18, -80, 7, '#2b2230') + c(22, -80, 7, '#2b2230') + s('M-8-58q8 7 16 0', '#7d2443', 4) + blush(-38, -62, 8) + blush(38, -62, 8)));
export const snail = (x, y, scale, body = '#e8b46a', shell = '#b0567a', flip = false) => v(at(x, y, scale, p('M-90 0C-100-26-84-52-74-62L-64-56C-60-34-40-24 0-24C50-24 78-14 92 0Z', body) + s('M-76-60L-88-84M-66-60L-64-86', body, 5) + c(-89, -87, 5, '#2b2230') + c(-64, -89, 5, '#2b2230') + c(16, -56, 46, shell) + s('M16-56m-8 2a10 10 0 1 1 14 8a20 20 0 1 1 6-34a30 30 0 1 1-34 50', '#fff7', 6) + s('M-84-36q8 6 14 2', '#7a4a35', 3), 0, flip));
export const turtle = (x, y, scale, shell = '#4b8a5a', body = '#a8c878', flip = false) => v(at(x, y, scale, p('M-108-34C-140-40-146-74-122-82C-100-88-84-66-82-42Z', body) + eye(-122, -66, 4) + s('M-134-56q8 6 14 3', '#4c6b3a', 3) + p('M-72-14L-86 4H-44L-40-14ZM44-14L42 4H84L72-14ZM96-22L120-10L90-10Z', body) + p('M-100-18C-96-84-40-112 4-112S96-80 100-18Q0-2-100-18', shell) + s('M-100-20Q0-4 100-20', '#e8d79a', 9), 0, flip));
export const mouse = (x, y, scale, color = '#a99bb0', flip = false) => v(at(x, y, scale, s('M26-6C54-2 50-30 70-30', '#e8a5a5', 4) + p('M-22 0C-26-34-8-48 8-46C30-44 36-18 32 0Z', color) + c(-20, -58, 13, color) + c(4, -62, 13, color) + c(-20, -58, 7.5, '#f2b8b8') + c(4, -62, 7.5, '#f2b8b8') + p('M-40-30C-34-54 8-60 12-36C10-20-26-18-40-30', color) + eye(-18, -38, 2.8) + c(-40, -31, 3.4, '#e06a7a'), 0, flip));
export const penguin = (x, y, scale, flip = false) => v(at(x, y, scale, p('M-34 0C-46-50-34-104 0-104S46-50 34 0Z', '#2c3350') + p('M-22-2C-32-44-22-66 0-66S32-44 22-2Z', '#fffaf0') + p('M-20-74C-24-94-6-92 0-84C6-92 24-94 20-74C14-60-14-60-20-74', '#fffaf0') + eye(-9, -80, 3) + eye(9, -80, 3) + p('M-7-72h14l-7 9z', '#ffa63d') + p('M-34-62C-54-44-54-26-46-18C-40-30-36-42-32-50M34-62C54-44 54-26 46-18C40-30 36-42 32-50', '#2c3350') + e(-14, 2, 13, 5, '#ffa63d') + e(14, 2, 13, 5, '#ffa63d'), 0, flip));
export const frog = (x, y, scale, color = '#6cb65a', light = '#c9e58f') => v(at(x, y, scale, p('M-64 0C-78-26-58-44-40-36C-40-66-20-74 0-74S40-66 40-36C58-44 78-26 64 0Z', color) + e(0, -20, 26, 20, light) + c(-22, -78, 15, color) + c(22, -78, 15, color) + c(-22, -80, 9, '#fff') + c(22, -80, 9, '#fff') + c(-21, -79, 5, '#2b2230') + c(23, -79, 5, '#2b2230') + s('M-26-54Q0-38 26-54', '#2f5c2c', 4) + blush(-32, -52, 6) + blush(32, -52, 6)));
export const jelly = (x, y, scale, color = '#ff9fd0', alpha = .85) => o(alpha, at(x, y, scale, glow(0, -30, 110, color, .5) + s('M-34 0C-44 40-22 62-34 104M-12 4C-22 46 4 70-8 122M12 4C22 40-2 74 10 118M34 0C46 40 22 66 36 100', color, 6) + v(p('M-56 4C-60-52-30-78 0-78S60-52 56 4Q42-10 28 4Q14-10 0 4Q-14-10-28 4Q-42-10-56 4', color)) + e(-22, -44, 8, 15, '#fff', 28, 'opacity=".6"')));
export const giraffe = (x, y, scale, neck = 170, flip = false) => v(at(x, y, scale, s('M66-82Q86-60 78-38', '#d99a3f', 5) + p(`M-44 0V-60C-52-${90 + neck}-46-${96 + neck}-40-${96 + neck}H-18C-14-${neck}-10-110 30-108C68-108 74-84 70-50V0H48V-44H-20V0Z`, '#f2be5c') + p(`M-46-${84 + neck}L-86-${70 + neck}C-94-${84 + neck}-70-${112 + neck}-42-${116 + neck}C-18-${118 + neck}-12-${96 + neck}-20-${84 + neck}Z`, '#f2be5c') + s(`M-42-${114 + neck}l-4-18M-28-${114 + neck}l2-18`, '#b9762e', 5) + eye(-50, -(100 + neck), 3.5) + many(Math.floor(neck / 34), i => e(i % 2 ? -26 : -38, -110 - i * 34, 7.5, 10, '#b9762e', 12)) + e(4, -84, 11, 9, '#b9762e') + e(34, -88, 12, 9, '#b9762e') + e(52, -62, 9, 9, '#b9762e') + e(14, -62, 9, 7, '#b9762e'), 0, flip));
export const crow = (x, y, scale, flip = false) => bird(x, y, scale, '#2a2a3c', '#1b1b2a', '#8d8478', flip);
export const sheep = (x, y, scale, flip = false, turn = 0) => v(at(x, y, scale, s('M-20-14V2M-6-12V4M16-12V4M28-14V2', '#3c3444', 7) + p('M-34-14C-58-22-48-50-32-48C-30-70-2-70 4-58C20-72 44-58 40-42C60-34 48-10 32-14C20-2-20-2-34-14', '#fffaf0') + p('M-40-44C-62-50-70-34-60-22C-50-14-38-22-36-34Z', '#3c3444') + c(-54, -36, 2.4, '#fff') + e(-38, -46, 9, 5, '#3c3444', 30), turn, flip));
export const deer = (x, y, scale, color = '#b87a4a', flip = false) => v(at(x, y, scale, s('M-30-40V0M-14-40V0M26-40V0M42-42V0', color, 8) + p('M-40-46C-42-74-12-82 20-78C52-76 58-52 48-36C20-26-30-26-40-46', color) + p('M-40-52L-60-112C-74-104-94-100-92-114C-88-126-70-132-58-130C-44-130-40-116-38-106L-14-72Z', color) + s('M-56-130C-60-156-80-160-84-176M-62-146L-52-166M-46-128C-40-152-24-156-18-172M-40-144L-48-162', '#6b4632', 5) + eye(-68, -118, 3) + c(-91, -114, 3.6, '#2b2230') + e(54, -70, 8, 5, '#fff2e0', -30), 0, flip));
export const robot = (x, y, scale, color = '#8fb5b0', light = '#ffd873') => v(at(x, y, scale, s('M-18-30V0M18-30V0', '#58706d', 11) + s('M-30 0h18M12 0h18', '#58706d', 9) + r(-38, -104, 76, 78, color, 13) + r(-18, -82, 36, 24, '#2c3f46', 5) + c(-8, -70, 4, '#ff7a6b') + c(8, -70, 4, '#7df0a6') + r(-32, -166, 64, 54, color, 16) + c(-14, -140, 9, light) + c(14, -140, 9, light) + s('M-10-122h20', '#2c3f46', 4) + s('M0-166v-16', '#58706d', 4) + c(0, -186, 6, '#ff7a6b')));
export const astronaut = (x, y, scale, visor = '#2b3d6b', turn = 0) => v(at(x, y, scale, r(-30, -84, 60, 52, '#b9c2d8', 10) + s('M-13-34V-6M13-34V-6', '#e8ecf6', 19) + s('M-18 0h12M10 0h12', '#8d97b3', 10) + p('M-28-84Q0-96 28-84L26-28Q0-20-26-28Z', '#f4f6fb') + s('M-28-74Q-46-60-42-42M28-74Q46-60 42-42', '#e8ecf6', 16) + r(-12, -62, 24, 15, '#ff8a5c', 4) + c(0, -112, 31, '#f4f6fb') + e(0, -111, 22, 19, visor) + e(-8, -118, 6, 4, '#fff', -25, 'opacity=".8"'), turn));
export const ghost = (x, y, scale, color = '#f6f3ff', sad = false) => v(at(x, y, scale, p('M-44 0C-48-70-36-118 0-118S48-70 44 0Q33-14 22 0Q11-14 0 0Q-11-14-22 0Q-33-14-44 0', color) + e(-14, -76, 6, 9, '#2b2230') + e(14, -76, 6, 9, '#2b2230') + (sad ? e(0, -52, 7, 9, '#2b2230') : s('M-7-56q7 7 14 0', '#2b2230', 3.5)) + blush(-26, -62, 6) + blush(26, -62, 6)));

const defs = `<defs>
<filter id="vol" filterUnits="userSpaceOnUse" x="-900" y="-1100" width="2400" height="2800" color-interpolation-filters="sRGB">
<feTurbulence type="fractalNoise" baseFrequency=".022" numOctaves="2" seed="4" result="n"/><feDisplacementMap in="SourceGraphic" in2="n" scale="5" xChannelSelector="R" yChannelSelector="G" result="s"/>
<feColorMatrix in="s" values="0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0" result="a"/>
<feOffset in="a" dx="-7" dy="-9" result="o1"/><feGaussianBlur in="o1" stdDeviation="7" result="b1"/><feComposite in="a" in2="b1" operator="out" result="i1"/><feFlood flood-color="#1c1038" flood-opacity=".5"/><feComposite in2="i1" operator="in" result="shade"/>
<feOffset in="a" dx="5" dy="7" result="o2"/><feGaussianBlur in="o2" stdDeviation="6" result="b2"/><feComposite in="a" in2="b2" operator="out" result="i2"/><feFlood flood-color="#fff4d6" flood-opacity=".5"/><feComposite in2="i2" operator="in" result="light"/>
<feTurbulence type="fractalNoise" baseFrequency=".016 .05" numOctaves="4" seed="9" result="t"/><feColorMatrix in="t" values="0 0 0 0 .13 0 0 0 0 .06 0 0 0 0 .26 0 0 0 .8 -.42" result="t2"/><feComposite in="t2" in2="a" operator="in" result="brush"/>
<feColorMatrix in="t" values="0 0 0 0 1 0 0 0 0 .95 0 0 0 0 .8 0 0 0 -.9 .33" result="t3"/><feComposite in="t3" in2="a" operator="in" result="dry"/>
<feMerge><feMergeNode in="s"/><feMergeNode in="brush"/><feMergeNode in="dry"/><feMergeNode in="shade"/><feMergeNode in="light"/></feMerge></filter>
${[2, 5, 10, 20, 40].map(size => `<filter id="b${size}" filterUnits="userSpaceOnUse" x="-900" y="-1100" width="2400" height="2800"><feGaussianBlur stdDeviation="${size}"/></filter>`).join('')}
</defs>`;
export const card = body => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 900" width="600" height="900">${defs}${body}</svg>`;
