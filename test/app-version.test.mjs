import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createAppVersion, installedApp } from '../src/app-version.js';
import { buildNumber, nextRelease } from '../scripts/release/app-release.mjs';
import { seal, unseal } from '../scripts/release/android-key.mjs';

const current = JSON.parse(await readFile(new URL('../config/app-release.json', import.meta.url), 'utf8'));
const details = { size: 5, sha256: 'a'.repeat(64) };
const key = 'AA:BB', stable = nextRelease(current, { tag: 'v2.6', ...details, key, changed: platform => platform === 'android' });

test('los números de compilación suben con la versión y no se confunden con los de las tiendas', () => {
  const tags = ['v2.3.3', 'v2.4', 'v2.6', 'v2.6.1', 'v2.10', 'v3.0'], numbers = tags.map(buildNumber);
  assert.deepEqual(numbers, [...numbers].sort((a, b) => a - b));
  assert.ok(numbers[0] >= 1_000_000 && numbers.at(-1) < 2 ** 31);
  for (const bad of ['2.6', 'v2', 'v0.1', 'v2.6-beta', 'v2.100']) assert.throws(() => buildNumber(bad));
});

test('solo pide instalar una app nueva cuando ha cambiado por dentro', () => {
  assert.equal(stable.android.needed, 2_060_000);
  assert.equal(stable.ios.needed, current.ios.needed);
  const same = nextRelease(stable, { tag: 'v2.7', ...details, key, changed: () => false });
  assert.equal(same.android.needed, 2_060_000);
  assert.equal(same.android.keySince, 2_060_000);
  assert.match(same.android.url, /\/v2\.7\/AndroidHaveABite\.apk$/);

  assert.equal(installedApp(2, current, 'android'), null);
  assert.equal(installedApp(2, stable, 'ios'), null);
  assert.equal(installedApp(2_060_000, same, 'android'), null);
  const old = installedApp(2, stable, 'android');
  assert.deepEqual([old.version, old.installed, old.over], ['2.6', '', false]);
  // Misma firma: se instala encima.
  const later = nextRelease(same, { tag: 'v2.8', ...details, key, changed: () => true });
  const next = installedApp(2_060_000, later, 'android');
  assert.deepEqual([next.version, next.installed, next.over], ['2.8', '2.6', true]);
  // Las apps de una tienda y las fichas con otra dirección no ofrecen nada.
  assert.equal(installedApp(41, later, 'android'), null);
  assert.equal(installedApp(NaN, later, 'android'), null);
  assert.equal(installedApp(2, { ...later, android: { ...later.android, url: 'https://otro.example/app.apk' } }, 'android'), null);
});

test('la web sabe si tiene la última versión y recarga', async () => {
  let reloaded = 0, latest = 'x';
  const version = createAppVersion({ webBuild: 'x', release: { version: '2.5' }, code: 'f'.repeat(64), reload: () => reloaded++, request: async () => ({ ok: true, json: async () => ({ version: latest }) }) });
  await version.check();
  assert.deepEqual([version.info().state, version.info().version, version.info().code], ['current', '2.5', 'fffffff']);
  latest = 'y';
  await version.check();
  assert.equal(version.info().state, 'ready');
  await version.act();
  assert.equal(reloaded, 1);
  const offline = createAppVersion({ webBuild: 'x', request: async () => { throw Error(); } });
  await offline.check();
  assert.equal(offline.info().state, 'offline');
  const local = createAppVersion({});
  await local.check();
  assert.equal(local.info().state, 'unknown');
});

test('la app aplica primero los cambios que llegan solos y luego ofrece la app nueva', async () => {
  const later = nextRelease(stable, { tag: 'v2.8', ...details, key, changed: () => true });
  const opened = [], applied = [], asked = [], seen = [];
  let state = 'ready', installed = 2_060_000, fail = false;
  const version = createAppVersion({
    native: true, platform: 'android', release: { version: '2.8' }, open: url => opened.push(url),
    updater: { prepare: async tell => { tell('downloading'); return { state, app: later, installed }; }, apply: async () => applied.push(1) },
    installer: { async install(app, progress) { asked.push(app); progress(.5); if (fail) throw Error(); } }
  });
  const stop = version.subscribe(info => seen.push([info.state, info.progress]));
  await version.check();
  assert.deepEqual(seen.map(([name]) => name), ['checking', 'checking', 'downloading', 'ready']);
  await version.act();
  assert.equal(applied.length, 1);
  state = 'current';
  await version.check();
  assert.deepEqual([version.info().state, version.info().version], ['app', '2.6']);
  seen.length = 0;
  await version.act();
  assert.deepEqual(seen, [['installing', 0], ['installing', .5], ['app', null]]);
  assert.deepEqual(asked, [{ url: later.android.url, sha256: details.sha256 }]);
  fail = true;
  await version.act();
  assert.deepEqual(opened, [later.android.url]);
  // Con otra firma no se intenta instalar encima.
  installed = 2;
  await version.check();
  await version.act();
  assert.equal(asked.length, 2);
  assert.equal(opened.length, 2);
  stop();
});

test('la firma de Android se guarda cifrada y solo se abre con su contraseña', () => {
  const password = 'una contraseña bien larga', sealed = seal({ keystore: 'YQ==', password: 'x' }, password);
  assert.deepEqual(unseal(sealed, password), { keystore: 'YQ==', password: 'x' });
  assert.throws(() => unseal(sealed, password + '.'), /no es la contraseña/);
  assert.throws(() => seal({}, 'corta'), /20 caracteres/);
});
