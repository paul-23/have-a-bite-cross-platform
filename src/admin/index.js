// Panel de administración a pantalla completa. El mismo código sirve en la web y en las apps: usa la sesión del
// perfil y la API, así que no depende de cookies ni de páginas aparte.
import { h, icon, tr, count, fill } from './kit.js';
import { statsPage } from './stats.js';
import { reportsPage } from './moderation.js';
import { peoplePage } from './people.js';
import { gamesPage, noticePage } from './lobby.js';
import { systemPage } from './system.js';

const sections = [
  ['stats', 'Estadísticas', 'Datos', 'stats', statsPage],
  ['reports', 'Reportes', 'Reportes', 'reports', reportsPage],
  ['games', 'Juegos del lobby', 'Juegos', 'games', gamesPage],
  ['people', 'Usuarios', 'Usuarios', 'people', peoplePage],
  ['notice', 'Aviso global', 'Aviso', 'notice', noticePage],
  ['system', 'Sistema', 'Sistema', 'server', systemPage]
];
const known = new Set(sections.map(([id]) => id));
const lastPage = 'hab:admin-page';

export function createAdmin({ client, mobile, games, applyConfig, beforeOpen }) {
  const api = (route, method, body) => client.api('/admin' + route, method, body);
  let dialog, rail, tabbar, heading, subtitle, livePill, scroller, view, toastBox, toastTimer, pollTimer, returnFocus;
  let current = null, overviewCache = null, overviewAt = 0, overviewRequest = null;
  const pages = new Map(), badges = new Map();

  // Una sola petición en vuelo; varias secciones comparten el resultado unos segundos.
  function overview(force = false) {
    if (!force && overviewCache && Date.now() - overviewAt < 4000) return Promise.resolve(overviewCache);
    overviewRequest ||= api('/overview').then(data => {
      overviewCache = data;
      overviewAt = Date.now();
      paintOverview(data);
      return data;
    }).finally(() => { overviewRequest = null; });
    return overviewRequest;
  }
  function paintOverview({ live, counts }) {
    setBadge('reports', counts.openReports);
    setBadge('games', counts.openErrors);
    livePill.hidden = false;
    livePill.lastChild.textContent = fill('{n} en línea', { n: count(live.online) });
  }
  function setBadge(id, value) {
    for (const badge of badges.get(id) || []) {
      badge.hidden = !value;
      badge.textContent = value > 99 ? '99+' : String(value);
    }
  }

  function toast(text, tone = 'ok') {
    clearTimeout(toastTimer);
    // Con una ficha abierta encima, el aviso va dentro de ella: fuera no se vería.
    ([...dialog.querySelectorAll('.adm-viewer[open]')].at(-1) || dialog).append(toastBox);
    toastBox.textContent = text;
    toastBox.className = 'adm-toast is-' + tone;
    toastBox.hidden = false;
    // Reiniciar la animación aunque llegue otro aviso seguido.
    void toastBox.offsetWidth;
    toastBox.classList.add('is-shown');
    toastTimer = setTimeout(() => {
      toastBox.classList.remove('is-shown');
      toastTimer = setTimeout(() => { toastBox.hidden = true; }, 220);
    }, tone === 'error' ? 5200 : 3200);
  }
  const confirm = options => mobile.ask({ cancel: tr('Cancelar'), ...options });
  const title = id => id === 'lobby' ? tr('Lobby') : games[id]?.[0] ?? id;
  const context = { api, client, mobile, title, gameIds: Object.keys(games), toast, confirm, overview, applyConfig, go: (id, options) => show(id, options) };

  function navButton(id, label, short, glyph, place) {
    const badge = h('span.adm-badge', { hidden: true });
    badges.set(id, [...badges.get(id) || [], badge]);
    const button = h('button.adm-nav-item', { type: 'button', 'data-page': id, onclick: () => show(id) },
      icon(glyph), h('span', place === 'rail' ? tr(label) : tr(short)), badge);
    return button;
  }

  function build() {
    rail = h('nav.adm-rail', { 'aria-label': tr('Secciones de administración') },
      h('div.adm-brand', icon('shield'), h('span', h('strong', tr('Administración')), h('small', 'Have a Bite'))),
      sections.map(([id, label, short, glyph]) => navButton(id, label, short, glyph, 'rail')),
      h('button.adm-nav-item.adm-exit', { type: 'button', onclick: close }, icon('close'), h('span', tr('Volver al lobby'))));
    tabbar = h('nav.adm-tabbar', { 'aria-label': tr('Secciones de administración') },
      sections.map(([id, label, short, glyph]) => navButton(id, label, short, glyph, 'tab')));
    // El foco inicial va al título: así no aparece el anillo de foco sobre «Cerrar» al abrir.
    heading = h('h1', { id: 'adm-title', tabIndex: -1, autofocus: true });
    subtitle = h('p.adm-subtitle');
    livePill = h('span.adm-live', { hidden: true }, h('i'), h('span'));
    const refresh = h('button.adm-icon-button', { type: 'button', 'aria-label': tr('Actualizar'), title: tr('Actualizar'), onclick: () => {
      refresh.classList.remove('is-spinning');
      void refresh.offsetWidth;
      refresh.classList.add('is-spinning');
      void overview(true).catch(() => {});
      current?.refresh();
    } }, icon('refresh'));
    const closeButton = h('button.adm-icon-button.adm-close', { type: 'button', 'aria-label': tr('Cerrar'), title: tr('Cerrar'), onclick: close }, icon('close'));
    view = h('div.adm-view');
    scroller = h('div.adm-scroll', view);
    toastBox = h('div.adm-toast', { role: 'status', hidden: true });
    dialog = h('dialog.adm', { 'aria-labelledby': 'adm-title' },
      h('div.adm-shell', rail,
        h('div.adm-main',
          h('div.adm-top', closeButton, h('div.adm-heading', heading, subtitle), livePill, refresh),
          scroller),
        tabbar),
      toastBox);
    dialog.addEventListener('close', finish);
    // Los desplegables, como los del resto de la app.
    new MutationObserver(() => {
      for (const select of dialog.querySelectorAll('select.adm-select:not(.hab-select-native)')) mobile.dressSelect(select);
    }).observe(dialog, { childList: true, subtree: true });
    // Escritorio: 1–6 cambian de sección y R actualiza, salvo mientras se escribe.
    dialog.addEventListener('keydown', event => {
      if (event.ctrlKey || event.metaKey || event.altKey || event.target.closest('input, textarea, select, [contenteditable]')) return;
      const section = sections[Number(event.key) - 1];
      if (section) show(section[0]);
      else if (event.key.toLowerCase() === 'r') refresh.click();
      else return;
      event.preventDefault();
    });
    dialog.addEventListener('cancel', event => {
      // Escape cierra; el botón atrás de Android llega como cierre directo.
      event.preventDefault();
      close();
    });
    document.body.append(dialog);
  }

  function show(id, options = {}) {
    if (!known.has(id)) id = 'stats';
    const [, label, , , factory] = sections.find(([key]) => key === id);
    if (current?.id !== id) {
      // Cada sección recuerda dónde se quedó al volver a ella.
      if (current) current.scroll = scroller.scrollTop;
      current?.hide();
      let page = pages.get(id);
      if (!page) {
        page = { id, ...factory(context) };
        pages.set(id, page);
      }
      current = page;
      view.replaceChildren(page.node);
      view.classList.remove('is-entering');
      void view.offsetWidth;
      view.classList.add('is-entering');
      scroller.scrollTop = page.scroll || 0;
    }
    heading.textContent = tr(label);
    subtitle.textContent = current.subtitle ?? '';
    dialog.dataset.section = id;
    for (const item of dialog.querySelectorAll('[data-page]')) item.setAttribute('aria-current', item.dataset.page === id ? 'page' : 'false');
    try { sessionStorage.setItem(lastPage, id); } catch { /* Sin almacenamiento. */ }
    current.show(options);
  }
  function open(id) {
    beforeOpen?.();
    if (!dialog) build();
    if (!id) try { id = sessionStorage.getItem(lastPage); } catch { /* Sin almacenamiento. */ }
    if (!dialog.open) {
      returnFocus = document.activeElement;
      document.documentElement.classList.add('adm-open');
      dialog.classList.add('is-opening');
      dialog.showModal();
      setTimeout(() => dialog.classList.remove('is-opening'), 260);
      clearInterval(pollTimer);
      pollTimer = setInterval(() => {
        if (!document.hidden) void overview(true).catch(() => {});
      }, 20000);
    }
    show(id || 'stats');
    void overview().catch(() => {});
  }

  function close() {
    if (!dialog?.open || dialog.classList.contains('is-closing')) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return dialog.close();
    dialog.classList.add('is-closing');
    setTimeout(() => dialog.close(), 170);
  }
  function finish() {
    dialog.classList.remove('is-closing');
    clearInterval(pollTimer);
    if (current) current.scroll = scroller.scrollTop;
    current?.hide();
    current = null;
    view.replaceChildren();
    document.documentElement.classList.remove('adm-open');
    if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
  }
  document.addEventListener('visibilitychange', () => {
    if (!dialog?.open || !current) return;
    if (document.hidden) current.hide();
    else current.show({});
  });

  return { open, close, get isOpen() { return !!dialog?.open; } };
}
