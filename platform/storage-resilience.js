import { setTimeout as sleep } from 'node:timers/promises';
import { createHash } from 'node:crypto';

// El código de un error no siempre es texto: el de un tiempo agotado es un número.
export const isConstraint = error => /^SQLITE_CONSTRAINT/.test(error?.code);

export function transient(error) {
  for (let e = error; e; e = e.cause) {
    if (/^SQLITE_CONSTRAINT/.test(e.code)) return false;
    if (['TimeoutError', 'AbortError'].includes(e.name)
      || /^(SQLITE_BUSY|SQLITE_LOCKED|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|EPIPE|UND_ERR_)/.test(e.code)
      || [408, 429, 500, 502, 503, 504].includes(e.status)
      || /fetch failed|network error|timed out|HTTP (?:status )?(408|429|50[0234])\b/i.test(e.message)) return true;
  }
  return false;
}

// Reuse the same serialized snapshot, notice IDs and writer fence on retry.
export async function retrySnapshot(write, wait = sleep) {
  for (let attempt = 0; ; attempt++) {
    try { return await write(attempt); }
    catch (error) {
      if (attempt >= 2 || !transient(error)) throw error;
      await wait(120 * 3 ** attempt + Math.floor(Math.random() * 80));
    }
  }
}

// Only cache successful authentication, keyed by digest. Never cache authorization
// decisions about friends, room seats, roles or the content of private views.
// If the database is briefly unreachable, a session verified minutes ago can still
// reconnect to its game. Logging out, suspending or deleting drops it at once.
const outageMs = 15 * 60_000;
export function cacheSessions(store) {
  const sessions = new Map(), pending = new Map();
  const authenticate = store.authenticate.bind(store);
  let revision = 0;
  store.authenticate = async (token, { includeAdult = false } = {}) => {
    if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return null;
    const key = createHash('sha256').update(token).digest('hex');
    const now = Date.now();
    let entry = sessions.get(key);
    if (!entry || entry.until <= now) {
      const before = revision;
      // The lobby, platform socket and game often authenticate together.
      let read = pending.get(key);
      if (!read) {
        read = authenticate(token, { includeAdult: true }).finally(() => {
          if (pending.get(key) === read) pending.delete(key);
        });
        pending.set(key, read);
      }
      let session;
      try { session = await read; }
      catch (error) {
        const known = sessions.get(key);
        if (!known || known.until + outageMs <= Date.now() || !transient(error)) throw error;
        return includeAdult ? { profile: { ...known.profile }, adult: known.adult } : { ...known.profile };
      }
      if (!session) {
        sessions.delete(key);
        return null;
      }
      if (before !== revision) return authenticate(token, { includeAdult });
      entry = { ...session, until: now + 2000 };
      if (sessions.size >= 2048) sessions.delete(sessions.keys().next().value);
      sessions.set(key, entry);
    }
    const profile = { ...entry.profile };
    return includeAdult ? {profile, adult:entry.adult} : profile;
  };
  const forget = id => {
    revision++;
    pending.clear();
    for (const [key, entry] of sessions) if (entry.profile.id === id) sessions.delete(key);
  };
  // La contraseña nueva se guarda con el código del correo: la cuenta solo se sabe al terminar.
  const { resetPassword } = store;
  if (resetPassword) store.resetPassword = async (...args) => {
    const done = await resetPassword.apply(store, args);
    if (done) forget(done.profile);
    return done;
  };
  for (const method of ['saveProfile','savePhoto','confirmAdult','resetName','rename','revokeDevice','revokeAllDevices','suspend','deleteProfile']) {
    const write = store[method].bind(store);
    store[method] = async (id, ...args) => {
      try { return await write(id, ...args); }
      finally {
        if (id) forget(id);
      }
    };
  }
  return store;
}
