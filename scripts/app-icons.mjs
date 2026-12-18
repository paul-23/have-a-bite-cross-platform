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
  return sharp(Buffer.from(image)).removeAlpha().png({ palette: size < 1024, dither: 0 }).toBuffer();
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

// These are bundled by Xcode and AAPT, independently of the web bundle.
export async function buildLauncherIcons(platform, put) {
  for (const [id, { file, colors, maskScale = .70 }] of Object.entries(appIcons)) {
    if (id === 'classic') continue;
    const source = new URL('../src/' + (file || 'icons/' + id) + '.svg', import.meta.url);
    const svg = await readFile(source, 'utf8');
    if (platform === 'ios') {
      const dir = 'ios/App/App/Assets.xcassets/Bite_' + id + '.appiconset/';
      await put(dir + 'Icon.png', await render(svg, colors, 1024, .81));
      await put(dir + 'Contents.json', JSON.stringify({
        images: [{ filename: 'Icon.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }],
        info: { author: 'xcode', version: 1 }
      }, null, 2) + '\n');
    } else if (platform === 'android') {
      // Android scales xxxhdpi down on smaller displays. Adaptive layers are
      // 108 dp wide with a guaranteed 66 dp circle instead of the web's 80%.
      const root = 'android/app/src/main/res/mipmap-';
      const name = 'ic_bite_' + id;
      await put(root + 'xxxhdpi/' + name + '.png', await render(svg, colors, 192, maskScale));
      await put(root + 'xxxhdpi/' + name + '_layer.png', await render(svg, colors, 432, maskScale * .75));
      await put(root + 'anydpi-v26/' + name + '.xml', `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/hab_launch_background"/>
    <foreground android:drawable="@mipmap/${name}_layer"/>
</adaptive-icon>
`);
    }
  }
}
