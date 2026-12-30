// Fallos de la app: lo que se ha roto en el móvil o el navegador de alguien. Llega solo y agrupado.
import { h, icon, tr, fill, count, ago, stamp, skeleton, empty, failure, action } from './kit.js';

const platforms = { ios: 'App iOS', android: 'App Android', mobile: 'Web en el móvil', desktop: 'Web en el ordenador', server: 'Servidor' };

export function errorsCard({ api, title, toast, overview }) {
  const status = h('div', skeleton(3)), list = h('ul.adm-faults'), more = h('div');
  const chip = h('span.adm-chip');
  const node = h('section.adm-card.adm-faults-card',
    h('div.adm-card-head', h('h3', tr('Fallos de la app')), chip),
    h('p.adm-help', tr('Si algo se rompe en el móvil de alguien, aparece aquí solo. No guarda quién era ni lo que escribía.')), status, list, more);
  let ready = false, all = false, data = [], build = null;

  function row(item) {
    const open = item.status !== 'done';
    const done = action(tr('Resuelto'), async () => {
      try {
        await api('/errors/' + item.id, 'POST', {});
        item.status = 'done';
        paint();
        void overview(true).catch(() => {});
        toast(tr('Marcado como resuelto. Si vuelve a pasar en otra versión, lo verás de nuevo.'));
      } catch (error) { toast(error.message, 'error'); }
    }, { glyph: 'check' });
    const copy = action(tr('Copiar'), async () => {
      await navigator.clipboard.writeText([item.message, item.place, item.game && title(item.game), item.agent, item.build, item.stack].filter(Boolean).join('\n'));
      toast(tr('Copiado.'));
    }, { glyph: 'copy' });
    const where = Object.entries(item.platforms).sort((a, b) => b[1] - a[1]).map(([key]) => tr(platforms[key] ?? key)).join(' · ');
    return h('li' + (open ? '' : '.is-done'), h('details',
      h('summary', h('span.adm-fault-times', count(item.total)), h('span.adm-fault-text', h('strong', item.message), h('small', [item.game && title(item.game), where, ago(item.last)].filter(Boolean).join(' · '))), icon('down')),
      h('dl.adm-facts.adm-facts-wide',
        ...[['Dónde está', item.place ?? '—'], ['Aparato', item.agent ?? '—'], ['Primera vez', stamp(item.first)], ['Última vez', stamp(item.last)],
          ['Versión', !item.build ? '—' : item.build === build ? tr('La actual') : tr('Una anterior')]].map(([label, value]) => h('div', h('dt', tr(label)), h('dd', value)))),
      item.stack && h('pre.adm-fault-stack', item.stack),
      h('div.adm-actions', copy, open && done)));
  }
  function paint() {
    const open = data.filter(item => item.status !== 'done'), shown = all ? data : open.slice(0, 8);
    chip.textContent = open.length ? fill('{n} por mirar', { n: count(open.length) }) : tr('Todo bien');
    chip.className = 'adm-chip' + (open.length ? '.is-harassment' : '.is-live').replace('.', ' ');
    list.replaceChildren(...shown.map(row));
    more.replaceChildren(...(!shown.length ? [empty(tr('Ningún fallo por mirar.'))] : []),
      ...(data.length > shown.length || all ? [action(all ? tr('Ver solo los abiertos') : fill('Ver todos ({n})', { n: count(data.length) }), () => { all = !all; paint(); })] : []));
  }
  async function load() {
    try {
      ({ errors: data, build } = await api('/errors'));
      ready = true;
      status.hidden = true;
      paint();
    } catch (error) {
      if (!ready) status.replaceChildren(failure(error, load));
    }
  }
  return { node, load };
}
