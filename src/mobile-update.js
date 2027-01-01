import { tr } from './mobile-utils.js';
export const mobileUpdateVersion = 1;

const digest = /^[a-f0-9]{64}$/u;
const rsaSignature = /^[A-Za-z0-9+/]{342}==$/u;

export function createMobileUpdates({ plugin, origin, build, canReload, request = fetch, now = Date.now }) {
  const cleanOrigin = new URL(origin);
  if (cleanOrigin.protocol !== 'https:' || cleanOrigin.origin !== origin || !digest.test(build)) {
    throw Error(tr('Configuración de actualización móvil no válida.'));
  }
  const base = new URL('/mobile-updates/v' + mobileUpdateVersion + '/', cleanOrigin);
  let ready, checking, checkedAt = -Infinity;
  let prepared = false, reloading = false;
  // Lo último que se supo: la pantalla de Ajustes lo cuenta (src/app-version.js).
  let app = null, installed = NaN, outcome = 'offline', tell = () => {};

  function markReady() {
    ready ??= plugin.ready().catch(error => {
      ready = undefined;
      throw error;
    });
    return ready;
  }

  async function prepareUpdate() {
    await markReady();

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12_000);
    let release;
    try {
      const response = await request(new URL('manifest.json', base), {
        cache: 'no-store', credentials: 'omit', redirect: 'error', signal: controller.signal
      });
      if (!response.ok) return 'offline';
      release = await response.json();
    } finally {
      clearTimeout(timeout);
    }

    if (release?.version !== mobileUpdateVersion || typeof release.bundleId !== 'string'
      || typeof release.checksum !== 'string' || typeof release.signature !== 'string'
      || !digest.test(release.bundleId) || !digest.test(release.checksum) || !rsaSignature.test(release.signature)) return 'offline';

    const { bundleId, checksum, signature } = release;
    app = release.app ?? null;
    installed = Number((await plugin.getVersionCode?.().catch(() => null))?.versionCode ?? NaN);
    if (bundleId === build) return 'current';
    // Un paquete que necesita una app nativa más reciente no se descarga en las versiones antiguas.
    if (Number.isInteger(release.minNativeBuild) && release.minNativeBuild > 0) {
      if (!Number.isFinite(installed) || installed < release.minNativeBuild) return 'blocked';
    }
    const [next, blocked, stored] = await Promise.all([
      plugin.getNextBundle(), plugin.getBlockedBundles(), plugin.getBundles()
    ]);
    if (blocked.bundleIds.includes(bundleId)) return 'blocked';
    if (next.bundleId !== bundleId) {
      if (!stored.bundleIds.includes(bundleId)) {
        tell('downloading');
        await plugin.downloadBundle({
          bundleId, checksum, signature, url: new URL(checksum + '.zip', base).href
        });
      }
      await plugin.setNextBundle({ bundleId });
    }
    prepared = true;
    return 'ready';
  }

  async function applyUpdate(asked = false) {
    if (!prepared || reloading || !asked && !canReload()) return;
    reloading = true;
    try {
      await plugin.reload();
    } catch (error) {
      reloading = false;
      throw error;
    }
  }

  function check(force = false) {
    if (checking) return checking;
    if (prepared) return applyUpdate();
    const time = now();
    if (!force && time - checkedAt < 5 * 60_000) return;
    checkedAt = time;
    checking = prepareUpdate().then(state => { outcome = state; return applyUpdate(); }, error => { outcome = 'offline'; throw error; }).finally(() => { checking = undefined; });
    return checking;
  }

  // Para quien lo pide desde Ajustes: mira si hay algo nuevo y lo deja descargado, sin recargar mientras se lee.
  async function prepare(listener = () => {}) {
    tell = listener;
    try {
      if (!prepared) await check(true)?.catch(error => { if (!prepared) throw error; });
      return { state: prepared ? 'ready' : outcome, app, installed };
    } finally { tell = () => {}; }
  }

  return { markReady, check, prepare, apply: () => applyUpdate(true) };
}
