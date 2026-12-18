import { setTimeout as sleep } from 'node:timers/promises';
import { createHash } from 'node:crypto';

function transient(error) {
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
      const session = await read;
      if (!session) return null;
      if (before !== revision) return authenticate(token, { includeAdult });
      entry = { ...session, until: now + 2000 };
      if (sessions.size >= 2048) sessions.delete(sessions.keys().next().value);
      sessions.set(key, entry);
    }
    const profile = { ...entry.profile };
    return includeAdult ? {profile, adult:entry.adult} : profile;
  };
  for (const method of ['saveProfile','savePhoto','confirmAdult','resetName','revokeDevice','revokeAllDevices','suspend','deleteProfile']) {
    const write = store[method].bind(store);
    store[method] = async (id, ...args) => {
      try { return await write(id, ...args); }
      finally {
        if (id) {
          revision++;
          pending.clear();
          for (const [key, entry] of sessions) if (entry.profile.id === id) sessions.delete(key);
        }
      }
    };
  }
  return store;
}
