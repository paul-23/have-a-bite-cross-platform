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

function share(id, entry) {
  const { ink, lines } = showcases[id];
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#17181e"/>
  ${tile(id, 584, 20, 596, 590, 567)}
  <g font-family="DejaVu Sans,sans-serif">
    <path d="M64 99 79 73l15 26Z" stroke="#d8fb89" stroke-width="3" fill="none" stroke-linejoin="round"/>
    <text x="108" y="98" font-size="22" font-weight="700" fill="#f3f1f5">have a bite.</text>
    <text x="64" y="254" font-size="19" font-weight="700" fill="${ink}">${entry.players} · ${entry.genre}</text>
    <text x="62" y="342" font-size="${entry.title.length > 14 ? 53 : 71}" font-weight="800" letter-spacing="-2" fill="#fff9f9">${entry.title}</text>
    <text x="65" y="403" font-size="24" fill="#ddd7e0"><tspan>${lines[0]}</tspan><tspan x="65" dy="34">${lines[1]}</tspan></text>
    <path d="M64 541h64" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>
  </g>
</svg>`;
}

const selected = process.argv.slice(2);
await Promise.all((selected.length ? selected : Object.keys(showcases)).map(async id => {
  const entry = partyCatalog[id];
  const target = new URL(`link-site/previews/${id}.png`, root);
  const png = await sharp(Buffer.from(share(id, entry))).png({ palette: true, quality: 95 }).toBuffer();
  await Promise.all([
    writeFile(target, png),
    writeFile(new URL(`docs/readme/${id}.svg`, root), card(id, entry))
  ]);
}));
