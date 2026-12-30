import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { modeIds, modes } from '../src/bite-party/catalog.js';
import { truthCards } from '../platform/bite-party/challenge-cards.js';
import { parseDeepLink, sharePayload } from '../src/mobile-utils.js';

function setup(mode, count = 3, patch = {}) {
  const game = createGames()['bite-party'];
  const { r: room, p: host } = game.newRoom({ name: 'Alba' });
  const players = [host, ...Array.from({ length: count - 1 }, (_, index) =>
    game.joinRoom(room, { name: 'Amigo ' + index }).p)];
  const act = (who, action, data = {}) => game.actions[action](room, players[who], {
    match: room.match?.id, round: room.round, phase: room.phase, ...data
  });
  const view = who => game.state(room, players[who]);
  act(0, 'configure', { mode, rounds: 3, spicy: false, category: 'any', level: 'chill', ...patch });
  act(0, 'start');
  room.match = { id: 'testing' };
  // Quien tiene el turno sale al azar: los tests lo buscan en vez de suponer que es el anfitrión.
  const actor = () => players.findIndex(p => p.id === room.active.actor);
  const others = () => players.map((_, index) => index).filter(index => index !== actor());
  return { game, room, players, act, view, actor, others };
}

test('Bite Party mezcla los 16 modos para mesas grandes y filtra los que necesitan más gente', () => {
  assert.equal(modeIds.length, 16);
  for (const count of [2, 4]) {
    const { room, act } = setup('mix', count, { rounds: 12 });
    const eligible = modeIds.filter(id => modes[id].min <= count);
    const seen = new Set();
    for (let round = 0; round < Math.min(eligible.length, 12); round++) {
      assert.ok(eligible.includes(room.active.mode));
      assert.ok(!seen.has(room.active.mode));
      seen.add(room.active.mode);
      act(0, 'skip');
      if (room.phase === 'result') act(0, 'next');
    }
  }
  assert.throws(() => setup('never', 2), /3 jugadores/);
});

test('Quién es más probable, Yo nunca y Qué prefieres revelan solo el recuento', () => {
  for (const mode of ['likely', 'never', 'would']) {
    const { view, act, room, players } = setup(mode, 3, { spicy: true });
    const values = mode === 'likely' ? [1, 0, 0] : [0, 1, 1];
    if (mode === 'likely') assert.throws(() => act(0, 'submit', { value: 0 }), /opción/);
    act(0, 'submit', { value: values[0] });
    assert.equal(view(1).responseCount, 1);
    assert.equal(view(1).submitted, false);
    assert.equal(view(1).result, undefined);
    assert.throws(() => act(0, 'submit', { value: values[0] }), /respondido/);
    act(1, 'submit', { value: values[1] });
    act(2, 'submit', { value: values[2] });
    assert.equal(room.phase, 'result');
    assert.equal(view(2).tone, 'spicy');
    const chart = view(2).result.chart;
    assert.equal(chart.reduce((total, row) => total + row.count, 0), 3);
    assert.ok(chart.every(row => typeof row.id === 'number'));
    assert.ok(players.every(p => p.score === 0));
    assert.throws(() => act(2, 'submit', { value: 0, phase: 'vote' }), /cambiado/);
  }
});

test('Mayoría premia incluso la unanimidad y Minoría ignora opciones vacías', () => {
  const majority = setup('majority');
  [0, 0, 0].forEach((value, index) => majority.act(index, 'submit', { value }));
  assert.deepEqual(majority.players.map(p => p.score), [1, 1, 1]);

  const minority = setup('minority');
  [0, 0, 1].forEach((value, index) => minority.act(index, 'submit', { value }));
  assert.deepEqual(minority.players.map(p => p.score), [0, 0, 1]);
  minority.act(0, 'next');
  [0, 1, 2].forEach((value, index) => minority.act(index, 'submit', { value }));
  assert.deepEqual(minority.players.map(p => p.score), [0, 0, 1]);
});

test('Verdad o reto respeta categoría, tono, intensidad y rotación', () => {
  const { act, room, actor, others } = setup('truth', 3, { category: 'improv', level: 'bold', spicy: true });
  const first = actor();
  assert.throws(() => act(others()[0], 'choose', { choice: 'truth' }));
  act(first, 'choose', { choice: 'dare' });
  assert.ok(truthCards.spicy.some(card => card.prompt === room.active.card.prompt && card.type === 'dare'));
  assert.deepEqual([room.active.card.group, room.active.card.level], ['improv', 'bold']);
  act(first, 'turn', { kind: 'done' });
  act(0, 'next');
  assert.notEqual(actor(), first);
  act(actor(), 'choose', { choice: 'pass' });
  assert.equal(room.phase, 'result');
});

