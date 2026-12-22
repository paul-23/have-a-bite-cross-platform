// Alter Ego: una cabeza con la carta en la frente y dos cartas de personaje a los lados.
export function foreheads(scope = 'card') {
  const id = 'fz-' + scope;
  const ink = '#2a1238', pink = '#ff86de', cyan = '#8af0ff', gold = '#ffd36e';
  const sideCard = (x, y, angle, fill, glow, symbol) => `<g transform="translate(${x} ${y}) rotate(${angle})">
      <rect x="-40" y="-52" width="84" height="112" rx="15" fill="${ink}" opacity=".45"/>
      <rect x="-44" y="-58" width="84" height="112" rx="15" fill="${fill}" stroke="${ink}" stroke-width="3.5"/>
      <circle cx="-2" cy="-10" r="27" fill="${glow}" stroke="${ink}" stroke-width="3"/>
      ${symbol}
      <rect x="-30" y="28" width="56" height="8" rx="4" fill="${ink}" opacity=".55"/>
      <rect x="-22" y="40" width="40" height="6" rx="3" fill="${ink}" opacity=".3"/>
    </g>`;
  const mic = `<g stroke="${ink}" stroke-width="3" stroke-linecap="round" fill="none">
      <rect x="-11" y="-30" width="18" height="26" rx="9" fill="#fff4fb"/>
      <path d="M-16-12q0 16 14 16t14-16M-2 4v8m-8 0h16"/></g>`;
  const pad = `<g stroke="${ink}" stroke-width="3" stroke-linejoin="round">
      <path d="M-26-12q0-9 9-9h30q9 0 9 9l3 13q2 9-6 9-5 0-9-7H-12q-4 7-9 7-8 0-6-9Z" fill="#effffb"/>
      <path d="M-15-12v8m-4-4h8" stroke-linecap="round" fill="none"/>
      <circle cx="9" cy="-12" r="2.6" fill="${ink}" stroke="none"/><circle cx="15" cy="-6" r="2.6" fill="${ink}" stroke="none"/></g>`;
  return `<defs>
    <linearGradient id="${id}-card" x2=".7" y2="1"><stop stop-color="#fff"/><stop offset=".55" stop-color="${pink}"/><stop offset="1" stop-color="#b061ff"/></linearGradient>
    <radialGradient id="${id}-face" cx=".42" cy=".34" r=".8"><stop stop-color="#ffd9c4"/><stop offset="1" stop-color="#f2a98f"/></radialGradient>
  </defs>
  <g class="showcase-left">${sideCard(70, 128, -16, '#ffc7ef', pink, mic)}</g>
  <g class="showcase-right">${sideCard(292, 130, 15, '#c9fbff', cyan, pad)}</g>
  <g class="showcase-main"><g stroke="${ink}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round">
    <path d="M118 236q8-46 62-46t62 46Z" fill="#7d4bd8"/>
    <path d="M152 198q28 14 56 0" fill="none" stroke="#b590ff" stroke-width="3"/>
    <circle cx="180" cy="128" r="63" fill="url(#${id}-face)"/>
    <path d="M121 104q8-48 59-48t59 48q-30-17-59-17t-59 17Z" fill="#3b1d55"/>
    <path d="M118 112q62-26 124 0v13q-62-24-124 0Z" fill="${gold}"/>
    <g transform="rotate(-6 180 90)">
      <rect x="150" y="48" width="64" height="84" rx="12" fill="${ink}" opacity=".35"/>
      <rect x="146" y="42" width="64" height="84" rx="12" fill="url(#${id}-card)"/>
      <text x="178" y="104" text-anchor="middle" font-family="system-ui,sans-serif" font-size="56" font-weight="900" fill="${ink}" stroke="none">?</text>
    </g>
    <path d="M150 150q6-7 12 0M198 150q6-7 12 0" fill="none"/>
    <path d="M166 170q14 13 28 0" fill="#ff7d93"/>
    <circle cx="143" cy="163" r="7" fill="#ff8fa8" stroke="none" opacity=".55"/>
    <circle cx="217" cy="163" r="7" fill="#ff8fa8" stroke="none" opacity=".55"/>
  </g></g>
  <g class="showcase-spark">
    <path d="m40 34 4 13 13 4-13 4-4 13-4-13-13-4 13-4Z" fill="${gold}"/>
    <path d="m322 40 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z" fill="${cyan}"/>
    <circle cx="300" cy="24" r="4" fill="#fff"/><circle cx="62" cy="214" r="3.5" fill="${pink}"/>
    <text x="250" y="52" font-family="system-ui,sans-serif" font-size="26" font-weight="900" fill="${pink}" transform="rotate(14 250 52)">?</text>
    <text x="96" y="46" font-family="system-ui,sans-serif" font-size="20" font-weight="900" fill="${cyan}" transform="rotate(-12 96 46)">!</text>
  </g>`;
}
