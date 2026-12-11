function icon(base, name) {
  return `<svg viewBox="0 0 120 120" focusable="false"><use href="${base}cards.svg#${name}"></use></svg>`;
}

function sparkArt(base) {
  const modules = [
    ['left', 'cell', 'Celda', '+1'],
    ['right', 'surge', 'Sobrecarga', '↯'],
    ['center', 'core', 'Núcleo', '+2']
  ];
  return modules.map(([position, symbol, label, value]) => `<div class="art-card art-card--${position} art-card--${symbol}">
    <span class="art-card-value">${value}</span>${icon(base, symbol)}<span class="art-card-caption">${label}</span>
  </div>`).join('');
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

function orbitArt() {
  const ticks = Array.from({ length: 17 }, (_, i) => {
    const y = i % 4 === 0 ? 49 : 45;
    return `<path d="M110 40v${y - 40}" transform="rotate(${i * 15 - 120} 110 110)"/>`;
  }).join('');
  return `<svg class="art-dial" viewBox="0 0 220 208" focusable="false">
    <circle cx="110" cy="106" r="91" fill="#241746" stroke="#dac6fa" stroke-width="2"/>
    <circle cx="110" cy="103" r="86" fill="#2f2155" stroke="#9375c4" stroke-width="2"/>
    <circle cx="110" cy="103" r="78" fill="#251a49" stroke="#b48bdb" stroke-width="1" opacity=".8"/>
    <path d="M44 145a76 76 0 1 1 132 0" fill="none" stroke="#644d92" stroke-width="8" stroke-linecap="round"/>
    <g class="art-dial-ticks" stroke="#eddbff" stroke-width="1.5" opacity=".7">${ticks}</g>
    <path d="M136 32q15 6 24 16" fill="none" stroke="#ffd398" stroke-width="8" stroke-linecap="round"/>
    <g class="art-needle">
      <path d="M103 110l7-59 7 59z" fill="#e1ffb7" stroke="#f4ffe4" stroke-width="1.5" stroke-linejoin="round"/>
      <circle cx="110" cy="110" r="5" fill="#e1ffb7"/>
    </g>
    <circle cx="110" cy="110" r="13" fill="#463365" stroke="#e6cffa" stroke-width="2"/>
    <circle cx="110" cy="110" r="5" fill="#e8d8ff"/>
    <path d="M74 163h15m42 0h15M103 168h14" fill="none" stroke="#a285c6" stroke-width="2" stroke-linecap="round"/>
  </svg>`;
}

function codiciaArt(base) {
  return `<div class="art-card art-card--left art-card--codicia-coin"><span class="art-card-caption">Monedas</span>${icon(base, 'coin')}<span class="art-card-caption">Pide</span></div>
  <div class="art-card art-card--right art-card--codicia-seal"><span class="art-card-caption">Secreto</span><strong>?</strong><span class="art-card-caption">Sella</span></div>
  <div class="art-card art-card--center art-card--codicia-main"><span class="art-card-caption">Codicia</span>${icon(base, 'treasure')}<span class="art-card-caption">Botín</span></div>`;
}

function bitePartyArt() {
  return `<div class="art-card art-card--left art-card--party-quiz"><span class="art-card-caption">Quiz</span><strong>ϟ</strong><span class="art-card-caption">A · B · C</span></div>
  <div class="art-card art-card--right art-card--party-meme"><span class="art-card-caption">Memes</span><strong>☺</strong><span class="art-card-caption">Vota</span></div>
  <div class="art-card art-card--center art-card--party-main"><span class="art-card-caption">Bite</span><strong>✦</strong><span class="art-card-caption">Party</span></div>`;
}

function biteChaosArt() {
  return `<div class="art-card art-card--left art-card--chaos-color"><span class="art-card-caption">Reflejos</span><strong>◆</strong><span class="art-card-caption">Toca</span></div>
  <div class="art-card art-card--right art-card--chaos-arrow"><span class="art-card-caption">Al revés</span><strong>↑</strong><span class="art-card-caption">Desliza</span></div>
  <div class="art-card art-card--center art-card--chaos-main"><span class="art-card-caption">Bite</span><strong>↯</strong><span class="art-card-caption">Chaos</span></div>`;
}

const artwork = { spark: sparkArt, clue: clueArt, orbit: orbitArt, 'bite-chaos': biteChaosArt, codicia: codiciaArt, 'bite-party': bitePartyArt };

export function partyArt(id, assetBase) {
  return `<div class="party-art party-art--${id}" aria-hidden="true">
    ${artwork[id](assetBase)}
    <span class="art-spark art-spark--one">✦</span><span class="art-spark art-spark--two">✧</span>
  </div>`;
}
