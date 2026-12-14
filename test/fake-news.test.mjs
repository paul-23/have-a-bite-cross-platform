import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames, gameIds } from '../platform/games.js';
import { headlines } from '../platform/party/fake-news-headlines.js';
import { normalize } from '../platform/party/rules.js';
import { parseDeepLink, sharePayload } from '../src/mobile-utils.js';

function setup(count = 3) {
  const game = createGames()['fake-news'];
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, index) =>
    game.joinRoom(room, { name: 'Amigo ' + index }).p)];
  const act = (who, action, data = {}) => game.actions[action](room, players[who], {
    rev: room.rev, round: room.round, match: room.match?.id, phase: room.phase, ...data
  });
  const start = () => {
    act(0, 'start');
    room.match = { id: 'testing-fake-news' };
  };
  return { game, room, players, start, act, view: who => game.state(room, players[who]) };
}

test('Fake News admite de tres a ocho jugadores y aparece después de Bite Party', () => {
  assert.equal(gameIds[gameIds.indexOf('bite-party') + 1], 'fake-news');
  assert.throws(setup(2).start, /3 jugadores/);
  const full = setup(8);
  assert.throws(() => full.game.joinRoom(full.room, { name: 'Nueve' }), /llena/);
  assert.throws(() => full.act(1, 'start'), /disponible/);
  full.start();
  assert.equal(full.view(0).phase, 'write');
});

test('Fake News protege la solución, los autores y los votos y puntúa engaños y aciertos', () => {
  const { room, start, act, view } = setup();
  start();
  const context = { rev: room.rev };
  const draft = ['Una caseta telefónica', 'Un piano', 'Un buzón'];
  act(0, 'lock', { ...context, value: draft[0] });
  assert.equal(view(1).options, undefined);
  assert.equal(view(1).recap, undefined);
  assert.throws(() => act(0, 'lock', { value: draft[1] }), /confirmado/);
  assert.throws(() => act(2, 'lock', { value: ' ' }), /Escribe/);
  for (let i = 1; i < 3; i++) act(i, 'lock', { ...context, value: draft[i] });
  assert.equal(view(1).phase, 'vote');
  const truth = view(0).options.find(p => p.text === room.story.truth).id;
  const lie = view(0).options.find(p => p.own).id;
  assert.ok(view(1).options.every(p => !('truth' in p) && !('author' in p)));
  assert.throws(() => act(0, 'lock', { value: lie }), /no sea tuya/);
  assert.throws(() => act(0, 'lock', { phase: 'write', value: truth }), /disponible/);
  assert.throws(() => act(0, 'lock', { round: room.round - 1, value: truth }), /cambiado/);
  act(0, 'lock', { value: truth });
  assert.equal(view(1).selected, undefined);
  act(1, 'lock', { value: lie });
  act(2, 'lock', { value: lie });
  const s = view(2);
  assert.equal(s.phase, 'result');
  assert.equal(s.recap.truth, room.story.truth);
  assert.match(s.recap.url, /^https:\/\//);
  assert.deepEqual(s.players.map(p => p.score), [4, 0, 0]);
  assert.deepEqual(s.recap.points[s.players[0].id], { found: 2, fooled: 2 });
});

test('Fake News resuelve coincidencias sin dar pistas y permite avanzar si se desconecta alguien', () => {
  const { room, players, start, act, view } = setup();
  start();
  act(0, 'lock', { value: room.story.truth.toUpperCase() });
  act(1, 'lock', { value: 'Pólvora lunar' });
  act(2, 'lock', { value: 'polvora lunar!' });
  assert.equal(room.phase, 'vote');
  const options = view(0).options;
  assert.equal(options.length, 3);
  assert.ok(options.every(option => !option.own));
  assert.equal(options.filter(option => normalize(option.text) === normalize(room.story.truth)).length, 1);
  players[2].online = false;
  act(0, 'lock', { value: null });
  assert.throws(() => act(0, 'closePhase'), /disponible/);
  act(1, 'lock', { value: null });
  assert.throws(() => act(1, 'closePhase'), /disponible/);
  assert.equal(view(0).canClosePhase, true);
  act(0, 'closePhase');
  assert.equal(view(0).phase, 'result');
});

test('Fake News completa cinco titulares distintos y calcula el ganador final', () => {
  const { game, room, players, start, act, view } = setup();
  start();
  const used = new Set();
  for (let round = 1; round <= 5; round++) {
    used.add(view(0).headline);
    for (let i = 0; i < 3; i++) act(i, 'lock', { value: null });
    const options = view(0).options;
    const correct = options.find(option => option.text === room.story.truth).id;
    act(0, 'lock', { value: correct });
    for (let i = 1; i < 3; i++) act(i, 'lock', { value: null });
    if (round < 5) act(0, 'next');
  }
  assert.equal(used.size, 5);
  assert.equal(view(0).phase, 'finished');
  assert.deepEqual(game.winners(room), [players[0].id]);
  assert.deepEqual(view(1).players.map(p => p.score), [10, 0, 0]);
  act(0, 'reset');
  start();
  assert.equal(view(0).round, 1);
  assert.deepEqual(view(1).players.map(p => p.score), [0, 0, 0]);
});

test('Fake News tiene fuentes, varias opciones únicas y enlaces de invitación propios', () => {
  assert.ok(headlines.length >= 20);
  for (const story of headlines) {
    assert.equal(story.headline.split('___').length, 2);
    assert.ok(story.source && new URL(story.url).protocol === 'https:');
    assert.equal(new Set([story.truth, ...story.decoys].map(normalize)).size, 3);
  }
  const origin = 'https://have-a-bite-cross-platform.onrender.com';
  const url = origin + '/invite-fake-news.html?room=ABC234';
  assert.deepEqual(parseDeepLink(url, origin, { 'fake-news': origin + '/fake-news/' }), { game: 'fake-news', code: 'ABC234' });
  assert.match(sharePayload('fake-news', 'ABC234', url).title, /Fake News/);
});
