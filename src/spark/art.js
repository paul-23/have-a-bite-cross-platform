// Cartas de Tripulación Chispa en SVG, compartidas por la mesa, la portada y la vista previa. Sin IDs globales.
export const kinds = {
  surge: ['#3d0f27', '#ff4d6b', '#ffc04a'],
  shield: ['#0c3640', '#5ef2dc', '#d6fff8'],
  nope: ['#3a1450', '#ff79d6', '#ffe3f7'],
  turbo: ['#3e220f', '#ffa53d', '#ffe873'],
  skip: ['#102e4f', '#6ec7ff', '#dcf2ff'],
  favor: ['#3b2a10', '#ffcf5c', '#fff3c4'],
  shuffle: ['#221650', '#b28cff', '#ebe2ff'],
  radar: ['#0d3826', '#76f29b', '#e2ffe9'],
  robot: ['#1a2452', '#9fb4ff', '#e6ecff'],
  alien: ['#173a1c', '#9cf56b', '#efffd9'],
  cat: ['#46182f', '#ffadc5', '#fff0f5'],
  octopus: ['#41190f', '#ff946b', '#ffe8dc'],
  duck: ['#3b3010', '#ffdc5c', '#fff8d6']
};

const star = '<path d="M0-5 1.2-1.2 5 0 1.2 1.2 0 5-1.2 1.2-5 0-1.2-1.2Z"/>';
const sky = c => `<g fill="${c}" opacity=".85"><circle cx="21" cy="22" r="1.2"/><circle cx="97" cy="31" r="1"/><circle cx="104" cy="104" r="1.3"/>
  <circle cx="17" cy="96" r="1"/><g transform="translate(98 16)">${star}</g><g transform="translate(22 117) scale(.7)">${star}</g></g>`;

