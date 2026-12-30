// Los carteles de los correos: la barra con el logotipo y una frase compuesta como la de la portada, con su dibujo. Muchos correos no
// dejan usar la letra de la casa, así que van como imagen. Solo hace falta repetirlo si cambian las frases o los dibujos:
//   node scripts/mail-art.mjs      (necesita Playwright con Chromium, que no es una dependencia del proyecto)
import { createRequire } from 'node:module';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { draw, tools } from '../src/lobby/drawings.js';
import { compose } from '../src/lobby/hello.js';
import { posters } from '../platform/mail/posters.js';

const { fade, gold, rose, move, at, dot, shine, shade, spark, heartShape, white, ink } = tools;
const root = new URL('../', import.meta.url);

const keyhole = `<path d="M0-11a10 10 0 0 1 5.500 18.400L9 24H-9l3.500-16.600A10 10 0 0 1 0-11Z" fill="${ink}" stroke="none"/>`;
const objects = {
  // Un candado abierto y su llave.
  reset: () => `<path d="M52 92V62c0-52 76-52 76 0v8" stroke-width="25"/><path d="M52 92V62c0-52 76-52 76 0v8" stroke="${fade('#f4f6ff', '#a9b4dc')}" stroke-width="17"/><path d="M50 78V62c0-22 13-34 28-37" stroke="#fff" stroke-width="5"/>
    <rect x="22" y="88" width="132" height="102" rx="25" fill="#c97d06"/><rect x="22" y="82" width="132" height="102" rx="25" fill="${gold()}"/>${shade('M154 104v55q0 25-25 25h-24c30-14 38-46 34-99q15 3 15 19Z')}<rect x="22" y="82" width="132" height="102" rx="25"/>${shine('M34 122v-10q1-14 13-17', 6)}
    <g transform="translate(88 126) scale(1.35)">${keyhole}</g>
    ${move('hop', at(150, 132, -38, `<path d="M-12-7h74v28H50V11h-9v10H29V11h-41Z" fill="#a3163b" transform="translate(0 5)"/><path d="M-12-7h74v28H50V9h-9v10H29V9h-41Z" fill="${fade('#ff9fb0', '#f0476f')}"/><circle cx="-30" cy="7" r="27" fill="#a3163b"/><circle cx="-30" cy="1" r="27" fill="${rose()}"/><circle cx="-34" cy="1" r="10" fill="#234fe0" stroke-width="3.500"/>${shine('M-49-7q4-11 14-13', 4.500)}`))}
    ${spark(20, 40, 12)}${spark(172, 34, 14, white)}${spark(12, 150, 8, white)}${dot(186, 74, 3.5, '#ffd257')}`,
  // Un escudo con el visto bueno.
  changed: () => { const shield = 'M100 14c22 17 46 24 72 25 5 72-14 116-72 147C42 155 23 111 28 39c26-1 50-8 72-25Z';
    return `<path d="${shield}" fill="#063f2a" transform="translate(0 6)"/><path d="${shield}" fill="${fade('#fff', '#d6ebff')}"/><path d="M100 34c18 12 36 18 56 20 2 56-14 88-56 112-42-24-58-56-56-112 20-2 38-8 56-20Z" fill="${fade('#8ff0b4', '#1fae6a')}" stroke-width="3.500"/>${shade('M156 54c2 56-14 88-56 112V34c18 12 36 18 56 20Z', .1)}${shine('M37 62q0 26 6 42', 5)}
    ${move('hop', `<path d="m66 100 24 26 46-54" stroke-width="27"/><path d="m66 100 24 26 46-54" stroke="${fade('#fff6c4', '#ffc83d')}" stroke-width="18"/>`)}
    ${spark(18, 24, 12)}${spark(184, 140, 13, white)}${spark(20, 154, 9, white)}${dot(186, 26, 4, '#ffd257')}${dot(178, 172, 3.500, '#ffd257')}`; },
  // Una puerta abierta: la del botón de Google o de Apple.
  provider: () => `<ellipse cx="100" cy="186" rx="86" ry="9" fill="#000" fill-opacity=".18" stroke="none"/><path d="M42 184V34q0-20 20-20h76q20 0 20 20v150Z" fill="${fade('#fff', '#cfc6ff')}"/><path d="M56 184V40q0-12 12-12h64q12 0 12 12v144Z" fill="${fade('#fff7cf', '#ffd257')}" stroke-width="3.500"/><path d="m56 184 30-30h58v30Z" fill="#fff" fill-opacity=".55" stroke="none"/>
    <path d="M56 184V38l-38 14v146Z" fill="#a3163b" transform="translate(0 0)"/><path d="M60 184V36L20 50v146Z" fill="${fade('#ff9d7a', '#e92f52')}"/><path d="m50 58-20 7v42l20-5Zm0 64-20 5v42l20-8Z" fill="#fff" fill-opacity=".22" stroke-width="3"/><circle cx="51" cy="113" r="5.500" fill="${gold()}" stroke-width="3"/>
    ${move('sway', at(108, 98, 8, `<circle r="33" cy="4" fill="#1a4fa8"/><circle r="33" fill="${fade('#8fdcff', '#2f86e8')}"/><path d="M-19 19q1-19 19-19t19 19Q0 34-19 19Z" fill="#fff" stroke-width="3.500"/><circle cy="-10" r="10.500" fill="#fff" stroke-width="3.500"/>`))}
    ${spark(182, 52, 13)}${spark(20, 24, 10, white)}${spark(180, 146, 9, white)}`,
  // Una maleta con pegatinas.
  erase: () => `<path d="M72 60V38q0-14 14-14h28q14 0 14 14v22" stroke-width="19"/><path d="M72 60V38q0-14 14-14h28q14 0 14 14v22" stroke="#ffb02e" stroke-width="11"/>
    <rect x="42" y="172" width="22" height="18" rx="6" fill="#2c1c63"/><rect x="136" y="172" width="22" height="18" rx="6" fill="#2c1c63"/><rect x="14" y="62" width="172" height="118" rx="24" fill="#0b5d68"/><rect x="14" y="55" width="172" height="118" rx="24" fill="${fade('#7ff0e2', '#1fa3ae')}"/>${shade('M186 78v71q0 24-24 24h-30c34-14 40-60 36-117q18 4 18 22Z', .12)}<path d="M52 56v117M148 56v117" stroke-width="13"/><path d="M52 56v117M148 56v117" stroke="#ffe9a6" stroke-width="6"/><rect x="14" y="55" width="172" height="118" rx="24"/>${shine('M26 94V84q1-13 13-17', 5.500)}
    ${at(82, 100, -10, `<path d="M0-19 21 17H-21Z" stroke-width="16"/><path d="M0-19 21 17H-21Z" stroke="#d8fa65" stroke-width="9"/>`)}${at(118, 142, 9, `<path d="${heartShape}" transform="translate(0 4) scale(.46)" fill="${rose()}" stroke-width="7"/>`)}
    ${move('sway', at(164, 42, 0, `<path d="M-36-8Q-14-14 0 0" stroke-width="4"/>${at(6, 14, 24, `<rect x="-13" y="-19" width="26" height="42" rx="7" fill="${fade('#fff', '#ffe1c4')}"/><circle cy="-10" r="3.500" fill="${ink}" stroke="none"/><path d="M-5 3H5M-5 11H3" stroke-width="3.500"/>`)}`))}
    ${spark(26, 28, 12, white)}${spark(192, 26, 8)}${dot(8, 112, 3.500, '#ffd257')}`,
  // Un sobre con la carta asomando.
  test: () => `<path d="M16 84 100 22l84 62v88q0 14-14 14H30q-14 0-14-14Z" fill="#b3720a" transform="translate(0 5)"/><path d="M16 84 100 22l84 62v88q0 14-14 14H30q-14 0-14-14Z" fill="${fade('#5a4a9c', '#2f2464')}"/>
    ${move('hop', `<rect x="38" y="24" width="124" height="126" rx="12" fill="${fade('#fff', '#ece6fb')}"/><path d="M58 50h62M58 68h84" stroke="#b9aee0" stroke-width="7"/><path d="${heartShape}" transform="translate(100 104) scale(.42)" fill="${rose()}" stroke-width="7"/>`)}
    <path d="M16 86v86q0 14 14 14h140q14 0 14-14V86l-84 58Z" fill="${fade('#fff', '#ffd9c2')}"/><path d="m22 182 60-50m96 50-60-50" stroke-width="3.500"/>${shine('M27 116v32', 5)}${spark(24, 34, 12, white)}${spark(182, 40, 10, white)}`
};

