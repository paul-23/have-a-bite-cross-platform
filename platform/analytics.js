import { randomUUID } from 'node:crypto';
import { gameIds } from './games.js';

const calendar = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Madrid', year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', hourCycle:'h23'
});
const sources = new Set(['internal','invite','app','direct','search','instagram','facebook','whatsapp','tiktok','youtube','x','other','campaign']);
const devices = new Set(['android','ios','mobile','desktop']);
const oneDay = 86400000;
// Tramos de duración de una partida: hasta cuántos segundos llega cada uno.
const lengths = [[120,'0-2'],[300,'2-5'],[600,'5-10'],[1200,'10-20'],[2400,'20-40'],[Infinity,'40+']];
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

// Antes de medir el tiempo ya se contaban las partidas. Su duración se calcula con lo que se juega a ese mismo juego
// desde que se mide o, si aún hay pocas partidas suyas, con la media de todos. Va siempre aparte de lo medido.
function estimate(untimed, pace) {
  const rate = rows => {
    const [seconds, starts] = ['seconds', 'starts'].map(key => rows.reduce((sum, row) => sum + row[key], 0));
    return starts >= 5 ? seconds / starts : 0;
  };
  const average = rate(pace), rates = new Map(pace.map(row => [row.game, rate([row])]));
  return untimed.map(({ day, game, missing }) => ({ day, game, seconds: Math.round(missing * (rates.get(game) || average)) })).filter(row => row.seconds);
}

export function createAnalytics(store, { now = Date.now, trustEdge = process.env.HAB_TRUST_PROXY === '1' } = {}) {
  const pending = new Map(), screens = new Map(), seen = new Map();
  const matches = new WeakMap();
  let batch, writing, stopped = false, sampledAt = now(), spare = 0;
  function count(game, dimension, label, amount = 1, day = localTime(now()).day) {
    const key = [day,game,dimension,label].join('|');
    const row = pending.get(key);
    if (row) row.total = dimension.startsWith('peak-') ? Math.max(row.total, amount) : row.total + amount;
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
      game, socket, since: now(), visible: page.visible !== false, counted: false,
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
        const { players } = room;
        count(game,'event','started');
        count(game,'event','seats',players.length);
        count(game,'start-hour',localTime(now()).hour);
        count(game,'size',String(players.length));
        const members = players.filter(player => player.profile).length;
        if (members) count(game,'player','member',members);
        if (members < players.length) count(game,'player','guest',players.length - members);
      }
      if (id && last?.id === id && !last.outcome && (outcome || deleted)) {
        count(game,'event',outcome === 'completed' ? 'finished' : 'closed');
        // Una sala puede quedarse guardada dos días: solo se mide lo que dura una partida jugada de seguido.
        const seconds = Math.round((now() - last.at) / 1000);
        if (outcome === 'completed' && seconds > 0 && seconds < 3 * 3600) {
          count(game,'event','timed');
          count(game,'event','lasted',seconds);
          count(game,'length',lengths.find(([limit]) => seconds < limit)[1]);
        }
      }
    }
    if (deleted) matches.delete(room);
    else if (!last || last.id !== id || last.outcome !== outcome) matches.set(room,{id,outcome,at:last?.id === id ? last?.at : restored ? room.match?.at : now()});
  }

  // Cada pantalla visible con lo que está haciendo. The native lobby and its embedded
  // game share an Engine.IO connection, so the lobby behind a game doesn't count.
  function activeScreens() {
    const active = [...screens.values()].filter(screen => screen.visible && screen.socket.connected);
    const gaming = new Set(active.filter(screen => screen.game !== 'lobby').map(screen => screen.socket.conn));
    return active.filter(screen => screen.game !== 'lobby' || !gaming.has(screen.socket.conn)).map(screen => {
      const { room, player } = screen.socket.data;
      const doing = !room || !player?.online ? 'menu' : room.phase === 'lobby' ? 'wait'
        : room.match && !room.match.outcome ? 'play' : 'end';
      return { ...screen, room, doing };
    });
  }

  function live() {
    const groups = {}, tables = new Map();
    let playing = 0, waiting = 0, online = 0;
    for (const { game, room, doing } of activeScreens()) {
      online++;
      const row = groups[game] ??= {game, online:0, playing:0, rooms:0, waiting:0};
      row.online++;
      if (doing === 'wait') { waiting++; row.waiting++; }
      else if (doing === 'play') {
        playing++;
        row.playing++;
        if (!tables.has(room)) {
          row.rooms++;
          const at = matches.get(room)?.at;
          tables.set(room, { game, players: 0, seconds: at ? Math.round((now() - at) / 1000) : null });
        }
        tables.get(room).players++;
      }
    }
    return { today:localTime(now()).day, online, playing, rooms:tables.size, waiting,
      games:Object.values(groups), tables:[...tables.values()] };
  }

  // El tiempo se mide sumando, cada pocos segundos, las pantallas visibles de cada juego. Así un móvil
  // guardado en el bolsillo o una pestaña de fondo no cuentan como tiempo jugado.
  function sample() {
    const time = now(), elapsed = Math.min(30_000, Math.max(0, time - sampledAt)) + spare;
    const seconds = Math.floor(elapsed / 1000);
    sampledAt = time;
    spare = elapsed - seconds * 1000;
    if (!seconds || stopped) return;
    const { day, hour } = localTime(time);
    let online = 0, playing = 0;
    for (const { game, doing } of activeScreens()) {
      online++;
      count(game, 'stay', doing, seconds, day);
      if (doing !== 'play') continue;
      playing++;
      count(game, 'play-hour', hour, seconds, day);
    }
    if (online) count('app', 'peak-online', hour, online, day);
    if (playing) count('app', 'peak-play', hour, playing, day);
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
  const sampler = setInterval(sample, 10_000).unref();
  async function history(from, to, game) {
    const today = localTime(now()).day;
    if (!validPeriod(from,to,today) || (game && game !== 'lobby' && !gameIds.includes(game))) return null;
    await flush();
    if (pending.size) await flush();
    const start = asDate(from), length = asDate(to) - start + oneDay;
    const date = time => new Date(time).toISOString().slice(0, 10);
    const before = { from: date(start - length), to: date(start - oneDay) };
    const [{ untimed, pace, ...data }, created] = await Promise.all([
      store.readTraffic({ from, to, before, game, today, detailed: length <= 7 * oneDay }),
      game ? [] : store.signups(start - length - oneDay, start + length + oneDay)
    ]);
    const slots = new Map();
    for (const time of created) {
      const { day, hour } = localTime(time), key = day + hour;
      if (day < before.from || day > to) continue;
      if (!slots.has(key)) slots.set(key, { day, hour, total: 0 });
      slots.get(key).total++;
    }
    return { from, to, before, game, ...data, estimated: estimate(untimed, pace), signups: [...slots.values()] };
  }
  async function close() {
    sample();
    stopped = true;
    clearInterval(timer);
    clearInterval(sampler);
    try { await flush(); await flush(); }
    catch { console.warn('No se pudo completar el guardado de estadísticas.'); }
  }
  return {watch,committed,live,screens:activeScreens,sample,history,close};
}
