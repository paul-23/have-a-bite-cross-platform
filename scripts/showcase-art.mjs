const star = (x, y, color, size = 1) => `<path d="M0-10 2.8-2.8 10 0 2.8 2.8 0 10-2.8 2.8-10 0-2.8-2.8Z" fill="${color}" transform="translate(${x} ${y}) scale(${size})"/>`;
const outline = 'stroke="#241b34" stroke-width="2.5" stroke-linejoin="round"';
const group = (name, art) => `<g class="showcase-${name}">${art}</g>`;
const place = (transform, art) => `<g transform="${transform}">${art}</g>`;

const coin = (x, y, tilt) => place(`translate(${x} ${y}) rotate(${tilt})`, `
  <ellipse rx="15" ry="17" cy="3" fill="#b66a36" ${outline}/>
  <ellipse rx="15" ry="17" fill="#ffc76c" ${outline}/>
  <ellipse rx="10" ry="12" fill="#ffe59e" stroke="#b07439" stroke-width="1.5"/>
  <path d="m0-7 5 7-5 7-5-7Z" fill="#cf8c42"/>`);

function chaos() {
  const pulse = place('translate(56 54) rotate(-17 43 48)', `
    <rect x="4" y="5" width="84" height="96" rx="14" fill="#4666a0" ${outline}/>
    <rect width="84" height="96" rx="14" fill="#8deafa" ${outline}/>
    <rect x="10" y="10" width="64" height="76" rx="8" fill="#abefff" stroke="#4aa5bd"/>
    <path d="M19 48H65M42 25v47" stroke="#4aa5bd" stroke-dasharray="2 4"/>
    <circle cx="42" cy="48" r="20" fill="#6ec7d9" stroke="#1b607d" stroke-width="2"/>
    <circle cx="42" cy="48" r="9" fill="#eaffb8" stroke="#1b607d" stroke-width="2"/>`);
  const arrow = place('translate(226 48) rotate(13 39 51)', `
    <rect x="5" y="5" width="79" height="102" rx="15" fill="#674e9c" ${outline}/>
    <rect width="79" height="102" rx="15" fill="#ccafff" ${outline}/>
    <rect x="9" y="9" width="61" height="84" rx="8" fill="#d9c3ff" stroke="#8c6cc9"/>
    <path d="m20 49 19-21 20 21H47v24H32V49Z" fill="#7355ab" stroke="#462f72" stroke-width="2" stroke-linejoin="round"/>
    <path d="M26 81h26" stroke="#997abf" stroke-width="2" stroke-linecap="round"/>`);
  const timer = place('translate(118 31) rotate(-4 62 70)', `
    <rect x="5" y="8" width="124" height="145" rx="22" fill="#ac576b" ${outline}/>
    <rect width="124" height="145" rx="22" fill="#ffb59e" ${outline}/>
    <path d="M17 33V20q0-5 5-5h13m54 0h13q5 0 5 5v13m0 79v13q0 5-5 5H89m-54 0H22q-5 0-5-5v-13" fill="none" stroke="#9e4f66" stroke-width="2"/>
    <circle cx="62" cy="67" r="36" fill="#32263f" stroke="#6b4256" stroke-width="3"/>
    <circle cx="62" cy="67" r="27" fill="none" stroke="#ffcf8f" stroke-width="3" stroke-dasharray="69 110" transform="rotate(-90 62 67)"/>
    ${group('hand', '<path d="M62 50v17l11 8" fill="none" stroke="#ffecbd" stroke-width="3.5" stroke-linecap="round"/><circle cx="62" cy="67" r="4" fill="#ffecbd"/>')}
    <path d="m68 100-21 17h13l-5 14 22-18H64Z" fill="#fff0b2" stroke="#6e4656" stroke-width="1.7" stroke-linejoin="round"/>`);
  return `<path d="M32 130 106 40M266 172l66-76m-98 92 43-48M72 180l26-30" stroke="#ffd0b299" stroke-width="2" stroke-dasharray="4 7" stroke-linecap="round"/>
    <path d="M52 81 110 17l-15 58 54-3-93 99 23-63-42 9Z" fill="#ff889455"/>
    <path d="M266 39 303 24l-8 32 27-9-53 72 12-45-24 6Z" fill="#bca3ff60"/>
    ${group('left', pulse)}${group('right', arrow)}${group('main', timer)}
    ${group('spark', star(61, 43, '#faffab', .8) + star(310, 144, '#faffab') + star(96, 167, '#9deaff', .48) + star(300, 41, '#ffc8d4', .48))}
    <circle cx="43" cy="137" r="4" fill="#ffadbe"/><circle cx="322" cy="89" r="4" fill="#a3efff"/>`;
}

