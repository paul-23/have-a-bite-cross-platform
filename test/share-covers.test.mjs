import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';
import { gameIds } from '../platform/games.js';
import { cover } from '../scripts/share-art.mjs';

test('El lobby y cada juego tienen portada propia, metadatos de diseño e ilustración', async () => {
  const versions = new Set();
  for (const id of ['lobby', ...gameIds]) {
    const { draw, title, lines, players, genre } = cover(id);
    assert.ok(title && players && genre, id);
    assert.equal(lines.length, 2);
    assert.match(draw('test'), /<g/, id);
    const bytes = await readFile(new URL('../link-site/previews/' + id + '.png', import.meta.url));
    const { width, height, format } = await sharp(bytes).metadata();
    assert.deepEqual([width, height, format], [1200, 630, 'png'], id);
    versions.add(createHash('sha256').update(bytes).digest('hex'));
  }
  assert.equal(versions.size, gameIds.length + 1);
});
