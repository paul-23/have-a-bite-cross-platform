import { randomUUID } from 'node:crypto';
import { gameIds } from './games.js';

const calendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', hourCycle:'h23'
});
const sources = new Set(['internal','invite','app','direct','search','instagram','facebook','whatsapp','tiktok','youtube','x','other','campaign']);
const devices = new Set(['android','ios','mobile','desktop']);
const oneDay = 86400000;
export function localTime(time) {
  const values = Object.fromEntries(calendar.formatToParts(time).map(({type,value}) => [type,value]));
  return { day: values.year+'-'+values.month+'-'+values.day, hour: values.hour };
}
function asDate(key) {
  if (typeof key !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(key)) return NaN;
  const time = Date.parse(key);
  return Number.isFinite(time) && new Date(time).toISOString().startsWith(key) ? time : NaN;
}
export function validPeriod(from, to, today) {
  const days = (asDate(to) - asDate(from)) / oneDay;
  return days >= 0 && days < 366 && to <= today;
}

// Location is the edge's approximate country only. Never infer it from a
// language, store IPs, or forward requests to a third-party lookup service.
function edgeCountry(headers, trustEdge) {
  const country = headers['cf-ipcountry'];
  return trustEdge && !headers['x-hab-relay'] && headers['cf-ray'] && typeof country === 'string' &&
    /^[A-Z]{2}$/.test(country) && country !== 'XX' ? country : 'unknown';
}

export function createAnalytics(store, { now = Date.now, trustEdge = process.env.HAB_TRUST_PROXY === '1' } = {}) {
  const pending = new Map(), screens = new Map(), seen = new Map();
  const matches = new WeakMap();
  let batch, writing, stopped = false;
  function count(game, dimension, label, amount = 1, day = localTime(now()).day) {
    const key = [day,game,dimension,label].join('|');
    const row = pending.get(key);
    if (row) row.total += amount;
    else pending.set(key, {day,game,dimension,label,total:amount});
  }

  // This is a per-page random nonce in RAM only. Reconnecting the same
  // document does not count another view. It is not a visitor identifier.
  function view(screen) {
    if (screen.counted || !screen.visible || stopped) return;
    screen.counted = true;
    const { game, source, device, country, nonce } = screen;
    const time = now();
    if (nonce) {
      const key = game + ':' + nonce;
      if (seen.get(key) > time) return;
      if (seen.size >= 20000) seen.delete(seen.keys().next().value);
      seen.set(key, time + 2 * 3600000);
    }
    const {day, hour} = localTime(time);
    for (const [dimension, label] of Object.entries({hour, source, device, country})) {
      count(game, dimension, label, 1, day);
    }
  }

  function watch(socket, game) {
    if (game !== 'lobby' && !gameIds.includes(game)) return;
    const {auth,headers} = socket.handshake;
    const page = auth.page || {};
    const screen = {
      game, socket, visible: page.visible !== false, counted: false,
      device: devices.has(page.device) ? page.device : ['ios','android'].includes(auth.platform) ? auth.platform : 'unknown',
      source: sources.has(page.source) ? page.source : 'unknown',
      country: edgeCountry(headers, trustEdge),
      nonce: typeof page.nonce === 'string' && /^[a-f0-9-]{36}$/.test(page.nonce) ? page.nonce : null
    };
    screens.set(socket, screen);
    view(screen);
    socket.on('page:visible', visible => {
      if (typeof visible !== 'boolean') return;
      screen.visible = visible;
      view(screen);
    });
    socket.once('disconnect', () => screens.delete(socket));
  }

  // Only called for restored or committed state. A new deal can start in
  // the same room, and a participant leaving isn't necessarily a match end.
  function committed(game, room, deleted = false, restored = false) {
    const last = matches.get(room);
    const id = room.match?.id;
    const outcome = room.match?.outcome;
    if (!restored) {
      if (!last && !deleted) count(game,'event','created');
      if (!deleted && id && id !== last?.id) {
        count(game,'event','started');
        count(game,'event','seats',room.players.length);
      }
      if (id && last?.id === id && !last.outcome && (outcome || deleted)) {
        count(game,'event',outcome === 'completed' ? 'finished' : 'closed');
      }
    }
    if (deleted) matches.delete(room);
    else if (!last || last.id !== id || last.outcome !== outcome) matches.set(room,{id,outcome});
  }

  function live() {
    // The native lobby and its embedded game share an Engine.IO connection.
    const active = [], gaming = new Set();
    for (const screen of screens.values()) {
      if (!screen.visible || !screen.socket.connected) continue;
      if (screen.game !== 'lobby') gaming.add(screen.socket.conn);
      active.push(screen);
    }
    const groups = {}, present = new Set();
    const breakdown = {countries:{},devices:{},sources:{}};
    const playingBy = {countries:{},devices:{},sources:{}};
    function increment(group, country, source, device) {
      for (const [counts,key] of [[group.countries,country],[group.sources,source],[group.devices,device]]) {
        counts[key] = (counts[key] || 0) + 1;
      }
    }
    let playing = 0, waiting = 0, online = 0;
    for (const {socket,game,country,source,device} of active) {
      if (game === 'lobby' && gaming.has(socket.conn)) continue;
      online++;
      increment(breakdown,country,source,device);
      const row = groups[game] ??= {game, online:0, playing:0, rooms:0, waiting:0};
      row.online++;
      const {room,player} = socket.data;
      if (!room || !player?.online) continue;
      if (room.phase === 'lobby') { waiting++; row.waiting++; }
      else if (room.match && !room.match.outcome) {
        playing++;
        increment(playingBy,country,source,device);
        row.playing++;
        if (!present.has(room)) { present.add(room); row.rooms++; }
      }
    }
    return { today:localTime(now()).day, online, playing, rooms:present.size, waiting,
      games:Object.values(groups), ...breakdown, playingBy };
  }

  // Keep the original batch ID on a lost response. New counts go to a
  // separate buffer, never to the game queue or the action acknowledgement.
  function flush() {
    if (writing) return writing;
    if (!batch && pending.size) {
      batch = {id:randomUUID(),rows:[...pending.values()]};
      pending.clear();
    }
    if (!batch) return Promise.resolve();
    writing = store.saveTraffic(batch).then(() => { batch = null; }).finally(() => { writing = null; });
    return writing;
  }
  const timer = setInterval(() => {
    const time = now();
    for (const [key,until] of seen) if (until <= time) seen.delete(key);
    void flush().catch(() => console.warn('Se aplaza el guardado de estadísticas.'));
  }, 30000).unref();
  async function history(from, to, game) {
    const today = localTime(now()).day;
    if (!validPeriod(from,to,today) || (game && game !== 'lobby' && !gameIds.includes(game))) return null;
    await flush();
    if (pending.size) await flush();
    return {from, to, game, ...await store.readTraffic(from,to,game)};
  }
  async function close() {
    stopped = true;
    clearInterval(timer);
    try { await flush(); await flush(); }
    catch { console.warn('No se pudo completar el guardado de estadísticas.'); }
  }
  return {watch,committed,live,history,close};
}
