import { suspensionText } from './moderation.js';
import { createHash, randomBytes } from 'node:crypto';
import { emailAddress } from './credentials.js';
import { checkCode, digest, newCode, proof } from './sign-in-check.js';
import { usernameOf } from './store.js';

const secret = () => randomBytes(32).toString('base64url');
const validSecret = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);

export function createGoogleAuth(store, {
  clientId = process.env.GOOGLE_CLIENT_ID,
  clientSecret = process.env.GOOGLE_CLIENT_SECRET,
  publicOrigin = process.env.HAB_PUBLIC_ORIGIN || (process.env.RENDER_EXTERNAL_URL),
  request = globalThis.fetch
} = {}) {
  if (!clientId || !clientSecret || !publicOrigin) return null;
  const origin = new URL(publicOrigin);
  if (origin.protocol !== 'https:' || origin.href !== origin.origin + '/') {
    throw Error('HAB_PUBLIC_ORIGIN debe ser el origen HTTPS público del servidor.');
  }
  const redirect = origin.origin + '/auth/google/callback';

  return {
    async start(profile, native = false, modern = false) {
      // The callback can only return to the fixed app scheme after this exact state is claimed.
      const state = (native ? 'app.' : '') + secret(), ticket = secret(), verifier = secret(), browser = native ? null : proof();
      const challenge = createHash('sha256').update(verifier).digest('base64url');
      await store.startGoogle({ state, ticket, verifier, profile, modern, browser: browser && digest(browser), expires: Date.now() + 600_000 });
      const url = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      url.search = new URLSearchParams({
        client_id: clientId, redirect_uri: redirect, response_type: 'code', scope: 'openid profile email',
        state, code_challenge: challenge, code_challenge_method: 'S256', prompt: 'select_account'
      });
      return { url: url.href, ticket, browser };
    },
    async callback(query, cookie) {
      if (typeof query.state !== 'string' || !validSecret(query.state.replace(/^app\./, ''))) return false;
      const flow = await store.claimGoogleCallback(query.state);
      if (!flow) return false;
      let outcome;
      try {
        if (typeof query.code !== 'string' || !query.code || query.code.length > 4096) throw Error();
        const token = await request('https://oauth2.googleapis.com/token', {
          method: 'POST',
          body: new URLSearchParams({
            code: query.code, client_id: clientId, client_secret: clientSecret, redirect_uri: redirect,
            code_verifier: flow.verifier, grant_type: 'authorization_code'
          }),
          signal: AbortSignal.timeout(7000)
        });
        if (!token.ok) throw Error();
        const { access_token: accessToken } = await token.json();
        if (typeof accessToken !== 'string' || !accessToken) throw Error();
        const response = await request('https://openidconnect.googleapis.com/v1/userinfo', {
          headers: { Authorization: 'Bearer ' + accessToken }, signal: AbortSignal.timeout(7000)
        });
        if (!response.ok) throw Error();
        const { sub, name, email, email_verified: verified } = await response.json();
        if (typeof sub !== 'string' || !sub || sub.length > 128) throw Error();
        outcome = {
          subject: sub, name: typeof name === 'string' ? name.trim().slice(0, 36) : '',
          email: verified === true && typeof email === 'string' ? emailAddress(email) : null
        };
      } catch {
        outcome = { error: 'No se pudo completar el acceso con Google. Vuelve a intentarlo.' };
      }
      // Ha vuelto por un navegador que no es el que empezó.
      if (flow.browser && !outcome.error && !(cookie && flow.browser === digest(cookie))) outcome = { error: 'No se pudo completar el acceso con Google. Vuelve a intentarlo.' };
      const code = flow.browser || outcome.error ? null : newCode();
      await store.finishGoogleCallback(query.state, { ...outcome, code: code && digest(code) });
      return !outcome.error && { code: flow.modern ? code : null };
    },
    async complete({ ticket, username, name, code } = {}, profile) {
      if (!validSecret(ticket)) throw Error('Solicitud de Google no válida.');
      const flow = await store.googleFlow(ticket);
      if (!flow || flow.profile !== (profile ?? null)) throw Error('La solicitud de Google ya se ha usado o ha caducado.');
      if (flow.error) throw Error(flow.error);
      if (!flow.subject) return { status: 'pending' };
      const missing = await checkCode(flow, code, { wrong: () => store.missCode('google', ticket), right: () => store.clearCode('google', ticket) });
      if (missing) return missing;
      const existing = await store.googleAccount(flow.subject);
      if (!existing && flow.email) {
        const credential = await store.credentials(flow.email);
        if (credential && credential.profile !== profile) {
          throw Error('Ese correo ya tiene un perfil con contraseña. Entra con correo y vincula Google desde Perfil → Cuenta.');
        }
      }
      if (profile) {
        if (existing && existing.profile !== profile) throw Error('Ese acceso de Google ya está vinculado a otro perfil.');
        if (!existing && await store.profileGoogle(profile)) throw Error('Este perfil ya está vinculado a Google.');
        await store.completeGoogle(ticket, profile, flow.subject, true);
        return { status: 'linked', google: true };
      }
      if (existing) {
        const suspension = await store.suspended(existing.profile);
        if (suspension) throw Error(suspensionText(suspension));
        const account = await store.completeGoogle(ticket, existing.profile, flow.subject, false);
        return { status: 'signed-in', account: { ...account, google: true } };
      }
      if (username === undefined) return { status: 'username', name: flow.name };
      const account = await store.saveProfile(null, { name, username: usernameOf(username) }, undefined,
        { subject: flow.subject, email: flow.email, ticket });
      return { status: 'signed-in', account: { ...account, google: true } };
    }
  };
}