const face = async name => `url(data:font/woff2;base64,${(await readFile(new URL('src/fonts/' + name, root))).toString('base64')}) format('woff2')`;
const styles = `@font-face{font-family:Anybody;src:${await face('anybody-latin.woff2')};font-weight:100 900;font-stretch:50% 150%}@font-face{font-family:DM Sans;src:${await face('dm-sans-latin.woff2')};font-weight:100 1000}
*{margin:0;box-sizing:border-box}body{width:560px;background:#1a1b21}header{display:flex;align-items:center;gap:10px;height:66px;padding:0 28px;background:#1a1b21;color:#fff;font:900 28px/1 'DM Sans';letter-spacing:-.055em;-webkit-text-stroke:.9px}header svg{width:33px}header b{color:#d8fa65}
main{position:relative;height:232px;overflow:hidden}p{position:absolute;inset:0;padding:26px 28px 20px;font:900 100px/.9 Anybody;letter-spacing:-.012em}p span{display:block;width:max-content;white-space:nowrap}i{position:absolute;right:28px;top:22px}i.low{top:auto;bottom:20px}i svg{display:block;width:100%;height:100%}`;
const logo = await readFile(new URL('src/brand.svg', root), 'utf8'), widths = [50, 75, 100, 125, 150];

const { chromium } = createRequire(process.env.PLAYWRIGHT_FROM || import.meta.url)('playwright');
const browser = await chromium.launch(), page = await browser.newPage({ viewport: { width: 560, height: 298 }, deviceScaleFactor: 2 });
await mkdir(new URL('platform/mail/', root), { recursive: true });
for (const [id, { paper, pen, words }] of Object.entries(posters)) for (const [language, line] of Object.entries(words)) {
  await page.setContent(`<style>${styles}</style><header>${logo}<span>have a bite<b>.</b></span></header><main style="background:linear-gradient(160deg,${paper});color:${pen}"><i>${draw(objects[id])}</i><p></p></main>`);
  await page.evaluate(() => document.fonts.load('900 40px Anybody').then(() => document.fonts.load('900 40px "DM Sans"')));
  const parts = line.split(/\s+/), table = await page.evaluate(({ parts, widths }) => {
    const p = document.querySelector('p'), spans = [...parts, 'n n', 'nn'].map(word => Object.assign(document.createElement('span'), { textContent: word }));
    p.append(...spans);
    return widths.map(stretch => { p.style.fontStretch = stretch + '%'; return spans.map(span => span.getBoundingClientRect().width / 100); });
  }, { parts, widths });
  const plan = compose(parts.map((_, i) => table.map(row => row[i])), table.map(row => row[parts.length] - row[parts.length + 1]), { width: 504, height: 186, most: 999, gap: 24, pauses: parts.map(word => /[.,:?!]$/.test(word)) });
  await page.evaluate(({ plan, parts }) => {
    const p = document.querySelector('p'), art = document.querySelector('i');
    p.style.cssText = `font-size:${plan.size}px;line-height:.9`;
    p.replaceChildren(...plan.lines.map(({ from, to, stretch }) => Object.assign(document.createElement('span'), { textContent: parts.slice(from, to).join(' '), style: `font-stretch:${stretch}%` })));
    Object.assign(art.style, { width: plan.art.width + 'px', height: plan.art.height + 'px' });
    art.classList.toggle('low', !!plan.art.low);
  }, { plan, parts });
  await writeFile(new URL(`platform/mail/${id}-${language}.png`, root), await sharp(await page.screenshot()).png({ compressionLevel: 9 }).toBuffer());
}
await browser.close();
