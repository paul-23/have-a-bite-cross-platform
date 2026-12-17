import { brand, cover, lobby } from './share-art.mjs';
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { partyCatalog } from '../src/party/catalog.js';
import { showcases, showcaseSize, showcaseSvg } from './showcase-art.mjs';

const root = new URL('../', import.meta.url);

function tile(id, x, y, width, height, artSize) {
  const { light, shade } = showcases[id];
  const [canvasWidth, canvasHeight] = showcaseSize;
  const artHeight = artSize * canvasHeight / canvasWidth;
  return `<defs>
    <radialGradient id="wash" cx="48%" cy="37%" r="73%"><stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></radialGradient>
    <pattern id="stripes" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><path d="M0 0v20" stroke="white" opacity=".1"/></pattern>
  </defs>
  <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="16" fill="url(#wash)"/>
  <rect x="${x}" y="${y}" width="${width}" height="${height}" rx="16" fill="url(#stripes)"/>
  <g transform="translate(${x + (width - artSize) / 2} ${y + (height - artHeight) / 2}) scale(${artSize / canvasWidth})">
    ${showcaseSvg(id).replace(/^<svg[^>]*>|<\/svg>$/g, '')}
  </g>`;
}

function card(id, entry) {
  const { ink, lines } = showcases[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="420" viewBox="0 0 480 420">
  <title>${entry.title}</title>
  <rect x="1" y="1" width="478" height="418" rx="22" fill="#17191d" stroke="#42464c" stroke-width="2"/>
  ${tile(id, 10, 10, 460, 209, 350)}
  <g font-family="Arial,sans-serif">
    <text x="25" y="246" font-size="12" font-weight="700" fill="${ink}">${entry.players} · ${entry.genre}</text>
    <text x="24" y="285" font-size="34" font-weight="800" fill="#fbf8fa">${entry.title}</text>
    <text x="25" y="315" font-size="16" fill="#d2ccd6"><tspan>${lines[0]}</tspan><tspan x="25" dy="23">${lines[1]}</tspan></text>
    <rect x="24" y="360" width="142" height="40" rx="13" fill="${ink}"/>
    <text x="39" y="385" font-size="14" font-weight="700" fill="#22202a">Jugar ahora</text>
    <path d="m138 385 8-8m-7 0h7v7" fill="none" stroke="#22202a" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/>
  </g>
</svg>\n`;
}

function lobbyCover() {
  const count = ids.length - 1;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" font-family="DejaVu Sans,sans-serif">
    <defs><radialGradient id="sky" cx=".8" cy=".45" r=".78"><stop stop-color="#323153"/><stop offset="1" stop-color="#101016"/></radialGradient></defs>
    <rect width="1200" height="630" fill="url(#sky)"/>
    <g transform="translate(55 59) scale(.43)">${brand}</g>
    <text x="123" y="98" font-size="33" letter-spacing="-1.6" font-weight="800" fill="#fff">have a bite<tspan fill="#d8fa65">.</tspan></text>
    <g font-size="119" font-weight="900" letter-spacing="-7">
      <text x="49" y="266" fill="#fff">Hoy se</text>
      <text x="50" y="378" font-style="italic" fill="#d8fa65">juega.</text>
    </g>
    <text x="59" y="462" fill="#dad8e5" font-size="29" letter-spacing="-.9">Tu grupo. Tus reglas. Tu mesa.</text>
    <rect x="58" y="510" rx="23" width="345" height="62" fill="#d8fa65"/>
    <text x="85" y="550" font-size="23" font-weight="700" letter-spacing="-.7" fill="#14151c">${count} juegos entre amigos</text>
    <g transform="translate(586 39) rotate(-4 288 276)">${lobby()}</g>
  </svg>`;
}

function share(id) {
  if (id === 'lobby') return lobbyCover();
  const { title, players, genre, ink, light, shade, lines, draw } = cover(id);
  const twoLines = title.length > 14;
  const titleSize = twoLines ? 71 : title.length > 11 ? 66 : title.length >= 9 ? 79 : title.length > 6 ? 92 : 108;
  const split = Math.max(title.lastIndexOf(' ') + 1, /[!.]$/.test(title) ? title.length - 1 : 0);
  const words = twoLines ? title.split(' ') : [title.slice(0, split || title.length), split ? title.slice(split) : ''];
  const heading = twoLines
    ? `<text x="54" y="278">${words[0]}</text><text x="54" y="351" fill="${ink}">${words[1]}</text>`
    : `<text x="54" y="322">${words[0]}<tspan fill="${ink}">${words[1]}</tspan></text>`;
  const lineY = twoLines ? 411 : 390;
  const art = draw('social');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630" font-family="DejaVu Sans,sans-serif">
    <defs>
      <radialGradient id="wash" cx="47%" cy="37%" r="74%">
        <stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/>
      </radialGradient>
      <linearGradient id="bg" x2="1" y2="1">
        <stop stop-color="#16161f"/><stop offset=".7" stop-color="#101117"/><stop offset="1" stop-color="${shade}"/>
      </linearGradient>
      <pattern id="stripes" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <path d="M0 0v22" stroke="white" opacity=".1" stroke-width="1.5"/>
      </pattern>
      <radialGradient id="floor"><stop stop-color="#0b0615" stop-opacity=".45"/><stop offset="1" stop-color="#0b0615" stop-opacity="0"/></radialGradient>
      <clipPath id="window"><rect x="588" y="22" width="590" height="586" rx="38"/></clipPath>
    </defs>
    <rect width="1200" height="630" fill="url(#bg)"/>
    <g clip-path="url(#window)">
      <rect x="588" y="22" width="590" height="586" fill="url(#wash)"/>
      <rect x="588" y="22" width="590" height="586" fill="url(#stripes)"/>
      <g fill="none" stroke="#fff" opacity=".14" transform="translate(883 312) rotate(-23)">
        <ellipse rx="364" ry="176" stroke-width="1.8"/><ellipse rx="386" ry="194"/>
      </g>
      <ellipse cx="883" cy="512" rx="211" ry="32" fill="url(#floor)"/>
      <g transform="translate(563 94) scale(1.78)">${art}</g>
      <g fill="${ink}"><path d="m1080 89 4 13 13 4-13 4-4 13-4-13-13-4 13-4Z"/><circle cx="1053" cy="91" r="4"/>
        <path d="m690 464 3 10 10 3-10 3-3 10-3-10-10-3 10-3Z"/><circle cx="717" cy="495" r="3"/></g>
    </g>
    <rect x="589" y="23" width="588" height="584" rx="37" fill="none" stroke="white" stroke-opacity=".14" stroke-width="2"/>
    <g transform="translate(52 48) scale(.38)">${brand}</g>
    <text x="111" y="82" font-size="29" font-weight="800" letter-spacing="-1" fill="#faf8ff">have a bite<tspan fill="#d8fa65">.</tspan></text>
    <text x="58" y="${twoLines ? 188 : 211}" font-size="22" font-weight="700" fill="${ink}">${players}  ·  ${genre}</text>
    <g font-size="${titleSize}" font-weight="900" letter-spacing="-3.6" fill="#fffafa">${heading}</g>
    <text x="58" y="${lineY}" font-size="24" letter-spacing="-.45" fill="#d4d2e0">${lines[0]}<tspan x="58" dy="36">${lines[1]}</tspan></text>
    <rect x="58" y="509" width="220" height="64" rx="20" fill="${ink}"/>
    <text x="81" y="549" font-size="22" font-weight="750" letter-spacing="-.5" fill="#1c1b26">Jugar ahora</text>
    <path d="M232 550l18-18m-16 0h16v16" fill="none" stroke="#1c1b26" stroke-width="3.3" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}

const selected = process.argv.slice(2);
const ids = ['lobby', 'frases', 'organos', 'simbolos', 'secuencia', 'stop', ...Object.keys(partyCatalog)];
for (const id of selected.length ? selected : ids) {
  if (!ids.includes(id)) throw Error('Juego desconocido: ' + id);
  if (id === 'lobby') {
    const grid = `<svg xmlns="http://www.w3.org/2000/svg" width="776" height="415"><g transform="translate(2 2)">${lobby(4)}</g></svg>`;
    await sharp(Buffer.from(grid)).webp({ quality: 91 }).toFile(new URL('src/lobby/games.webp', root).pathname);
  }
  const target = new URL(`link-site/previews/${id}.png`, root);
  await writeFile(target, await sharp(Buffer.from(share(id))).png({ palette: true, quality: 97, effort: 8 }).toBuffer());
  if (Object.hasOwn(showcases, id)) {
    await writeFile(new URL(`docs/readme/${id}.svg`, root), card(id, partyCatalog[id]));
  }
}