function codicia() {
  const lid = `<path d="M103 106q-4-38 22-62l105-19q31 0 36 42v25l-141 28Z" fill="#bc673e" ${outline}/>
    <path d="M104 101q2-36 24-53l109-20q21 3 28 24l-114 24q-18 17-22 40Z" fill="#f3a75c" ${outline}/>
    <path d="m129 112 22-36 114-24-1 35-133 28Z" fill="#854a45" ${outline}/>
    <path d="m109 91 20 8q5-19 18-30l11-3-6 10-17 35-15 1Zm119-60 12-3q17 4 25 24l-11 3q-8-19-26-24Z" fill="#ffd47a" stroke="#945038" stroke-width="1.6"/>
    <path d="m166 58 67-14m-96 30 95-21" fill="none" stroke="#ffcb82" stroke-width="2" stroke-linecap="round"/>`;
  return `<ellipse cx="187" cy="171" rx="128" ry="22" fill="#24172b" opacity=".55"/>
    <path d="M44 145c29-35 77-18 127-51S269 53 317 67M65 152c38 31 182 38 249-46" fill="none" stroke="#ffdc8a85" stroke-width="1.5" stroke-dasharray="2 6" stroke-linecap="round"/>
    ${group('left', coin(85, 126, -21) + star(68, 89, '#ffefac', .7))}
    ${group('right', coin(278, 77, 29) + coin(307, 132, 20))}
    ${group('main', `<path d="m96 107 62-29 116 5 4 76-118 38-65-23Z" fill="#94513d" ${outline}/>
    <path d="m96 107 57 23 125-40-4-7-116-5Z" fill="#432b38" ${outline}/>
    ${group('lid', lid)}
    <path d="m96 112 58 19 123-36 1 64-118 38-65-23Z" fill="#b76844" ${outline}/>
    <path d="m95 174 65 23-6-66-58-19Z" fill="#7d4640" ${outline}/>
    <path d="m96 113 58 18 123-36 1 12-123 38-59-20Zm0 51 64 22 117-37 1 10-118 38-65-23Z" fill="#e9a057" stroke="#734339" stroke-width="2"/>
    <path d="m114 118 1 63 13 5-2-63m29 9 2 65 16-4-5-66m90-27 2 64 13-4-1-64" fill="#ffce73" stroke="#8e563d" stroke-width="2" stroke-linejoin="round"/>
    <path d="m193 119 35-11 2 29-34 11Z" fill="#ffd581" stroke="#442b36" stroke-width="2.5" stroke-linejoin="round"/>
    <path d="M215 121c-3-2-9 1-9 5 0 2 1 3 3 3l-1 8 7-2-1-7c3-2 3-6 1-7Z" fill="#734839"/>
    <path d="m177 153 18-5m33-10 27-8m-143 22 23 8" stroke="#e28c58" stroke-width="2" stroke-linecap="round"/>`)}
    ${group('spark', star(180, 31, '#fff1aa', .7) + star(292, 108, '#fff1aa', .64) + coin(134, 168, -27) + coin(239, 167, 28))}`;
}

function party() {
  const left = place('translate(53 59) rotate(-19 46 53)', `
    <rect x="4" y="6" width="92" height="110" rx="14" fill="#9d5262" ${outline}/>
    <rect width="92" height="110" rx="14" fill="#ffab97" ${outline}/>
    <rect x="9" y="9" width="74" height="92" rx="8" fill="#ffc9a9" stroke="#b66c73"/>
    <path d="M22 30h47a6 6 0 0 1 6 6v26a6 6 0 0 1-6 6H49L35 81V68H22a6 6 0 0 1-6-6V36a6 6 0 0 1 6-6Z" fill="#a54e68"/>
    <circle cx="32" cy="48" r="3" fill="#ffdfae"/><circle cx="46" cy="48" r="3" fill="#ffdfae"/><circle cx="60" cy="48" r="3" fill="#ffdfae"/>`);
  const right = place('translate(221 60) rotate(17 43 50)', `
    <rect x="4" y="6" width="88" height="108" rx="14" fill="#675094" ${outline}/>
    <rect width="88" height="108" rx="14" fill="#d3acf6" ${outline}/>
    <rect x="9" y="9" width="70" height="90" rx="8" fill="#e8c2f9" stroke="#946caf"/>
    <path d="m26 68 18-32 19 32Z" fill="#9c71bf" stroke="#5d447c" stroke-width="2"/>
    <circle cx="44" cy="64" r="7" fill="#fbe193"/><path d="M23 79h42" stroke="#895da6" stroke-width="2" stroke-linecap="round"/>`);
  const main = place('translate(117 33) rotate(-5 61 74)', `
    <rect x="5" y="7" width="123" height="144" rx="22" fill="#7d963e" ${outline}/>
    <rect width="123" height="144" rx="22" fill="#d8f780" ${outline}/>
    <rect x="10" y="10" width="103" height="124" rx="14" fill="#ebffa3" stroke="#9aab52"/>
    <path d="M29 49q30-21 67 0l-4 31q-15 29-31 31-20-4-30-31Z" fill="#2a3d37" stroke="#23352f" stroke-width="2"/>
    <path d="M37 67q8-11 18 1m16 0q8-13 18-2" fill="none" stroke="#edffb9" stroke-width="3" stroke-linecap="round"/>
    <path d="M46 78q15 8 32-1-2 14-17 15-12-1-15-14Z" fill="#ffd69c"/>
    <path d="m23 32 6-9 4 10 11 1-8 7m51 68 9 1 5 8 4-9 9-2" fill="none" stroke="#819b42" stroke-width="2" stroke-linecap="round"/>
    ${star(62, 33, '#dc9a66', .62)}`);
  return `<path d="M82 34Q155 2 225 33M56 157q92 50 176 25m33-6q38-19 56-46" fill="none" stroke="#e1fab286" stroke-width="2" stroke-dasharray="3 7" stroke-linecap="round"/>
    ${group('left', left)}${group('right', right)}${group('main', main)}
    ${group('spark', star(79, 45, '#ffd07d', .88) + star(302, 81, '#f8baf2', .73) + star(262, 177, '#ffe188', .73) + '<path d="m45 100 8-7 5 6-7 7Zm248-57 8-2 3 10-7 2ZM84 172l10-4 3 7-10 4Z" fill="#94e9e2"/>')}`;
}

