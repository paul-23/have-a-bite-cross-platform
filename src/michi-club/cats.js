// Name, zone colour, fur, markings, eyes and the emblem for the promotional cards.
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

const face = 'M14 43Q9 12 17 8Q23 4 41 21Q50 19 59 21Q76 4 83 8Q91 13 86 43C105 81 72 91 50 91S-5 81 14 43Z';

// The same contour sits behind the portrait, keeping the zone colour visible.
export const silhouette = `<path d="${face}" fill="currentColor" stroke="currentColor" stroke-width="5"/>
  <path d="M17 33 18 14Q27 17 34 25ZM66 25Q73 17 82 14L83 33Z" fill="#441d41" opacity=".16"/>
  <path d="M12 65Q21 84 50 84T88 65Q83 91 50 91T12 65" fill="#45153e" opacity=".11"/>
  <path d="M27 31Q42 22 58 26" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" opacity=".45"/>`;

// Shading is built into the SVG so it also renders in previews, without a
// 3D canvas per square. Each instance has its own paint servers.
export function portrait(id, scope = 'tile') {
  const [, accent, fur, patch, eyes] = cats[id];
  const prefix = 'mc-' + scope + '-' + id + '-';
  const ink = '#39263b';
  const dark = [1, 6, 9, 11].includes(id);
  const chin = id === 1 ? '#857c91' : '#fff4df';
  const stripes = [0, 4, 5, 9, 12].includes(id);
  const mask = [2, 3, 7, 10, 13].includes(id);
  const paint = name => 'url(#' + prefix + name + ')';
  const gradient = (name, stops) => `<radialGradient id="${prefix + name}" cx="38%" cy="28%" r="74%">
    ${stops.map(([offset, color, opacity = 1]) => `<stop offset="${offset}" stop-color="${color}" stop-opacity="${opacity}"/>`).join('')}
  </radialGradient>`;
  function eye(x, right) {
    if (id === 3 || (id === 2 && right)) {
      return `<path d="M${x-8} 55q8-11 16 0" stroke="${ink}" stroke-width="4.3" fill="none"/>`;
    }
    return `<g transform="translate(${x} 51)">
      <ellipse cy="1.5" rx="9" ry="11" fill="white" opacity=".39"/>
      <ellipse rx="9" ry="10.6" fill="${dark ? eyes : ink}"/>
      <ellipse cy="1" rx="7.5" ry="8.8" fill="${paint('iris')}"/>
      <g class="mc-gaze">
        <ellipse cy="-.9" rx="5.9" ry="7.6" fill="#22192e"/>
        <circle cx="-2.9" cy="-4" r="3.1" fill="#fff"/><circle cx="2.8" cy="2.3" r="1.35" fill="#fff"/>
      </g>
    </g>`;
  }
  return `<g class="mc-kitten" style="--mc-delay:-${(id * 1.37).toFixed(2)}s" stroke-linecap="round" stroke-linejoin="round">
    <defs>
      ${gradient('coat', [[0,'#fff7dd',.38],[.47,'#ffffff',.03],[.72,'#502541',.03],[.96,'#3b1636',.4],[1,'#29132c',.48]])}
      ${gradient('iris', [[0,'#181324'],[.61,eyes],[1,accent]])}
      ${gradient('paw', [[0,'#ffffff'],[.5,chin],[1,'#ca9d9a']])}
      ${gradient('rose', [[0,'#ffb4ba'],[1,'#e2607d']])}
      ${gradient('bell', [[0,'#fff'],[.3,accent],[1,'#925062']])}
    </defs>
    <ellipse cx="50" cy="91" rx="39" ry="6" fill="#33132e" opacity=".19"/>
    <g class="mc-head">
      <path d="${face}" stroke="${ink}" stroke-width="3.6" fill="${fur}"/>
      ${mask ? `<path fill="${patch}" d="M16 42Q12 11 19 10L41 23Q47 43 29 44Z"/>` : ''}
      ${[2,7,10].includes(id) ? '<path d="M60 23Q79 7 82 12Q87 21 82 45Q76 64 61 47Q54 41 60 23Z" fill="#635261"/>' : ''}
      <path fill="${paint('rose')}" stroke="#87405a" stroke-width="1.5" d="M21 36 19 16Q26 18 34 28ZM66 28Q76 17 81 16L79 36Z"/>
      <path d="M17 16q0-12 17 3M66 21q15-15 17-6" fill="none" stroke="#fff" opacity=".52" stroke-width="2.4"/>
      ${stripes ? `<path fill="${patch}" d="M37 24Q39 40 44 36L43 22ZM47 22Q51 49 55 22ZM59 23 57 36Q62 37 65 25ZM12 51 24 56 11 59ZM14 65 25 63 17 70ZM88 51 76 56 89 59ZM86 65 76 63 83 70Z"/>` : ''}
      ${id === 1 ? '<path d="M57 30A7 7 0 1 1 46 25Q46 35 57 30Z" fill="#ffdf91"/>' : ''}
      ${[6,11].includes(id) ? '<path fill="#fff6ea" d="M49 32Q53 59 70 72Q68 86 50 88Q31 87 29 71Q44 57 49 32"/>' : ''}
      <path d="${face}" fill="${paint('coat')}"/>
      <path d="M26 36Q42 21 62 26" stroke="#fff" stroke-width="3" opacity=".31" fill="none"/>
      <g class="mc-expression">
        <ellipse cx="50" cy="71" rx="19" ry="11" fill="${paint('paw')}" opacity=".94"/>
        <path d="M19 63h6m50 0h6" stroke="#ff8499" stroke-width="5.3" opacity=".8"/>
        <g class="michi-eyes">${eye(32,false)}${eye(68,true)}</g>
        <path d="M50 67q-5 8-10 2m10-2q5 8 10 2" fill="none" stroke="${ink}" stroke-width="2.6"/>
        <path d="M45 62C44 58 56 58 55 62Q50 70 45 62" fill="#7a3652"/>
        <path d="M47 61h3" stroke="#ffc2ce" stroke-width="1.5"/>
      </g>
      <path d="M21 63 4 60m17 9L5 73m74-10 17-3M79 69l16 4" stroke="${ink}" stroke-width="2.3"/>
    </g>
    <g fill="${paint('paw')}" stroke="${ink}" stroke-width="2.7">
      <rect x="16" y="77" width="23" height="17" rx="8.5"/><rect x="61" y="77" width="23" height="17" rx="8.5"/>
    </g>
    <path d="M24 89v3m6-3v3m40-3v3m6-3v3" stroke="#a4797a" stroke-width="2"/>
    <circle cx="50" cy="87" r="6.6" fill="${paint('bell')}" stroke="${ink}" stroke-width="2.2"/>
  </g>`.replace(/>\s+</g, '><');
}

export function catCard(id, scope = 'deck') {
  const [name, face] = cats[id];
  return `<rect x="1" y="5" width="108" height="143" rx="13" fill="#17112f" opacity=".32"/>
    <rect x="1" y="1" width="108" height="142" rx="13" fill="${face}" stroke="#fff5df" stroke-width="3"/>
    <rect x="7" y="7" width="96" height="130" rx="9" fill="none" stroke="#382539" opacity=".32"/>
    <circle cx="55" cy="71" r="40" fill="#fff9ee" opacity=".46"/>
    <g transform="translate(18 18) scale(.66)" fill="#523143">${emblem(id)}</g>
    <g transform="translate(92 18) scale(.66)" fill="#523143">${emblem(id)}</g>
    <g transform="translate(5 20)">${portrait(id, scope)}</g>
    <text x="55" y="127" font-family="system-ui,sans-serif" font-weight="900" font-size="13" text-anchor="middle" fill="#3c2a38" letter-spacing="1">${name.toUpperCase()}</text>`;
}
