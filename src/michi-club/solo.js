import { tr } from '../mobile-utils.js';
import { node, figure } from '../table/elements.js';
import { button } from './board.js';

const icons = {
  daily: '<rect x="14" y="24" width="92" height="84" rx="14"/><path d="M37 12v24m46-24v24M14 50h92m-60 28 10 10 21-22"/>',
  ranking: '<path d="M32 14h56v28q0 33-28 33T32 42ZM32 25H12q0 36 23 36M88 25h20q0 36-23 36M60 75v24m-23 6h46"/>',
  levels: '<path d="M12 101h96V17H76v29H44v28H12Z"/>',
  free: '<rect x="15" y="15" width="90" height="90" rx="18"/><path d="M45 15v90m30-90v90M15 45h90M15 75h90"/>'
};
function icon(id) {
  return figure('<g stroke="currentColor" fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">' + icons[id] + '</g>');
}
const storage = window.mobile.platform;
const guestKey = 'michi-progress-v1';
const dimensions = n => n + '×' + n;
const levelLabel = level => tr('Nivel') + ' ' + level;
const attempts = n => n + ' ' + (n === 1 ? tr('intento') : tr('intentos'));
export function soloTitle(solo) {
  return solo.mode === 'daily' ? tr('Reto diario') : solo.mode === 'level' ? levelLabel(solo.level) : tr('Partida libre');
}

