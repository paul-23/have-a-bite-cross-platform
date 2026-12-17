// La navegación sigue siendo multipágina. También animamos al restaurar la
// página desde el historial, donde el navegador no ejecuta de nuevo los scripts.
export function webNavigation(game, busy) {
  document.documentElement.classList.add('hab-web');
  const build = document.querySelector('meta[name=hab-build]').content;
  const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const main = document.querySelector('main');
  let movement, checking = false, outdated = false, reloading = false;

  function arrive() {
    movement?.cancel();
    if (!main?.animate || reduced()) return;
    movement = main.animate([
      {opacity:.15, transform:'translate3d('+(game ? 1 : -1)*Math.min(96,innerWidth*.22)+'px,0,0) scale(.96)'},
      {opacity:1,transform:'none'}
    ],{duration:480,easing:'cubic-bezier(.16,.82,.22,1)'});
  }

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

  // El historial puede cargar el HTML de nuevo sin conservar el referrer.
  if (game || document.referrer.startsWith(location.origin+'/') ||
      performance.getEntriesByType('navigation')[0]?.type === 'back_forward') arrive();
  addEventListener('pageshow', event => {
    if (event.persisted) { arrive(); void check(); }
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) void check(); });
  addEventListener('online',check);
  setInterval(check,60000);
  return function depart(back, commit) {
    if (!main?.animate || reduced() || document.hidden) return commit();
    movement?.cancel();
    const animation = main.animate([
      {opacity:1,transform:'none'},
      {opacity:.48,transform:'translate3d('+(back ? 38 : -38)+'px,0,0) scale(.975)'}
    ],{duration:145,easing:'ease-in',fill:'forwards'});
    movement = animation;
    let done = false;
    const finish = () => { if (!done) { done = true; commit(); } };
    animation.finished.then(finish,finish);
    setTimeout(finish,240);
    setTimeout(()=>animation.cancel(),1000);
  };
}
