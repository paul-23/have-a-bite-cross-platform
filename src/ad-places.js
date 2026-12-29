// Dónde va cada anuncio: los mismos sitios en la web (AdSense, ads.js) y en las apps (AdMob, app-ads.js).
// `view` es la ventana de la página y `scroller` lo que se desplaza en ella: en las apps no es el documento.
export function adPlaces(view, scroller = () => view.document.scrollingElement) {
  const { document } = view;
  const scrolled = () => scroller().scrollTop;
  const listen = (on, retry) => {
    const box = scroller();
    (box === document.scrollingElement ? view : box)[on ? 'addEventListener' : 'removeEventListener']('scroll', retry, { passive: true });
  };

  // Abrir o cerrar un hueco mueve lo de debajo. Se hace si está fuera de la vista o si aún no se ha tocado nada;
  // si queda por encima, se compensa el desplazamiento donde el navegador no lo hace solo.
  function whenUnseen(slot, change) {
    const act = () => {
      const box = slot.getBoundingClientRect(), above = box.bottom <= 0;
      if (!above && box.top < view.innerHeight && (scrolled() || view.navigator.userActivation?.hasBeenActive)) return false;
      const before = scroller().scrollHeight;
      change();
      if (above && !view.CSS.supports('overflow-anchor', 'auto')) scroller().scrollTop += scroller().scrollHeight - before;
      return true;
    };
    if (act()) return;
    const retry = () => { if (!slot.isConnected || act()) listen(false, retry); };
    listen(true, retry);
  }

  // En los juegos el anuncio queda debajo de los botones: basta con que nadie esté tocando la pantalla en ese momento.
  let touched = -Infinity;
  view.addEventListener('pointerdown', () => { touched = performance.now(); }, { capture: true, passive: true });
  function whenQuiet(slot, change) {
    const left = 700 - (performance.now() - touched);
    if (left > 0) setTimeout(() => { if (slot.isConnected) whenQuiet(slot, change); }, left);
    else change();
  }

  function startLobby(create) {
    create(slot => document.querySelector('.lobby-now').before(slot), whenUnseen);
    // Entre los juegos, siempre al final de una fila y con unas cuantas por medio.
    const cards = [...document.querySelectorAll('.games > :not(.hab-ad)')];
    const ends = cards.filter((card, i) => i < cards.length - 1 && cards[i + 1].offsetTop > card.offsetTop + 8);
    const columns = view.getComputedStyle(document.querySelector('.games')).gridTemplateColumns.split(' ').length;
    const every = columns === 1 ? 5 : columns < 4 ? 4 : 2;
    for (let i = every - 1; i < ends.length - 1 && i < every * 2; i += every) create(slot => ends[i].after(slot), whenUnseen);
  }

  // Cada pantalla previa a la partida tiene el suyo; al cambiar de pantalla el anterior se retira.
  function startGame(create, remove = slot => slot.remove()) {
    const home = document.getElementById('home'), main = home.closest('main');
    let screen = null, slot = null, timer;
    const places = {
      door: item => (home.querySelector('.hab-door') ?? home.lastElementChild).after(item),
      // Debajo del botón de empezar. Si con los ajustes de ese juego quedaría fuera de la pantalla, debajo de la gente.
      waiting(item) {
        const end = [...main.children].find(child => child.matches('details, .hab-guide, .hab-tips') && child.checkVisibility()) ?? main.querySelector('.hab-tips');
        const seats = document.querySelector('.hab-seats');
        if (seats?.checkVisibility() && (!end || end.getBoundingClientRect().top + scrolled() > view.innerHeight - 110)) seats.after(item);
        else if (end) end.before(item);
        else main.append(item);
      }
    };
    function update() {
      clearTimeout(timer);
      const room = document.body.dataset.room;
      const next = room === 'playing' ? null : home.checkVisibility() ? 'door' : room === 'waiting' ? 'waiting' : null;
      if (next !== screen) {
        if (slot) remove(slot);
        slot = screen = null;
      }
      // Quien vuelve a una partida o acaba de aceptar una invitación todavía está llegando.
      if (!next || slot || document.querySelector('.hab-entering')) return;
      timer = setTimeout(() => {
        screen = next;
        slot = create(places[next], whenQuiet);
      }, next === 'door' ? 500 : 250);
    }
    const changes = new view.MutationObserver(update);
    changes.observe(document.body, { attributes: true, attributeFilter: ['data-room'], childList: true });
    changes.observe(home, { attributes: true, attributeFilter: ['hidden', 'class'] });
    update();
    return () => { clearTimeout(timer); changes.disconnect(); };
  }

  return { startLobby, startGame, whenUnseen };
}

// Si la última vez hubo anuncio, el hueco se guarda desde el principio y nada se mueve al llegar.
const memory = 'hab:ads-filled';
export const expected = () => { try { return localStorage.getItem(memory) === '1'; } catch { return false; } };
export const remember = filled => { try { localStorage.setItem(memory, filled ? '1' : '0'); } catch { /* Se abrirá al llegar. */ } };
