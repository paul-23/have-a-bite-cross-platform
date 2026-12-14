import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateKeyPairSync, sign, verify } from 'node:crypto';
import { fixture, legal, profile } from './support/platform-fixture.mjs';

const serviceId = 'com.haveabite.web';
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function fakeApple() {
  const client = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const signing = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = { ...signing.publicKey.export({ format: 'jwk' }), kid: 'clave-1', alg: 'RS256', use: 'sig' };
  const state = { subject: 'apple-usuario-1', email: 'ana@privaterelay.appleid.com', nonce: null, revoked: [], tamper: false };
  function idToken(claims) {
    const input = b64({ alg: 'RS256', kid: 'clave-1' }) + '.' + b64(claims);
    const signature = sign('RSA-SHA256', Buffer.from(input), state.tamper ? generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey : signing.privateKey);
    return input + '.' + signature.toString('base64url');
  }
  async function request(url, options = {}) {
    if (url === 'https://appleid.apple.com/auth/keys') return Response.json({ keys: [jwk] });
    const body = new URLSearchParams(options.body);
    // El secreto de cliente debe ser un JWT ES256 válido firmado con la clave de Sign in with Apple.
    const [header, payload, signature] = body.get('client_secret').split('.');
    assert.equal(verify('sha256', Buffer.from(header + '.' + payload), { key: client.publicKey, dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url')), true);
    assert.equal(JSON.parse(Buffer.from(payload, 'base64url')).sub, serviceId);
    if (url === 'https://appleid.apple.com/auth/revoke') {
      state.revoked.push(body.get('token'));
      return new Response(null, { status: 200 });
    }
    assert.equal(url, 'https://appleid.apple.com/auth/token');
    if (body.get('code') !== 'codigo-valido') return new Response('{}', { status: 400 });
    const now = Math.floor(Date.now() / 1000);
    return Response.json({
      refresh_token: 'refresco-' + state.subject,
      id_token: idToken({ iss: 'https://appleid.apple.com', aud: serviceId, iat: now, exp: now + 600, sub: state.subject,
        email: state.email, email_verified: 'true', nonce: state.nonce })
    });
  }
  const options = {
    serviceId, keyId: 'ABC123DEFG', teamId: 'TEAM123456', publicOrigin: 'https://test.example',
    privateKey: client.privateKey.export({ type: 'pkcs8', format: 'pem' }), request
  };
  return { state, options };
}

async function appleFlow(f, apple, token) {
  const start = await f.api('/auth/apple/start', 'POST', {}, token);
  const url = new URL(start.url);
  assert.equal(url.origin + url.pathname, 'https://appleid.apple.com/auth/authorize');
  assert.equal(url.searchParams.get('response_mode'), 'form_post');
  assert.equal(url.searchParams.get('scope'), 'name email');
  assert.equal(url.searchParams.get('redirect_uri'), 'https://test.example/auth/apple/callback');
  apple.state.nonce = url.searchParams.get('nonce');
  assert.equal((await f.api('/auth/apple/complete', 'POST', { ticket: start.ticket }, token)).status, 'pending');
  const form = new URLSearchParams({ state: url.searchParams.get('state'), code: 'codigo-valido',
    user: JSON.stringify({ name: { firstName: 'Ana', lastName: 'Apple' } }) });
  const post = () => f.page('/auth/apple/callback', { method: 'POST', body: form, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  return { ticket: start.ticket, callback: post };
}

test('Sign in with Apple crea la cuenta, vuelve a entrar, vincula y revoca el acceso al borrar', async t => {
  const apple = fakeApple();
  const f = await fixture(t, { appleOptions: apple.options });
  assert.equal((await f.api('/config')).apple, true);

  const first = await appleFlow(f, apple);
  assert.equal((await first.callback()).status, 200);
  assert.equal((await first.callback()).status, 400, 'el callback es de un solo uso');
  assert.deepEqual(await f.api('/auth/apple/complete', 'POST', { ticket: first.ticket }), { status: 'username', name: 'Ana Apple' });
  await f.api('/auth/apple/complete', 'POST', { ticket: first.ticket, username: 'ana_apple', name: 'Ana' }, undefined, 400);
  const created = await f.api('/auth/apple/complete', 'POST', { ticket: first.ticket, username: 'ana_apple', name: 'Ana', ...legal });
  assert.equal(created.status, 'signed-in');
  const view = await f.api('/profile', 'GET', undefined, created.account.token);
  assert.equal(view.apple, true);
  assert.equal(view.appleEmail, 'ana@privaterelay.appleid.com');
  assert.equal(view.legal.accepted, legal.acceptTerms);

  const again = await appleFlow(f, apple);
  await again.callback();
  const signedIn = await f.api('/auth/apple/complete', 'POST', { ticket: again.ticket });
  assert.equal(signedIn.account.id, created.account.id);

  // Vincular Apple a un perfil ya existente.
  const local = await profile(f, 'Bruno');
  apple.state.subject = 'apple-usuario-2';
  const linking = await appleFlow(f, apple, local.token);
  await linking.callback();
  assert.deepEqual(await f.api('/auth/apple/complete', 'POST', { ticket: linking.ticket }, local.token), { status: 'linked', apple: true });
  assert.equal((await f.api('/profile', 'GET', undefined, local.token)).apple, true);

  await f.api('/profile', 'DELETE', { confirm: 'ana_apple' }, created.account.token, 204);
  assert.deepEqual(apple.state.revoked, ['refresco-apple-usuario-1']);
});

test('un id_token con una firma que no es de Apple se rechaza', async t => {
  const apple = fakeApple();
  const f = await fixture(t, { appleOptions: apple.options });
  apple.state.tamper = true;
  const flow = await appleFlow(f, apple);
  assert.equal((await flow.callback()).status, 400);
  const failed = await f.api('/auth/apple/complete', 'POST', { ticket: flow.ticket }, undefined, 400);
  assert.match(failed.error, /Apple/);
});

test('sin claves de Apple el acceso no se ofrece', async t => {
  const f = await fixture(t);
  assert.equal((await f.api('/config')).apple, false);
  await f.api('/auth/apple/start', 'POST', {}, undefined, 503);
});
