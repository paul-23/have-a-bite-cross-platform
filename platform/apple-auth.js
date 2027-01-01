// Sign in with Apple (AUDITORIA.md T-10). Necesario en App Store si se ofrece Google para la cuenta principal
// (guideline 4.8). Mismo flujo que Google: la app abre Apple en el navegador, Apple devuelve el resultado a
// /auth/apple/callback y la app pregunta por él con un ticket de un solo uso.
import { suspensionText } from './moderation.js';
import { createHash, createPrivateKey, createPublicKey, randomBytes, sign, verify } from 'node:crypto';
import { emailAddress } from './credentials.js';
import { checkCode, digest, newCode, proof } from './sign-in-check.js';
import { usernameOf } from './store.js';

const issuer = 'https://appleid.apple.com';
const secret = () => randomBytes(32).toString('base64url');
const validSecret = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const b64 = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const sha256 = value => createHash('sha256').update(value).digest('hex');

export function createAppleAuth(store, {
  serviceId = process.env.APPLE_SIGNIN_SERVICE_ID,
  keyId = process.env.APPLE_SIGNIN_KEY_ID,
  privateKey = process.env.APPLE_SIGNIN_KEY,
  teamId = process.env.APPLE_TEAM_ID,
  publicOrigin = process.env.HAB_PUBLIC_ORIGIN || process.env.RENDER_EXTERNAL_URL,
  request = globalThis.fetch
} = {}) {
  if (!serviceId || !keyId || !privateKey || !teamId || !publicOrigin) return null;
  const origin = new URL(publicOrigin);
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
    throw Error('HAB_PUBLIC_ORIGIN debe ser el origen HTTPS público del servidor.');
  }
  const key = createPrivateKey(privateKey.replaceAll('\\n', '\n'));
  const redirect = origin.origin + '/auth/apple/callback';
  let keys = null;

  // Secreto de cliente: un JWT ES256 firmado con la clave de Sign in with Apple (válido 5 minutos).
  function clientSecret() {
    const now = Math.floor(Date.now() / 1000);
    const input = b64({ alg: 'ES256', kid: keyId }) + '.' + b64({ iss: teamId, iat: now, exp: now + 300, aud: issuer, sub: serviceId });
    return input + '.' + sign('sha256', Buffer.from(input), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  }

  async function appleKeys(refresh = false) {
    if (keys && !refresh && keys.expires > Date.now()) return keys.list;
    const response = await request(issuer + '/auth/keys', { signal: AbortSignal.timeout(7000) });
    if (!response.ok) throw Error('Apple no devolvió sus claves.');
    const { keys: list } = await response.json();
    keys = { list, expires: Date.now() + 3_600_000 };
    return list;
  }

  // Comprueba firma, emisor, destinatario, caducidad y nonce del id_token de Apple.
  async function verifyToken(token, nonce) {
    const [header, payload, signature] = String(token).split('.');
    if (!header || !payload || !signature) throw Error();
    const { kid, alg } = JSON.parse(Buffer.from(header, 'base64url'));
    if (alg !== 'RS256') throw Error();
    let jwk = (await appleKeys()).find(item => item.kid === kid);
    if (!jwk) jwk = (await appleKeys(true)).find(item => item.kid === kid);
    if (!jwk) throw Error();
    const valid = verify('RSA-SHA256', Buffer.from(header + '.' + payload), createPublicKey({ key: jwk, format: 'jwk' }),
      Buffer.from(signature, 'base64url'));
    const claims = JSON.parse(Buffer.from(payload, 'base64url'));
    if (!valid || claims.iss !== issuer || claims.aud !== serviceId || !(claims.exp * 1000 > Date.now())
      || claims.nonce !== sha256(nonce) || typeof claims.sub !== 'string' || !claims.sub || claims.sub.length > 128) throw Error();
    return claims;
  }

  async function revoke(refreshToken) {
    if (!refreshToken) return;
    await request(issuer + '/auth/revoke', {
      method: 'POST', signal: AbortSignal.timeout(7000),
      body: new URLSearchParams({ client_id: serviceId, client_secret: clientSecret(), token: refreshToken, token_type_hint: 'refresh_token' })
    }).catch(() => {});
  }

  return {
    revoke,
    async start(profile, native = false, modern = false) {
      const state = secret(), ticket = secret(), nonce = secret(), browser = native ? null : proof();
      await store.startApple({ state, ticket, nonce, profile, modern, browser: browser && digest(browser), expires: Date.now() + 600_000 });
      const url = new URL(issuer + '/auth/authorize');
      url.search = new URLSearchParams({
        client_id: serviceId, redirect_uri: redirect, response_type: 'code', response_mode: 'form_post',
        scope: 'name email', state, nonce: sha256(nonce)
      });
      return { url: url.href, ticket, browser };
    },
    async callback(body, cookie) {
      if (!validSecret(body?.state)) return false;
      const flow = await store.claimAppleCallback(body.state);
      if (!flow) return false;
      let outcome;
      try {
        if (typeof body.code !== 'string' || !body.code || body.code.length > 4096) throw Error();
        const response = await request(issuer + '/auth/token', {
          method: 'POST', signal: AbortSignal.timeout(7000),
          body: new URLSearchParams({ client_id: serviceId, client_secret: clientSecret(), code: body.code, grant_type: 'authorization_code', redirect_uri: redirect })
        });
        if (!response.ok) throw Error();
        const tokens = await response.json();
        const claims = await verifyToken(tokens.id_token, flow.nonce);
        // Apple solo envía el nombre la primera vez, en el campo «user» del formulario.
        let name = '';
        try {
          const user = typeof body.user === 'string' ? JSON.parse(body.user) : null;
          name = [user?.name?.firstName, user?.name?.lastName].filter(part => typeof part === 'string').join(' ').trim().slice(0, 36);
        } catch { /* sin nombre */ }
        const verified = claims.email_verified === true || claims.email_verified === 'true';
        outcome = {
          subject: claims.sub, name,
          email: verified && typeof claims.email === 'string' ? emailAddress(claims.email) : null,
          refreshToken: typeof tokens.refresh_token === 'string' ? tokens.refresh_token : null
        };
      } catch {
        outcome = { error: 'No se pudo completar el acceso con Apple. Vuelve a intentarlo.' };
      }
      // Ha vuelto por un navegador que no es el que empezó.
      if (flow.browser && !outcome.error && !(cookie && flow.browser === digest(cookie))) outcome = { error: 'No se pudo completar el acceso con Apple. Vuelve a intentarlo.' };
      const code = flow.browser || outcome.error ? null : newCode();
      await store.finishAppleCallback(body.state, { ...outcome, code: code && digest(code) });
      return !outcome.error && { code: flow.modern ? code : null };
    },
    async complete({ ticket, username, name, code } = {}, profile) {
      if (!validSecret(ticket)) throw Error('Solicitud de Apple no válida.');
      const flow = await store.appleFlow(ticket);
      if (!flow || flow.profile !== (profile ?? null)) throw Error('La solicitud de Apple ya se ha usado o ha caducado.');
      if (flow.error) throw Error(flow.error);
      if (!flow.subject) return { status: 'pending' };
      const missing = await checkCode(flow, code, { wrong: () => store.missCode('apple', ticket), right: () => store.clearCode('apple', ticket) });
      if (missing) return missing;
      const existing = await store.appleAccount(flow.subject);
      // Las direcciones privadas de Apple (privaterelay) nunca coinciden con otras cuentas.
      if (!existing && flow.email && !profile) {
        if (await store.credentials(flow.email)) {
          throw Error('Ese correo ya tiene un perfil. Entra con él y vincula Apple desde Perfil → Cuenta.');
        }
      }
      if (profile) {
        if (existing && existing.profile !== profile) throw Error('Ese acceso de Apple ya está vinculado a otro perfil.');
        if (!existing && await store.profileApple(profile)) throw Error('Este perfil ya está vinculado a Apple.');
        if (!existing) await store.linkApple(ticket, profile, flow);
        return { status: 'linked', apple: true };
      }
      if (existing) {
        const suspension = await store.suspended(existing.profile);
        if (suspension) throw Error(suspensionText(suspension));
        const account = await store.signInApple(ticket, existing.profile, flow);
        return { status: 'signed-in', account: { ...account, apple: true } };
      }
      if (username === undefined) return { status: 'username', name: flow.name };
      const account = await store.saveProfile(null, { name, username: usernameOf(username) }, undefined, undefined,
        store.appleLink(ticket, flow));
      return { status: 'signed-in', account: { ...account, apple: true } };
    }
  };
}