// Cada dibujo ocupa el círculo central (60, 70) de radio 38.
const icons = {
  surge: (a, b, d) => `<path d="M68 30 38 78h20l-9 40 34-54H62l9-34Z" fill="${b}" stroke="${d}" stroke-width="3" stroke-linejoin="round"/>
    <g stroke="${b}" stroke-width="4" stroke-linecap="round"><path d="M30 50l-8-5M92 92l8 6M28 88l-9 3M93 50l8-6"/></g>`,
  shield: (a, b, d) => `<path d="M60 36 87 46v20c0 21-12 34-27 40-15-6-27-19-27-40V46Z" fill="${a}" stroke="${b}" stroke-width="3" stroke-linejoin="round"/>
    <path d="M60 45v52c-10-5-18-15-18-31V52Z" fill="${b}" opacity=".55"/><path d="M63 55 52 74h9l-4 15 12-20h-9l3-14Z" fill="${d}"/>`,
  nope: (a, b, d) => `<path d="M34 44h52a9 9 0 0 1 9 9v27a9 9 0 0 1-9 9H60l-14 12V89H34a9 9 0 0 1-9-9V53a9 9 0 0 1 9-9Z" fill="${a}"/>
    <path d="M48 55l24 24m0-24L48 79" stroke="${d}" stroke-width="8" stroke-linecap="round"/>`,
  turbo: (a, b, d) => `<g transform="rotate(35 60 72)"><path d="M50 96h20l-10 26Z" fill="${a}"/><path d="M54 96h12l-6 15Z" fill="${b}"/>
    <path d="M60 30c12 10 16 26 16 42v24H44V72c0-16 4-32 16-42Z" fill="${b}"/><circle cx="60" cy="58" r="7" fill="${d}" stroke="${a}" stroke-width="3"/>
    <path d="M44 76 32 92v8l12-6ZM76 76l12 16v8l-12-6Z" fill="${a}"/></g>
    <g stroke="${a}" stroke-width="4" stroke-linecap="round"><path d="M22 92l12-9M20 78l10-7M34 106l11-9"/></g>`,
  skip: (a, b) => `<path d="M30 96c4-34 20-52 40-50s20 26 20 42" fill="none" stroke="${b}" stroke-width="8" stroke-linecap="round"/>
    <path d="M78 82l12 14 12-14" fill="none" stroke="${b}" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>
    <circle cx="58" cy="100" r="8" fill="${a}"/><circle cx="30" cy="100" r="5" fill="${a}" opacity=".6"/>`,
  favor: (a, b, d) => `<path d="M36 66h48v38H36Z" fill="${a}"/><path d="M31 54h58v14H31Z" fill="${b}"/>
    <path d="M56 54h8v50h-8Z" fill="${d}" opacity=".75"/>
    <path d="M60 54c-6-14-22-16-22-6s14 6 22 6c8 0 22 4 22-6s-16-8-22 6Z" fill="none" stroke="${b}" stroke-width="5" stroke-linejoin="round"/>`,
  shuffle: (a, b) => `<path d="M60 70a5 5 0 1 1 10 0 12 12 0 1 1-24 0 19 19 0 1 1 38 0 26 26 0 1 1-52 0 33 33 0 0 1 33-33"
    fill="none" stroke="${b}" stroke-width="6" stroke-linecap="round"/><circle cx="60" cy="70" r="4" fill="${a}"/>`,
  radar: (a, b, d) => `<circle cx="60" cy="70" r="31" fill="${d}" stroke="${a}" stroke-width="3"/>
    <g fill="none" stroke="${a}" opacity=".55"><circle cx="60" cy="70" r="20"/><circle cx="60" cy="70" r="10"/><path d="M29 70h62M60 39v62"/></g>
    <path d="M60 70V39a31 31 0 0 1 27 16Z" fill="${a}" opacity=".6"/><g fill="${b}"><circle cx="75" cy="56" r="3.5"/><circle cx="44" cy="84" r="3"/><circle cx="70" cy="90" r="2.5"/></g>`,
  robot: (a, b, d) => `<path d="M60 30v10" stroke="${b}" stroke-width="4"/><circle cx="60" cy="28" r="5" fill="${a}"/>
    <rect x="31" y="40" width="58" height="52" rx="14" fill="${b}"/><rect x="38" y="48" width="44" height="26" rx="10" fill="${d}"/>
    <circle cx="50" cy="61" r="6" fill="${a}"/><circle cx="70" cy="61" r="6" fill="${a}"/>
    <path d="M47 82h26" stroke="${d}" stroke-width="4" stroke-linecap="round" stroke-dasharray="3 5"/>
    <rect x="23" y="56" width="8" height="18" rx="4" fill="${a}"/><rect x="89" y="56" width="8" height="18" rx="4" fill="${a}"/>
    <path d="M42 92h36l4 16H38Z" fill="${a}"/>`,
  alien: (a, b, d) => `<path d="M44 40 34 26M76 40l10-14" stroke="${a}" stroke-width="4" stroke-linecap="round"/>
    <circle cx="34" cy="25" r="5" fill="${b}"/><circle cx="86" cy="25" r="5" fill="${b}"/>
    <path d="M60 36c22 0 33 14 33 30 0 22-18 40-33 40S27 88 27 66c0-16 11-30 33-30Z" fill="${a}"/>
    <ellipse cx="47" cy="68" rx="10" ry="14" transform="rotate(-25 47 68)" fill="${d}"/><ellipse cx="73" cy="68" rx="10" ry="14" transform="rotate(25 73 68)" fill="${d}"/>
    <circle cx="49" cy="64" r="3" fill="${b}"/><circle cx="71" cy="64" r="3" fill="${b}"/><path d="M53 92q7 5 14 0" stroke="${d}" stroke-width="3" fill="none" stroke-linecap="round"/>`,
  cat: (a, b, d) => `<circle cx="60" cy="70" r="36" fill="${b}" opacity=".22" stroke="${b}" stroke-width="3"/>
    <path d="M38 58 40 36l15 14h10l15-14 2 22c4 6 6 12 6 18 0 16-12 26-28 26S32 92 32 76c0-6 2-12 6-18Z" fill="${a}"/>
    <circle cx="50" cy="72" r="5" fill="${d}"/><circle cx="70" cy="72" r="5" fill="${d}"/><circle cx="51.5" cy="70.5" r="1.6" fill="${b}"/><circle cx="71.5" cy="70.5" r="1.6" fill="${b}"/>
    <path d="M57 81h6l-3 3Z" fill="${d}"/><g stroke="${d}" stroke-width="2" stroke-linecap="round"><path d="M44 83l-14 2M44 87l-12 6M76 83l14 2M76 87l12 6"/></g>
    <path d="M36 42q24-20 48 0" stroke="${b}" stroke-width="3" fill="none" opacity=".7"/>`,
  octopus: (a, b, d) => `<path d="M60 32c18 0 28 14 28 30 0 8-3 14-8 18H40c-5-4-8-10-8-18 0-16 10-30 28-30Z" fill="${a}"/>
    <g fill="none" stroke="${a}" stroke-width="8" stroke-linecap="round"><path d="M40 78c-6 10-14 12-16 22M52 80c-2 12-8 18-6 26M68 80c2 12 8 18 6 26M80 78c6 10 14 12 16 22"/></g>
    <circle cx="50" cy="62" r="7" fill="${b}"/><circle cx="70" cy="62" r="7" fill="${b}"/><circle cx="51" cy="63" r="3.5" fill="${d}"/><circle cx="71" cy="63" r="3.5" fill="${d}"/>
    <g fill="${b}" opacity=".6"><circle cx="46" cy="44" r="3"/><circle cx="72" cy="42" r="2"/></g>`,
  duck: (a, b, d) => `<circle cx="60" cy="66" r="30" fill="${a}"/><path d="M84 70c14-2 20 4 18 9-6 4-14 4-22 2Z" fill="#ff8a3d"/>
    <rect x="30" y="46" width="56" height="14" rx="7" fill="${d}"/><circle cx="46" cy="53" r="10" fill="${b}" stroke="${d}" stroke-width="4"/>
    <circle cx="72" cy="53" r="10" fill="${b}" stroke="${d}" stroke-width="4"/><circle cx="74" cy="72" r="4" fill="${d}"/>
    <path d="M30 100c8-6 20-8 30-8s22 2 30 8" fill="none" stroke="${b}" stroke-width="5" stroke-linecap="round"/>`
};

