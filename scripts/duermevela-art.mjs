// Duermevela: la luna duerme en la carta del centro; a los lados, una ballena que vuela y una puerta al mar.
export function dreams(scope = 'card') {
  const id = 'dv-' + scope, ink = '#1b1746', gold = '#ffdc8c', cream = '#fff6e2';
  const frame = (w, h, fill, art) => `<rect x="${-w / 2 + 4}" y="${-h / 2 + 6}" width="${w}" height="${h}" rx="15" fill="${ink}" opacity=".45"/>
      <rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="15" fill="${cream}" stroke="${ink}" stroke-width="3.5"/>
      <svg x="${-w / 2 + 7}" y="${-h / 2 + 7}" width="${w - 14}" height="${h - 14}" viewBox="0 0 100 150" preserveAspectRatio="xMidYMid slice"><rect width="100" height="150" fill="${fill}"/>${art}</svg>`;
  const cloud = (x, y, k, fill, opacity = 1) => `<path transform="translate(${x} ${y}) scale(${k})" d="M-24 8a9 9 0 0 1 1-18 14 14 0 0 1 26-4 11 11 0 0 1 17 8 7 7 0 0 1 2 14Z" fill="${fill}" opacity="${opacity}"/>`;
  const whale = `<circle cx="74" cy="28" r="12" fill="#fff3cf"/>${cloud(22, 34, .7, '#fff', .8)}
      <g stroke="${ink}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
        <path d="M34 58V46h9v12M46 58V42l7-6 7 6v16" fill="#ffd36e"/><path d="m32 47 6-7 7 7Z" fill="#ff7d73"/>
        <path d="M10 76c2-15 20-21 38-19 17 2 26 10 34 6 4-2 3-9 8-13 5 5 5 9 4 13 4 0 7 2 8 7-8 0-10 4-14 12-7 14-24 21-42 21C24 103 8 92 10 76Z" fill="#4c86d8"/>
        <path d="M13 86c14 6 34 7 50 0-6 13-17 17-29 16-11-1-18-7-21-16Z" fill="#dcebff" stroke="none"/><path d="M40 90q4 12 14 14-1-9-5-15" fill="#3a6bb8"/>
        <path d="M22 79q3 3 6 0" fill="none"/></g>${cloud(30, 126, 1.3, '#fff')}${cloud(78, 132, 1.2, '#ffe9dc')}`;
  const door = `<circle cx="20" cy="30" r="11" fill="#fff3cf"/><path d="M0 104q30-16 58-6t42-4v56H0Z" fill="#e58a52"/><path d="M0 122q40-14 100 2v26H0Z" fill="#c96d43"/>
      <g stroke="${ink}" stroke-width="2.6" stroke-linejoin="round"><path d="M36 38h46v82H36Z" fill="#8c4b34"/><path d="M42 44h34v76H42Z" fill="#8fdcff"/>
        <path d="M42 84h34v36H42Z" fill="#2a8fbd"/><path d="m58 60 12 18H58Z" fill="#fff"/><path d="M50 81h22l-4 7H54Z" fill="#ff7d73"/>
        <path d="M42 44 20 54v76l22-10Z" fill="#c8503f"/></g><circle cx="26" cy="92" r="2.6" fill="${gold}"/>
      <path d="M42 120h34q14 8 4 16-20 9-40 0-12-6 2-16Z" fill="#49b4df"/><path d="M48 128q6-3 12 0t12 0" fill="none" stroke="#dff6ff" stroke-width="2.4" stroke-linecap="round"/>`;
  const moon = `<g fill="#fff">${[[14, 20, 1.6], [84, 16, 1.4], [88, 60, 1.8], [10, 74, 1.4], [26, 46, 1.1], [70, 34, 1.1]].map(([x, y, r]) => `<circle cx="${x}" cy="${y}" r="${r}"/>`).join('')}</g>
      <circle cx="50" cy="68" r="40" fill="${gold}" opacity=".16"/>
      <g stroke="${ink}" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round">
        <path d="M62 34a36 36 0 1 0 22 52A31 31 0 0 1 62 34Z" fill="url(#${id}-moon)"/>
        <path d="M27 66q5 5 11 0M46 73q5 5 11 0" fill="none"/><path d="M35 85q5 4 10 1" fill="none"/>
        <path d="M31 48C34 30 47 21 63 26c14 4 18 15 16 27-3-6-8-9-13-9-13-6-24-4-35 4Z" fill="#7d6bea"/>
        <path d="M29 50q18-11 37-5" stroke="${cream}" stroke-width="7" fill="none"/></g>
      <circle cx="79" cy="55" r="6" fill="${cream}" stroke="${ink}" stroke-width="2.4"/>
      <circle cx="26" cy="76" r="4" fill="#ff9d7a" opacity=".7"/><circle cx="54" cy="84" r="4" fill="#ff9d7a" opacity=".7"/>
      ${cloud(24, 124, 1.2, '#b7a4ff')}${cloud(76, 128, 1.3, '#8f7cf0')}${cloud(50, 138, 1.4, '#efe9ff')}`;
  return `<defs>
    <linearGradient id="${id}-moon" x2=".6" y2="1"><stop stop-color="#fff6d2"/><stop offset="1" stop-color="#ffc861"/></linearGradient>
    <linearGradient id="${id}-night" x2="0" y2="1"><stop stop-color="#231c63"/><stop offset="1" stop-color="#5a4bb8"/></linearGradient>
    <linearGradient id="${id}-dusk" x2="0" y2="1"><stop stop-color="#7f7df0"/><stop offset="1" stop-color="#ffb79d"/></linearGradient>
    <linearGradient id="${id}-sun" x2="0" y2="1"><stop stop-color="#ffd58a"/><stop offset="1" stop-color="#ff9a6b"/></linearGradient>
  </defs>
  <g class="showcase-left"><g transform="translate(82 132) rotate(-15)">${frame(98, 142, `url(#${id}-dusk)`, whale)}</g></g>
  <g class="showcase-right"><g transform="translate(278 132) rotate(15)">${frame(98, 142, `url(#${id}-sun)`, door)}</g></g>
  <g class="showcase-main"><g transform="translate(180 122)">${frame(128, 188, `url(#${id}-night)`, moon)}</g></g>
  <g class="showcase-spark">
    <path d="m36 34 4 13 13 4-13 4-4 13-4-13-13-4 13-4Z" fill="${gold}"/>
    <path d="m328 34 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z" fill="#ff9dbb"/>
    <circle cx="300" cy="24" r="4" fill="#fff"/><circle cx="52" cy="222" r="3.5" fill="#7fe0ff"/>
    <g font-family="system-ui,sans-serif" font-weight="900" fill="${gold}"><text x="262" y="50" font-size="22">z</text><text x="280" y="34" font-size="15">z</text></g>
  </g>`;
}
