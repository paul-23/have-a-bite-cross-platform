import { festivalAt } from './rewards.js';

export const appIcons = {
  classic: { label: 'Original', file: 'brand', maskScale: .65, colors: ['#101016', '#101016'] },
  winter: { label: 'Navidad', file: 'brand-winter', maskScale: .64, colors: ['#185351', '#091529'] },
  michi: { label: 'Michi', colors: ['#915dec', '#32155c'] },
  cards: { label: 'Cartas', colors: ['#4c4a99', '#15102e'] },
  summer: { label: 'Verano', colors: ['#008fa4', '#00314b'] },
  halloween: { label: 'Halloween', colors: ['#6b357c', '#200e38'] }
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

export function installAppIcons(client) {
  let current;
  const favicon = document.querySelector('link[rel="icon"]');
  const manifest = document.querySelector('link[rel="manifest"]');
  const touch = document.querySelector('link[rel="apple-touch-icon"]');

  function refresh() {
    let value;
    try { value = client.get('appIcon'); }
    catch { /* Storage may be blocked. Keep the seasonal default. */ }
    const next = resolveIcon(value);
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
    if (!event.key || event.key.endsWith(':appIcon')) refresh();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  return {
    choices: appIcons,
    paths: iconPaths,
    get current() { return current; },
    select(value) {
      client.set('appIcon', value === 'auto' ? null : value);
      refresh();
    }
  };
}
