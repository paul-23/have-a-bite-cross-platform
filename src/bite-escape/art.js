import { metals, symbols } from './themes.js';

function draw(viewBox, body, cls = '') {
  const box = document.createElement('span');
  box.innerHTML = `<svg viewBox="${viewBox}"${cls ? ` class="${cls}"` : ''} aria-hidden="true">${body}</svg>`;
  return box.firstChild;
}

export function symbol(index) {
  const [, color, body] = symbols[index];
  const svg = draw('0 0 32 32', body, 'es-symbol');
  svg.style.color = color;
  return svg;
}

const outlines = [
  '<circle cx="30" cy="38" r="20"/>',
  '<path d="m30 15 6.8 14.2 15.6 2.1-11.4 10.8 2.8 15.400L30 50.100l-13.8 7.400L19 42.1 7.6 31.300l15.6-2.100z"/>',
  '<path d="M30 17c6 3.5 11 4.5 18 4.5 0 18-4 29-18 37-14-8-18-19-18-37 7 0 12-1 18-4.5"/>',
  '<path d="m30 14 20 24-20 24-20-24z"/>'
];
let ids = 0;
export function medal({ shape, metal, gems, ribbon }) {
  const [, light, shade] = metals[metal], id = 'es-metal-' + ++ids;
  const spots = [[], [[30, 38]], [[24, 38], [36, 38]], [[30, 32], [24, 42], [36, 42]]][gems];
  return draw('0 0 60 66', `<defs><linearGradient id="${id}" x2=".6" y2="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></linearGradient></defs>
    ${ribbon ? '<path d="M17 1h10l5 17-8 4zM43 1H33l-5 17 8 4z" fill="#ff6b8b" stroke="#64203a" stroke-width="1.5" stroke-linejoin="round"/>'
    : gems ? '<circle cx="30" cy="11" r="5" fill="none" stroke="#fff6" stroke-width="2.5"/>' : ''}
    <g fill="url(#${id})" stroke="#0b0b14" stroke-width="2" stroke-linejoin="round">${outlines[shape]}</g>
    <g fill="none" stroke="#fff" stroke-opacity=".45" stroke-width="1.5" stroke-linejoin="round" transform="translate(5.4 6.9) scale(.82)">${outlines[shape]}</g>
    ${spots.map(([x, y]) => `<path d="m${x} ${y - 5.5} 5 5.5-5 5.5-5-5.500z" fill="#58e3ff" stroke="#0b3550" stroke-width="1.4" stroke-linejoin="round"/><path d="m${x} ${y - 3.5} 2.5 3-2.5-.8z" fill="#fff"/>`).join('')}`, 'es-medal-art');
}

const stars = (count, seed) => Array.from({ length: count }, (_, i) => {
  const x = (i * 173 + seed * 97) % 800, y = (i * 67 + seed * 31) % 130;
  return `<circle class="es-twinkle" style="animation-delay:-${(i * 7 % 30) / 10}s" cx="${x}" cy="${y + 8}" r="${1 + i % 3 * .5}" fill="#fff"/>`;
}).join('');

