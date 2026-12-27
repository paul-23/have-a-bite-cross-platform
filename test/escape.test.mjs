import test from 'node:test';
import assert from 'node:assert/strict';
import { createGames } from '../platform/games.js';
import { compare, logicTypes, puzzles, safeRoute } from '../platform/party/escape-puzzles.js';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';
import { moves, solve } from './support/escape-solver.mjs';
import { escapeLevels, escapeThemes, hintCost, maxHints, wrongCost } from '../src/bite-escape/rules.js';
import { milestones } from '../src/rewards.js';
import { season, trackFestival } from '../src/seasons.js';

function setup(count, level = 'normal') {
  const game = createGames()['bite-escape'];
  const { r, p } = game.newRoom({ name: 'P0' });
  for (let i = 1; i < count; i++) game.joinRoom(r, { name: 'P' + i });
  game.actions.configure(r, p, { rev: r.rev, theme: 'random', level });
  game.actions.start(r, p, { rev: r.rev });
  const act = (event, who, data = {}, now) => game.actions[event](r, r.players[who], { round: r.round, rev: r.rev, ...data }, now);
  const views = () => r.players.map(player => game.state(r, player));
  return { game, r, p, act, views, enter: () => { for (const [i] of r.players.entries()) act('ready', i); } };
}
// Deja la partida en la primera sala del tipo pedido.
function at(type, count, level) {
  const table = setup(count, level);
  table.r.plan = [type, 'ritual'];
  table.enter();
  return table;
}
const open = ({ act, r }) => {
  const { version } = r.puzzle;
  for (let i = 0; i < Math.min(2, r.players.length); i++) act('turn', i, { version });
};

test('los acertijos tienen una única solución en cualquier dificultad y con cualquier número de jugadores', () => {
  for (const [level, { index }] of Object.entries(escapeLevels)) for (const type of logicTypes) for (const count of [1, 2, 4, 6]) for (let round = 0; round < 4; round++) {
    const { r, act, views } = at(type, count, level);
    const all = views();
    assert.ok(all.every(view => view.puzzle.clues.length > 0), type + ' deja a alguien sin pistas');
    assert.equal(all.reduce((sum, view) => sum + view.puzzle.clues.length, 0), r.puzzle.clues.length, 'cada pista está en una sola pantalla');
    // solve lanza un error si las pistas admiten cero o varias soluciones.
    for (const [event, data, who] of moves(all)) act(event, who, data);
    assert.ok(puzzles[type].solved(r.puzzle), `${type} ${index}`);
  }
});

test('las seis salas se superan con 1–6 jugadores sin que ninguna pantalla enseñe la solución', () => {
  for (let count = 1; count <= 6; count++) {
    const table = setup(count), { r, act, views, game } = table;
    assert.equal(r.phase, 'briefing');
    table.enter();
    for (let round = 1; round <= 6; round++) {
      assert.equal(r.round, round);
      for (const view of views()) {
        assert.ok(!('answer' in view.puzzle) && !view.plan && !view.token && !view.solution);
        if (count > 1 && ['floor', 'ritual'].includes(r.puzzle.type)) assert.ok((view.puzzle.traps ?? view.puzzle.steps.filter(step => step.bell === undefined)).length < (r.puzzle.traps ?? [...r.puzzle.answer, 0]).length);
      }
      for (const [event, data, who] of moves(views())) act(event, who, data);
      if (!puzzles[r.puzzle.type].live) open(table);
      if (round < 6) {
        assert.equal(r.phase, 'cleared');
        assert.ok(views()[0].solution && views()[0].next);
        table.enter();
      }
    }
    assert.equal(r.phase, 'finished');
    assert.equal(r.splits.length, 6);
    assert.equal(views()[0].stars, 3);
    assert.equal(game.winners(r).length, count);
    assert.equal(r.deadline, null);
    assert.equal(r.plan.filter((type, i) => r.plan.indexOf(type) === i).length, 6, 'no se repite ninguna sala');
    act('reset', 0);
    act('start', 0);
    assert.equal(r.round, 1);
    assert.equal(r.escaped, false);
  }
  assert.throws(() => setup(7));
});

