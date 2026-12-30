import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createResolver, scrub } from '../platform/app-errors.js';
import { watchErrors } from '../src/app-errors.js';
import { fixture } from './support/platform-fixture.mjs';

test('los fallos se agrupan, avisan al repetirse y se pueden dar por resueltos', async t => {
  const f = await fixture(t), admin = await f.api('/profile', 'POST', { name: 'Jefa' }), guest = await f.api('/profile', 'POST', { name: 'Otra' });
  await f.restartWith({ adminProfiles: admin.id });
  const send = (more = {}) => f.api('/errors', 'POST', { message: "TypeError: Cannot read properties of null (reading 'x')", stack: 'at foo (https://haveabiteplay.com/ultima/app.js?v=1234:1:50)', game: 'ultima', platform: 'ios', agent: 'Safari 18 · iOS 18.2', ...more }, undefined, 204);
  for (let i = 0; i < 4; i++) await send();
  await send({ platform: 'android' });
  await send({ message: 'Otro fallo distinto', game: 'inventado' });
  for (const wrong of [{ message: '' }, { message: 7 }, { platform: 'server' }, { platform: 'x' }]) await send(wrong);
  await f.api('/admin/errors', 'GET', undefined, guest.token, 403);
  const { errors } = await f.api('/admin/errors', 'GET', undefined, admin.token);
  assert.equal(errors.length, 2);
  const main = errors.find(item => item.game === 'ultima');
  assert.equal(main.total, 5);
  assert.deepEqual(main.platforms, { ios: 4, android: 1 });
  assert.equal(errors.find(item => item !== main).game, null);
  assert.equal((await f.api('/admin/overview', 'GET', undefined, admin.token)).counts.openErrors, 2);
  assert.ok((await f.api('/notifications', 'GET', undefined, admin.token)).some(notice => /repitiendo/.test(notice.text)));
  await f.api('/admin/errors/' + main.id, 'POST', {}, guest.token, 403);
  await f.api('/admin/errors/' + main.id, 'POST', {}, admin.token, 204);
  // En la misma versión sigue resuelto; en otra se abre de nuevo.
  await send();
  const status = async () => (await f.api('/admin/errors', 'GET', undefined, admin.token)).errors.find(item => item.id === main.id).status;
  assert.equal(await status(), 'done');
  await send({ build: 'a'.repeat(20) });
  assert.equal(await status(), 'open');
});

test('nadie puede llenar el registro de fallos', async t => {
  const f = await fixture(t), admin = await f.api('/profile', 'POST', { name: 'Jefa' });
  await f.restartWith({ adminProfiles: admin.id });
  for (let i = 0; i < 45; i++) await f.api('/errors', 'POST', { message: 'Fallo ' + String.fromCharCode(103 + i % 20).repeat(4 + i), platform: 'desktop' }, undefined, 204);
  assert.equal((await f.api('/admin/errors', 'GET', undefined, admin.token)).errors.length, 30);
});

test('lo que se guarda de un fallo no identifica a nadie', () => {
  const text = scrub(`Unexpected token en "la frase que escribió Marta en la partida" de ana@example.test, sala K7M2PQ en https://haveabiteplay.com/ultima/?room=K7M2PQ#abc ${'ab12'.repeat(16)}`, 400);
  for (const secret of ['Marta', 'ana@', 'K7M2PQ', 'ab12ab12', 'room=']) assert.doesNotMatch(text, new RegExp(secret));
  assert.match(text, /https:\/\/haveabiteplay\.com\/ultima\//);
});

test('las posiciones de la web comprimida se traducen al archivo original', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'hab-maps-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  await mkdir(join(dir, 'ultima'));
  await writeFile(join(dir, 'ultima', 'app.js.map'), JSON.stringify({ version: 3, sources: ['src/ultima/app.js'], names: [], mappings: 'AAEA' }));
  const resolve = createResolver(dir);
  assert.deepEqual(resolve('at x (https://haveabiteplay.com/ultima/app.js:1:1)'), { text: 'at x (src/ultima/app.js:3)', place: 'src/ultima/app.js:3' });
  assert.equal(resolve('x@capacitor://localhost/ultima/app.js:1:9').place, 'src/ultima/app.js:3');
  assert.deepEqual(resolve('at y (https://haveabiteplay.com/bridge.js:1:9)'), { text: 'at y (bridge.js:1:9)', place: null });
  assert.equal(resolve('at z (https://haveabiteplay.com/../../etc/passwd.js:1:1)').place, null);
});

test('la app solo manda fallos suyos, pocos y sin repetir', () => {
  const sent = [], listeners = {};
  const target = { Error, document: { querySelector: () => ({ content: 'b'.repeat(20) }) }, navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Mobile/15E148 Safari/604.1' }, addEventListener: (name, fn) => { listeners[name] = fn; } };
  watchErrors({ endpoint: 'https://x.test', game: 'orbit', platform: 'ios', target, request: async (_url, options) => { sent.push(JSON.parse(options.body)); } });
  const fail = (error, more) => listeners.error({ error, message: 'Uncaught ' + error, ...more });
  fail(new TypeError('a.b is null'));
  fail(new TypeError('a.b is null'));
  listeners.unhandledrejection({ reason: Object.assign(Error('No se pudo conectar'), { unreachable: true }) });
  listeners.unhandledrejection({ reason: new TypeError('Failed to fetch') });
  listeners.error({ message: 'Script error.' });
  listeners.error({});
  fail(new TypeError('ajeno'), { filename: 'chrome-extension://abc/x.js' });
  assert.equal(sent.length, 1);
  assert.deepEqual([sent[0].message, sent[0].game, sent[0].platform, sent[0].agent], ['TypeError: a.b is null', 'orbit', 'ios', 'Safari 18 · iOS 18.2']);
  for (let i = 0; i < 20; i++) fail(new RangeError('n' + i));
  assert.equal(sent.length, 6);
});