export function face(kind) {
  const [d, a, b] = kinds[kind];
  return `<rect x="1" y="1" width="118" height="166" rx="13" fill="${d}" stroke="${a}" stroke-width="2"/>
    <rect x="6" y="6" width="108" height="156" rx="9" fill="none" stroke="${a}" opacity=".28"/>
    <circle cx="60" cy="70" r="43" fill="${a}" opacity=".13"/><circle cx="60" cy="70" r="43" fill="none" stroke="${a}" stroke-width="1.5" opacity=".55"/>
    ${sky(b)}${icons[kind](a, b, d)}<path d="M6 128h108v25a9 9 0 0 1-9 9H15a9 9 0 0 1-9-9Z" fill="${a}" opacity=".2"/>`;
}

export function back() {
  const rings = [0, 1, 2].map(i => `<ellipse cx="60" cy="80" rx="${44 - i * 9}" ry="${17 + i * 2}" transform="rotate(${-24 + i * 24} 60 80)" fill="none" stroke="${i ? '#7ff5e2' : '#ffc04a'}" stroke-width="2" opacity="${.85 - i * .2}"/>`).join('');
  return `<rect x="1" y="1" width="118" height="166" rx="13" fill="#10183a" stroke="#7ff5e2" stroke-width="2"/>
    <rect x="7" y="7" width="106" height="154" rx="9" fill="none" stroke="#2f3f78"/>${sky('#e6fbff')}${rings}
    <circle cx="60" cy="80" r="21" fill="#1b2a5e" stroke="#7ff5e2" stroke-width="3"/>
    <path d="M65 64 50 84h10l-5 16 16-22H61l4-14Z" fill="#ffc04a"/>`;
}
