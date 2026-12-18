// Comprobar la versión en segundo plano sin retrasar la navegación.
export function watchWebVersion(game, busy) {
  const build = document.querySelector('meta[name=hab-build]').content;
  let checking = false, outdated = false, reloading = false;

  function safe() {
    if (busy() || document.hidden || !navigator.onLine || document.querySelector('dialog[open],:focus:is(input,textarea,[contenteditable])')) return false;
    if (location.search || location.hash || !['/','/index.html'].includes(location.pathname) && !game) return false;
    // En un juego solo recargar la portada intacta. Nunca la sala, una
    // invitación o una partida, incluso si el socket aún está reconectando.
    return !game || (document.getElementById('home')?.hidden === false &&
      ![...document.querySelectorAll('#home input')].some(el => el.value !== el.defaultValue));
  }

  async function check() {
    if (checking || reloading || !safe()) return;
    checking = true;
    const controller = new AbortController();
    const timeout = setTimeout(()=>controller.abort(),6000);
    try {
      if (!outdated) {
        const response = await fetch('/api/web-version',{cache:'no-store',signal:controller.signal});
        if (!response.ok) return;
        const { version } = await response.json();
        if (typeof version !== 'string' || !/^[a-f0-9]{20}$/.test(version) || version === build) return;
        outdated = version;
      }
      if (!safe()) return;
      const key = 'hab:web-reload';
      const previous = Number(sessionStorage.getItem(key));
      if (Date.now() - previous < 60000) return;
      sessionStorage.setItem(key, String(Date.now()));
      reloading = true;
      location.reload();
    } catch { /* Un corte de red no debe impedir seguir jugando. */ }
    finally { clearTimeout(timeout); checking = false; }
  }

  addEventListener('pageshow', event => { if (event.persisted) void check(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
  addEventListener('online',check);
  setInterval(check,60000);
}
