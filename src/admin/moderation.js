// Moderación: los reportes. Toda sanción pide confirmación y deja constancia en el servidor.
import { h, icon, tr, fill, stamp, ago, skeleton, empty, failure, action, segmented } from './kit.js';
import { person, reasons } from './labels.js';
import { openProfile } from './people.js';
import { openEvidence, steps } from './evidence.js';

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

export function reportsPage(context) {
  const { api, client, mobile, title, toast, confirm, overview } = context;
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
      action(tr('Ver ficha'), () => openProfile(context, report.target), { glyph: 'person' }),
      report.targetPhoto && measure('remove-photo'), measure('reset-name'), measure(report.targetSuspended ? 'unsuspend' : 'suspend')));
    if (report.player) item.append(h('div.adm-actions.adm-sanctions', h('span.adm-eyebrow', tr('En la sala, si sigue abierta')), guest && measure('rename'), measure('kick')));
    if (report.device) item.append(h('div.adm-actions.adm-sanctions', h('span.adm-eyebrow', tr('Sobre su dispositivo')),
      report.barred ? measure('unblock-device') : [time, measure('block-device')]));
    else if (guest) item.append(h('p.adm-meta', tr('Este reporte no guarda el dispositivo: es antiguo o llegó de una versión sin actualizar. Los nuevos sí permiten bloquearlo.')));
    return item;
  }

  return { node, subtitle: tr('Lo que reporta la comunidad, listo para resolver.'), show: () => load(!!list.children.length), hide() {}, refresh: () => load() };
}
