import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync, verify } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { unzipSync } from 'fflate';
import { buildMobileUpdate, nativeUpdateConfig } from '../scripts/mobile-update.mjs';
import { createMobileUpdates } from '../src/mobile-update.js';

const localId = 'a'.repeat(64), remoteId = 'b'.repeat(64), checksum = 'c'.repeat(64);
const origin = 'https://have-a-bite.example';
const manifest = { version: 1, bundleId: remoteId, checksum, signature: 'A'.repeat(342) + '==' };

test('el paquete es reproducible, incluye todos los archivos y se firma como espera el actualizador', async t => {
  const root = await mkdtemp(join(tmpdir(), 'hab-ota-test-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const privateValue = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const publicValue = publicKey.export({ type: 'spki', format: 'pem' });
  const encode = value => Buffer.from(value).toString('base64');
  const output = join(root, 'mobile-updates');
  const config = 'window.HAB_SERVER_ORIGIN = "https://have-a-bite.example";';
  for (const name of ['server', 'native', 'repeat']) {
    await mkdir(join(root, name));
    await writeFile(join(root, name, 'index.html'), '<title>Have a Bite</title>');
    await writeFile(join(root, name, 'config.js'), config);
  }
  const mobile = nativeUpdateConfig(encode(publicValue));
  assert.equal(mobile.publicKey, publicValue);
  assert.throws(() => nativeUpdateConfig(encode(privateValue)), /HAB_OTA_PUBLIC_KEY/);
  const release = await buildMobileUpdate(join(root, 'server'), output, { privateKey: encode(privateValue), publicKey: '' });
  const copy = await buildMobileUpdate(join(root, 'repeat'), output, { privateKey: encode(privateValue), publicKey: '' });
  assert.deepEqual(copy, release);
  const archive = await readFile(join(output, 'v1', release.checksum + '.zip'));
  assert.equal(createHash('sha256').update(archive).digest('hex'), release.checksum);
  const signature = Buffer.from(release.signature, 'base64');
  assert.equal(verify('sha256', archive, publicKey, signature), true);
  assert.equal(verify('sha256', Buffer.concat([archive, Buffer.from('modificado')]), publicKey, signature), false);
  const files = unzipSync(archive);
  assert.deepEqual(Object.keys(files), ['config.js', 'index.html']);
  const serverConfig = Buffer.from(files['config.js']).toString();
  assert.ok(serverConfig.includes(release.bundleId));
  assert.ok(!serverConfig.includes('KEY-----'));
  assert.equal(await buildMobileUpdate(join(root, 'native'), output, { privateKey: '', publicKey: encode(publicValue) }), null);
  assert.equal(await readFile(join(root, 'native', 'config.js'), 'utf8'), serverConfig);
  await assert.rejects(readFile(join(output, 'v1', 'manifest.json')), { code: 'ENOENT' });
});

function setup({ release = manifest, blocked = [], downloaded = [], next = null, fail = false, beforeInstall, versionCode = '7' } = {}) {
  const events = [];
  let time = 0, idle = true, reloadError;
  const plugin = {
    async ready() { events.push('ready'); },
    async getVersionCode() { return { versionCode }; },
    async getNextBundle() { return { bundleId: next }; },
    async getBlockedBundles() { return { bundleIds: blocked }; },
    async getBundles() { return { bundleIds: downloaded }; },
    async downloadBundle(details) {
      events.push(details);
      if (fail) throw Error('No se pudo verificar el paquete.');
      await beforeInstall?.();
    },
    async setNextBundle({ bundleId }) { events.push('next:' + bundleId); next = bundleId; },
    async reload() {
      events.push('reload');
      if (reloadError) throw reloadError;
    }
  };
  const request = async (url, options) => {
    assert.equal(url.href, origin + '/mobile-updates/v1/manifest.json');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    events.push('check');
    return { ok: true, json: async () => release };
  };
  return {
    events, setIdle: value => { idle = value; }, failReload: error => { reloadError = error; },
    updates: createMobileUpdates({ plugin, origin, build: localId, request, now: () => time, canReload: () => idle })
  };
}

test('la actualización verifica el arranque, descarga una vez y recarga el lobby', async () => {
  const { events, updates } = setup();
  const first = updates.check();
  assert.equal(updates.check(), first);
  await first;
  assert.deepEqual(events, ['ready', 'check', {
    bundleId: remoteId, checksum, signature: manifest.signature, url: origin + '/mobile-updates/v1/' + checksum + '.zip'
  }, 'next:' + remoteId, 'reload']);
  await updates.check();
  assert.equal(events.length, 5);
});

test('la actualización espera si se abre una partida durante la descarga y se aplica al volver', async () => {
  let resumeDownload, downloadStarted;
  const started = new Promise(resolve => { downloadStarted = resolve; });
  const slow = new Promise(resolve => { resumeDownload = resolve; });
  const fixture = setup({ beforeInstall: () => { downloadStarted(); return slow; } });
  const checking = fixture.updates.check();
  await started;
  fixture.setIdle(false);
  resumeDownload();
  await checking;
  assert.equal(fixture.events.at(-1), 'next:' + remoteId);
  await fixture.updates.check();
  assert.equal(fixture.events.includes('reload'), false);
  fixture.setIdle(true);
  await Promise.all([fixture.updates.check(), fixture.updates.check()]);
  assert.equal(fixture.events.filter(event => event === 'check').length, 1);
  assert.equal(fixture.events.filter(event => event === 'reload').length, 1);
});

test('aplica una actualización preparada y puede reintentar si la recarga falla', async () => {
  const fixture = setup({ next: remoteId });
  fixture.failReload(Error('Recarga interrumpida.'));
  await assert.rejects(fixture.updates.check(), /interrumpida/);
  fixture.failReload(null);
  await fixture.updates.check();
  assert.deepEqual(fixture.events, ['ready', 'check', 'reload', 'reload']);
});

test('volver al primer plano permite comprobar de nuevo aunque el último chequeo sea reciente', async () => {
  const { events, updates } = setup({ release: { ...manifest, bundleId: localId } });
  await updates.check();
  await updates.check();
  await updates.check(true);
  assert.deepEqual(events, ['ready', 'check', 'check']);
});

test('la actualización omite paquetes incompatibles, actuales o revertidos y conserva la versión si falla', async () => {
  const skipped = [
    { release: { ...manifest, version: 2 } }, { release: { ...manifest, checksum: '../file' } },
    { release: { ...manifest, signature: '' } }, { release: { ...manifest, bundleId: localId } },
    { blocked: [remoteId], next: remoteId }
  ];
  for (const details of skipped) {
    const { events, updates } = setup(details);
    await updates.check();
    assert.deepEqual(events, ['ready', 'check']);
  }
  const cached = setup({ downloaded: [remoteId] });
  await cached.updates.check();
  assert.deepEqual(cached.events, ['ready', 'check', 'next:' + remoteId, 'reload']);

  const failure = setup({ fail: true });
  await assert.rejects(failure.updates.check(), /verificar/);
  assert.equal(failure.events.some(event => typeof event === 'string' && event.startsWith('next:')), false);
  assert.equal(failure.events.includes('reload'), false);
});

test('un paquete que exige una app nativa más reciente no se descarga en versiones antiguas', async () => {
  const old = setup({ release: { ...manifest, minNativeBuild: 8 }, versionCode: '7' });
  await old.updates.check();
  assert.deepEqual(old.events, ['ready', 'check']);
  const current = setup({ release: { ...manifest, minNativeBuild: 8 }, versionCode: '8' });
  await current.updates.check();
  assert.ok(current.events.some(event => event.bundleId === remoteId));
});

test('desde Ajustes se descarga sin recargar y se aplica al pedirlo', async () => {
  const app = { version: '9.9' }, steps = [], fixture = setup({ release: { ...manifest, app } });
  fixture.setIdle(false);
  assert.deepEqual(await fixture.updates.prepare(step => steps.push(step)), { state: 'ready', app, installed: 7 });
  assert.deepEqual(steps, ['downloading']);
  assert.equal(fixture.events.includes('reload'), false);
  await fixture.updates.apply();
  assert.equal(fixture.events.at(-1), 'reload');
  assert.equal((await setup({ release: { ...manifest, bundleId: localId } }).updates.prepare()).state, 'current');
  assert.equal((await setup({ release: { ...manifest, minNativeBuild: 8 } }).updates.prepare()).state, 'blocked');
  assert.equal((await setup({ release: { version: 2 } }).updates.prepare()).state, 'offline');
  await assert.rejects(setup({ fail: true }).updates.prepare(), /verificar/);
});
