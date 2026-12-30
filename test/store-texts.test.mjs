import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gameIds, titles } from '../platform/games.js';
import { modeIds } from '../src/bite-party/catalog.js';

test('los textos de las tiendas caben en su casilla y nombran todos los juegos', () => {
  const [, ...languages] = readFileSync(new URL('../docs/tiendas/textos.md', import.meta.url), 'utf8').split(/^## /m);
  assert.equal(languages.length, 3);
  for (const section of languages) {
    const [head, ...fields] = section.split(/^### /m), language = head.trim();
    assert.equal(fields.length, 7, language);
    for (const field of fields) {
      const [title, ...rest] = field.split('\n'), text = rest.join('\n').trim(), limit = Number(/\((\d+)\)/.exec(title)[1]);
      assert.ok(text && [...text].length <= limit, `${language} · ${title}: ${[...text].length}`);
      // El número de juegos es el de verdad en cada sitio donde se dice.
      for (const [, count] of text.matchAll(/(\d+) (?:juegos|jocs|games|JUEGOS|JOCS|GAMES|card, word)/g)) assert.equal(Number(count), gameIds.length, `${language} · ${title}`);
      for (const [, count] of text.matchAll(/(\d+) mini/g)) assert.equal(Number(count), modeIds.length);
    }
    const description = fields.find(field => field.startsWith('Descripción (')), names = Object.fromEntries(gameIds.map(id => [id, titles[id]]));
    names.spark = 'Tripulación';
    for (const id of gameIds) assert.ok(description.includes(names[id]), `${language}: falta ${names[id]}`);
  }
});
