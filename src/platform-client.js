import { tr } from './mobile-utils.js';
const parse = (storage, key, fallback) => {
  try { return JSON.parse(storage.getItem(key)) ?? fallback; } catch { return fallback; }
};

export function platformClient(endpoint) {
  const prefix = 'hab:' + endpoint + ':';
  const get = (key, fallback = null) => parse(localStorage, prefix + key, fallback);
  const set = (key, value) => {
    if (value === null) localStorage.removeItem(prefix + key);
    else localStorage.setItem(prefix + key, JSON.stringify(value));
  };

  return {
    endpoint,
    get,
    set,
    async api(route, method = 'GET', body) {
      const account = get('profile');
      const headers = {};
      if (account?.token) headers.Authorization = 'Bearer ' + account.token;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const response = await fetch(endpoint + '/api' + route, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store', signal: AbortSignal.timeout(12_000)
      });
      if (response.status === 204) return null;
      const result = await response.json().catch(() => null);
      if (!response.ok || !result) {
        const error = Error(tr(result?.error || 'No se pudo conectar con Have a Bite.'));
        if (typeof result?.reason === 'string') error.reason = result.reason;
        throw error;
      }
      return result;
    },
    session(game, code) {
      const sessions = get('rooms:' + game, []);
      return (code ? sessions.find(room => room.code === code) : sessions[0]) || null;
    },
    forgetProfileRooms(game, profile) {
      const key = 'rooms:' + game;
      set(key, get(key, []).filter(room => room.owner === null || (room.owner && room.owner !== profile)));
    },
    saveSession(game, room, code) {
      const rooms = get('rooms:' + game, []).filter(saved => saved.code !== (room?.code || code));
      if (room) rooms.unshift({ ...room, owner: get('profile')?.id || null, activity: Date.now() });
      set('rooms:' + game, rooms.slice(0, 15));
    }
  };
}
