// Clave con la que se firman los APK de la web. Android solo instala una app encima de otra si las dos llevan la misma.
// Se crea sola la primera vez y se guarda en config/android-key.json cifrada con ANDROID_APP_PASSWORD, que solo está en
// los secretos de GitHub. Sin esa contraseña el archivo no sirve de nada.
//   node scripts/release/android-key.mjs create            → la crea si no existe
//   node scripts/release/android-key.mjs open <destino>    → escribe el keystore y enseña su contraseña
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const alias = 'haveabite';
const shortest = 20;
const derive = (password, salt) => scryptSync(password.normalize(), salt, 32, { N: 2 ** 17, r: 8, p: 1, maxmem: 2 ** 28 });

export function seal(data, password) {
  if (password.length < shortest) throw Error(`ANDROID_APP_PASSWORD debe tener ${shortest} caracteres o más: el archivo cifrado es público.`);
  const salt = randomBytes(16), iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', derive(password, salt), iv);
  const body = Buffer.concat([cipher.update(JSON.stringify(data)), cipher.final()]);
  return Object.fromEntries(Object.entries({ salt, iv, tag: cipher.getAuthTag(), data: body }).map(([name, value]) => [name, value.toString('base64')]));
}

export function unseal(sealed, password) {
  const { salt, iv, tag, data } = Object.fromEntries(Object.entries(sealed).map(([name, value]) => [name, Buffer.from(value, 'base64')]));
  try {
    const decipher = createDecipheriv('aes-256-gcm', derive(password, salt), iv, { authTagLength: 16 });
    decipher.setAuthTag(tag);
    return JSON.parse(Buffer.concat([decipher.update(data), decipher.final()]));
  } catch {
    throw Error('ANDROID_APP_PASSWORD no es la contraseña con la que se creó la firma. Vuelve a poner la original.');
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [, , action, target] = process.argv, password = (process.env.ANDROID_APP_PASSWORD ?? '').trim();
  const file = process.env.ANDROID_KEY_FILE || fileURLToPath(new URL('../../config/android-key.json', import.meta.url));
  try {
    if (action === 'create') {
      if (existsSync(file)) {
        unseal(JSON.parse(readFileSync(file, 'utf8')), password);
        console.log('La firma ya existe y la contraseña es la suya.');
      } else {
        const folder = mkdtempSync(join(tmpdir(), 'hab-key-')), path = join(folder, 'app.p12'), secret = randomBytes(24).toString('hex');
        try {
          execFileSync('keytool', ['-genkeypair', '-keystore', path, '-storetype', 'PKCS12', '-alias', alias, '-keyalg', 'RSA', '-keysize', '3072',
            '-validity', '18250', '-dname', 'CN=Have a Bite', '-storepass:env', 'HAB_KEY_SECRET'], { env: { ...process.env, HAB_KEY_SECRET: secret }, stdio: ['ignore', 'ignore', 'inherit'] });
          writeFileSync(file, JSON.stringify(seal({ keystore: readFileSync(path, 'base64'), password: secret }, password), null, 2) + '\n');
        } finally { rmSync(folder, { recursive: true, force: true }); }
        console.log('Firma creada.');
      }
    } else if (action === 'open' && target) {
      const key = unseal(JSON.parse(readFileSync(file, 'utf8')), password);
      writeFileSync(target, Buffer.from(key.keystore, 'base64'), { mode: 0o600 });
      process.stdout.write(key.password);
    } else throw Error('Uso: android-key.mjs create | open <destino>');
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
