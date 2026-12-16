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
      if (!response.ok) return;
      release = await response.json();
    } finally {
      clearTimeout(timeout);
    }

    if (release?.version !== mobileUpdateVersion || typeof release.bundleId !== 'string'
      || typeof release.checksum !== 'string' || typeof release.signature !== 'string'
      || !digest.test(release.bundleId) || !digest.test(release.checksum) || !rsaSignature.test(release.signature)) return;

    const { bundleId, checksum, signature } = release;
    if (bundleId === build) return;
    // Un paquete que necesita una app nativa más reciente no se descarga en las versiones antiguas.
    if (Number.isInteger(release.minNativeBuild) && release.minNativeBuild > 0) {
      const installed = Number((await plugin.getVersionCode?.())?.versionCode);
      if (!Number.isFinite(installed) || installed < release.minNativeBuild) return;
    }
    const [next, blocked, installed] = await Promise.all([
      plugin.getNextBundle(), plugin.getBlockedBundles(), plugin.getBundles()
    ]);
    if (blocked.bundleIds.includes(bundleId)) return;
    if (next.bundleId !== bundleId) {
      if (!installed.bundleIds.includes(bundleId)) {
        await plugin.downloadBundle({
          bundleId, checksum, signature, url: new URL(checksum + '.zip', base).href
        });
      }
      await plugin.setNextBundle({ bundleId });
    }
    prepared = true;
  }

  async function applyUpdate() {
    if (!prepared || reloading || !canReload()) return;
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
    checking = prepareUpdate().then(applyUpdate).finally(() => { checking = undefined; });
    return checking;
  }

  return { markReady, check };
}
