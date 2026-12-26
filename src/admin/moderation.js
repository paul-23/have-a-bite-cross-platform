// Moderación: reportes y perfiles. Toda sanción pide confirmación y deja constancia en el servidor.
import { h, icon, tr, fill, count, stamp, ago, skeleton, empty, failure, action, segmented } from './kit.js';
import { openEvidence, steps } from './evidence.js';

export const reasons = {
  harassment: 'Acoso o insultos', hate: 'Odio o discriminación', sexual: 'Contenido sexual', cheating: 'Trampas',
  spam: 'Spam', name: 'Nombre inapropiado', photo: 'Foto inapropiada', other: 'Otro'
};
const sanctions = {
  'remove-photo': ['Quitar foto', '¿Quitar la foto de perfil?', 'La foto desaparece al momento en todas las salas.'],
  'reset-name': ['Reiniciar nombre', '¿Reiniciar el nombre y el usuario?', 'Tendrá que elegir un nombre nuevo.'],
  suspend: ['Suspender', '¿Suspender esta cuenta?', 'Sale de sus salas, se cierra su sesión y no podrá entrar hasta que la reactives.'],
  unsuspend: ['Reactivar', '¿Reactivar esta cuenta?', 'Podrá volver a iniciar sesión.'],
  kick: ['Sacar de la sala', '¿Sacar a esta persona de la sala?', 'Sale al momento y no podrá volver a esa sala. El reporte sigue abierto.'],
  rename: ['Cambiar apodo', '¿Cambiar su apodo en la sala?', 'Pasará a llamarse «Jugador 1» o similar. El reporte sigue abierto.'],
  'block-device': ['Bloquear dispositivo', '¿Bloquear este dispositivo?', 'Sale de sus salas y no podrá crear ni entrar en ninguna desde ese navegador o app, con cuenta o sin ella.'],
  'unblock-device': ['Desbloquear dispositivo', '¿Desbloquear este dispositivo?', 'Podrá volver a jugar.']
};
const strong = new Set(['suspend', 'kick', 'block-device']);
const barTimes = [['24', '24 horas'], ['168', '7 días'], ['720', '30 días'], ['0', 'Para siempre']];

// Retira una tarjeta con una transición corta en lugar de un salto.
function collapse(card) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return card.remove();
  card.style.height = card.offsetHeight + 'px';
  card.classList.add('is-leaving');
  requestAnimationFrame(() => { card.style.height = '0px'; });
  setTimeout(() => card.remove(), 260);
}

function person(mobile, { id, name, username, photo, suspended, admin, guest, barred, others }) {
  return h('div.adm-person', mobile.avatar({ id, name: name || '?', photo }),
    h('span', h('strong', name || (guest ? tr('Jugador sin cuenta') : tr('(cuenta eliminada)'))),
      h('small', [username && '@' + username, admin && tr('Admin'), guest && tr('Sin cuenta'), suspended && tr('Suspendida'), barred && tr('Dispositivo bloqueado'),
        others && (others === 1 ? tr('1 reporte más') : fill('{n} reportes más', { n: count(others) }))].filter(Boolean).join(' · '))));
}

