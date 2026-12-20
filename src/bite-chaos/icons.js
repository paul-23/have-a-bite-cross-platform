import { tr } from '../mobile-utils.js';
const vectors = {
  firefly: '<path d="M29 27Q6 13 7 32q0 11 19 5m9-10q23-14 22 5 0 11-19 5" fill="#b3ecff" opacity=".8"/><ellipse cx="32" cy="40" rx="10" ry="15"/><path d="M24 33h16m-17 8h18M29 23l-8-12m14 12 8-12" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="32" cy="24" r="10" fill="#1e2939"/><path d="M28 23h1m6 0h1" fill="none" stroke="white" stroke-width="3.5" stroke-linecap="round"/><path d="M23 36h18" stroke="#1e2939" stroke-width="4"/>',
  '◆': '<path d="M32 6 55 30 32 58 9 30Z"/><path d="m32 9 10 21-10 23-10-23Zm-20 21h40" class="chaos-icon-line"/>',
  '✦': '<path d="M32 4q6 22 28 28-22 6-28 28Q26 38 4 32 26 26 32 4Z"/><path d="M32 18v28M18 32h28" class="chaos-icon-line"/>',
  '▲': '<path d="M29 9a4 4 0 0 1 7 0l23 41a4 4 0 0 1-3 6H8a4 4 0 0 1-3-6Z"/><path d="M32 25v15m0 7h.1" class="chaos-icon-line"/>',
  '●': '<circle cx="32" cy="32" r="24"/><circle cx="32" cy="32" r="16" class="chaos-icon-line"/><circle cx="32" cy="32" r="7" class="chaos-icon-line"/>',
  '✚': '<path d="M24 7h16v16h17v18H40v16H24V41H7V23h17Z"/><path d="M32 15v34M15 32h34" class="chaos-icon-line"/>',
  '⬟': '<path d="m32 6 22 12v28L32 58 10 46V18Z"/><path d="m32 16 13 8v16l-13 8-13-8V24Z" class="chaos-icon-line"/>',
  '☾': '<path d="M44 11a24 24 0 1 0 11 33A25 25 0 0 1 44 11Z"/><path d="M23 27q-4 14 9 21" class="chaos-icon-line"/>',
  '✿': '<path d="M32 17a10 10 0 1 1 14 12 10 10 0 1 1-11 16 10 10 0 1 1-18-9 10 10 0 1 1 15-19Z"/><circle cx="33" cy="32" r="7" class="chaos-icon-line"/>',
  arrow: '<path d="M32 5 56 31H42v27H22V31H8Z"/><path d="M32 19v27" class="chaos-icon-line"/>',
  ship: '<path d="M32 7 56 44v9l-24-9-24 9v-9Z"/><path d="m32 21 9 15-9 3-9-3Zm-12 30 4 4m20-4-4 4" class="chaos-icon-line"/>',
  basket: '<path d="M9 29h46l-6 24H15ZM19 27l9-15m17 15-9-15" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="m23 35 3 12m6-12v12m9-12-3 12" class="chaos-icon-line"/>',
  rock: '<path d="m15 17 20-9 18 10 5 21-14 16-27-4L7 35Z"/><path d="m17 24 13-7 11 4m3 12 5 6-7 7m-20-9 4 5" class="chaos-icon-line"/>',
  door: '<path d="M12 57V10h40v47H42V20H22v37Zm15 0V22l13-5v40Z"/><path d="M34 40h.1" class="chaos-icon-line"/>',
  bolt: '<path d="M36 5 10 38h18l-3 21 29-34H36Z"/><path d="m35 18-12 14h12l-3 11" class="chaos-icon-line"/>',
  clock: '<path d="M27 5h10v7H27zM49 10l6 6-5 5-6-6z"/><circle cx="32" cy="36" r="23"/><path d="M32 22v14l9 5" class="chaos-icon-line"/>',
  cable: '<path d="M4 20h15c15 0 11 24 26 24h15M4 26h15c10 0 8 24 26 24h15" stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round"/>',
  blocks: '<rect x="11" y="46" width="42" height="12" rx="3"/><rect x="18" y="29" width="31" height="12" rx="3"/><rect x="23" y="8" width="27" height="12" rx="3" transform="rotate(-11 36 14)"/>',
  check: '<path d="m10 33 14 14 31-31" fill="none" stroke="currentColor" stroke-width="8" stroke-linecap="round" stroke-linejoin="round"/>',
  target: '<circle cx="32" cy="32" r="27"/><circle cx="32" cy="32" r="18" class="chaos-icon-line" stroke-width="6"/><circle cx="32" cy="32" r="7" fill="#fff"/>',
  bomb: '<circle cx="28" cy="38" r="21"/><path d="m40 20 6-6m-2 0h6v6" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round"/><path d="m50 8 3-4m2 8 5-1m-7 4 4 4" class="chaos-icon-line"/><path d="M19 33q2-8 10-9" class="chaos-icon-line"/>',
  cup: '<path d="M12 54 19 12h26l7 42Z"/><path d="M10 54h44v6H10Zm13-34h18m-20 10h22" class="chaos-icon-line"/>',
  note: '<path d="M24 46V12l28-6v34"/><circle cx="17" cy="47" r="9"/><circle cx="45" cy="41" r="9"/><path d="M24 20 52 14" class="chaos-icon-line"/>',
  battery: '<rect x="14" y="10" width="36" height="48" rx="7"/><rect x="25" y="4" width="14" height="7" rx="2"/><path d="m35 20-9 15h10l-4 13" class="chaos-icon-line"/>',
  turbine: '<circle cx="32" cy="32" r="8"/><path d="M32 24q-4-17 8-18 7 5-8 18Zm8 8q17-4 18 8-5 7-18-8Zm-8 8q4 17-8 18-7-5 8-18Zm-8-8q-17 4-18-8 5-7 18 8Z"/>',
  lock: '<rect x="11" y="28" width="42" height="31" rx="7"/><path d="M20 28v-7a12 12 0 0 1 24 0v7" fill="none" stroke="currentColor" stroke-width="6"/><path d="M32 39v9" class="chaos-icon-line"/>',
  scale: '<path d="M30 8h4v44h-4z"/><path d="M14 56h36v-5H14ZM10 18h44" stroke="currentColor" stroke-width="4" stroke-linecap="round"/><path d="M4 34 12 18l8 16Zm40 0 8-16 8 16Z"/>',
  scissors: '<circle cx="15" cy="46" r="9"/><circle cx="15" cy="18" r="9"/><path d="m21 40 37-26M21 24l37 26" stroke="currentColor" stroke-width="6" stroke-linecap="round"/>',
  eye: '<path d="M4 32q28-32 56 0-28 32-56 0Z"/><circle cx="32" cy="32" r="11" class="chaos-icon-line" stroke-width="5"/>'
};

export const symbolNames = {
  '◆': tr('Diamante'), '✦': tr('Estrella'), '▲': tr('Triángulo'), '●': tr('Círculo'),
  '✚': tr('Cruz'), '⬟': tr('Hexágono'), '☾': tr('Luna'), '✿': tr('Flor')
};
export const symbolColors = {
  '◆': '#8beaff', '✦': '#ffe486', '▲': '#ffbd8b', '●': '#9cedbf',
  '✚': '#ff9db7', '⬟': '#c5adff', '☾': '#e0edff', '✿': '#f5abe6'
};

export function icon(name, classes = '') {
  const shape = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  shape.setAttribute('viewBox', '0 0 64 64');
  shape.setAttribute('aria-hidden', 'true');
  shape.setAttribute('focusable', 'false');
  shape.setAttribute('class', ('chaos-icon ' + classes).trim());
  shape.innerHTML = vectors[name];
  return shape;
}
