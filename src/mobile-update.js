export const mobileUpdateVersion = 1;

const digest = /^[a-f0-9]{64}$/u;
const rsaSignature = /^[A-Za-z0-9+/]{342}==$/u;

export function createMobileUpdates({ plugin, origin, build, request = fetch, now = Date.now }) {
  const cleanOrigin = new URL(origin);
  if (cleanOrigin.protocol !== 'https:' || cleanOrigin.origin !== origin || !digest.test(build)) {
    throw Error('Configuración de actualización móvil no válida.');
  }
  const base = new URL('/mobile-updates/v' + mobileUpdateVersion + '/', cleanOrigin);
  let ready, checking, checkedAt = -Infinity;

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
    const [next, blocked, installed] = await Promise.all([
      plugin.getNextBundle(), plugin.getBlockedBundles(), plugin.getBundles()
    ]);
    if (next.bundleId === bundleId || blocked.bundleIds.includes(bundleId)) return;
    if (!installed.bundleIds.includes(bundleId)) {
      await plugin.downloadBundle({
        bundleId, checksum, signature, url: new URL(checksum + '.zip', base).href
      });
    }
    await plugin.setNextBundle({ bundleId });
  }

  function check() {
    if (checking) return checking;
    const time = now();
    if (time - checkedAt < 5 * 60_000) return;
    checkedAt = time;
    checking = prepareUpdate().finally(() => { checking = undefined; });
    return checking;
  }

  return { markReady, check };
}