test('5 segundos abre el jurado al vencer y Quiz Battle revela la respuesta sin filtrar el acierto', () => {
  const speed = setup('seconds');
  const [reader, ...jury] = [speed.actor(), ...speed.others()];
  assert.equal(speed.view(reader).prompt, '');
  assert.throws(() => speed.act(jury[0], 'turn', { kind: 'timer' }), /turno/);
  const before = Date.now();
  speed.act(reader, 'turn', { kind: 'timer' });
  assert.ok(speed.view(jury[0]).prompt.startsWith('Tres'));
  // Tres segundos para leer la carta y, después, los cinco de respuesta.
  const { readUntil, deadline } = speed.view(jury[0]);
  assert.ok(readUntil >= before + 3000 && readUntil <= Date.now() + 3000);
  assert.equal(deadline - readUntil, 5000);
  speed.room.deadline = 1;
  assert.equal(speed.game.tick(speed.room), true);
  assert.equal(speed.room.phase, 'jury');
  assert.equal(speed.view(jury[0]).readUntil, undefined);
  assert.throws(() => speed.act(reader, 'submit', { value: 0 }));
  jury.forEach(index => speed.act(index, 'submit', { value: 0 }));
  assert.equal(speed.players[reader].score, 1);

  const quiz = setup('quiz', 2);
  const correct = quiz.room.active.card.options[0];
  const options = quiz.view(0).options;
  assert.equal(quiz.view(1).result, undefined);
  assert.equal(quiz.view(1).card, undefined);
  quiz.act(0, 'submit', { value: options.indexOf(correct) });
  quiz.room.deadline = 1;
  assert.equal(quiz.game.tick(quiz.room), true);
  assert.equal(quiz.room.phase, 'result');
  assert.equal(quiz.players[0].score, 1);
  assert.ok(quiz.view(1).result.heading.includes(correct));
});

test('Ranking y ¿Cuánto cuesta? validan las elecciones y aceptan empate en precio', () => {
  const rank = setup('ranking');
  assert.throws(() => rank.act(0, 'submit', { value: [rank.players[1].id, rank.players[1].id] }), /toda la mesa/);
  rank.players.forEach((p, index) => rank.act(index, 'submit', { value: rank.players.filter(other => other !== p).map(other => other.id) }));
  assert.equal(rank.view(0).result.chart[0].id, rank.players[0].id);
  assert.equal(rank.game.competitive(rank.room), false);

  const price = setup('price');
  const actual = price.room.active.card.cents / 100;
  assert.throws(() => price.act(0, 'submit', { value: 'gratis' }), /precio válido/);
  [actual - 0.1, actual + 0.1, actual + 4].forEach((value, index) => price.act(index, 'submit', { value }));
  assert.deepEqual(price.players.map(p => p.score), [1, 1, 0]);
});

test('Confesiones y Batalla de memes protegen los autores hasta que termina la votación', () => {
  for (const mode of ['confessions', 'memes']) {
    const { act, view, players } = setup(mode);
    const captions = ['Texto alfa', 'Texto beta', 'Texto gamma'];
    act(0, 'submit', { value: captions[0] });
    assert.equal(view(1).entries, undefined);
    act(1, 'submit', { value: captions[1] });
    act(2, 'submit', { value: captions[2] });
    const entries = view(0).entries;
    assert.ok(entries.every(entry => !('author' in entry)));
    if (mode === 'confessions') {
      assert.throws(() => act(0, 'submit', { value: {} }), /autor/);
      players.forEach((_p, index) => act(index, 'submit', {
        value: Object.fromEntries(view(index).entries.filter(e => !e.mine).map(e => [e.id, players[captions.indexOf(e.text)].id]))
      }));
      assert.deepEqual(players.map(p => p.score), [2, 2, 2]);
    } else {
      assert.throws(() => act(0, 'submit', { value: entries.find(entry => entry.mine).id }), /otra persona/);
      players.forEach((_p, index) => act(index, 'submit', { value: view(index).entries.find(entry => !entry.mine).id }));
      assert.equal(players.reduce((total, p) => total + p.score, 0), 1);
    }
    assert.ok(view(0).result.entries.every(entry => entry.name && entry.author));
  }
});

