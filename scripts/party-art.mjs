import { showcases, showcaseSvg } from './showcase-art.mjs';

function icon(base, name) {
  return `<svg viewBox="0 0 120 120" focusable="false"><use href="${base}cards.svg#${name}"></use></svg>`;
}

function clueArt(base) {
  return `<div class="art-card art-card--left art-card--secret">
    <span class="art-card-caption">Clave</span>${icon(base, 'earth')}<strong>Volcán</strong>
  </div><div class="art-card art-card--right art-card--words">
    <span class="art-card-caption">Evita decir</span>
    <div class="art-card-words"><span>Lava</span><span>Erupción</span><span>Montaña</span></div>
    <span class="art-card-stamp">×</span>
  </div>`;
}

// Todo el dial se calcula desde un solo centro (110,104): aros, marcas, zona de acierto y aguja encajan siempre.
// Los ángulos van en grados desde las doce; el recorrido es de −120 a 120.
export function orbitArt() {
  const cx = 110, cy = 104, reach = 120, track = 71, aim = 52;
  const at = (angle, radius) => {
    const radians = (angle - 90) * Math.PI / 180;
    return [cx + radius * Math.cos(radians), cy + radius * Math.sin(radians)].map(n => +n.toFixed(2)).join(' ');
  };
  const arc = (from, to, color, width, cap = 'butt') =>
    `<path d="M${at(from, track)}A${track} ${track} 0 ${to - from > 180 ? 1 : 0} 1 ${at(to, track)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="${cap}"/>`;
  const ticks = Array.from({ length: 25 }, (_, i) => {
    const angle = i * 10 - reach;
    return `M${at(angle, 60)}L${at(angle, i % 3 ? 57 : 53)}`;
  }).join('');
  return `<svg class="art-dial" viewBox="0 0 220 208" focusable="false">
    <circle cx="${cx}" cy="${cy + 4}" r="93" fill="#180f33"/>
    <circle cx="${cx}" cy="${cy}" r="93" fill="#3a2a68" stroke="#dac6fa" stroke-width="2.5"/>
    <circle cx="${cx}" cy="${cy}" r="84" fill="#251a49" stroke="#9375c4" stroke-width="1.5"/>
    ${arc(-reach, reach, '#5d478b', 13, 'round')}
    ${arc(aim - 25, aim + 25, '#ff8f9c', 13)}${arc(aim - 15, aim + 15, '#ffb27a', 13)}${arc(aim - 6, aim + 6, '#ffe9a8', 13)}
    <path d="${ticks}" stroke="#eddbff" stroke-width="1.6" stroke-linecap="round" opacity=".75"/>
    <g class="art-needle" transform="rotate(-37 ${cx} ${cy})">
      <path d="M${cx - 7} ${cy}L${cx} ${cy - 63}L${cx + 7} ${cy}z" fill="#e1ffb7" stroke="#f7ffeb" stroke-width="1.5" stroke-linejoin="round"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="15" fill="#463365" stroke="#e6cffa" stroke-width="2.5"/>
    <circle cx="${cx}" cy="${cy}" r="5.5" fill="#e8d8ff"/>
    <path d="M${at(-152, track)}A${track} ${track} 0 0 0 ${at(-168, track)}M${at(168, track)}A${track} ${track} 0 0 0 ${at(152, track)}" fill="none" stroke="#a285c6" stroke-width="2.5" stroke-linecap="round"/>
  </svg>`;
}

const artwork = { clue: clueArt, orbit: orbitArt };

export function partyArt(id, assetBase, scope) {
  if (Object.hasOwn(showcases, id)) {
    return `<div class="party-art party-art--showcase party-art--${id}" aria-hidden="true">${showcaseSvg(id, scope)}</div>`;
  }
  return `<div class="party-art party-art--${id}" aria-hidden="true">
    ${artwork[id](assetBase)}
    <span class="art-spark art-spark--one">✦</span><span class="art-spark art-spark--two">✧</span>
  </div>`;
}
