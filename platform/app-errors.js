// Fallos que pasan en el móvil o el navegador de quien juega. Llegan solos, sin nada que identifique a la persona, y se
// agrupan: cien veces el mismo fallo es una línea en el panel, con cuántas veces ha pasado y dónde.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SourceMap } from 'node:module';
import { createLimiter, networkKey } from './limits.js';

export const errorPlatforms = ['ios', 'android', 'mobile', 'desktop', 'server'];
const noticeAt = 5;

// Nada de direcciones completas, correos, códigos de sala ni textos largos entre comillas, que pueden ser de una partida.
export function scrub(text, limit) {
  return String(text ?? '').slice(0, limit * 2)
    .replace(/[^\s@<>()"']+@[^\s@<>()"']+\.[a-z]{2,}/gi, '[correo]')
    .replace(/((?:https?|capacitor):\/\/[^\s/?#)]+)?(\/[^\s?#):]*)[?#][^\s):]*/g, '$1$2')
    .replace(/\b(?:[a-f0-9]{16,}|[a-f0-9]{8}-[a-f0-9-]{27})\b/gi, '[id]')
    .replace(/\b(?=[A-Z2-9]*\d)[A-HJ-NP-Z2-9]{6}\b/g, '[sala]')
    .replace(/(["'`«“])(?:(?!["'`»”])[^\n]){25,}?(["'`»”])/g, '$1…$2')
    .replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, limit);
}

// La web va comprimida en una sola línea: con los mapas de la compilación se sabe en qué archivo y línea estaba el fallo.
export function createResolver(maps) {
  const cache = new Map();
  const read = file => {
    if (!cache.has(file)) {
      const path = join(maps, file + '.map');
      cache.set(file, existsSync(path) ? new SourceMap(JSON.parse(readFileSync(path, 'utf8'))) : null);
    }
    return cache.get(file);
  };
  return stack => {
    let place = null;
    const text = stack.replace(/(?:[a-z]+:\/\/[^\s/:)]+(?::\d+)?)?\/((?:[a-z0-9-]+\/)?[a-z-]+\.js):(\d+):(\d+)/gi, (whole, file, line, column) => {
      let entry;
      try { entry = read(file)?.findEntry(line - 1, column - 1); } catch { /* Un mapa ilegible no impide anotar el fallo. */ }
      if (!entry?.originalSource) return file + ':' + line + ':' + column;
      const source = entry.originalSource.replace(/^(?:\.\.\/)+/, '');
      const where = source + ':' + (entry.originalLine + 1);
      if (!place && !source.includes('node_modules')) place = where;
      return where;
    });
    return { text, place };
  };
}

export function createErrorLog(store, { build, maps, games, onRepeated, flushMs = 5000 } = {}) {
  const resolve = createResolver(maps), waiting = new Map(), told = new Set();
  const perNetwork = createLimiter({ windowMs: 3_600_000, max: 30 }), global = createLimiter({ windowMs: 3_600_000, max: 600 });
  let writing = null;

  function record({ message, stack, game, platform, build: version, agent }) {
    if (typeof message !== 'string' || !message.trim() || !errorPlatforms.includes(platform)) return false;
    const text = scrub(message, 240), raw = scrub(stack, 2400);
    // Solo hay mapas de la versión que está publicada: en otra, las posiciones no coincidirían.
    const { text: trace, place } = version === build ? resolve(raw) : { text: raw.replace(/(?:[a-z]+:\/\/[^\s/:)]+(?::\d+)?)?\/((?:[a-z0-9-]+\/)?[a-z-]+\.js)/gi, '$1'), place: null };
    const at = place ?? trace.match(/(?:[\w-]+\/)*[\w-]+\.js(?::\d+)?/)?.[0] ?? null, now = Date.now();
    const where = games.includes(game) || game === 'lobby' ? game : null;
    const id = createHash('sha256').update([text.replace(/\d+/g, '#'), at?.replace(/:\d+$/, '') ?? '', platform === 'server'].join('\n')).digest('hex').slice(0, 16);
    const entry = waiting.get(id) ?? { id, platforms: {}, first: now, total: 0 };
    if (waiting.size >= 200 && !waiting.has(id)) return false;
    Object.assign(entry, { message: text, place: at, game: where, stack: trace, last: now, total: entry.total + 1,
      build: typeof version === 'string' && /^[a-f0-9]{20}$/.test(version) ? version : null, agent: scrub(agent, 60) || null });
    entry.platforms[platform] = (entry.platforms[platform] ?? 0) + 1;
    waiting.set(id, entry);
    return true;
  }
  function flush() {
    return writing ??= (async () => {
      const batch = [...waiting.values()];
      waiting.clear();
      for (const entry of batch) {
        const total = await store.saveError(entry);
        // Un aviso por fallo y solo cuando se repite: uno suelto suele ser un móvil raro.
        if (total >= noticeAt && total - entry.total < noticeAt && !told.has(entry.id) && told.size < 200) {
          told.add(entry.id);
          onRepeated?.(entry);
        }
      }
    })().catch(() => {}).finally(() => { writing = null; });
  }
  const timer = setInterval(() => { if (waiting.size) void flush(); }, flushMs).unref();
  const pruning = setInterval(() => void store.pruneErrors().catch(() => {}), 6 * 3_600_000).unref();
  return {
    record, flush,
    receive(req, res) {
      if (perNetwork.take(networkKey(req.ip)) && global.take('all')) {
        const body = req.body ?? {};
        if (body.platform !== 'server') record(body);
      }
      res.sendStatus(204);
    },
    async stop() {
      clearInterval(timer);
      clearInterval(pruning);
      perNetwork.stop();
      global.stop();
      await flush();
    }
  };
}
