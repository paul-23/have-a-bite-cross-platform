import { festivalAt } from './rewards.js';

export const appIcons = {
  classic: { label: 'Original', file: 'brand', maskScale: .65, colors: ['#101016', '#101016'] },
  winter: { label: 'Navidad', file: 'brand-winter', maskScale: .64, colors: ['#185351', '#091529'] },
  bite: { label: 'Bite', maskScale: .65, colors: ['#a6416d', '#390e43'] },
  cards: { label: 'Cartas', colors: ['#4c4a99', '#15102e'] },
  summer: { label: 'Verano', colors: ['#008fa4', '#00314b'] },
  halloween: { label: 'Halloween', maskScale: .65, colors: ['#6b357c', '#200e38'] }
};

export function iconPaths(id) {
  const prefix = '/icons/' + id;
  const classic = id === 'classic';
  return {
    mark: classic ? '/favicon.svg' : prefix + '.svg',
    small: classic ? '/app-icon.png' : prefix + '-192.png',
    large: prefix + '-512.png',
    maskable: prefix + '-maskable.png',
    manifest: classic ? '/manifest.webmanifest' : prefix + '.webmanifest'
  };
}

export function resolveIcon(value, date = new Date()) {
  const seasonal = { snow: 'winter', spooky: 'halloween', sun: 'summer' };
  const automatic = typeof value !== 'string' || !Object.prototype.hasOwnProperty.call(appIcons, value);
  const id = automatic ? seasonal[festivalAt(date)?.id] || 'classic' : value;
  return { id, automatic };
}

function preferenceKey(client) {
  const account = client.get('profile');
  return account?.id && account.token ? 'appIcon:' + account.id : null;
}

export function installAppIcons(client, launcher = null) {
  let current, applying, applied;
  const favicon = document.querySelector('link[rel="icon"]');
  const manifest = document.querySelector('link[rel="manifest"]');
  const touch = document.querySelector('link[rel="apple-touch-icon"]');

  // The OS owns the home screen. Only sync a previously chosen preference,
  // never trigger an iOS confirmation just for opening the lobby as a guest.
  function applyLauncher(id) {
    if (!launcher || applied === id) return;
    if (applying) return applying;
    applying = launcher.apply({ id }).then(() => { applied = id; })
      .finally(() => { applying = null; });
    return applying;
  }

  function refresh(sync = true) {
    let value;
    try {
      const key = preferenceKey(client);
      if (key) {
        value = client.get(key);
        const legacy = client.get('appIcon');
        if (legacy && !value) {
          value = legacy === 'michi' ? 'bite' : legacy;
          client.set(key, value);
          client.set('appIcon', null);
        }
      }
    } catch { /* Storage may be blocked. Keep the seasonal default. */ }
    const next = resolveIcon(value);
    if (sync && value && !document.hidden && !applying) {
      applyLauncher(next.id)?.catch(() => { /* Retry on foreground or manual selection. */ });
    }
    if (current?.id === next.id && current.automatic === next.automatic) return;
    if (current?.id !== next.id) {
      const paths = iconPaths(next.id);
      document.documentElement.style.setProperty('--hab-brand', 'url("' + paths.mark + '")');
      if (favicon) favicon.href = paths.mark;
      if (touch) touch.href = paths.small;
      if (manifest) manifest.href = paths.manifest;
    }
    current = next;
    document.dispatchEvent(new Event('hab-icon-change'));
  }

  refresh();
  window.addEventListener('pageshow', refresh);
  window.addEventListener('hab-resume', refresh);
  window.addEventListener('storage', event => {
    if (!event.key || event.key.includes(':appIcon:') || event.key.endsWith(':profile')) refresh();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  return {
    choices: appIcons,
    paths: iconPaths,
    get current() { return current; },
    refresh,
    async select(value) {
      const key = preferenceKey(client);
      if (!key || applying || (value !== 'auto' && resolveIcon(value).automatic)) return false;
      const previous = client.get(key);
      client.set(key, value);
      refresh(false);
      try {
        await applyLauncher(current.id);
      } catch (error) {
        client.set(key, previous);
        refresh(false);
        throw error;
      }
      return true;
    },
    hasLauncher: !!launcher
  };
}
