import { tr } from '../mobile-utils.js';

// El pie de Ajustes: qué versión hay abierta y si es la última. Callado cuando todo está al día; si falta algo, saca su botón.
export function createVersionFooter({ mobile, element, button, icon, run }) {
  const box = element('section', undefined, 'app-version'), mark = element('img', undefined, 'app-version-mark'), text = element('div', undefined, 'app-version-text');
  const name = element('strong'), title = element('span'), line = element('span', undefined, 'app-version-state'), code = element('code'), bar = element('i', undefined, 'app-version-bar');
  mark.src = 'brand.svg';
  mark.alt = '';
  box.setAttribute('aria-label', tr('Versión de la app'));
  line.setAttribute('role', 'status');
  const act = button(undefined, press, 'app-version-go'), again = button(undefined, () => void mobile.version.check(), 'app-version-again');
  again.append(icon('repeat'));
  again.setAttribute('aria-label', tr('Buscar actualizaciones'));
  again.title = tr('Buscar actualizaciones');
  name.append(title, code);
  text.append(name, line);
  box.append(mark, text, act, again, bar);
  const fill = (text, values) => tr(text).replace(/\{(\w+)\}/g, (_mark, key) => values[key]);

  async function press() {
    const { state, app, platform } = mobile.version.info();
    // Con otra firma, Android rechaza la app nueva hasta que se quita la antigua: mejor saberlo antes de descargarla.
    if (state === 'app' && platform === 'android' && !app.over && !await mobile.ask({
      title: tr('Instalar la app nueva'),
      message: tr('Esta vez hay que quitar la app antes de instalar la nueva. Descárgala, desinstala esta y abre el archivo descargado. Con tu cuenta lo recuperas todo; si juegas como invitado, lo de este móvil se pierde.'),
      accept: tr('Descargar'), cancel: tr('Ahora no')
    })) return;
    return run(() => mobile.version.act());
  }

  const stop = mobile.version.subscribe(({ native, platform, state, app, progress, version, code: id }) => {
    // Al cerrar el panel deja de escuchar.
    if (box.dataset.seen && !box.isConnected) return stop?.();
    if (box.isConnected) box.dataset.seen = '1';
    box.dataset.state = state;
    title.textContent = 'Have a Bite' + (version ? ' ' + version : '');
    code.textContent = id;
    code.hidden = !id || !['current', 'unknown'].includes(state);
    line.textContent = {
      checking: tr('Buscando actualizaciones…'), downloading: tr('Descargando los últimos cambios…'), unknown: '',
      current: native ? tr('Tienes los últimos cambios') : tr('Estás en la última versión'),
      ready: native ? tr('Cambios listos') : tr('Hay una versión nueva'),
      app: app && (platform === 'android' ? fill('Hay una app nueva: {version} · {size} MB', { version: app.version, size: Math.round(app.size / 1e6) }) : fill('Hay una app nueva: {version}', { version: app.version })),
      installing: fill('Descargando la app… {n} %', { n: Math.round((progress ?? 0) * 100) }),
      blocked: tr('Los últimos cambios no funcionan en este dispositivo. Llegarán con la próxima versión.'),
      offline: tr('No se ha podido comprobar')
    }[state];
    act.textContent = { ready: native ? tr('Aplicar') : tr('Recargar'), app: platform === 'ios' ? tr('Ver') : tr('Actualizar app') }[state] ?? '';
    act.hidden = !act.textContent;
    again.hidden = !act.hidden || state === 'installing';
    again.disabled = ['checking', 'downloading'].includes(state);
    bar.hidden = state !== 'installing';
    bar.style.setProperty('--done', progress ?? 0);
  });
  void mobile.version.check();
  return box;
}
