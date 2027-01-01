// Ficha de la última app publicada (config/app-release.json). La web la reparte a las apps instaladas para que sepan
// si les llega con las actualizaciones automáticas o hace falta instalar una nueva.
//   node scripts/release/app-release.mjs number v2.6            → número de compilación de esa etiqueta
//   node scripts/release/app-release.mjs write v2.6 <apk> <firma>  → actualiza la ficha
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const file = new URL('../../config/app-release.json', import.meta.url), repository = 'https://github.com/paul-23/have-a-bite-cross-platform/releases/';
// Lo que vive dentro del instalador y una actualización automática no puede cambiar.
export const nativePaths = {
  android: ['android', 'config/admob', 'scripts/native.mjs', 'capacitor.config.json'],
  ios: ['ios', 'config/admob', 'scripts/native.mjs', 'capacitor.config.json']
};

// v2.6 → 2060000 y v2.6.1 → 2060100. Las tiendas usan números pequeños: así se sabe de dónde salió cada app.
export function buildNumber(tag) {
  const parts = /^v(\d{1,3})\.(\d{1,2})(?:\.(\d{1,2}))?(?:\.(\d{1,2}))?$/.exec(tag)?.slice(1).map(part => Number(part ?? 0));
  if (!parts || !parts[0]) throw Error('La etiqueta debe ser una versión como v2.6 o v2.6.1.');
  return parts[0] * 1_000_000 + parts[1] * 10_000 + parts[2] * 100 + parts[3];
}

// `changed` dice si una plataforma ha cambiado por dentro desde la app anterior.
export function nextRelease(previous, { tag, size, sha256, key, changed }) {
  const build = buildNumber(tag), needed = platform => changed(platform) ? build : previous[platform].needed;
  return {
    version: tag.slice(1),
    build,
    android: {
      needed: needed('android'), url: `${repository}download/${tag}/AndroidHaveABite.apk`, size, sha256,
      // Android solo instala encima si la firma es la misma: desde qué compilación se usa esta.
      key, keySince: key === previous.android.key ? previous.android.keySince : build
    },
    ios: { needed: needed('ios'), url: `${repository}tag/${tag}` }
  };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , action, tag, apk, key] = process.argv;
  if (action === 'number') console.log(buildNumber(tag));
  else if (action === 'write') {
    const previous = JSON.parse(readFileSync(file, 'utf8')), git = (...args) => execFileSync('git', args, { encoding: 'utf8' }), before = 'v' + previous.version;
    if (buildNumber(tag) <= buildNumber(before)) {
      // Repetir el flujo con una etiqueta antigua no debe devolver a nadie a ella.
      console.log(`La ficha ya es de ${before}.`);
      process.exit(0);
    }
    const plugins = text => JSON.stringify(Object.entries(JSON.parse(text).dependencies ?? {}).filter(([name]) => /capacitor/.test(name)));
    const samePlugins = plugins(git('show', before + ':package.json')) === plugins(git('show', tag + ':package.json'));
    const changed = platform => !samePlugins || git('diff', '--name-only', before, tag, '--', ...nativePaths[platform]).trim() !== '';
    const data = readFileSync(apk);
    writeFileSync(file, JSON.stringify(nextRelease(previous, { tag, size: data.length, sha256: createHash('sha256').update(data).digest('hex'), key, changed }), null, 2) + '\n');
  } else throw Error('Uso: app-release.mjs number|write <etiqueta> …');
}
