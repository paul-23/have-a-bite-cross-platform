// Sistema: estado del servidor, notificaciones push por plataforma y registro de la administración.
import { h, tr, fill, count, ago, stamp, skeleton, failure, empty } from './kit.js';
import { reasons } from './moderation.js';

const actions = {
  lobby: 'Cambió el lobby', notice: 'Publicó un aviso', 'notice-removed': 'Retiró el aviso',
  'remove-photo': 'Quitó una foto', 'reset-name': 'Reinició un nombre', suspend: 'Suspendió una cuenta', unsuspend: 'Reactivó una cuenta',
  'report-dismiss': 'Descartó un reporte', 'report-resolve': 'Resolvió un reporte', 'report-remove-photo': 'Quitó una foto por un reporte',
  'report-reset-name': 'Reinició un nombre por un reporte', 'report-suspend': 'Suspendió una cuenta por un reporte',
  'report-unsuspend': 'Reactivó una cuenta desde un reporte', 'report-kick': 'Sacó a alguien de una sala', 'report-rename': 'Cambió un apodo en una sala',
  'report-block-device': 'Bloqueó un dispositivo por un reporte', 'report-unblock-device': 'Desbloqueó un dispositivo desde un reporte',
  'unblock-device': 'Desbloqueó un dispositivo'
};
const channels = [
  ['web', 'Web y iPhone (pantalla de inicio)', 'Faltan las claves VAPID en el servidor.'],
  ['android', 'App Android', 'Falta Firebase: FCM_SERVICE_ACCOUNT_JSON en el servidor y google-services.json al compilar la app.'],
  ['ios', 'App iOS', 'Falta la clave APNs (APNS_KEY, APNS_KEY_ID, APPLE_TEAM_ID). Exige la cuenta de desarrollador de Apple de pago.']
];
const megabytes = bytes => count(Math.round(bytes / 1_048_576)) + ' MB';

export function systemPage({ api }) {
  let timer, ready = false;
  const status = h('div.adm-stack', skeleton(4), skeleton(3));
  const body = h('div.adm-stack', { hidden: true });
  const node = h('div.adm-page', status, body);

  const fact = (label, value, alert = false) => h('div' + (alert ? '.is-alert' : ''), h('dt', tr(label)), h('dd', value));

  function paint(data) {
    const server = h('section.adm-card',
      h('div.adm-card-head', h('h3', tr('Servidor')),
        h('span.adm-chip' + (data.healthy ? '.is-live' : '.is-harassment'), data.healthy && h('i'), data.healthy ? tr('Funcionando') : tr('Con problemas'))),
      h('dl.adm-facts.adm-facts-wide',
        fact('Versión', data.build ? data.build.slice(0, 10) : '—'),
        fact('En marcha', ago(data.startedAt)),
        fact('Conexiones', data.connections === null ? '—' : count(data.connections)),
        fact('Salas en memoria', fill('{rooms} · {seats} plazas', { rooms: count(data.loaded.rooms), seats: count(data.loaded.seats) })),
        fact('Memoria', megabytes(data.memory.rss)),
        fact('Base de datos', data.storage === 'turso' ? 'Turso' : 'SQLite'),
        fact('Guardados aplazados', count(data.delayedSaves), data.delayedSaves > 0),
        fact('Administradores', count(data.admins))));
    const push = h('section.adm-card',
      h('div.adm-card-head', h('h3', tr('Notificaciones push')), h('small.adm-hint', tr('Dispositivos registrados'))),
      h('ul.adm-channels', channels.map(([key, label, missing]) => {
        const devices = data.push.devices[key];
        return h('li' + (data.push[key] ? '' : '.is-off'),
          h('span', h('strong', tr(label)), h('small', data.push[key]
            ? fill('{devices} dispositivos · {profiles} perfiles', { devices: count(devices?.devices ?? 0), profiles: count(devices?.profiles ?? 0) })
            : tr(missing))),
          h('span.adm-chip' + (data.push[key] ? '.is-live' : ''), data.push[key] && h('i'), data.push[key] ? tr('Activas') : tr('Sin configurar')));
      })));
    const log = h('ol.adm-log', data.log.map(entry => h('li',
      h('div', h('strong', entry.adminName || entry.admin), ' ', tr(actions[entry.action] || entry.action),
        entry.target && h('span.adm-muted', ' · ' + (entry.targetName || entry.target))),
      entry.detail && h('p.adm-muted', entry.action.startsWith('report-') ? tr(reasons[entry.detail] || reasons.other) : entry.detail),
      h('time.adm-muted', { title: stamp(entry.at), dateTime: new Date(entry.at).toISOString() }, ago(entry.at)))));
    if (!data.log.length) log.append(h('li', empty(tr('Aún no hay acciones registradas.'), 'shield')));
    body.replaceChildren(server, push, h('section.adm-card', h('div.adm-card-head', h('h3', tr('Registro de administración')),
      h('small.adm-hint', tr('Últimos 180 días'))), log));
  }

  async function load() {
    try {
      const data = await api('/system');
      ready = true;
      status.hidden = true;
      body.hidden = false;
      paint(data);
    } catch (error) {
      if (!ready) status.replaceChildren(failure(error, load));
    }
  }
  return {
    node, subtitle: tr('Estado del servidor, notificaciones y registro de cambios.'),
    show() {
      clearInterval(timer);
      void load();
      timer = setInterval(load, 30_000);
    },
    hide: () => clearInterval(timer),
    refresh: load
  };
}
