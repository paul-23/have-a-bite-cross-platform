// Qué versión hay abierta y qué hacer para tener la última. La web se recarga, las apps reciben los cambios solas y,
// cuando eso no basta, hay que instalar la app nueva.
const downloads = 'https://github.com/paul-23/have-a-bite-cross-platform/releases/';
const fromStore = build => build !== 2 && build < 1_000_000;

// 2060100 → 2.6.1. Las apps antiguas llevan el 2 y no saben su versión.
const named = build => build >= 1_000_000 ? [Math.floor(build / 1e6), Math.floor(build / 1e4) % 100, Math.floor(build / 100) % 100].join('.').replace(/\.0$/, '') : '';

// La app instalada frente a la última publicada. Las de una tienda se actualizan en su tienda.
export function installedApp(build, latest, platform) {
  const app = latest?.[platform];
  if (!Number.isFinite(build) || !app?.url?.startsWith(downloads) || fromStore(build) || build >= app.needed) return null;
  return { installed: named(build), version: latest.version, url: app.url, size: app.size, sha256: app.sha256, over: platform === 'android' && build >= app.keySince };
}

// Estados: checking, downloading, ready, current, app, installing, blocked, offline y unknown (copias de desarrollo).
export function createAppVersion({ native = false, platform = 'web', release = {}, code = '', updater, webBuild, request = fetch, reload, installer, open }) {
  const listeners = new Set();
  let state = 'checking', app = null, progress = null, latest = null, known;
  // Con una app nueva pendiente cuenta la instalada: los cambios automáticos ya traen el número siguiente.
  const shown = () => ['app', 'installing'].includes(state) ? app.installed : (state === 'current' && latest?.version) || release.version || '';
  const info = () => ({ native, platform, state, app, progress, version: shown(), code: code.slice(0, 7) });
  function set(next, extra) {
    state = next;
    progress = extra ?? null;
    for (const listener of listeners) listener(info());
  }

  async function look() {
    if (!native) {
      if (!webBuild) return set('unknown');
      const response = await request('/api/web-version', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (!response.ok) throw Error();
      return set((await response.json()).version === webBuild ? 'current' : 'ready');
    }
    if (!updater) return set('unknown');
    const result = await updater.prepare(step => set(step));
    latest = result.app ?? latest;
    app = installedApp(result.installed, latest, platform);
    // Primero los cambios que llegan solos: a veces con eso basta.
    set(result.state === 'ready' ? 'ready' : app ? 'app' : result.state);
  }
  function check() {
    if (state === 'installing') return known;
    set('checking');
    return known = look().catch(() => set('offline'));
  }

  // Lo que hace el botón en cada estado.
  async function act() {
    if (state === 'ready') return native ? updater.apply() : reload();
    if (state !== 'app') return check();
    if (!installer || !app.over) return open(app.url);
    const wanted = app;
    set('installing', 0);
    try { await installer.install({ url: wanted.url, sha256: wanted.sha256 }, done => set('installing', done)); }
    // Si el sistema no deja, siempre queda la descarga de toda la vida.
    catch { open(wanted.url); }
    finally { set('app'); }
  }
  return { info, check, act, subscribe(listener) { listeners.add(listener); listener(info()); return () => listeners.delete(listener); } };
}