// Decorado de cada aventura, dibujado a mano en SVG para que pese poco y se adapte a cualquier ancho.
const sceneries = {
  faro: () => `<defs><linearGradient id="es-sky" x2="0" y2="1"><stop stop-color="#0b1c3b"/><stop offset=".7" stop-color="#1f5a72"/><stop offset="1" stop-color="#3b8a8e"/></linearGradient>
      <linearGradient id="es-beam" x1="1" x2="0"><stop stop-color="#ffeaa3" stop-opacity=".8"/><stop offset="1" stop-color="#ffeaa3" stop-opacity="0"/></linearGradient>
      <linearGradient id="es-ray"><stop stop-color="#ffeaa3" stop-opacity=".8"/><stop offset="1" stop-color="#ffeaa3" stop-opacity="0"/></linearGradient></defs>
    <rect width="800" height="260" fill="url(#es-sky)"/>${stars(26, 3)}
    <circle cx="130" cy="58" r="25" fill="#f4f1d8"/><circle cx="140" cy="52" r="23" fill="#143252"/>
    <g class="es-lamp"><path d="M612 74 40-6v150z" fill="url(#es-beam)"/><path d="M612 74 1184-6v150z" fill="url(#es-ray)"/></g>
    <path d="M500 260c15-40 60-62 112-62s110 20 128 62z" fill="#0c2030"/>
    <path d="m588 204 9-108h30l9 108z" fill="#f2efe4"/><path d="m594 134 2-22h32l2 22zm-4 48 2-24h40l2 24z" fill="#e4635c"/>
    <path d="M592 98h40v-6h-40z" fill="#12283a"/><path d="M599 92V62h26v30z" fill="#ffe89a"/><path d="M596 62h32l-16-18z" fill="#e4635c"/><path d="M607 204v-20a5 5 0 0 1 10 0v20z" fill="#12283a"/>
    <g fill="#0d3a4d"><path class="es-wave" d="M-80 216q20-10 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0v60H-80z"/></g>
    <g fill="#08283a"><path class="es-wave es-wave--slow" d="M-80 236q20-9 40 0t40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0 40 0v60H-80z"/></g>
    <g class="es-boat"><path d="M250 214h62l-10 16h-42z" fill="#e8b36a"/><path d="M280 212v-36l22 30zM276 212v-30l-16 24z" fill="#f7f1df"/></g>`,
  mansion: () => `<defs><linearGradient id="es-sky" x2="0" y2="1"><stop stop-color="#26163a"/><stop offset="1" stop-color="#4c2a4d"/></linearGradient>
      <radialGradient id="es-glow"><stop stop-color="#ffd48a" stop-opacity=".75"/><stop offset="1" stop-color="#ffd48a" stop-opacity="0"/></radialGradient></defs>
    <rect width="800" height="260" fill="url(#es-sky)"/>
    <g fill="#fff" opacity=".05">${Array.from({ length: 21 }, (_, i) => `<path d="M${i * 40} 0h18v260h-18z"/>`).join('')}</g>
    <g><path d="M70 210V80a55 55 0 0 1 110 0v130z" fill="#160d25"/><path d="M78 202V82a47 47 0 0 1 94 0v120z" fill="#2c3f78"/><circle cx="142" cy="78" r="17" fill="#f7f0cf"/><path d="M125 35v170M78 118h94" stroke="#160d25" stroke-width="6"/></g>
    <g><path d="M560 30h92v204h-92z" fill="#5b3324"/><path d="M552 22h108v14H552zm0 204h108v16H552z" fill="#7a4731"/><circle cx="606" cy="84" r="33" fill="#f6e7c4"/><circle cx="606" cy="84" r="33" fill="none" stroke="#d9a04e" stroke-width="6"/>
      <path d="M606 84V62" stroke="#3a2218" stroke-width="4" stroke-linecap="round"/><path class="es-hand" d="M606 84h16" stroke="#3a2218" stroke-width="4" stroke-linecap="round"/><path d="M578 132h56v84h-56z" fill="#2b1720"/>
      <g class="es-pendulum"><path d="M606 132v52" stroke="#e8b45e" stroke-width="4"/><circle cx="606" cy="190" r="12" fill="#ffd68a"/></g></g>
    ${[[330, 70, '#7c4b62'], [430, 88, '#5a4a7d']].map(([x, y, tone]) => `<path d="M${x - 34} ${y - 42}h68v84h-68z" fill="#d9a04e"/><path d="M${x - 27} ${y - 35}h54v70h-54z" fill="${tone}"/><circle cx="${x}" cy="${y - 8}" r="12" fill="#f0c9a5"/><path d="M${x - 20} ${y + 35}a20 20 0 0 1 40 0z" fill="#231430"/>`).join('')}
    <g><circle cx="730" cy="120" r="80" fill="url(#es-glow)" class="es-flicker"/><path d="M722 140h16v50h-16z" fill="#f4ead2"/><path class="es-flame" d="M730 104c9 12 11 18 11 24a11 11 0 0 1-22 0c0-6 2-12 11-24" fill="#ffc759"/><path d="M700 190h60v8h-60z" fill="#d9a04e"/></g>
    <path d="M0 222h800v38H0z" fill="#1c1026"/><path d="M0 222h800v5H0z" fill="#7a4731"/>`,
  templo: () => `<defs><linearGradient id="es-sky" x2="0" y2="1"><stop stop-color="#f1a24c"/><stop offset=".55" stop-color="#9c5a37"/><stop offset="1" stop-color="#2c3a22"/></linearGradient>
      <radialGradient id="es-glow"><stop stop-color="#ffcf6b" stop-opacity=".85"/><stop offset="1" stop-color="#ffcf6b" stop-opacity="0"/></radialGradient></defs>
    <rect width="800" height="260" fill="url(#es-sky)"/><circle cx="400" cy="112" r="62" fill="#ffe4a0" opacity=".9"/>
    <path d="M0 150c60-40 120-46 190-20s120 20 190-6 140-30 210 0 140 10 210-14v150H0z" fill="#3c5a31"/>
    <g fill="#b59a6b"><path d="M250 220h300l-34-36H284zM284 184h232l-28-34H312zM312 150h176l-24-32H336z"/></g><g fill="#8b7450"><path d="M250 220h300v10H250zM284 184h232v7H284zM312 150h176v7H312z"/></g>
    <path d="M374 220v-44a26 26 0 0 1 52 0v44z" fill="#1c140d"/><path d="M382 220v-42a18 18 0 0 1 36 0v42z" fill="#ffb454" opacity=".35"/>
    ${[70, 180, 620, 730].map(x => `<path d="M${x - 22} 40h44v190h-44z" fill="#c2a777"/><path d="M${x - 10} 40h6v190h-6zM${x + 4} 40h6v190h-6z" fill="#a08657"/><path d="M${x - 30} 28h60v14h-60zM${x - 30} 226h60v12h-60z" fill="#d6bd8d"/>`).join('')}
    ${[125, 675].map(x => `<circle cx="${x}" cy="128" r="66" fill="url(#es-glow)" class="es-flicker"/><path d="m${x - 7} 150 3 46h8l3-46z" fill="#5c3b22"/><path class="es-flame" d="M${x} 108c13 17 16 25 16 33a16 16 0 0 1-32 0c0-8 3-16 16-33" fill="#ff8d3a"/><path d="M${x} 126c7 9 8 13 8 17a8 8 0 0 1-16 0c0-4 1-8 8-17" fill="#ffe08a"/>`).join('')}
    <g fill="none" stroke="#5f8f3f" stroke-width="6" stroke-linecap="round"><path d="M40 0c10 30-14 44 0 80M210 0c-8 24 12 34 2 58M596 0c10 26-10 36 0 66M762 0c-10 34 14 50 0 92"/></g>
    <path d="M0 236h800v24H0z" fill="#23301b"/>`
};
export function scenery(theme) {
  const svg = draw('0 0 800 260', sceneries[theme](), 'es-scenery');
  svg.setAttribute('preserveAspectRatio', 'xMidYMin slice');
  // Varios decorados pueden convivir en la página: cada uno necesita sus propios degradados.
  const id = ++ids;
  svg.innerHTML = svg.innerHTML.replace(/es-(sky|beam|ray|glow)(?=["')])/g, `es-$1-${id}`);
  return svg;
}

export const lockIcon = () => draw('0 0 24 24', '<path d="M7 10.500V7.500a5 5 0 0 1 10 0v3M6 10.500h12a1.5 1.5 0 0 1 1.5 1.500v7a2 2 0 0 1-2 2h-11a2 2 0 0 1-2-2v-7A1.5 1.5 0 0 1 6 10.500M12 14.500v2.5"/>', 'es-line');
export const keyIcon = () => draw('0 0 24 24', '<path d="M8 4.500a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9M11.5 12l8 8M16 16.500l2.5-2.500M19 19.500l2-2"/>', 'es-line');
