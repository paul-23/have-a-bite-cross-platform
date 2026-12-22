import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { guessMatches } from '../platform/party/alter-ego.js';
import { characters } from '../platform/party/alter-ego-cards.js';
import { categories, categoryIds } from '../src/alter-ego/categories.js';
import { normalize } from '../platform/party/rules.js';

function play(count = 3, settings = { categories: categoryIds, rounds: 2 }) {
  const game = createGames()['alter-ego'];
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

test('Alter Ego tiene más de 750 personajes completos en tres idiomas, sin pistas que destapen el nombre', () => {
  assert.ok(characters.length >= 750);
  assert.equal(new Set(characters.map(c => c.id)).size, characters.length);
  for (const id of categoryIds) assert.ok(characters.filter(c => c.cat === id).length >= 30, id);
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
    for (const { character } of s.cards.filter(c => c.id !== p.id)) assert.match(character.wiki, /^https:\/\/(es|en)\.wikipedia\.org\/wiki\/[^ ]+$/);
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

test('en línea: solo pregunta quien tiene el turno y las pistas las decide la mayoría', () => {
  const { actor, act, players, view, room, game } = play(4);
  const asking = players[0], [a, b, c] = players.slice(1);
  act(asking, 'hint');
  assert.equal(view(asking).secret.hints.length, 0, 'pedirla no la da');
  assert.throws(() => act(a, 'hint'), /votando otra/);
  const v = room.hintVote.id;
  assert.throws(() => act(asking, 'voteHint', { v, yes: true }), /propia/);
  act(a, 'voteHint', { v, yes: true });
  assert.deepEqual([view(b).hintVote.yes, view(b).hintVote.needed, view(b).hintVote.mine], [1, 2, null]);
  act(b, 'voteHint', { v, yes: false });
  assert.ok(room.hintVote, 'con empate se espera al tercero');
  act(c, 'voteHint', { v, yes: true });
  assert.equal(room.hintVote, null);
  assert.equal(view(asking).secret.hints.length, 1);
  assert.throws(() => act(c, 'voteHint', { v, yes: true }), /ya ha terminado/);

  act(asking, 'hint');
  act(a, 'voteHint', { v: room.hintVote.id, yes: false });
  act(b, 'voteHint', { v: room.hintVote.id, yes: false });
  assert.equal(room.hintVote, null);
  assert.equal(room.last.type, 'refused');
  assert.equal(view(asking).secret.hints.length, 1);
  assert.throws(() => act(asking, 'hint'), /próximo turno/);
  act(actor(), 'pass');
  act(asking, 'hint');
  // Si alguien no vota, a los 30 segundos decide lo que haya.
  assert.equal(game.tick(room, Date.now()), false);
  act(a, 'voteHint', { v: room.hintVote.id, yes: true });
  assert.equal(game.tick(room, Date.now() + 31_000), true);
  assert.equal(view(asking).secret.hints.length, 2);
  assert.throws(() => act(asking, 'hint'), /todas tus pistas/);
  assert.throws(() => act(a, 'choose', { target: b.id }));
  assert.throws(() => act(a, 'mark', { turn: room.turnId, result: 'solved' }));
});

test('en persona: la mesa elige a quién le toca y otra persona apunta el resultado', () => {
  const { act, players, view, room, card } = play(3, { categories: categoryIds, rounds: 1, mode: 'live' });
  const [ana, leo, mia] = players;
  assert.equal(view(ana).actor, null);
  assert.throws(() => act(ana, 'ask', { text: '¿Canto?' }));
  act(leo, 'choose', { target: ana.id });
  assert.equal(view(mia).actor, ana.id);
  assert.throws(() => act(ana, 'ask', { text: '¿Canto?' }), /voz alta/);
  assert.throws(() => act(ana, 'mark', { turn: room.turnId, result: 'solved' }), /otra persona/);
  act(leo, 'mark', { turn: room.turnId, result: 'miss' });
  assert.equal(room.last.type, 'miss');
  assert.equal(view(ana).actor, null, 'tras fallar, la mesa vuelve a elegir');
  act(ana, 'choose', { target: leo.id });
  const turn = room.turnId;
  act(ana, 'mark', { turn, result: 'solved' });
  act(mia, 'mark', { turn, result: 'solved' });
  assert.deepEqual([leo.score, ana.score, mia.score], [3, 0, 0], 'dos pulsaciones a la vez cuentan una');
  assert.equal(view(leo).secret, null);
  assert.throws(() => act(ana, 'choose', { target: leo.id }), /ya no está jugando/);
  act(ana, 'choose', { target: ana.id });
  act(ana, 'guess', { text: card(ana).name.es });
  assert.equal(ana.score, 2, 'también puede escribirlo quien adivina');
  assert.equal(view(mia).actor, mia.id, 'si solo queda alguien, le toca');
  act(leo, 'mark', { turn: room.turnId, result: 'solved' });
  assert.equal(room.phase, 'finished');
});

test('una partida empezada con las reglas anteriores vuelve a la sala de espera', () => {
  const { room, game, view, players } = play(2);
  delete room.turnId;
  room.settings = { categories: ['pop'], rounds: 2 };
  game.restore(room);
  assert.equal(room.phase, 'lobby');
  assert.deepEqual(view(players[0]).settings, { categories: ['pop'], rounds: 2, mode: 'online' });
});

test('acertar puntúa por orden menos las pistas; fallar o rendirse pasa el turno y la partida avanza de ronda', () => {
  const { actor, act, card, players, view, room } = play(3);
  const first = actor();
  act(first, 'hint');
  for (const p of players) if (p !== first && room.hintVote) act(p, 'voteHint', { v: room.hintVote.id, yes: true });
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
  const game = createGames()['alter-ego'];
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const guest = game.joinRoom(room, { name: 'Bea' }).p;
  const configure = (who, data) => game.actions.configure(room, who, { rev: room.rev, ...data });
  assert.throws(() => configure(guest, { categories: ['pop'], rounds: 1 }), /Solo quien/);
  assert.throws(() => configure(host, { categories: [], rounds: 1 }), /al menos un tipo/);
  assert.throws(() => configure(host, { categories: ['magia'], rounds: 1 }), /al menos un tipo/);
  assert.throws(() => configure(host, { categories: ['pop'], rounds: 7 }), /rondas/);
  configure(host, { categories: ['pop', 'urbano', 'pop'], rounds: 3 });
  const lobby = game.state(room, guest);
  assert.deepEqual(lobby.settings, { categories: ['urbano', 'pop'], rounds: 3, mode: 'online' });
  assert.throws(() => configure(host, { categories: ['pop'], rounds: 1, mode: 'telepatía' }), /en línea o en persona/);
  assert.ok(lobby.counts.pop >= 15);
});

test('en la misma sala no se repite nadie de una partida a otra hasta agotar los tipos elegidos', () => {
  const { act, players, room } = play(3, { categories: ['internet', 'gaming'], rounds: 1, mode: 'live' });
  const total = characters.filter(c => ['internet', 'gaming'].includes(c.cat)).length;
  const seen = new Set();
  for (let match = 0; match < Math.floor(total / 3); match++) {
    for (const id of Object.values(room.cards)) {
      assert.ok(!seen.has(id), id);
      seen.add(id);
    }
    for (const p of players) act(p, 'giveUp');
    assert.equal(room.phase, 'finished');
    act(players[0], 'reset');
    act(players[0], 'start');
  }
  assert.equal(new Set(Object.values(room.cards)).size, 3);
});

test('una mesa guardada con un personaje retirado vuelve a la sala de espera', () => {
  const { game, players, room, view } = play(3);
  game.restore(room);
  assert.equal(room.phase, 'play');
  room.cards[players[0].id] = 'chappell-roan';
  game.restore(room);
  assert.equal(room.phase, 'lobby');
  assert.ok(players.every(p => view(p).settings));
});
