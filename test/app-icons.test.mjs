import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { buildAppIcons } from '../scripts/app-icons.mjs';
import { appIcons, iconPaths, resolveIcon, installAppIcons } from '../src/app-icons.js';

test('La marca sigue el calendario de eventos hasta fijar un icono en el dispositivo', () => {
  for (const [day, expected] of Object.entries({
    '01-06': 'winter', '01-07': 'classic', '06-21': 'summer', '09-23': 'classic',
    '10-31': 'halloween', '11-30': 'classic', '12-01': 'winter'
  })) {
    const date = new Date('2026-' + day + 'T12:00Z');
    for (const value of [null, 'auto', '../x', 'constructor', ['winter']]) {
      assert.deepEqual(resolveIcon(value, {}, date), { id: expected, mark: expected, automatic: true });
    }
    for (const id of Object.keys(appIcons)) {
      assert.deepEqual(resolveIcon(id, { brand: { web: 'bite', mobile: 'cards' } }, date), { id, mark: id, automatic: false });
    }
  }
  // Lo que decide la administración: un diseño fijo, una imagen propia o temporadas con otras fechas.
  const winter = new Date('2026-12-24T12:00Z'), pick = settings => resolveIcon(null, settings, winter);
  assert.deepEqual(pick({ brand: { web: 'bite', mobile: 'auto' } }), { id: 'winter', mark: 'bite', automatic: true });
  assert.deepEqual(pick({ brand: { web: 'custom', mobile: 'custom', image: 'abc' } }), { id: 'custom', mark: 'custom', automatic: true });
  assert.equal(pick({ brand: { web: 'custom', mobile: 'custom', image: null } }).id, 'winter');
  assert.equal(pick({ seasons: [] }).id, 'classic');
});

test('Todos los diseños mantienen la misma aplicación web y respetan la máscara circular', async t => {
  const output = await mkdtemp(join(tmpdir(), 'hab-icons-'));
  t.after(() => rm(output, { recursive: true, force: true }));
  await buildAppIcons('src', output);
  for (const [id, { maskScale = .70 }] of Object.entries(appIcons)) {
    const paths = iconPaths(id);
    const manifest = JSON.parse(await readFile(join(output, paths.manifest), 'utf8'));
    assert.deepEqual([manifest.id, manifest.scope, manifest.start_url], ['/', '/', '/']);
    assert.deepEqual(manifest.icons.map(icon => icon.src), [paths.small, paths.large, paths.maskable]);
    assert.equal(manifest.icons[2].purpose, 'maskable');
    for (const icon of manifest.icons) {
      const png = await sharp(join(output, icon.src)).metadata();
      assert.equal(png.format, 'png');
      assert.equal(png.width + 'x' + png.height, icon.sizes);
      assert.equal(png.hasAlpha, false);
    }
    const alpha = await sharp(join(output, paths.mark), { density: 288 }).extractChannel('alpha').raw().toBuffer();
    let radius = 0;
    for (let i = 0; i < alpha.length; i++) {
      if (alpha[i]) radius = Math.max(radius, Math.hypot(i % 512 - 255.5, Math.floor(i / 512) - 255.5));
    }
    assert.ok(radius > 0 && radius * maskScale <= 512 * .4, id);
  }
});

test('Solo las cuentas pueden elegir icono, se migra Michi y un fallo nativo recupera la selección', async t => {
  const links = {};
  globalThis.window = new EventTarget();
  globalThis.document = Object.assign(new EventTarget(), {
    documentElement: { style: { setProperty() {} } },
    querySelector(selector) { return links[selector] = {}; }
  });
  t.after(() => { delete globalThis.window; delete globalThis.document; });
  const calls = [];
  const launcher = { async apply({ id }) {
    calls.push(id);
    if (id === 'cards') throw Error('OS rejected');
  } };
  const client = new Map([['appIcon', 'michi']]);
  const controller = installAppIcons(client, launcher);
  assert.equal(await controller.select('bite'), false);
  assert.equal(controller.current.automatic, true);
  assert.deepEqual(calls, []);
  client.set('profile', { id: 'one', token: 'example' });
  controller.refresh();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(controller.current.id, 'bite');
  assert.equal(await controller.select('classic'), true);
  assert.equal(await controller.select('unknown'), false);
  await assert.rejects(controller.select('cards'), /OS rejected/);
  assert.equal(controller.current.id, 'classic');
  assert.equal(links['link[rel="icon"]'].href, '/favicon.svg');
  assert.equal(client.get('appIcon:one'), 'classic');
  client.delete('profile');
  controller.refresh();
  assert.equal(controller.current.automatic, true);
  assert.equal(await controller.select('winter'), false);
  client.set('profile', { id: 'two', token: 'other' });
  controller.refresh();
  assert.equal(controller.current.automatic, true);
  assert.deepEqual(calls, ['bite', 'classic', 'cards']);
});

test('El catálogo de Xcode y los alias de Android cubren los mismos diseños que el selector', async () => {
  const ios = 'ios/App/App/Assets.xcassets/';
  const project = await readFile('ios/App/App.xcodeproj/project.pbxproj', 'utf8');
  const android = 'android/app/src/main/';
  const xml = await readFile(android + 'AndroidManifest.xml', 'utf8');
  const aliases = [...xml.matchAll(/<activity-alias\s+([\s\S]*?)<\/activity-alias>/g)].map(match => match[1]);
  assert.equal(aliases.length, Object.keys(appIcons).length);
  assert.equal(aliases.filter(alias => alias.includes('android:enabled="true"')).length, 1);
  assert.ok(!xml.split('</activity>')[0].includes('android.intent.category.LAUNCHER'));
  for (const id of Object.keys(appIcons)) {
    const alias = aliases.find(item => item.includes('android:name=".icon.' + id + '"'));
    assert.ok(alias.includes('android:targetActivity=".MainActivity"'));
    assert.ok(alias.includes('android.intent.category.LAUNCHER'));
    assert.equal(alias.includes('android:enabled="true"'), id === 'classic');
    if (id === 'classic') continue;
    assert.ok(alias.includes('@mipmap/ic_bite_' + id + '"'));
    const adaptive = await readFile(android + 'res/mipmap-anydpi-v26/ic_bite_' + id + '.xml', 'utf8');
    assert.ok(adaptive.includes('@mipmap/ic_bite_' + id + '_layer'));
    for (const [suffix, size] of [['', 192], ['_layer', 432]]) {
      const file = android + 'res/mipmap-xxxhdpi/ic_bite_' + id + suffix + '.png';
      assert.equal((await sharp(file).metadata()).width, size);
    }
    const name = 'Bite_' + id;
    assert.equal(project.split('\n').filter(line => line.includes('ALTERNATE_APPICON_NAMES') && line.includes(name)).length, 2);
    const dir = ios + name + '.appiconset/';
    const catalog = JSON.parse(await readFile(dir + 'Contents.json', 'utf8'));
    const png = await sharp(dir + catalog.images[0].filename).metadata();
    assert.deepEqual([png.width, png.height, png.hasAlpha], [1024, 1024, false]);
  }
});
