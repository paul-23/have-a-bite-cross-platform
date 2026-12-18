import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';
import { buildAppIcons } from '../scripts/app-icons.mjs';
import { appIcons, iconPaths, resolveIcon } from '../src/app-icons.js';

test('La marca sigue el calendario de eventos hasta fijar un icono en el dispositivo', () => {
  for (const [day, expected] of Object.entries({
    '01-06': 'winter', '01-07': 'classic', '06-21': 'summer', '09-23': 'classic',
    '10-31': 'halloween', '11-30': 'classic', '12-01': 'winter'
  })) {
    const date = new Date('2026-' + day + 'T12:00Z');
    for (const value of [null, 'auto', '../x', 'constructor', ['winter']]) {
      assert.deepEqual(resolveIcon(value, date), { id: expected, automatic: true });
    }
    for (const id of Object.keys(appIcons)) {
      assert.deepEqual(resolveIcon(id, date), { id, automatic: false });
    }
  }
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