test('Dos verdades y una mentira mantiene el secreto y puntúa el acierto', () => {
  const lies = setup('lies', 2);
  const [liar, detective] = [lies.actor(), lies.others()[0]];
  assert.throws(() => lies.act(liar, 'submit', { value: ['Frase', 'frase.', 'Otra'], lie: 0 }), /diferentes/);
  lies.act(liar, 'submit', { value: ['Una verdad', 'Otra verdad', 'Mentira'], lie: 2 });
  const card = lies.view(detective);
  assert.equal(card.lie, undefined);
  assert.equal(card.result, undefined);
  lies.act(detective, 'submit', { value: card.options.indexOf('Mentira') });
  assert.equal(lies.players[detective].score, 1);
});

test('los turnos salen al azar, pasan por toda la mesa y no repiten seguido', () => {
  const firsts = new Set();
  for (let game = 0; game < 40; game++) {
    const { room, act } = setup('truth', 4, { rounds: 12 });
    const order = [];
    for (let round = 0; round < 12; round++) {
      order.push(room.active.actor);
      act(0, 'skip');
      if (room.phase === 'result') act(0, 'next');
    }
    firsts.add(order[0]);
    for (let start = 0; start < 12; start += 4) assert.equal(new Set(order.slice(start, start + 4)).size, 4);
    assert.ok(order.every((id, index) => id !== order[index - 1]));
  }
  assert.ok(firsts.size > 1, 'el primer turno no puede ser siempre el mismo');
});

test('Adivina el emoji y ¿Real o bulo? puntúan el acierto y explican el bulo', () => {
  const emoji = setup('emoji', 2);
  const { card } = emoji.room.active;
  assert.ok(emoji.view(1).hint);
  assert.ok(emoji.view(1).deadline);
  const options = emoji.view(0).options;
  assert.equal(options.length, 4);
  emoji.act(0, 'submit', { value: options.indexOf(card.options[0]) });
  emoji.act(1, 'submit', { value: (options.indexOf(card.options[0]) + 1) % 4 });
  assert.deepEqual(emoji.players.map(p => p.score), [1, 0]);
  assert.ok(emoji.view(1).result.heading.includes(card.options[0]));

  const fact = setup('fact', 3);
  const truth = fact.room.active.card.real ? 0 : 1;
  assert.deepEqual(fact.view(0).options, ['Real', 'Bulo']);
  fact.act(0, 'submit', { value: truth });
  fact.room.deadline = 1;
  assert.equal(fact.game.tick(fact.room), true);
  assert.equal(fact.room.phase, 'result');
  assert.deepEqual(fact.players.map(p => p.score), [1, 0, 0]);
  assert.ok(fact.view(2).result.note);
});

test('¿Cuántos de la mesa…? guarda en secreto cada respuesta y premia la apuesta más cercana', () => {
  assert.throws(() => setup('count', 2), /3 jugadores/);
  const { act, view, players, room } = setup('count', 4);
  assert.equal(room.phase, 'count');
  assert.throws(() => act(0, 'submit', { value: { yes: true, guess: 5 } }), /cuántos/);
  assert.throws(() => act(0, 'submit', { value: 2 }), /cuántos/);
  [[true, 2], [true, 3], [false, 0], [true, 2]].forEach(([yes, guess], index) => {
    act(index, 'submit', { value: { yes, guess } });
    if (index < 3) assert.equal(view(0).result, undefined);
  });
  const { result } = view(1);
  assert.equal(result.total, 3);
  assert.equal(result.size, 4);
  assert.ok(result.chart.every(row => !('yes' in row)));
  assert.deepEqual(players.map(p => p.score), [0, 1, 0, 0]);
});

test('Bite Party tiene invitación propia y admite enlaces locales de prueba', () => {
  const origin = 'http://127.0.0.1:3000';
  const url = origin + '/invite-bite-party.html?room=ABC234';
  const games = { 'bite-party': origin + '/bite-party/' };
  assert.deepEqual(parseDeepLink(url, origin, games), { game: 'bite-party', code: 'ABC234' });
  assert.match(sharePayload('bite-party', 'ABC234', url, true).title, /Bite Party/);
});

test('una sala guardada con un minijuego retirado sigue con otro', () => {
  for (const phase of ['identify', 'result', 'finished', 'lobby']) {
    const { game, room, view } = setup('quiz', 2);
    room.settings.mode = 'identity';
    room.stacks.mix = ['identity', 'quiz'];
    room.phase = phase;
    if (phase === 'lobby') delete room.active;
    else room.active = { ...room.active, mode: 'identity', card: ['Napoleón'] };
    game.restore(room);
    assert.equal(room.settings.mode, 'mix');
    assert.deepEqual(room.stacks.mix.filter(id => !Object.hasOwn(modes, id)), []);
    const shown = view(0);
    assert.ok(phase === 'finished' || phase === 'lobby' ? shown.phase === 'lobby' : Object.hasOwn(modes, shown.mode));
  }
});
