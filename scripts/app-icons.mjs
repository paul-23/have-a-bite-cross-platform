import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import sharp from 'sharp';
import { appIcons, iconPaths } from '../src/app-icons.js';

// The system supplies its own mask. Keep the artwork inside the central
// safe circle (diameter 80%) and paint the background all the way to the edges.
function render(svg, colors, size, scale) {
  const offset = 64 * (1 - scale);
  const image = `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 128 128">
    <defs><radialGradient id="sky" cx="30%" cy="10%" r="98%">
      <stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/>
    </radialGradient></defs>
    <rect width="128" height="128" fill="url(#sky)"/>
    <g transform="translate(${offset} ${offset}) scale(${scale})">${svg}</g>
  </svg>`;
  return sharp(Buffer.from(image)).removeAlpha().png({ palette: true, dither: 0 }).toBuffer();
}

export async function buildAppIcons(src, output) {
  const directory = join(output, 'icons');
  await mkdir(directory, { recursive: true });
  const base = JSON.parse(await readFile(join(src, 'lobby/manifest.webmanifest'), 'utf8'));
  for (const [id, { file, colors, maskScale = .70 }] of Object.entries(appIcons)) {
    const svg = await readFile(join(src, (file || 'icons/' + id) + '.svg'), 'utf8');
    const { mark, small, large, maskable, manifest } = iconPaths(id);
    const icons = [
      { src: small, sizes: '192x192', type: 'image/png' },
      { src: large, sizes: '512x512', type: 'image/png' },
      { src: maskable, sizes: '512x512', type: 'image/png', purpose: 'maskable' }
    ];
    await writeFile(join(output, mark), svg);
    for (const icon of icons) {
      const size = parseInt(icon.sizes, 10);
      const scale = icon.purpose === 'maskable' ? maskScale : .81;
      await writeFile(join(output, icon.src), await render(svg, colors, size, scale));
    }
    await writeFile(join(output, manifest), JSON.stringify({ ...base, icons }) + '\n');
  }
}