function news() {
  const paper = place('translate(76 29) rotate(-9 92 70)', `
    <rect x="5" y="7" width="183" height="134" rx="10" fill="#c38970" ${outline}/>
    <rect width="183" height="134" rx="10" fill="#fff0db" ${outline}/>
    <path d="M13 18h157M13 48h157M13 53h157" stroke="#96796f"/>
    <path d="M16 28h60v13H16Zm65 0h39v13H81Zm44 0h40v13h-40Z" fill="#3c3547"/>
    <rect x="15" y="63" width="64" height="51" rx="4" fill="#ffd093"/>
    <path d="m17 108 19-23 13 11 16-21 11 14v21H17Z" fill="#ee9c73"/>
    <path d="M91 66h73m-73 10h73m-73 11h56m-56 12h70m-70 11h53m-130 11h146" stroke="#a48c86" stroke-width="2" stroke-linecap="round"/>`);
  const stamp = place('translate(205 73) rotate(13 42 46)', `
    <rect x="4" y="6" width="80" height="95" rx="12" fill="#9c404e" ${outline}/>
    <rect width="80" height="95" rx="12" fill="#ff9187" ${outline}/>
    <rect x="8" y="8" width="64" height="79" rx="6" fill="none" stroke="#973e50" stroke-dasharray="3 3" stroke-width="1.5"/>
    <path d="M29 37q0-9 11-9 11 0 11 9c0 11-11 8-11 17" fill="none" stroke="#563140" stroke-width="5" stroke-linecap="round"/>
    <circle cx="40" cy="64" r="3" fill="#563140"/>`);
  const glass = place('translate(137 123) rotate(-12)', `
    <path d="m-2 12 23 31" fill="none" stroke="#342935" stroke-width="14" stroke-linecap="round"/>
    <path d="m-2 12 23 31" fill="none" stroke="#ef9b6e" stroke-width="8" stroke-linecap="round"/>
    <circle r="25" fill="#fff7d9" fill-opacity=".72" stroke="#342935" stroke-width="7"/>
    <circle r="24" fill="none" stroke="#ffd684" stroke-width="3"/>
    <path d="M-14-4a14 14 0 0 1 13-11" fill="none" stroke="white" stroke-width="3" stroke-linecap="round"/>`);
  return `<path d="M54 97C46 28 120 21 183 15m30 166q90 0 104-74" fill="none" stroke="#ffce9c90" stroke-dasharray="4 8" stroke-width="2" stroke-linecap="round"/>
    ${group('main', paper)}${group('right', stamp)}${group('left', glass)}
    ${group('spark', star(289, 49, '#ffe7ae') + star(70, 127, '#ffbba5', .67) + star(306, 147, '#ffe7ae', .58))}`;
}

export const showcases = {
  'bite-chaos': { draw: chaos, ink: '#ffbea6', light: '#934d72', shade: '#321f43',
    lines: ['Reflejos, memoria y supervivencia.', 'Veinte microjuegos en 3–5 minutos.'] },
  codicia: { draw: codicia, ink: '#ffda91', light: '#875739', shade: '#38242e',
    lines: ['El botín se comparte en secreto.', 'Pedir demasiado te cuesta monedas.'] },
  'bite-party': { draw: party, ink: '#e1fa93', light: '#617544', shade: '#332847',
    lines: ['Catorce maneras de animar la mesa.', 'Jugad a uno o barajad todos.'] },
  'fake-news': { draw: news, ink: '#ffab92', light: '#954d51', shade: '#392637',
    lines: ['Escribe una mentira que parezca real.', 'Luego descubre qué ocurrió de verdad.'] }
};

export function showcaseSvg(id) {
  return `<svg class="showcase-art" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 208" focusable="false">${showcases[id].draw()}</svg>`;
}