export function soloMenu(socket, toast, play, sizes) {
  const panel = node('div', undefined, 'mc-solo');
  const dialog = node('dialog', undefined, 'mc-dialog');
  document.body.append(dialog);
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });
  let info, request = 0, timer;
  let guest = storage?.get(guestKey) || { levels: [] };

  function render() {
    const { level, levels, daily, special } = info;
    const total = levels.reduce((sum, r) => sum + (r.points || 0), 0);
    const campaign = button(undefined, () => launch('level'), 'primary mc-campaign');
    campaign.append(icon('levels'), node('strong', tr('Jugar')), node('span', levelLabel(level) + ' · ' + dimensions(info.size)));
    const dailyButton = button(undefined, () => special?.points ? records('daily') : launch('daily'), 'mc-daily');
    dailyButton.append(icon('daily'), node('strong', tr('Reto diario')),
      node('span', special?.points ? '✓ ' + special.points + ' pts' : dimensions(daily.size)));
    const links = node('div', undefined, 'mc-links');
    for (const [id, label, open] of [
      ['levels', total + ' pts', () => records('levels')],
      ['ranking', tr('Ranking'), () => records('world')],
      ['free', tr('Libre'), () => records('free')]
    ]) {
      const link = button(undefined, open);
      if (id === 'levels') link.setAttribute('aria-label', tr('Mis niveles') + ' · ' + label);
      link.append(icon(id), node('span', label));
      links.append(link);
    }
    panel.replaceChildren(node('small', tr('Solitario'), 'mc-kicker'), campaign, dailyButton, links);
  }

  function refresh() {
    if (!socket.connected) return;
    socket.timeout(7000).emit('progress', {}, (error, data) => {
      if (error || !data?.ok) {
        if (!info) panel.replaceChildren(button(tr('Reintentar'), refresh));
        return toast(data?.error || tr('No se pudo completar la acción.'));
      }
      info = data;
      if (!info.registered) {
        info.levels = guest.levels;
        info.level = guest.levels.filter(r => r.points != null).length + 1;
        info.size = Math.min(10, 5 + Math.floor((info.level - 1) / 3));
        info.special = guest.special?.day === info.daily.day ? guest.special : null;
      }
      render();
      clearTimeout(timer);
      timer = setTimeout(refresh, Math.max(1000, Date.parse(info.daily.day) + 86400000 - data.serverNow + 500));
    });
  }
  panel.append(node('small', tr('Cargando…')));
  socket.on('connect', refresh);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && info && info.daily.day !== new Date().toISOString().slice(0, 10)) refresh();
  });

  function launch(mode, level = info.level, day = info.daily.day) {
    const prior = mode === 'daily' ? (guest.special?.day === day ? guest.special : null)
      : guest.levels.find(r => r.level === level);
    play({ solo: mode, level, day, attempt: (prior?.attempts || 0) + 1 });
  }
  function remember(s) {
    const { mode, level, day, attempt, ranked } = s.solo;
    if (ranked || mode === 'free' || (mode === 'daily' && guest.special?.day > day)) return;
    const prior = mode === 'daily' ? guest.special : guest.levels.find(r => r.level === level);
    if (prior?.day === day && (prior.points != null || prior.attempts > attempt)) return;
    if (prior?.day === day && prior.attempts === attempt && !s.won) return;
    const record = { level, day, attempts: attempt, points: s.won ? s.players[0].score : null };
    if (mode === 'daily') guest.special = record;
    else guest.levels = [...guest.levels.filter(r => r.level !== level), record];
    try { storage?.set(guestKey, guest); } catch { toast(tr('No se pudo guardar el progreso.')); }
  }

  function records(tab, filter) {
    if (!info) return refresh();
    const current = ++request;
    const content = node('section');
    const head = node('div', undefined, 'mc-dialog-head');
    const close = button('×', () => dialog.close());
    close.setAttribute('aria-label', tr('Cerrar'));
    const title = tab === 'free' ? tr('Partida libre') : tab === 'levels' ? tr('Mis niveles') : tr('Ranking mundial');
    head.append(node('h2', title), close);
    dialog.setAttribute('aria-label', title);
    content.append(head);
    dialog.replaceChildren(content);
    if (!dialog.open) dialog.showModal();
    if (tab === 'free') {
      content.append(node('p', tr('Elige el tamaño y practica sin afectar al ranking.')), sizes(),
        button(tr('Jugar'), () => { dialog.close(); launch('free'); }, 'primary'));
      return;
    }
    const tabs = node('div', undefined, 'mc-links');
    for (const [id, label] of [['levels', 'Mis niveles'], ['world', 'General'], ['daily', 'Hoy']]) {
      const b = button(tr(label), () => records(id));
      b.setAttribute('aria-pressed', String(id === tab));
      tabs.append(b);
    }
    content.append(tabs);
    const list = node('div', undefined, 'mc-records');
    content.append(list);
    if (!info.registered) content.append(node('p', tr('Como invitado, tu progreso se guarda aquí. Inicia sesión para competir en el ranking.')));
    if (tab === 'levels') {
      for (const item of [...info.levels].reverse()) {
        const row = button(undefined, () => records('world', item.level));
        row.append(node('strong', levelLabel(item.level)), node('small', attempts(item.attempts)),
          node('b', item.points == null ? tr('En curso') : item.points + ' pts'));
        list.append(row);
      }
      if (!list.childElementCount) list.append(node('p', tr('Juega tu primer nivel para ver tus resultados.')));
      else content.append(node('p', tr('Toca un nivel para ver su clasificación.')));
      return;
    }
    if (filter) list.append(node('strong', levelLabel(filter)));
    list.append(node('p', tr('Cargando…')));
    content.append(node('p', tab === 'world' && !filter
      ? tr('Gana quien supera más niveles con menos intentos. Desempatan los retos diarios superados, los fallos y los puntos.')
      : tr('Menos intentos, menos fallos y más puntos.') + (tab === 'daily' ? ' ' + tr('El reto cambia a las 00:00 UTC.') : '')));
    socket.timeout(7000).emit('ranking', { daily: tab === 'daily', level: filter }, (error, result) => {
      if (request !== current || !dialog.open) return;
      list.lastElementChild.remove();
      if (error || !result?.ok) return list.append(button(tr('Reintentar'), () => records(tab, filter)));
      if (!result.rows.length) list.append(node('p', tr('Todavía no hay resultados.')));
      for (const row of result.rows) {
        const line = node('div', undefined, row.mine ? 'mine' : '');
        const who = node('div');
        const general = tab === 'world' && !filter;
        who.append(node('strong', row.name), node('small', attempts(row.attempts) + ' · ' +
          (general ? tr('Diarios') + ' ' + row.daily : tr('Fallos') + ' ' + row.misses)));
        line.append(node('b', '#' + row.place), who, node('b', general ? levelLabel(row.level) : row.points + ' pts'));
        list.append(line);
      }
    });
  }
  return { panel, refresh, remember, records, launch };
}
