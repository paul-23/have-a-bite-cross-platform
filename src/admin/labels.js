// Textos y piezas que comparten los reportes, las fichas de usuario y el registro.
import { h, tr, fill, count, stamp, ago } from './kit.js';

export const reasons = {
  harassment: 'Acoso o insultos', hate: 'Odio o discriminación', sexual: 'Contenido sexual', cheating: 'Trampas',
  spam: 'Spam', name: 'Nombre inapropiado', photo: 'Foto inapropiada', other: 'Otro'
};
export const actions = {
  lobby: 'Cambió el lobby', notice: 'Publicó un aviso', 'notice-removed': 'Retiró el aviso',
  'remove-photo': 'Quitó una foto', 'reset-name': 'Reinició un nombre', suspend: 'Suspendió una cuenta', unsuspend: 'Reactivó una cuenta',
  'report-dismiss': 'Descartó un reporte', 'report-resolve': 'Resolvió un reporte', 'report-remove-photo': 'Quitó una foto por un reporte',
  'report-reset-name': 'Reinició un nombre por un reporte', 'report-suspend': 'Suspendió una cuenta por un reporte',
  'report-unsuspend': 'Reactivó una cuenta desde un reporte', 'report-kick': 'Sacó a alguien de una sala', 'report-rename': 'Cambió un apodo en una sala',
  'report-block-device': 'Bloqueó un dispositivo por un reporte', 'report-unblock-device': 'Desbloqueó un dispositivo desde un reporte',
  'unblock-device': 'Desbloqueó un dispositivo', seasons: 'Cambió las temporadas', brand: 'Cambió el logotipo', mail: 'Conectó el correo',
  rename: 'Cambió un nombre', kick: 'Sacó a alguien de sus salas', logout: 'Cerró sus sesiones', message: 'Envió un mensaje', gift: 'Regaló un premio', delete: 'Eliminó una cuenta'
};

export function person(mobile, { id, name, username, photo, avatar, frame, suspended, admin, guest, barred, others }, detail) {
  return h('div.adm-person', mobile.avatar({ id, name: name || '?', photo, avatar: avatar ?? (photo ? 'photo' : undefined), frame }),
    h('span', h('strong', name || (guest ? tr('Jugador sin cuenta') : tr('(cuenta eliminada)'))),
      h('small', detail ?? [username && '@' + username, admin && tr('Admin'), guest && tr('Sin cuenta'), suspended && tr('Suspendida'), barred && tr('Dispositivo bloqueado'),
        others && (others === 1 ? tr('1 reporte más') : fill('{n} reportes más', { n: count(others) }))].filter(Boolean).join(' · '))));
}

export function logEntry(entry, own = false) {
  return h('li',
    h('div', h('strong', entry.adminName || entry.admin), ' ', tr(actions[entry.action] || entry.action),
      !own && entry.target && h('span.adm-muted', ' · ' + (entry.targetName || entry.target))),
    entry.detail && h('p.adm-muted', entry.action.startsWith('report-') ? tr(reasons[entry.detail] || reasons.other) : entry.detail),
    h('time.adm-muted', { title: stamp(entry.at), dateTime: new Date(entry.at).toISOString() }, ago(entry.at)));
}
