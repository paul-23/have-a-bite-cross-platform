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

function setup({ release = manifest, blocked = [], downloaded = [], next = null, fail = false } = {}) {
  const events = [];
  let time = 0;
  const plugin = {
    async ready() { events.push('ready'); },
    async getNextBundle() { return { bundleId: next }; },
    async getBlockedBundles() { return { bundleIds: blocked }; },
    async getBundles() { return { bundleIds: downloaded }; },
    async downloadBundle(details) {
      events.push(details);
      if (fail) throw Error('No se pudo verificar el paquete.');
    },
    async setNextBundle({ bundleId }) { events.push('next:' + bundleId); next = bundleId; }
  };
  const request = async (url, options) => {
    assert.equal(url.href, origin + '/mobile-updates/v1/manifest.json');
    assert.equal(options.cache, 'no-store');
    assert.equal(options.credentials, 'omit');
    assert.equal(options.redirect, 'error');
    events.push('check');
    return { ok: true, json: async () => release };
  };
  return { events, advance: () => { time += 5 * 60_000; },
    updates: createMobileUpdates({ plugin, origin, build: localId, request, now: () => time }) };
}

test('la actualización verifica primero el arranque, descarga una vez y queda preparada sin recargar', async () => {
  const { events, advance, updates } = setup();
  const first = updates.check();
  assert.equal(updates.check(), first);
  await first;
  assert.deepEqual(events, ['ready', 'check', {
    bundleId: remoteId, checksum, signature: manifest.signature, url: origin + '/mobile-updates/v1/' + checksum + '.zip'
  }, 'next:' + remoteId]);
  await updates.check();
  assert.equal(events.length, 4);
  advance();
  await updates.check();
  assert.equal(events.at(-1), 'check');
  assert.equal(events.length, 5);
});

test('la actualización omite paquetes incompatibles, actuales o revertidos y conserva la versión si falla', async () => {
  const skipped = [
    { release: { ...manifest, version: 2 } }, { release: { ...manifest, checksum: '../file' } },
    { release: { ...manifest, signature: '' } }, { release: { ...manifest, bundleId: localId } },
    { blocked: [remoteId] }, { next: remoteId }
  ];
  for (const details of skipped) {
    const { events, updates } = setup(details);
    await updates.check();
    assert.deepEqual(events, ['ready', 'check']);
  }
  const cached = setup({ downloaded: [remoteId] });
  await cached.updates.check();
  assert.deepEqual(cached.events, ['ready', 'check', 'next:' + remoteId]);

  const failure = setup({ fail: true });
  await assert.rejects(failure.updates.check(), /verificar/);
  assert.equal(failure.events.some(event => typeof event === 'string' && event.startsWith('next:')), false);
});
