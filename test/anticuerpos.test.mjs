import test from 'node:test';
import assert from 'node:assert/strict';
import { back, colors, draw, face, specials } from '../src/organos/art.js';
import { cardName, chips, effects, outcome } from '../src/organos/pieces.js';
import { news } from '../src/organos/news.js';
import { organPage } from '../scripts/organ-art.mjs';
import { classicCards } from '../scripts/classic-cards.mjs';
import { createGames } from '../platform/games.js';
import engine from '../platform/engines/organos/game.js';
import messages from '../src/i18n/ui.json' with { type: 'json' };
import { readFile } from 'node:fs/promises';

const kinds = [...['organ', 'virus', 'medicine'].flatMap(type => colors.map(color => ({ type, color }))), ...specials.map(type => ({ type, color: 'purple' }))];

test('Anticuerpos: cada carta del mazo tiene su dibujo y su nombre, en los tres idiomas', () => {
  const drawn = new Set(kinds.map(card => card.type + card.color));
  for (const { type, color } of engine.deck()) assert.ok(drawn.has(type + color), type + color);
  assert.equal(new Set(kinds.map(card => face(card, 'Nombre'))).size, kinds.length);
  for (const card of kinds) {
    assert.doesNotMatch(draw('x', () => face(card, cardName(card))), /undefined|NaN/);
    assert.equal(messages[cardName(card)]?.length, 2, cardName(card));
  }
  for (const text of [...Object.values(effects), ...Object.values(chips)]) assert.equal(messages[text]?.length, 2, text);
  assert.doesNotMatch(draw('x', back), /undefined|NaN/);
});

test('Anticuerpos: los dibujos de una misma página no se pisan los degradados', async () => {
  const page = organPage(await readFile(new URL('../src/organos/index.html', import.meta.url), 'utf8')) + classicCards.organos.art;
  assert.doesNotMatch(page, /data-(card|art)=/);
  const ids = [...page.matchAll(/ id="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(ids).size, ids.length);
  const wanted = [...page.matchAll(/url\(#([^)]+)\)/g)].map(match => match[1]);
  assert.ok(wanted.length > 20);
  for (const id of wanted) assert.ok(ids.includes(id), id);
});

test('Anticuerpos: partidas al azar cuentan cada jugada y todas las pantallas saben explicarla', () => {
  const told = new Set();
  for (let match = 0; match < 60; match++) {
    const { game } = { game: createGames().organos }, players = Array.from({ length: 2 + match % 5 }, (_, i) => ({ id: 'p' + i, name: 'J' + i, online: true, hand: [], body: [] }));
    const room = { code: 'ABC234', host: 'p0', players, phase: 'lobby' };
    engine.start(room);
    for (let step = 0; step < 900 && room.phase === 'play'; step++) {
      const player = players[room.turn], state = game.state(room, player), plays = player.hand.filter(card => state.options[card.id].length);
      const before = room.seq;
      if (plays.length && step % 7) {
        const card = plays[step % plays.length], options = state.options[card.id];
        const index = (step * 5) % options.length;
        if (['virus', 'medicine'].includes(card.type)) {
          const { a } = options[index], organ = players.find(item => item.id === a.player).body.find(item => item.id === a.organ), expected = outcome(card.type, organ);
          engine.play(room, player, card.id, index);
          assert.equal(room.last.effect, expected);
        } else engine.play(room, player, card.id, index);
      } else engine.discard(room, player, player.hand.slice(0, 1 + step % 3).map(card => card.id));
      assert.equal(room.seq, before + 1);
      told.add(room.last.effect);
      for (const viewer of players) {
        const view = game.state(room, viewer), text = news(view);
        assert.ok(text && !/[{}]|undefined/.test(text), room.last.effect + ': ' + text);
        // Lo que se cuenta de una jugada nunca enseña cartas que los demás no han visto.
        if (view.last.effect === 'discard') assert.deepEqual(Object.keys(view.last).sort(), ['by', 'count', 'effect', 'skipped']);
      }
      const cards = [...room.deck, ...room.discard, ...players.flatMap(item => [...item.hand, ...item.body, ...item.body.flatMap(organ => organ.layers)])];
      assert.equal(new Set(cards.map(card => card.id)).size, 68);
    }
  }
  assert.deepEqual([...told].sort(), ['beds', 'cure', 'destroy', 'discard', 'immune', 'infect', 'place', 'quarantine', 'sneeze', 'steal', 'swap', 'unvaccine', 'vaccine']);
});
