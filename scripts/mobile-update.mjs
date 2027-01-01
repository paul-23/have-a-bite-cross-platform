import { createHash, createPrivateKey, createPublicKey, randomUUID, sign } from 'node:crypto';
import { mkdir, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { zipSync } from 'fflate';
import { mobileUpdateVersion } from '../src/mobile-update.js';

function readKey(encoded, kind) {
  try {
    const value = Buffer.from(encoded.trim(), 'base64').toString('utf8');
    const key = kind === 'PUBLIC' ? createPublicKey(value) : createPrivateKey(value);
    if (!value.startsWith('-----BEGIN ' + kind + ' KEY-----')
      || key.asymmetricKeyType !== 'rsa' || key.asymmetricKeyDetails.modulusLength !== 2048) throw Error();
    return key;
  } catch {
    const variable = kind === 'PUBLIC' ? 'HAB_OTA_PUBLIC_KEY' : 'HAB_OTA_PRIVATE_KEY';
    throw Error(variable + ' debe contener una clave RSA de 2048 bits en PEM codificada en base64.');
  }
}

export function nativeUpdateConfig(encoded = process.env.HAB_OTA_PUBLIC_KEY) {
  if (!encoded?.trim()) return null;
  const key = readKey(encoded, 'PUBLIC');
  return {
    publicKey: key.export({ type: 'spki', format: 'pem' }),
    readyTimeout: 15_000,
    httpTimeout: 25_000,
    autoBlockRolledBackBundles: true,
    autoDeleteBundles: true
  };
}

async function collect(directory, prefix = '', files = {}) {
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries.sort((a, b) => a.name < b.name ? -1 : a.name === b.name ? 0 : 1)) {
    const path = join(directory, entry.name);
    const name = prefix + entry.name;
    if (entry.isDirectory()) await collect(path, name + '/', files);
    else if (entry.isFile()) files[name] = await readFile(path);
  }
  return files;
}

export async function buildMobileUpdate(webDir, outputDir, {
  privateKey = process.env.HAB_OTA_PRIVATE_KEY, publicKey = process.env.HAB_OTA_PUBLIC_KEY,
  // Número de compilación nativa mínimo (versionCode / CFBundleVersion) para recibir este paquete: súbelo cuando
  // el código web necesite un plugin o un permiso nativo nuevo (AUDITORIA.md O-02).
  minNativeBuild = Number(process.env.HAB_OTA_MIN_NATIVE_BUILD) || 0,
  // Última app publicada (config/app-release.json). Va fuera de la huella: publicar una app no cambia el contenido.
  app = null
} = {}) {
  const signingKey = privateKey?.trim() ? readKey(privateKey, 'PRIVATE') : null;
  const pluginConfig = nativeUpdateConfig(publicKey);
  if (pluginConfig && signingKey && createPublicKey(signingKey).export({ type: 'spki', format: 'pem' }) !== pluginConfig.publicKey) {
    throw Error('Las claves de actualización móvil no forman un par.');
  }
  const files = await collect(webDir);
  const hash = createHash('sha256');
  for (const [name, content] of Object.entries(files)) {
    hash.update(name + '\0').update(createHash('sha256').update(content).digest());
  }
  const bundleId = hash.digest('hex');
  const enabled = !!(pluginConfig || signingKey);
  files['config.js'] = Buffer.concat([files['config.js'], Buffer.from(
    '\nwindow.HAB_MOBILE_BUILD = ' + JSON.stringify({ bundleId, enabled }) + ';\n'
    + (app ? 'window.HAB_RELEASE = ' + JSON.stringify({ version: app.version }) + ';\n' : '')
  )]);
  await writeFile(join(webDir, 'config.js'), files['config.js']);

  const directory = join(outputDir, 'v' + mobileUpdateVersion);
  const manifestPath = join(directory, 'manifest.json');
  if (!signingKey) {
    await rm(manifestPath, { force: true });
    return null;
  }
  // Fixed timestamps keep identical releases byte-for-byte identical across builds.
  const bundle = zipSync(files, { level: 6, mtime: new Date(2020, 0, 1) });
  const checksum = createHash('sha256').update(bundle).digest('hex');
  const signature = sign('sha256', bundle, signingKey).toString('base64');
  const manifest = { version: mobileUpdateVersion, bundleId, checksum, signature, ...(minNativeBuild > 0 ? { minNativeBuild } : {}), ...(app ? { app } : {}) };
  await mkdir(directory, { recursive: true });
  const temporary = join(directory, '.' + randomUUID());
  try {
    await writeFile(temporary, bundle);
    await rename(temporary, join(directory, checksum + '.zip'));
    await writeFile(temporary, JSON.stringify(manifest) + '\n');
    await rename(temporary, manifestPath);
  } finally {
    await rm(temporary, { force: true });
  }
  return manifest;
}
