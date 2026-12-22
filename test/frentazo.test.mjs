import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { guessMatches } from '../platform/party/frentazo.js';
import { characters } from '../platform/party/frentazo-cards.js';
import { categories, categoryIds } from '../src/frentazo/categories.js';
import { normalize } from '../platform/party/rules.js';

function play(count = 3, settings = { categories: categoryIds, rounds: 2 }) {
  const game = createGames().frentazo;
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, i) => game.joinRoom(room, { name: 'Amigo ' + i }).p)];
  room.match = { id: 'prueba' };
  const act = (who, action, data = {}) => game.actions[action](room, who, { match: room.match.id, round: room.round, rev: room.rev, ...data });
  act(host, 'configure', settings);
  act(host, 'start');
  const actor = () => players.find(p => p.id === room.order[room.turn]);
  const card = p => characters.find(c => c.id === room.cards[p.id]);
  return { game, room, players, act, actor, card, view: p => game.state(room, p) };
}

test('Frentazo tiene más de 200 personajes completos en tres idiomas, sin pistas que destapen el nombre', () => {
  assert.ok(characters.length >= 200);
  assert.equal(new Set(characters.map(c => c.id)).size, characters.length);
  for (const id of categoryIds) assert.ok(characters.filter(c => c.cat === id).length >= 15, id);
  for (const c of characters) {
    assert.ok(categories[c.cat], c.id);
    for (const language of ['es', 'ca', 'en']) {
      assert.ok(c.name[language] && c.desc[language].length > 20, c.id + ' ' + language);
      assert.equal(c.hints[language].length, 2, c.id);
      for (const hint of c.hints[language]) {
        for (const name of new Set(Object.values(c.name))) {
          for (const word of normalize(name).split(' ').filter(w => w.length > 3)) {
            assert.ok(!normalize(hint).split(' ').includes(word), c.id + ': «' + hint + '» delata ' + word);
          }
        }
      }
    }
  }
});

test('adivinar acepta nombres, alias, apellidos y erratas, pero no a otro famoso', () => {
  const find = id => characters.find(c => c.id === id);
  for (const [id, text] of [['lionel-messi', 'soy Messi'], ['taylor-swift', 'Taylor Swif'], ['eleven', 'Once'],
    ['bob-esponja', 'SpongeBob'], ['cristiano-ronaldo', 'CR7'], ['jon-nieve', 'Jon Snow'], ['batman', "I'm Batman"],
    ['bad-bunny', '¿Es Bad Bunny?'], ['miercoles-addams', 'Wednesday']]) assert.ok(guessMatches(find(id), text), text);
  for (const [id, text] of [['lionel-messi', 'Ronaldo'], ['harry-potter', 'Harry Styles'], ['bad-bunny', 'Bad Gyal'],
    ['rauw-alejandro', 'Alejandro Sanz'], ['mario', 'Luigi'], ['shakira', '']]) assert.ok(!guessMatches(find(id), text), text);
  for (const c of characters) for (const name of Object.values(c.name)) assert.ok(guessMatches(c, name), name);
});

