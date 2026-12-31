import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveLanguage } from '../src/i18n/language.js';
import { noticeText } from '../src/i18n/notice.js';
import { ui, localCard, localizeState } from '../platform/language.js';
import { clues, axes } from '../platform/party/decks.js';
import { normalize } from '../platform/party/rules.js';
import { headlines } from '../platform/party/fake-news-headlines.js';
import { partyCatalog } from '../src/party/catalog.js';
import { quiz } from '../platform/bite-party/challenge-cards.js';
import deck from '../platform/engines/frases/cards.json' with { type: 'json' };
import cards from '../platform/engines/frases/translations.json' with { type: 'json' };
import messages from '../src/i18n/ui.json' with { type: 'json' };
import translations from '../platform/translations.json' with { type: 'json' };

test('el idioma manual prevalece sobre la región y el automático usa castellano como respaldo', () => {
  for (const [device, locale] of [['CA-es', 'ca'], ['ca_AD', 'ca'], ['en-GB', 'en'], ['es-MX', 'es'], ['fr', 'es'], [null, 'es']]) {
    assert.equal(resolveLanguage('auto', device), locale);
    assert.equal(resolveLanguage('invalid', device), locale);
    for (const saved of ['es', 'ca', 'en']) assert.equal(resolveLanguage(saved, device), saved);
  }
  assert.equal(ui('ca')('  Ajustes '), '  Ajustos ');
  assert.equal(ui('en')('Unknown'), 'Unknown');
  assert.equal(noticeText('Perfil te invita a Órbita', ui('en')), 'Perfil invited you to play Órbita');
  assert.equal(noticeText('Amigos quiere añadirte como amigo.', ui('ca')), 'Amigos et vol afegir com a amic.');
});

test('las traducciones de la vista no alteran las respuestas ni la partida compartida', () => {
  const result = { heading: 'Perfil', chart: [{ label: 'Sí' }] };
  const state = { result, mode: 'never', options: ['Sí', 'No'], players: [{ name: 'Perfil' }] };
  localizeState(state, 'en');
  assert.deepEqual(state.options, ['Yes', 'No']);
  assert.equal(state.result.chart[0].label, 'Yes');
  assert.equal(result.chart[0].label, 'Sí');
  assert.equal(state.players[0].name, 'Perfil');
  assert.doesNotThrow(() => localizeState({ mode: 'identity', phase: 'lobby' }, 'ca'));
});

test('los tres catálogos incluyen ambas variantes y el juego de frases mantiene todos los huecos', () => {
  for (const dictionary of [messages, translations, cards]) {
    for (const [key, variants] of Object.entries(dictionary)) {
      assert.equal(variants.length, 2, key);
      for (const variant of variants) assert.ok(variant.trim(), key);
    }
  }
  for (const { text } of [...deck.black, ...deck.white]) {
    assert.ok(cards[text], text);
    for (const variant of cards[text]) {
      assert.equal(variant.split('________').length, text.split('________').length, text);
    }
  }
});

test('la portada de cada juego tiene traducido su género, solo y junto a los jugadores', () => {
  for (const { players, genre } of Object.values(partyCatalog)) {
    for (const text of [players, genre, players + ' · ' + genre]) assert.ok(messages[text], text);
  }
});

test('cada traducción conserva los huecos que rellena la app', () => {
  const gaps = text => (text.match(/\{\w+\}/g) ?? []).sort().join();
  assert.deepEqual(Object.entries(messages).filter(([key, variants]) => variants.some(variant => gaps(variant) !== gaps(key))).map(([key]) => key), []);
});

test('las claves de traducción no llevan espacios sobrantes: no se encontrarían nunca', () => {
  assert.deepEqual(Object.keys(messages).filter(key => key !== key.trim().replace(/\s+/gu, ' ')), []);
});

for (const language of ['ca', 'en']) test('los mazos localizados siguen siendo jugables en ' + language, () => {
  const unique = values => assert.equal(new Set(values.map(value => normalize(value) || value)).size, values.length, values.join(' / '));
  for (const [target, , blocked] of localCard({ language }, clues)) unique([target, ...blocked]);
  for (const pair of localCard({ language }, axes)) unique(pair);
  for (const card of localCard({ language }, quiz)) unique(card.options);
  for (const card of localCard({ language }, headlines)) {
    assert.equal(card.headline.split('___').length, 2, card.headline);
    unique([card.truth, ...card.decoys]);
  }
});
