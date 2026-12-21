// Moderación: reportes y perfiles. Toda sanción pide confirmación y deja constancia en el servidor.
import { h, icon, tr, fill, count, stamp, ago, skeleton, empty, failure, action, segmented } from './kit.js';

export const reasons = {
  harassment: 'Acoso o insultos', hate: 'Odio o discriminación', sexual: 'Contenido sexual', cheating: 'Trampas',
  spam: 'Spam', name: 'Nombre inapropiado', photo: 'Foto inapropiada', other: 'Otro'
};
const sanctions = {
  'remove-photo': ['Quitar foto', '¿Quitar la foto de perfil?', 'La foto desaparece al momento en todas las salas.'],
  'reset-name': ['Reiniciar nombre', '¿Reiniciar el nombre y el usuario?', 'Tendrá que elegir un nombre nuevo.'],
  suspend: ['Suspender', '¿Suspender esta cuenta?', 'Sale de sus salas, se cierra su sesión y no podrá entrar hasta que la reactives.'],
  unsuspend: ['Reactivar', '¿Reactivar esta cuenta?', 'Podrá volver a iniciar sesión.']
};

// Retira una tarjeta con una transición corta en lugar de un salto.
function collapse(card) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return card.remove();
  card.style.height = card.offsetHeight + 'px';
  card.classList.add('is-leaving');
  requestAnimationFrame(() => { card.style.height = '0px'; });
  setTimeout(() => card.remove(), 260);
}

function person(mobile, { id, name, username, photo, suspended, admin }) {
  return h('div.adm-person', mobile.avatar({ id, name, photo }),
    h('span', h('strong', name || tr('(cuenta eliminada)')),
      h('small', [username && '@' + username, admin && tr('Admin'), suspended && tr('Suspendida')].filter(Boolean).join(' · '))));
}

export function reportsPage({ api, mobile, title, toast, confirm, overview }) {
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
      list.replaceChildren(...found.map(card));
      if (!found.length) list.append(h('li', empty(state === 'open' ? tr('No hay reportes pendientes. Todo al día.') : tr('No hay reportes en esta lista.'))));
    } catch (error) {
      if (seq === request) list.replaceChildren(h('li', failure(error, () => load())));
    }
  }

  function card(report) {
    const open = state === 'open';
    const item = h('li.adm-card.adm-report');
    const target = { id: report.target, name: report.targetName, username: report.targetUsername, photo: report.targetPhoto, suspended: report.targetSuspended };
    item.append(
      h('div.adm-card-head', h('span.adm-chip.is-' + (report.reason in reasons ? report.reason : 'other'), tr(reasons[report.reason] || reasons.other)),
        h('time.adm-muted', { title: stamp(report.created), dateTime: new Date(report.created).toISOString() }, ago(report.created))),
      report.target ? person(mobile, target) : h('div.adm-person', mobile.avatar({ name: '?' }), h('span', h('strong', tr('Jugador sin cuenta')))),
      h('p.adm-meta', [report.game && title(report.game), report.room && fill('Sala {code}', { code: report.room }),
        fill('Reporta: {name}', { name: report.reporterName || tr('jugador sin cuenta') })].filter(Boolean).join(' · ')));
    if (report.details) item.append(h('blockquote', report.details));
    if (report.content) {
      let pretty = report.content;
      try { pretty = JSON.stringify(JSON.parse(report.content), null, 2); } catch { /* Texto sin formato. */ }
      item.append(h('details.adm-evidence', h('summary', icon('eye'), tr('Lo que veía quien reportó')), h('pre', pretty)));
    }
    if (report.note) item.append(h('p.adm-meta', fill('Resolución: {note}', { note: report.note })));
    if (!open) return item;
    const note = h('input.adm-input', { type: 'text', maxLength: 500, placeholder: tr('Nota interna (opcional)'), 'aria-label': tr('Nota interna (opcional)') });
    const decide = (choice, label, kind = '') => action(label, async () => {
      const sanction = sanctions[choice];
      if (sanction && !await confirm({ title: tr(sanction[1]), message: tr(sanction[2]), accept: tr(sanction[0]), danger: choice === 'suspend' })) return;
      try {
        await api('/reports/' + report.id, 'POST', { action: choice, note: note.value.trim() });
      } catch (error) {
        return toast(error.message, 'error');
      }
      collapse(item);
      toast(tr('Reporte cerrado.'));
      void overview(true).catch(() => {});
      if (list.querySelectorAll('.adm-report:not(.is-leaving)').length === 0) setTimeout(() => load(true), 280);
    }, { kind });
    const sanctionsRow = report.target ? h('div.adm-actions.adm-sanctions', h('span.adm-eyebrow', tr('Sancionar')),
      report.targetPhoto && decide('remove-photo', tr('Quitar foto')), decide('reset-name', tr('Reiniciar nombre')),
      report.targetSuspended ? decide('unsuspend', tr('Reactivar')) : decide('suspend', tr('Suspender'), 'is-danger')) : null;
    item.append(note, h('div.adm-actions', decide('resolve', tr('Resuelto sin acción'), 'is-primary'), decide('dismiss', tr('Descartar'))), sanctionsRow);
    return item;
  }

  return { node, subtitle: tr('Lo que reporta la comunidad, listo para resolver.'), show: () => load(!!list.children.length), hide() {}, refresh: () => load() };
}

export function peoplePage({ api, client, mobile, toast, confirm, overview }) {
  let view = 'recent', request = 0, timer;
  const input = h('input.adm-input', { type: 'search', maxLength: 40, placeholder: tr('Nombre, @usuario o ID'), enterKeyHint: 'search',
    'aria-label': tr('Buscar perfiles'), autocomplete: 'off', spellcheck: false });
  const filters = segmented(tr('Mostrar'), [['recent', tr('Actividad reciente')], ['suspended', tr('Suspendidos')]], view, next => {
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
    try {
      const found = await api('/profiles?' + new URLSearchParams({ q: text, view }));
      if (seq !== request) return;
      list.replaceChildren(...found.map(card));
      if (!found.length) list.append(h('li', empty(text ? tr('No hay perfiles que coincidan.') : view === 'suspended' ? tr('No hay cuentas suspendidas.') : tr('Aún no hay perfiles.'), 'people')));
    } catch (error) {
      if (seq === request) list.replaceChildren(h('li', failure(error, () => load())));
    }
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