test('cada persona ve los personajes de los demás pero nunca el suyo, y solo los tipos elegidos', () => {
  const { players, view, room } = play(4, { categories: ['deporte', 'gaming'], rounds: 1 });
  assert.equal(new Set(Object.values(room.cards)).size, 4);
  for (const p of players) {
    const s = view(p);
    assert.equal(s.cards.find(c => c.id === p.id).character, null);
    assert.ok(s.cards.filter(c => c.id !== p.id).every(c => ['deporte', 'gaming'].includes(c.character.cat)));
    assert.ok(['deporte', 'gaming'].includes(s.secret.cat));
    assert.equal(JSON.stringify(s).includes(characters.find(c => c.id === room.cards[p.id]).desc.es), false);
    assert.match(s.cards.find(c => c.id !== p.id).character.wiki, /^https:\/\/es\.wikipedia\.org\//);
  }
});

test('preguntas: el sí deja seguir, el no obliga a adivinar; las respuestas llegan a la vez', () => {
  const { actor, act, players, view, room } = play(3);
  const asking = actor();
  const others = players.filter(p => p !== asking);
  assert.throws(() => act(others[0], 'ask', { text: '¿Canto?' }), /turno/);
  act(asking, 'ask', { text: '¿Soy real?' });
  const q = room.question.id;
  assert.throws(() => act(asking, 'answer', { q, value: 'yes' }), /propia/);
  const stale = room.rev;
  act(others[0], 'answer', { q, value: 'yes' });
  act(others[1], 'answer', { q, value: 'yes', rev: stale });
  assert.equal(view(asking).canAsk, true);
  act(asking, 'ask', {});
  assert.equal(view(others[0]).question.text, '');
  act(others[0], 'answer', { q: room.question.id, value: 'no' });
  act(others[1], 'answer', { q: room.question.id, value: 'maybe' });
  assert.equal(view(asking).canAsk, false);
  assert.throws(() => act(asking, 'ask', { text: 'Otra' }), /adivinar o pasar/);
  act(asking, 'pass');
  assert.notEqual(actor(), asking);
  assert.equal(room.question, null);
});

test('acertar puntúa por orden menos las pistas; fallar o rendirse pasa el turno y la partida avanza de ronda', () => {
  const { actor, act, card, players, view, room } = play(3);
  const first = actor();
  act(first, 'hint');
  assert.equal(view(first).secret.hints.length, 1);
  act(first, 'guess', { text: card(first).name.en });
  assert.deepEqual(room.done[first.id], { points: 2, rank: 1 });
  assert.equal(view(first).secret, null);
  assert.equal(view(first).cards.find(c => c.id === first.id).character.name, card(first).name.es);
  const second = actor();
  act(second, 'guess', { text: 'Nadie en absoluto' });
  assert.equal(room.last.type, 'miss');
  assert.notEqual(actor(), second);
  const third = players.find(p => p !== first && p !== second);
  act(third, 'giveUp');
  assert.equal(room.done[third.id].gaveUp, true);
  while (actor() !== second) act(actor(), 'pass');
  act(second, 'guess', { text: card(second).name.es });
  assert.equal(room.done[second.id].points, 1);
  assert.equal(room.phase, 'result');
  assert.deepEqual(players.map(p => p.score), players.map(p => p === first ? 2 : p === second ? 1 : 0));
  const used = Object.values(room.cards);
  act(players[0], 'next');
  assert.equal(room.round, 2);
  assert.ok(Object.values(room.cards).every(id => !used.includes(id)), 'no se repiten personajes entre rondas');
  for (const p of players) if (!room.done[p.id]) act(p, 'giveUp');
  assert.equal(room.phase, 'finished');
});

test('si alguien se va, la ronda sigue con el resto y el turno no se pierde', () => {
  const { game, room, players, actor, act } = play(3);
  const leaving = actor();
  game.remove(room, leaving);
  assert.equal(room.phase, 'play');
  assert.equal(room.order.length, 2);
  assert.ok(players.filter(p => p !== leaving).includes(actor()));
  act(actor(), 'pass');
  assert.equal(room.phase, 'play');
  game.remove(room, actor());
  assert.equal(room.phase, 'finished');
});

test('la sala de espera valida los tipos de personaje y las rondas', () => {
  const game = createGames().frentazo;
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const guest = game.joinRoom(room, { name: 'Bea' }).p;
  const configure = (who, data) => game.actions.configure(room, who, { rev: room.rev, ...data });
  assert.throws(() => configure(guest, { categories: ['pop'], rounds: 1 }), /Solo quien/);
  assert.throws(() => configure(host, { categories: [], rounds: 1 }), /al menos un tipo/);
  assert.throws(() => configure(host, { categories: ['magia'], rounds: 1 }), /al menos un tipo/);
  assert.throws(() => configure(host, { categories: ['pop'], rounds: 7 }), /rondas/);
  configure(host, { categories: ['pop', 'urbano', 'pop'], rounds: 3 });
  const lobby = game.state(room, guest);
  assert.deepEqual(lobby.settings, { categories: ['urbano', 'pop'], rounds: 3 });
  assert.ok(lobby.counts.pop >= 15);
});
