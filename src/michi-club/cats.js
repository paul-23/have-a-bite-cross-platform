// All artwork uses local paths, including the small non-colour clues on the tiles.
export const cats = [
  ['Miso', '#ffb37c', '#ed8640', '#ad4a27', '#462536', 'M0-9 9 0 0 9-9 0Z'],
  ['Luna', '#baadff', '#45415e', '#292238', '#fff2ac', 'M6 6A9 9 0 1 1-3-9Q-6 4 6 6Z'],
  ['Kiwi', '#7ce0bb', '#fff6db', '#bf885b', '#293143', 'M0 9Q-12 0 0-9Q12 0 0 9'],
  ['Mochi', '#ff9ebc', '#fff7f4', '#faad99', '#422439', 'M0 8C-16-2-6-12 0-5C6-12 16-2 0 8'],
  ['Nilo', '#80ceff', '#a6adcd', '#515170', '#262d47', 'M-8-7H8V8H-8Z'],
  ['Chai', '#ffe385', '#c68562', '#71403b', '#472536', 'M0-10 3-3 10-3 5 2 6 9 0 5-6 9-5 2-10-3-3-3Z'],
  ['Kira', '#f3a5fc', '#383440', '#222231', '#c6f7ce', 'M0-9 9 7H-9Z'],
  ['Pipo', '#c7e680', '#fff6de', '#9c6e5f', '#3b3041', 'M0-9A9 9 0 1 0 .1-9'],
  ['Lía', '#ebf1ff', '#fcf5e7', '#9c8592', '#416171', 'M-3-9H3V-3H9V3H3V9H-3V3H-9V-3H-3Z'],
  ['Coco', '#ee856e', '#90574f', '#573731', '#ffec9a', 'M-10-7H10L0 10Z'],
  ['Tofu', '#53dce6', '#ece7d9', '#586279', '#453533', 'M-10 5 0-7 10 5 7 9 0 1-7 9Z'],
  ['Bimba', '#b69bce', '#66536d', '#393142', '#d2f199', 'M-9-9H9V9H-9ZM-5-5V5H5V-5Z'],
  ['Leo', '#c4b38a', '#ebcb92', '#704638', '#44374e', 'M-9-8H-3V8H-9ZM3-8H9V8H3Z'],
  ['Suki', '#94ce8a', '#faf3f6', '#c78053', '#31584d', 'M3-11-8 2H-1L-3 11 8-2H1Z']
];

export function emblem(id) {
  return '<path d="' + cats[id][5] + '"/>';
}

export function portrait(id) {
  const [, accent, fur, patch, eyes] = cats[id];
  const ink = '#39263b';
  const dark = [1, 6, 9, 11].includes(id);
  const chin = dark && id === 1 ? '#676179' : '#fff8e9';
  const stripes = [0, 4, 5, 9, 12].includes(id);
  const mask = [2, 3, 7, 10, 13].includes(id);
  const face = 'M15 46Q10 10 18 9Q24 6 42 23Q50 21 59 23Q76 5 83 9Q90 12 85 46Q96 66 81 80Q71 90 50 90Q24 90 15 77Q5 64 15 46Z';
  const eye = (x, right) => (id === 3 || (id === 2 && right))
    ? '<path d="M' + (x-7) + ' 56q7-11 14 0" stroke="' + ink + '" stroke-width="4" fill="none" stroke-linecap="round"/>'
    : `<g transform="translate(${x} 53)">
       <ellipse rx="7.6" ry="9" fill="${eyes}"/>
       ${dark ? '<ellipse rx="4" ry="7" fill="#231931"/>' : ''}
       <circle cx="-2" cy="-3.6" r="2.6" fill="white"/><circle cx="2" cy="3" r="1.1" fill="#fff" opacity=".8"/>
       </g>`;
  return `<g stroke-linecap="round" stroke-linejoin="round">
    <path d="${face}" stroke="${ink}" stroke-width="4.3" fill="${fur}"/>
    ${mask ? `<path fill="${patch}" d="M17 42Q13 11 20 11L41 26Q47 43 29 44Z"/>` : ''}
    ${[2, 7, 10].includes(id) ? '<path d="M60 26Q79 7 82 12Q87 21 82 45Q76 64 61 47Q54 41 60 26Z" fill="#635261"/>' : ''}
    <path fill="#fb98a4" d="M21 34 20 17Q26 20 33 28ZM67 28 80 17 79 34Z"/>
    ${stripes ? `<path fill="${patch}" d="M37 26Q39 40 44 38L43 25ZM47 24Q51 49 55 24ZM59 25 57 38Q62 39 65 27ZM13 54 24 59 13 61ZM15 67 25 65 17 72ZM86 53 76 58 87 60ZM85 67 76 65 83 72Z"/>` : ''}
    ${id === 1 ? '<path d="M57 30A7 7 0 1 1 46 25Q46 35 57 30Z" fill="#ffdf91"/>' : ''}
    ${[6, 11].includes(id) ? '<path fill="#fff6ea" d="M49 32Q53 59 70 72Q68 86 50 88Q31 87 29 71Q44 57 49 32"/>' : ''}
    <path d="M31 71Q33 60 50 61Q71 59 70 73Q62 86 50 85Q36 85 31 71Z" fill="${chin}"/>
    <path d="M22 64h7m42 0h7" stroke="#fd899a" stroke-width="5" opacity=".83"/>
    <g class="michi-eyes">${eye(33, false)}${eye(67, true)}</g>
    <path d="M46 63Q45 60 50 60T54 63L50 67Z" fill="#713747"/>
    <path d="M50 66q-5 8-10 2m10-2q5 8 10 2" fill="none" stroke="${ink}" stroke-width="2.7"/>
    <path d="M21 62 4 59m17 9L5 72m74-10 17-3M79 68l16 4" stroke="${ink}" stroke-width="2.7"/>
    <g fill="${chin}" stroke="${ink}" stroke-width="3">
      <rect x="17" y="77" width="21" height="16" rx="8"/><rect x="62" y="77" width="21" height="16" rx="8"/>
    </g>
    <path d="M24 89v3m6-3v3m40-3v3m6-3v3" stroke="#a4797a" stroke-width="2"/>
    <circle cx="50" cy="88" r="6" fill="${accent}" stroke="${ink}" stroke-width="2.7"/>
  </g>`.replace(/>\s+</g, '><');
}

export function catCard(id) {
  const [name, face] = cats[id];
  return `<rect x="1" y="5" width="108" height="143" rx="13" fill="#17112f" opacity=".32"/>
    <rect x="1" y="1" width="108" height="142" rx="13" fill="${face}" stroke="#fff5df" stroke-width="3"/>
    <rect x="7" y="7" width="96" height="130" rx="9" fill="none" stroke="#382539" opacity=".32"/>
    <circle cx="55" cy="71" r="40" fill="#fff9ee" opacity=".46"/>
    <g transform="translate(18 18) scale(.66)" fill="#523143">${emblem(id)}</g>
    <g transform="translate(92 18) scale(.66)" fill="#523143">${emblem(id)}</g>
    <g transform="translate(5 20)">${portrait(id)}</g>
    <text x="55" y="127" font-family="system-ui,sans-serif" font-weight="900" font-size="13" text-anchor="middle" fill="#3c2a38" letter-spacing="1">${name.toUpperCase()}</text>`;
}
