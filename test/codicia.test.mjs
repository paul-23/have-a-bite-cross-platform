import test from 'node:test';
import assert from 'node:assert/strict';
import { codiciaPayout } from '../src/party/codicia-score.js';
import { createGames } from '../platform/games.js';
import { parseDeepLink, sharePayload } from '../src/mobile-utils.js';

function setup(count = 3) {
  const game = createGames().codicia;
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, index) =>
    game.joinRoom(room, { name: 'Amigo ' + index }).p)];
  const act = (who, action, data = {}) => game.actions[action](room, players[who], {
    rev: room.rev, round: room.round, match: room.match?.id, ...data
  });
  const start = () => {
    act(0, 'start');
    room.match = { id: 'testing' };
  };
  return { game, room, players, start, act, view: who => game.state(room, players[who]) };
}

test('Codicia admite de tres a ocho jugadores y solo el anfitrión puede empezar', () => {
  const small = setup(2);
  assert.throws(small.start, /3 jugadores/);
  const full = setup(8);
  assert.throws(() => full.game.joinRoom(full.room, { name: 'Nueve' }), /llena/);
  assert.throws(() => full.act(1, 'start'), /disponible/);
  full.start();
  assert.equal(full.view(0).phase, 'claim');
});

test('Codicia oculta los importes, acepta elecciones simultáneas y protege las cuotas seguras cuando el botín no alcanza', () => {
  const { room, start, act, view } = setup();
  start();
  const rev = room.rev, loot = room.loot;
  for (const value of [-1, loot + 1, 0.5, '2', null]) {
    assert.throws(() => act(0, 'lock', { value }), /cantidad entera/);
  }
  act(0, 'lock', { value: loot, rev });
  assert.equal(view(0).selection, loot);
  assert.equal(view(1).selection, undefined);
  assert.equal(view(1).recap, null);
  assert.deepEqual(view(1).players.map(p => p.score), [0, 0, 0]);
  assert.throws(() => act(0, 'lock', { value: 0 }), /sellado/);

  act(1, 'lock', { value: 1, rev });
  act(2, 'lock', { value: 0, rev });
  assert.equal(room.phase, 'result');
  assert.equal(view(2).recap.bust, true);
  assert.equal(view(2).recap.total, loot + 1);
  assert.deepEqual(view(2).recap.claims.map(p => p.paid), [0, 1, 0]);
  assert.ok(view(2).players[0].score < 0);
  assert.equal(view(2).players[1].score, 1);
  assert.equal(view(2).players[2].score, 0);
});

test('Codicia paga lo pedido cuando la suma alcanza el botín exacto y bloquea eventos antiguos', () => {
  const { room, start, act, view } = setup();
  start();
  const loot = room.loot;
  act(0, 'lock', { value: 0 });
  assert.equal(view(0).selection, 0);
  act(1, 'lock', { value: 2 });
  act(2, 'lock', { value: loot - 2 });
  assert.equal(view(0).recap.bust, false);
  const quota = view(0).quota;
  assert.deepEqual(view(0).recap.claims.map(p => p.paid), [0, 2, loot - 2]);
  assert.deepEqual(view(0).players.map(p => p.score), [0, 2, codiciaPayout(loot - 2, quota, false).net]);

  assert.throws(() => act(1, 'next'), /disponible/);
  act(0, 'next');
  assert.equal(room.round, 2);
  assert.equal(view(0).recap, null);
  assert.throws(() => act(0, 'lock', { round: 1, value: 2 }), /cambiado/);
  assert.throws(() => act(0, 'lock', { match: 'old', value: 2 }), /cambiado/);
});

test('Codicia cierra la sexta ronda y comparte la victoria cuando hay empate en cabeza', () => {
  const { game, room, players, start, act, view } = setup();
  start();
  for (let round = 1; round <= 6; round++) {
    [1, 1, 0].forEach((value, index) => act(index, 'lock', { value }));
    if (round < 6) act(0, 'next');
  }
  assert.equal(view(2).phase, 'finished');
  assert.deepEqual(game.winners(room), [players[0].id, players[1].id]);
  assert.deepEqual(view(0).players.map(p => p.score), [6, 6, 0]);
  act(0, 'reset');
  start();
  assert.equal(view(0).round, 1);
  assert.deepEqual(view(0).players.map(p => p.score), [0, 0, 0]);
});

test('Codicia siempre cobra el intento de acapararlo todo y sí recompensa el riesgo moderado', () => {
  for (let players = 3; players <= 8; players++) {
    for (let quota = 2; quota <= 7; quota++) {
      for (let remainder = 0; remainder < players; remainder++) {
        const loot = players * quota + remainder;
        assert.ok(codiciaPayout(loot, quota, false).net < 0);
        assert.ok(codiciaPayout(loot, quota, true).net < 0);
      }
      assert.equal(codiciaPayout(quota, quota, true).net, quota);
      assert.equal(codiciaPayout(quota + 2, quota, false).net, quota + 1);
      assert.equal(codiciaPayout(quota + 2, quota, true).net, -3);
    }
  }
  const { start, act, room, view } = setup();
  start();
  act(0, 'lock', { value: room.loot });
  act(1, 'lock', { value: 0 });
  act(2, 'lock', { value: 0 });
  assert.equal(view(0).recap.bust, false);
  assert.ok(view(0).recap.claims[0].net < 0);
});

test('Codicia se abre desde una invitación y tiene identidad propia al compartir', () => {
  const origin = 'https://have-a-bite-cross-platform.onrender.com';
  const url = origin + '/invite-codicia.html?room=ABC234';
  assert.deepEqual(parseDeepLink(url, origin, { codicia: origin + '/codicia/' }), { game: 'codicia', code: 'ABC234' });
  assert.match(sharePayload('codicia', 'ABC234', url).title, /Codicia/);
});
