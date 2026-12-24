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

const artwork = { clue: clueArt };

export function partyArt(id, assetBase, scope) {
  if (Object.hasOwn(showcases, id)) {
    return `<div class="party-art party-art--showcase party-art--${id}" aria-hidden="true">${showcaseSvg(id, scope)}</div>`;
  }
  return `<div class="party-art party-art--${id}" aria-hidden="true">
    ${artwork[id](assetBase)}
    <span class="art-spark art-spark--one">✦</span><span class="art-spark art-spark--two">✧</span>
  </div>`;
}