test('abrir exige dos llaves distintas, y mover algo las suelta', () => {
  const table = at('code', 3), { r, act, views } = table;
  const answer = solve(views());
  answer.forEach((value, slot) => act('move', 0, { slot, value }));
  const { version } = r.puzzle;
  act('turn', 0, { version });
  assert.equal(r.phase, 'escape');
  assert.deepEqual(views()[1].puzzle.keys, [r.players[0].id]);
  act('move', 1, { slot: 0, value: answer[0] === 9 ? 8 : 9 });
  assert.deepEqual(r.puzzle.keys, []);
  assert.throws(() => act('turn', 1, { version }), /acaba de cambiar/);
  act('move', 1, { slot: 0, value: answer[0] });
  act('turn', 2, { version: r.puzzle.version });
  act('turn', 2, { version: r.puzzle.version });
  assert.deepEqual(r.puzzle.keys, [], 'quien se arrepiente puede soltar su llave');
  open(table);
  assert.equal(r.phase, 'cleared');
});

test('los fallos y las ayudas restan tiempo a todo el equipo, y el reloj se para entre salas', () => {
  const table = at('sums', 2), { game, r, act, views } = table;
  const end = r.deadline;
  open(table);
  assert.equal(r.deadline, end - wrongCost.lock * 1000);
  assert.equal(r.mistakes, 1);
  act('hint', 1, { count: 0 });
  assert.throws(() => act('hint', 0, { count: 0 }), /acaba de pedir/);
  assert.equal(r.deadline, end - (wrongCost.lock + hintCost) * 1000);
  const [tip] = views()[0].puzzle.tips;
  assert.equal(solve(views())[tip.slot], tip.value);
  for (let i = 1; i < maxHints; i++) act('hint', 0, { count: i });
  assert.throws(() => act('hint', 0, { count: maxHints }), /No quedan más/);
  for (const [event, data, who] of moves(views())) act(event, who, data);
  open(table);
  const { clock } = r;
  assert.equal(r.phase, 'cleared');
  // Nadie pulsa «listo»: se sigue solo, con el mismo tiempo que quedaba.
  const later = r.deadline;
  assert.ok(game.tick(r, later));
  assert.equal(r.phase, 'escape');
  assert.equal(r.deadline, later + clock);
  assert.ok(game.tick(r, r.deadline));
  assert.equal(r.phase, 'finished');
  assert.deepEqual(game.winners(r), []);
  assert.equal(views()[0].stars, 0);
  assert.equal(views()[0].solution.type, 'ritual', 'al perder se enseña lo que faltaba');
});

test('en el suelo trampa solo mueve quien tiene la dirección, y pisar una baldosa rota devuelve a la entrada', () => {
  for (let count = 1; count <= 6; count++) {
    const { r, act, views } = at('floor', count), { board, traps } = r.puzzle;
    const all = views();
    assert.deepEqual(all.flatMap(view => view.puzzle.traps.map(trap => trap.cell)).sort((a, b) => a - b), traps.slice().sort((a, b) => a - b));
    if (count >= 4) assert.ok(all.every(view => view.puzzle.movers.some(ids => ids.includes(view.me))), 'todo el mundo mueve algo');
    assert.ok(safeRoute({ ...board, traps }, board.token));
    // Se avanza por el camino bueno hasta tener una trampa al lado.
    const offsets = [-board.cols, 1, board.cols, -1];
    const near = () => offsets.findIndex((step, dir) => traps.includes(board.token + step) && (dir % 2 === 0 || Math.floor((board.token + step) / board.cols) === Math.floor(board.token / board.cols)));
    for (const [event, data, who] of moves(all)) {
      if (near() >= 0) break;
      act(event, who, data);
    }
    const dir = near(), cell = board.token + offsets[dir], { movers } = views()[0].puzzle;
    const outsider = r.players.findIndex(player => !movers[dir].includes(player.id));
    if (outsider >= 0) assert.throws(() => act('step', outsider, { dir, from: board.token }), /otra persona/);
    const end = r.deadline;
    act('step', r.players.findIndex(player => movers[dir].includes(player.id)), { dir, from: board.token });
    assert.equal(board.token, board.start);
    assert.ok(views().every(view => view.puzzle.board.broken.includes(cell)), 'la baldosa hundida ya la ven todos');
    assert.equal(r.deadline, end - wrongCost.floor * 1000);
  }
});

