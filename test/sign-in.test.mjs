import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scryptSync } from 'node:crypto';
import { checkPassword, makePassword, outdatedPassword } from '../platform/credentials.js';
import { clientNetwork, realClient } from '../platform/limits.js';
import { openDatabase } from '../platform/store.js';
import { fixture } from './support/platform-fixture.mjs';

const googleOptions = {
  clientId: 'example', clientSecret: 'private', publicOrigin: 'https://test.example',
  request: async url => Response.json(url.includes('/token') ? { access_token: 'access' } : { sub: 'persona', name: 'Ana' })
};
const callback = flow => '/auth/google/callback?code=x&state=' + new URL(flow.url).searchParams.get('state');

test('mandar a otra persona el enlace de Google no sirve para entrar en su cuenta', async t => {
  const f = await fixture(t, { googleOptions }), complete = (body, status) => f.api('/auth/google/complete', 'POST', body, undefined, status);
  const own = await f.api('/auth/google/start', 'POST', { confirm: true });
  await f.page(callback(own));
  const account = (await complete({ ticket: own.ticket, username: 'ana_real', name: 'Ana' })).account;

  // Otra persona empieza y Ana abre la dirección en su navegador, que no tiene la cookie.
  const flow = await f.api('/auth/google/start', 'POST', { confirm: true });
  const response = await fetch(f.url + callback(flow)), html = await response.text(), code = html.match(/class="code">(\d{3}) (\d{3})</).slice(1).join('');
  assert.equal(response.status, 200);
  assert.doesNotMatch(html, /<script/);
  assert.match(html, /no le des el código a nadie/);
  assert.deepEqual(await complete({ ticket: flow.ticket }), { status: 'confirm' });
  const wrong = code === '000000' ? '111111' : '000000';
  for (let i = 0; i < 4; i++) await complete({ ticket: flow.ticket, code: wrong }, 400);
  // Quien ve el código puede seguir; al quinto fallo se acabó.
  assert.equal((await complete({ ticket: flow.ticket, code: code.slice(0, 3) + ' ' + code.slice(3) })).account.id, account.id);
  const other = await f.api('/auth/google/start', 'POST', { confirm: true });
  await fetch(f.url + callback(other));
  for (let i = 0; i < 5; i++) await complete({ ticket: other.ticket, code: 'x' }, 400);
  assert.match((await complete({ ticket: other.ticket }, 400)).error, /caducado/);

  // Una app sin actualizar no sabe pedir el código: se le dice qué hacer y tampoco entra.
  const old = await f.api('/auth/google/start', 'POST', { native: true });
  const page = await (await fetch(f.url + callback(old))).text();
  assert.match(page, /haveabite:\/\/open\/auth\/google"/);
  assert.match((await complete({ ticket: old.ticket }, 400)).error, /actualizarlo/);
});

test('las contraseñas antiguas siguen valiendo y se guardan con el coste nuevo al entrar', async t => {
  const password = 'una clave de antes', salt = 'ab'.repeat(16), old = salt + ':' + scryptSync(password, salt, 64).toString('hex');
  assert.equal(await checkPassword(password, old), true);
  assert.equal(await checkPassword('otra clave de antes', old), false);
  assert.equal(await checkPassword(password, undefined), false);
  assert.equal(outdatedPassword(old), true);
  assert.equal(outdatedPassword(await makePassword(password)), false);

  const f = await fixture(t), login = { email: 'ana@example.test', password };
  await f.api('/profile', 'POST', { name: 'Ana', ...login });
  const edit = async (...args) => { const { client } = openDatabase(f.filename); try { return (await client.execute(...args)).rows; } finally { client.close(); } };
  await f.restart(() => edit({ sql: 'UPDATE profile_credentials SET password = ?', args: [old] }));
  await f.api('/profile/login', 'POST', login);
  let saved;
  for (let i = 0; i < 60 && (!saved || outdatedPassword(saved)); i++) {
    await new Promise(done => setTimeout(done, 50));
    saved = (await edit('SELECT password FROM profile_credentials'))[0].password;
  }
  assert.equal(outdatedPassword(saved), false);
  await f.api('/profile/login', 'POST', login);
});

test('detrás de Cloudflare se cuenta a cada persona y no se cree a quien finge serlo', () => {
  const visitor = { 'cf-connecting-ip': '203.0.113.9' };
  assert.equal(realClient('172.70.1.2', visitor), '203.0.113.9');
  assert.equal(realClient('2a06:98c0::1', visitor), '203.0.113.9');
  assert.equal(realClient('198.51.100.7', visitor), '198.51.100.7');
  assert.equal(realClient('172.70.1.2', { 'cf-connecting-ip': 'nada' }), '172.70.1.2');
  assert.equal(realClient('172.70.1.2', {}), '172.70.1.2');
  assert.equal(clientNetwork({ 'x-forwarded-for': '203.0.113.9' }, '10.0.0.1', { HAB_TRUST_PROXY: '1' }), '203.0.113.9');
});
