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
      const headers = { Accept: 'application/json; catalog=2' };
      if (account?.token) headers.Authorization = 'Bearer ' + account.token;
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      const request = timeout => fetch(endpoint + '/api' + route, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body),
        cache: 'no-store', signal: AbortSignal.timeout(timeout)
      });
      let response;
      // Con el plan gratuito de Render, el servidor tarda hasta un minuto en despertar. Las lecturas (GET) se
      // reintentan durante ~90 s avisando a la interfaz; las escrituras no, para no repetir una acción.
      for (let attempt = 0, started = Date.now(); ; attempt++) {
        try {
          response = await request(attempt ? 30_000 : 12_000);
          if (method !== 'GET' || ![502, 503, 504].includes(response.status)) break;
        } catch (error) {
          if (method !== 'GET' || Date.now() - started > 90_000) throw error;
        }
        if (Date.now() - started > 90_000) break;
        dispatchEvent(new CustomEvent('hab-waking'));
        await new Promise(resolve => setTimeout(resolve, Math.min(2_000 * (attempt + 1), 8_000)));
      }
      dispatchEvent(new CustomEvent('hab-awake'));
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