test('la melodía reparte campanas y pasos: nadie ve los que tiene que tocar', () => {
  for (const count of [2, 3, 6]) {
    const { r, act, views } = at('ritual', count);
    for (const view of views()) view.puzzle.steps.forEach((step, i) => {
      if (view.puzzle.bells[r.puzzle.answer[i]] === view.me) assert.equal(step.bell, undefined);
    });
    const [first] = moves(views()), owner = first[2];
    assert.throws(() => act('play', (owner + 1) % count, first[1]), /otra persona/);
    act('play', owner, first[1]);
    assert.throws(() => act('play', owner, first[1]), /sonado antes/);
    const wrong = [0, 1, 2, 3, 4, 5].find(bell => bell !== r.puzzle.answer[1]);
    act('play', r.players.findIndex(player => player.id === views()[0].puzzle.bells[wrong]), { bell: wrong, step: 1 });
    assert.equal(r.puzzle.board.played, 0);
    assert.equal(r.mistakes, 1);
  }
});

test('al desconectarse o irse alguien, sus pistas pasan al resto y la partida sigue', () => {
  const table = at('levers', 3), { game, r, act, views } = table;
  const [, b, c] = r.players;
  const answer = solve(views());
  c.online = false;
  const present = () => r.players.filter(player => player.online).map(player => game.state(r, player));
  assert.deepEqual(solve(present()), answer);
  c.online = true;
  assert.equal(views()[2].puzzle.clues.length > 0, true, 'al volver las recupera');
  game.remove(r, c);
  assert.equal(r.phase, 'escape');
  assert.deepEqual(solve(present()), answer);
  b.online = false;
  assert.equal(game.state(r, r.players[0]).puzzle.need, 1, 'a solas basta una llave');
  answer.forEach((up, lever) => act('move', 0, { lever, up }));
  act('turn', 0, { version: r.puzzle.version });
  assert.equal(r.phase, 'cleared');
});

test('los datos falsos no mueven el cierre y los ajustes solo los cambia el anfitrión', () => {
  const { r, act } = at('order', 2);
  const before = JSON.stringify(r.puzzle);
  for (const data of [{}, { a: 0, b: 0 }, { a: 0, b: 99 }, { a: '0', b: 1 }, { slot: 0, value: 3 }]) assert.throws(() => act('move', 0, data));
  assert.equal(JSON.stringify(r.puzzle), before);
  for (const event of ['step', 'play']) assert.throws(() => act(event, 0, { dir: 0, bell: 0, from: 0, step: 0 }));
  assert.throws(() => act('ready', 0));
  assert.throws(() => act('say', 0, { text: ' ' }));
  act('say', 1, { text: '  el ancla   va primero ' });
  assert.deepEqual(r.chat.map(item => [item.name, item.text]), [['P1', 'el ancla va primero']]);
  const lobby = createGames()['bite-escape'], { r: room, p } = lobby.newRoom({ name: 'Ana' });
  const guest = lobby.joinRoom(room, { name: 'Pau' }).p;
  assert.throws(() => lobby.actions.configure(room, guest, { rev: room.rev, theme: 'faro', level: 'calm' }));
  for (const bad of [{ theme: 'luna', level: 'calm' }, { theme: 'faro', level: 'constructor' }, { theme: 'faro' }]) assert.throws(() => lobby.actions.configure(room, p, { rev: room.rev, ...bad }));
  for (const theme of escapeThemes) lobby.actions.configure(room, p, { rev: room.rev, theme, level: 'calm' });
  lobby.actions.start(room, p, { rev: room.rev });
  assert.equal(room.theme, 'templo');
  assert.equal(room.clock, escapeLevels.calm.minutes * 60_000);
  assert.deepEqual(compare([1, 2, 3], [1, 3, 5]), [1, 1]);
});