export function reportsPage({ api, client, mobile, title, toast, confirm, overview }) {
  let state = 'open', request = 0;
  const list = h('ol.adm-list');
  const tabs = segmented(tr('Estado'), [['open', tr('Pendientes')], ['resolved', tr('Resueltos')], ['dismissed', tr('Descartados')]], state, next => {
    state = next;
    void load();
  });
  const node = h('div.adm-page', h('div.adm-toolbar', tabs.node), list);

  async function load(quiet = false) {
    const seq = ++request;
    if (!quiet) list.replaceChildren(h('li', skeleton(3)), h('li', skeleton(3)));
    try {
      const found = await api('/reports?status=' + state);
      if (seq !== request) return;
      list.replaceChildren(...found.map(report => {
        // Un reporte que no se pueda mostrar no debe tapar a los demás.
        try { return card(report); } catch (error) { return h('li.adm-card', failure(error)); }
      }));
      if (!found.length) list.append(h('li', empty(state === 'open' ? tr('No hay reportes pendientes. Todo al día.') : tr('No hay reportes en esta lista.'))));
    } catch (error) {
      if (seq === request) list.replaceChildren(h('li', failure(error, () => load())));
    }
  }

  // El texto original tal como se guardó. Se pide al abrirlo porque puede ser largo.
  function rawEvidence(report) {
    const pre = h('pre', tr('Cargando…'));
    const details = h('details.adm-evidence', h('summary', icon('eye'), tr('Lo que veía quien reportó')), pre);
    details.addEventListener('toggle', async () => {
      try {
        const { content } = await api('/reports/' + report.id);
        try { pre.textContent = JSON.stringify(JSON.parse(content), null, 2); } catch { pre.textContent = content; }
      } catch (error) { pre.textContent = error.message; }
    }, { once: true });
    return details;
  }

  function card(report) {
    const open = state === 'open', guest = !report.target;
    const item = h('li.adm-card.adm-report');
    const target = { id: report.target, name: report.targetName, username: report.targetUsername, photo: report.targetPhoto, suspended: report.targetSuspended,
      guest, barred: !!report.barred, others: report.others };
    item.append(
      h('div.adm-card-head', h('span.adm-chip.is-' + (report.reason in reasons ? report.reason : 'other'), tr(reasons[report.reason] || reasons.other)),
        h('time.adm-muted', { title: stamp(report.created), dateTime: new Date(report.created).toISOString() }, ago(report.created))),
      person(mobile, target),
      h('p.adm-meta', [report.game && title(report.game), report.room && fill('Sala {code}', { code: report.room }),
        fill('Reporta: {name}', { name: report.reporterName || tr('jugador sin cuenta') })].filter(Boolean).join(' · ')));
    if (report.details) item.append(h('blockquote', report.details));
    if (report.doing?.length) item.append(h('div.adm-doing', h('span.adm-eyebrow', tr('Lo último que hizo')), steps(report.doing)));
    if (report.hasContent) {
      item.append(h('div.adm-actions', report.game && action(tr('Ver la partida'), () => openEvidence({ api, client, mobile, title }, report), { glyph: 'play' })), rawEvidence(report));
    }
    if (report.note) item.append(h('p.adm-meta', fill('Resolución: {note}', { note: report.note })));
    if (!open) return item;
    const note = h('input.adm-input', { type: 'text', maxLength: 500, placeholder: tr('Nota interna (opcional)'), 'aria-label': tr('Nota interna (opcional)') });
    const time = h('select.adm-select', { 'aria-label': tr('Cuánto dura el bloqueo') }, barTimes.map(([value, text]) => new Option(tr(text), value, value === '168', value === '168')));
    const decide = (choice, label, kind = strong.has(choice) ? 'is-danger' : '') => action(label, async () => {
      const sanction = sanctions[choice];
      if (sanction && !await confirm({ title: tr(sanction[1]), message: tr(sanction[2]), accept: tr(sanction[0]), danger: strong.has(choice) })) return;
      try {
        await api('/reports/' + report.id, 'POST', { action: choice, note: note.value.trim(), hours: Number(time.value) });
      } catch (error) {
        return toast(error.message, 'error');
      }
      if (choice === 'kick' || choice === 'rename') return toast(tr('Hecho. El reporte sigue abierto.'));
      collapse(item);
      toast(tr('Reporte cerrado.'));
      void overview(true).catch(() => {});
      if (list.querySelectorAll('.adm-report:not(.is-leaving)').length === 0) setTimeout(() => load(true), 280);
    }, { kind });
    const measure = choice => decide(choice, tr(sanctions[choice][0]));
    item.append(note, h('div.adm-actions', decide('resolve', tr('Resuelto sin acción'), 'is-primary'), decide('dismiss', tr('Descartar'))));
    if (!guest) item.append(h('div.adm-actions.adm-sanctions', h('span.adm-eyebrow', tr('Sobre su cuenta')),
      report.targetPhoto && measure('remove-photo'), measure('reset-name'), measure(report.targetSuspended ? 'unsuspend' : 'suspend')));
    if (report.player) item.append(h('div.adm-actions.adm-sanctions', h('span.adm-eyebrow', tr('En la sala, si sigue abierta')), guest && measure('rename'), measure('kick')));
    if (report.device) item.append(h('div.adm-actions.adm-sanctions', h('span.adm-eyebrow', tr('Sobre su dispositivo')),
      report.barred ? measure('unblock-device') : [time, measure('block-device')]));
    else if (guest) item.append(h('p.adm-meta', tr('Este reporte no guarda el dispositivo: es antiguo o llegó de una versión sin actualizar. Los nuevos sí permiten bloquearlo.')));
    return item;
  }

  return { node, subtitle: tr('Lo que reporta la comunidad, listo para resolver.'), show: () => load(!!list.children.length), hide() {}, refresh: () => load() };
}

