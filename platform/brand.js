// Logotipo de la app: qué diseño se ve en la barra y cuál propone el móvil, y la imagen propia si se ha subido una.
import { readFile } from 'node:fs/promises';
import sharp from 'sharp';
import { appIcons, imagePaths } from '../src/app-icons.js';

const choices = new Set(['auto', 'custom', ...Object.keys(appIcons)]);
const background = '#101016', clear = { r: 0, g: 0, b: 0, alpha: 0 };
// Un logotipo recortado se coloca sobre el fondo de la marca con aire alrededor; una imagen completa ocupa todo el icono.
const files = {
  'mark.png': { size: 256 },
  'icon-192.png': { size: 192, scale: .81 },
  'icon-512.png': { size: 512, scale: .81 },
  'maskable.png': { size: 512, scale: .65 }
};

export function readBrand(saved) {
  const image = /^[a-f0-9]{16}$/.test(saved?.image ?? '') ? saved.image : null;
  const pick = value => choices.has(value) && (value !== 'custom' || image) ? value : 'auto';
  return { web: pick(saved?.web), mobile: pick(saved?.mobile), image };
}

export async function normalizeLogo(image) {
  if (typeof image !== 'string' || image.length > 1_300_000 || !/^[A-Za-z0-9+/]+={0,2}$/.test(image)) throw Error('Elige una imagen JPG, PNG o WebP.');
  try {
    const { data, info } = await sharp(Buffer.from(image, 'base64'), { limitInputPixels: 16_000_000, animated: false }).rotate()
      .resize(512, 512, { fit: 'contain', background: clear }).png({ compressionLevel: 9 }).toBuffer({ resolveWithObject: true });
    if (info.format !== 'png') throw Error();
    return data;
  } catch { throw Error('La imagen no es válida. Prueba con otra foto.'); }
}

export function createBrandFiles(store, manifestFile) {
  const cache = new Map();
  async function build(version, name) {
    if (name === 'app.webmanifest') {
      const base = JSON.parse(await readFile(manifestFile, 'utf8')), { small, large, maskable } = imagePaths(version);
      const icon = (src, sizes, purpose) => ({ src, sizes, type: 'image/png', ...(purpose ? { purpose } : {}) });
      return JSON.stringify({ ...base, icons: [icon(small, '192x192'), icon(large, '512x512'), icon(maskable, '512x512', 'maskable')] });
    }
    const saved = await store.brandImage(version);
    if (!saved) return null;
    const { size, scale } = files[name], source = sharp(Buffer.from(saved.contents));
    if (!scale) return source.resize(size).png().toBuffer();
    const inner = Math.round(size * ((await source.stats()).isOpaque ? 1 : scale)), edge = Math.floor((size - inner) / 2);
    return source.resize(inner).extend({ top: edge, left: edge, bottom: size - inner - edge, right: size - inner - edge, background: clear })
      .flatten({ background }).png().toBuffer();
  }
  // Cada versión es una imagen distinta, así que el navegador puede guardarla para siempre.
  return async (req, res) => {
    const { version, name } = req.params;
    if (!/^[a-f0-9]{16}$/.test(version) || !(Object.hasOwn(files, name) || name === 'app.webmanifest')) return res.sendStatus(404);
    const key = version + name;
    if (!cache.has(key)) {
      const contents = await build(version, name);
      if (!contents) return res.sendStatus(404);
      if (cache.size >= 20) cache.clear();
      cache.set(key, contents);
    }
    res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' });
    res.type(name === 'app.webmanifest' ? 'application/manifest+json' : 'image/png').send(cache.get(key));
  };
}