test('una partida guardada con las reglas anteriores vuelve a la sala de espera', () => {
  const { game } = setup(1);
  const old = { phase: 'escape', round: 4, device: { answer: [1] }, deadline: 5, players: [] };
  game.restore(old);
  assert.deepEqual([old.phase, old.deadline, old.device], ['lobby', null, undefined]);
  const finished = { phase: 'finished', round: 9, players: [] };
  game.restore(finished);
  assert.equal(finished.phase, 'lobby');
});

test('escapar de verdad, por la red, desbloquea el marco, que se guarda y no puede falsificarse', async t => {
  const f = await fixture(t);
  const account = await profile(f, 'Nora', '🌙');
  const update = { name: 'Nora', avatar: '🐱', frame: 'vault', backdrop: 'polar' };
  await f.api('/profile', 'POST', update, account.token, 400);
  const peers = [await f.peer('bite-escape', account), await f.peer('bite-escape')], [a, b] = peers;
  const { code } = await action(a, 'create', { name: 'Nora' });
  await action(b, 'join', { name: 'Biel', code });
  const ready = await state(a, s => s.players.length === 2);
  await action(a, 'start', { rev: ready.rev });
  const send = (peer, event, data = {}) => action(peer, event, { rev: peer.state.rev, round: peer.state.round, match: peer.state.match, ...data });
  await Promise.all(peers.map(peer => state(peer, s => s.phase === 'briefing')));
  for (let round = 1; round <= 6; round++) {
    for (const peer of peers) await send(peer, 'ready');
    const views = await Promise.all(peers.map(peer => state(peer, s => s.phase === 'escape' && s.round === round)));
    for (const [event, data, who] of moves(views)) await send(peers[who], event, data);
    if (['floor', 'ritual'].includes(views[0].puzzle.type)) continue;
    const { version } = (await state(a, s => s.puzzle?.version >= moves(views).length)).puzzle;
    for (const peer of peers) await send(peer, 'turn', { version });
  }
  await state(a, s => s.phase === 'finished' && s.won);
  await state(b, s => s.phase === 'finished' && s.won);
  const saved = await f.api('/profile', 'GET', undefined, account.token);
  assert.deepEqual(milestones(saved.stats).filter(item => item.earned).map(item => item.id), ['bite', 'star', 'key']);
  await f.api('/profile', 'POST', update, account.token);
  await f.restart();
  const kept = await f.api('/profile', 'GET', undefined, account.token);
  for (const key of Object.keys(update)) assert.equal(kept[key], update[key]);
  await f.api('/profile', 'POST', { ...update, frame: 'crown' }, account.token, 400);
  await f.api('/profile', 'POST', { ...update, backdrop: 'evil' }, account.token, 400);
});

test('Los cierres no desbloquean logros y los eventos solo cuentan juegos diferentes', () => {
  assert.ok(milestones([{game:'orbit',played:4,wins:0,closed:4}]).every(m=>!m.earned));
  const winter=season(null,new Date(2026,11,24));
  assert.equal(winter.id,'snow');
  assert.equal(season(null,new Date(2027,0,6)).year,winter.year);
  assert.equal(season(null,new Date(2026,6,1)).id,'sun');
  assert.equal(season(null,new Date(2026,9,31)).id,'spooky');
  assert.equal(season(null,new Date(2026,4,10)),null);
  const data = new Map(), client = {get:key=>data.get(key), set:(key,value)=>data.set(key,value)};
  for(const game of ['orbit','orbit','codicia','spark']) trackFestival(client,game,winter,game==='orbit');
  const {rows}=[...data.values()][0];
  assert.equal(rows.length,3);
  assert.deepEqual(rows.find(row=>row.game==='orbit'),{game:'orbit',played:2,won:2});
});