export function peoplePage({ api, client, mobile, toast, confirm, overview }) {
  let view = 'recent', request = 0, timer;
  const input = h('input.adm-input', { type: 'search', maxLength: 40, placeholder: tr('Nombre, @usuario o ID'), enterKeyHint: 'search',
    'aria-label': tr('Buscar perfiles'), autocomplete: 'off', spellcheck: false });
  const filters = segmented(tr('Mostrar'), [['recent', tr('Recientes')], ['suspended', tr('Suspendidos')], ['devices', tr('Dispositivos')]], view, next => {
    view = next;
    input.value = '';
    void load();
  });
  const list = h('ol.adm-list');
  const search = h('form.adm-search', { role: 'search', onsubmit: event => { event.preventDefault(); clearTimeout(timer); void load(); } }, icon('search'), input);
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(load, 320);
  });
  const node = h('div.adm-page', h('div.adm-toolbar', search, filters.node), list);

  async function load(quiet = false) {
    const seq = ++request;
    const text = input.value.trim();
    filters.node.hidden = !!text;
    if (text.length === 1) return list.replaceChildren(h('li', empty(tr('Escribe al menos dos letras.'), 'search')));
    if (!quiet) list.replaceChildren(h('li', skeleton(2)), h('li', skeleton(2)), h('li', skeleton(2)));
    const devices = !text && view === 'devices';
    try {
      const found = await api(devices ? '/devices' : '/profiles?' + new URLSearchParams({ q: text, view }));
      if (seq !== request) return;
      list.replaceChildren(...found.map(devices ? deviceCard : card));
      if (!found.length) list.append(h('li', empty(devices ? tr('No hay dispositivos bloqueados.') : text ? tr('No hay perfiles que coincidan.') : view === 'suspended' ? tr('No hay cuentas suspendidas.') : tr('Aún no hay perfiles.'), 'people')));
    } catch (error) {
      if (seq === request) list.replaceChildren(h('li', failure(error, () => load())));
    }
  }

  function deviceCard({ device, name, reason, created, until }) {
    return h('li.adm-card.adm-profile.is-suspended',
      h('div.adm-card-head', person(mobile, { name, guest: true }), h('span.adm-id', h('code', device.slice(0, 8)))),
      h('dl.adm-facts',
        h('div', h('dt', tr('Motivo')), h('dd', tr(reasons[reason] || reasons.other))),
        h('div', h('dt', tr('Bloqueado')), h('dd', ago(created))),
        h('div', h('dt', tr('Hasta')), h('dd', until ? stamp(until) : tr('Para siempre')))),
      h('div.adm-actions', action(tr('Desbloquear dispositivo'), async () => {
        const [label, question, detail] = sanctions['unblock-device'];
        if (!await confirm({ title: tr(question), message: tr(detail), accept: tr(label) })) return;
        try { await api('/devices/' + device, 'DELETE'); } catch (error) { return toast(error.message, 'error'); }
        toast(tr('Dispositivo desbloqueado.'));
        void overview(true).catch(() => {});
        await load(true);
      })));
  }

  function card(profile) {
    const me = client.get('profile')?.id === profile.id;
    const copy = h('button.adm-id', { type: 'button', title: tr('Copiar ID'), onclick: async () => {
      toast(await mobile.copy(profile.id) ? tr('ID copiado.') : tr('No se pudo copiar'), 'ok');
    } }, h('code', profile.id), icon('copy'));
    const act = choice => {
      const [label, question, detail] = sanctions[choice];
      return action(tr(label), async () => {
        if (!await confirm({ title: tr(question), message: profile.name + ' · ' + tr(detail), accept: tr(label), danger: choice === 'suspend' })) return;
        try {
          await api('/profiles/' + profile.id, 'POST', { action: choice });
        } catch (error) {
          return toast(error.message, 'error');
        }
        toast(tr('Perfil actualizado.'));
        void overview(true).catch(() => {});
        await load(true);
      }, { kind: choice === 'suspend' ? 'is-danger' : '' });
    };
    return h('li.adm-card.adm-profile' + (profile.suspended ? '.is-suspended' : ''),
      h('div.adm-card-head', person(mobile, profile), copy),
      h('dl.adm-facts',
        h('div', h('dt', tr('Alta')), h('dd', profile.created ? stamp(profile.created) : '—')),
        h('div', h('dt', tr('Última vez')), h('dd', profile.lastSeen ? ago(profile.lastSeen) : '—')),
        h('div' + (profile.reports ? '.is-alert' : ''), h('dt', tr('Reportes recibidos')), h('dd', count(profile.reports)))),
      me ? h('p.adm-meta', tr('Es tu perfil.')) : h('div.adm-actions',
        profile.photo && act('remove-photo'), act('reset-name'), !profile.admin && act(profile.suspended ? 'unsuspend' : 'suspend')));
  }

  return {
    node, subtitle: tr('Busca por nombre, usuario o ID y modera cualquier perfil.'),
    show(options = {}) {
      if (options.view && options.view !== view) {
        view = options.view;
        filters.set(view);
        input.value = '';
      }
      void load(!!list.children.length && !options.view);
    },
    hide() { clearTimeout(timer); },
    refresh: () => load()
  };
}
