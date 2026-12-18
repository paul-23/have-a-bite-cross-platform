import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { createRoomEntry } from '../src/room-entry.js';
import { action, fixture, profile, state } from './support/platform-fixture.mjs';

function entry(checking) {
  const socket = new EventEmitter();
  const busy = [], sent = [], replies = [], errors = [];
  socket.connect = () => { socket.active = true; };
  socket.timeout = () => ({ emit: (...args) => sent.push(args) });
  const control = createRoomEntry(socket, {
    checking, available: () => true, offline: () => false, timeout: () => 'timeout',
    busy: event => busy.push(event)
  });
  const submit = () => control.submit('create', { name: 'Ana' }, r => replies.push(r), e => errors.push(e));
  return { socket, busy, sent, replies, errors, submit, cancel: control.cancel, ready: control.ready };
}

test('Crear durante la conexión envía una sola vez, incluso con pulsaciones y conexiones repetidas', () => {
  const {socket, submit, sent, busy, replies} = entry();
  submit();
  submit();
  assert.equal(sent.length, 0);
  assert.equal(socket.active, true);
  socket.connected = true;
  socket.emit('connect');
  submit();
  socket.emit('connect');
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].slice(0, 2), ['create', { name: 'Ana' }]);
  sent[0][2](null, {ok:true});
  assert.deepEqual(replies, [{ok:true}]);
  assert.deepEqual(busy, ['create', null]);
});

test('Salir o agotar el tiempo cancela la entrada y permite reintentar sin crear salas fantasma', t => {
  t.mock.timers.enable({apis:['setTimeout']});
  const {socket, submit, sent, errors, cancel, replies} = entry();
  submit();
  cancel();
  socket.emit('connect');
  submit();
  t.mock.timers.tick(15001);
  socket.emit('connect');
  assert.deepEqual(errors, ['timeout']);
  assert.equal(sent.length, 0);
  socket.connected = true;
  submit();
  cancel();
  sent[0][2](null, {ok:true});
  assert.deepEqual(replies, []);
});

test('Un cambio antes de crear y otro dentro de la sala actualizan solo el perfil público de los participantes', {timeout:8000}, async t => {
  const f = await fixture(t);
  const a = await profile(f,'Ana');
  const owner = await f.peer('secuencia', a);
  const guest = await f.peer('secuencia');
  const other = await f.peer('secuencia');
  await action(other,'create',{name:'Roc'});
  const changes = [], unrelated = [];
  guest.on('hab:appearance', data => changes.push(data));
  other.on('hab:appearance', data => unrelated.push(data));
  const edit = avatar => f.api('/profile','POST',{ name:'Ana', avatar }, a.token);
  await edit('🤖');
  const {code} = await action(owner,'create',{name:'Ana'});
  await action(guest,'join',{name:'Mar',code});
  const person = s => s.players.find(p => p.profile?.id === a.id)?.profile;
  await state(guest,s => person(s)?.avatar === '🤖');
  const updated = await edit('🐱');
  await action(guest,'leave');
  await state(owner,s => s.players.length === 1 && person(s)?.avatar === '🐱');
  assert.deepEqual(unrelated, []);
  assert.equal(changes.length, 1);
  assert.deepEqual(Object.keys(changes[0]).sort(), ['avatar','backdrop','frame','id','name','photo','username']);
  assert.equal(changes[0].avatar, updated.avatar);
});

test('Al desbloquear, espera al pulso de la conexión existente o a su sustituta', () => {
  for (const dropped of [true, false]) {
    let checking = true;
    const {socket, submit, sent, ready, cancel} = entry(() => checking);
    socket.connected = true;
    submit();
    assert.equal(sent.length, 0);
    checking = false;
    if (dropped) socket.emit('connect');
    else ready();
    assert.equal(sent.length, 1);
    ready();
    socket.emit('connect');
    assert.equal(sent.length, 1);
    cancel();
  }
});
