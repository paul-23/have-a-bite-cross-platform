// Estadísticas: directo cada 5 s y histórico con filtros, gráfico, desgloses y exportación CSV.
import { h, icon, svg, tr, fill, count, compact, share, lang, skeleton, failure, empty, action } from './kit.js';

const dayMs = 86_400_000;
const metrics = { views: 'Vistas', created: 'Salas creadas', started: 'Partidas iniciadas', finished: 'Terminadas' };
const fields = { ...metrics, closed: 'Interrumpidas', seats: 'Participaciones' };
const sources = {
  internal: 'Interno', invite: 'Invitaciones', app: 'Apertura de la app', direct: 'Directo o sin referencia', search: 'Buscadores',
  instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', tiktok: 'TikTok', youtube: 'YouTube', x: 'X',
  other: 'Otras webs', campaign: 'Otras campañas'
};
const devices = { android: 'App Android', ios: 'App iOS', desktop: 'Web de escritorio', mobile: 'Web móvil' };
const dateKey = time => new Date(time).toISOString().slice(0, 10);
const dayFormat = options => new Intl.DateTimeFormat(lang(), { timeZone: 'UTC', ...options });

export function statsPage({ api, title, overview, go, mobile }) {
  const regions = new Intl.DisplayNames([lang()], { type: 'region' });
  const short = dayFormat({ day: 'numeric', month: 'short' }), full = dayFormat({ dateStyle: 'medium' });
  const label = (dimension, key) => {
    if (key === 'unknown') return tr('Sin determinar');
    if (dimension === 'country') return regions.of(key) || key;
    if (dimension === 'hour') return key + ' h';
    return tr((dimension === 'source' ? sources : devices)[key] || 'Sin determinar');
  };

  let live = null, history = null, selected = 'views', unit = 'day', active = false;
  let liveTimer, latest = 0, refreshed = 0, polling = false;

  // Directo
  const kpi = (key, caption, hint) => {
    const value = h('strong', '—');
    const box = h('div.adm-kpi.is-' + key, h('span.adm-eyebrow', tr(caption)), value, h('small', tr(hint)));
    return { box, value };
  };
  const kpis = { online: kpi('online', 'En línea', 'Pantallas activas'), playing: kpi('playing', 'Jugando', 'En plena partida'),
    waiting: kpi('waiting', 'En espera', 'Antes de empezar'), rooms: kpi('rooms', 'Partidas', 'Con alguien activo') };
  const breakdown = h('select.adm-select.adm-quiet', { 'aria-label': tr('Desglose en directo'), onchange: paintLive },
    new Option(tr('Ahora por juego'), 'games'), new Option(tr('Ahora por país'), 'countries'),
    new Option(tr('Por dispositivo'), 'devices'), new Option(tr('Por origen'), 'sources'));
  const now = h('div.adm-pills');
  const sync = h('span.adm-sync', h('i'), h('span', tr('Conectando…')));
  const liveCard = h('section.adm-card.adm-livecard',
    h('div.adm-card-head', h('h2', tr('En directo')), sync),
    h('div.adm-kpis', Object.values(kpis).map(item => item.box)),
    h('div.adm-strip', breakdown, now));

  // Comunidad
  const tile = (caption, target) => {
    const value = h('strong', '—'), hint = h('small');
    const box = h(target ? 'button.adm-tile' : 'div.adm-tile', target ? { type: 'button', onclick: target } : {},
      h('span', tr(caption)), value, hint, target && icon('arrow'));
    return { box, value, hint };
  };
  const community = {
    profiles: tile('Perfiles'), active: tile('Activos'),
    reports: tile('Reportes pendientes', () => go('reports')), suspended: tile('Suspendidos', () => go('people', { view: 'suspended' }))
  };
  const communityRow = h('section.adm-tiles', { 'aria-label': tr('Comunidad') }, Object.values(community).map(item => item.box));

  // Histórico
  const gameSelect = h('select.adm-select', { 'aria-label': tr('Juego'), onchange: () => void loadHistory() }, new Option(tr('Toda la app'), ''));
  const range = h('select.adm-select', { 'aria-label': tr('Periodo'), onchange: () => { preset(); if (dates.hidden) void loadHistory(); } },
    [['1', 'Hoy'], ['7', 'Últimos 7 días'], ['30', 'Últimos 30 días'], ['90', 'Últimos 90 días'], ['365', 'Último año'], ['custom', 'Personalizado']]
      .map(([value, text]) => new Option(tr(text), value, value === '30', value === '30')));
  const exportButton = action(tr('CSV'), exportCsv, { glyph: 'download', title: tr('Exportar CSV') });
  exportButton.disabled = true;
  const from = h('input.adm-input', { type: 'date', required: true }), to = h('input.adm-input', { type: 'date', required: true });
  const dates = h('form.adm-dates', { hidden: true, onsubmit: event => { event.preventDefault(); void loadHistory(); } },
    h('label', tr('Desde'), from), h('label', tr('Hasta'), to), h('button.adm-button', { type: 'submit' }, tr('Aplicar')));
  const period = h('p.adm-period'), historyError = h('div', { hidden: true });
  const metricRow = h('div.adm-metric-tabs', { role: 'tablist', 'aria-label': tr('Métrica') });
  const measure = h('h3');
  const units = h('div.adm-tabs', [['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']].map(([value, text]) =>
    h('button', { type: 'button', value, 'aria-pressed': String(value === unit), onclick: () => {
      unit = value;
      for (const item of units.children) item.setAttribute('aria-pressed', String(item.value === value));
      chart();
    } }, tr(text))));
  const chartBox = h('div.adm-chart'), readout = h('p.adm-readout', { 'aria-live': 'polite' });
  const table = h('tbody');
  const distributions = { source: h('div.adm-dist'), device: h('div.adm-dist'), country: h('div.adm-dist') };
  const hoursBox = h('div.adm-hours'), hourReadout = h('p.adm-readout');
  const ideas = h('div.adm-ideas');
  const data = h('div.adm-stack', { hidden: true },
    h('section.adm-card', metricRow, h('div.adm-card-head', measure, units), chartBox, readout),
    h('section.adm-card',
      h('div.adm-card-head', h('h3', tr('Pantallas y partidas')), h('small.adm-hint', tr('Pulsa un juego para filtrarlo'))),
      h('div.adm-table-wrap', h('table.adm-table',
        h('thead', h('tr', [tr('Pantalla'), ...Object.values(fields).map(tr)].map(text => h('th', { scope: 'col' }, text)))), table))),
    h('div.adm-columns',
      h('section.adm-card', h('h3', tr('Origen del tráfico')), distributions.source),
      h('section.adm-card', h('h3', tr('Dispositivos')), distributions.device),
      h('section.adm-card', h('h3', tr('Países')), distributions.country)),
    h('section.adm-card', h('div.adm-card-head', h('h3', tr('Vistas por hora')), h('small.adm-hint', tr('Hora de Madrid'))), hoursBox, hourReadout),
    h('section.adm-card.adm-advice', h('span.adm-eyebrow', tr('Planificación publicitaria')), h('h3', tr('Dónde probar anuncios')), ideas,
      h('small.adm-hint', tr('Orientación a partir del tráfico observado. Las vistas y las partidas no equivalen a impresiones publicitarias.'))),
    h('details.adm-card.adm-about', h('summary', tr('Cómo se cuentan los datos')),
      ['En directo se cuentan pantallas visibles conectadas, incluidas las de invitados. Una persona con varias pestañas visibles puede aparecer varias veces. Las salas vacías y las partidas guardadas no cuentan como activas.',
        'Una vista es la apertura visible del lobby o de un juego. Las reconexiones de la misma página se deduplican temporalmente. No se miden usuarios únicos. «Interno» indica navegación dentro de la app. Las invitaciones se clasifican por el enlace y no revelan quién lo compartió.',
        'El país es aproximado y depende de la información del proveedor de red. Las estadísticas se guardan como recuentos agregados sin IP, nombres, URL de origen ni códigos de sala.',
        'Se cuenta cada partida al empezar y al terminar, en la fecha del evento. Una misma sala puede jugar varias partidas. Las participaciones son las plazas ocupadas al empezar. Las partidas interrumpidas se cuentan al cerrarse sin resultado.',
        'Los días corresponden a Madrid. La semana empieza el lunes. Los extremos del intervalo pueden incluir semanas o meses parciales. El directo se actualiza cada 5 segundos y el histórico cada minuto.'
      ].map(text => h('p', tr(text)))));
  const placeholder = h('div.adm-stack', skeleton(4), skeleton(3));
  const gate = h('div', { hidden: true });
  const body = h('div.adm-stack', { hidden: true }, liveCard, communityRow,
    h('div.adm-section-head', h('h2', tr('Histórico')), h('div.adm-filters', gameSelect, range, exportButton)),
    dates, period, historyError, data);
  const node = h('div.adm-page', placeholder, gate, body);
  new ResizeObserver(() => chart()).observe(chartBox);

  function paintLive() {
    if (!live) return;
    for (const [key, item] of Object.entries(kpis)) item.value.textContent = count(live[key]);
    const filter = breakdown.value;
    const dimension = { sources: 'source', devices: 'device', countries: 'country' }[filter];
    const playing = n => n ? ' · ' + fill('{n} jugando', { n: count(n) }) : '';
    const rows = filter === 'games'
      ? [...live.games].sort((a, b) => b.playing - a.playing || b.online - a.online)
        .map(row => [title(row.game), row.online, playing(row.playing), row.playing > 0])
      : Object.entries(live[filter]).sort((a, b) => b[1] - a[1])
        .map(([key, n]) => [label(dimension, key), n, playing(live.playingBy[filter][key]), live.playingBy[filter][key] > 0]);
    now.replaceChildren(...rows.map(([name, n, extra, hot]) => h('span.adm-pill' + (hot ? '.is-hot' : ''), h('b', name), ' ' + count(n) + extra)));
    if (!rows.length) now.append(h('span.adm-muted', tr('Sin pantallas activas en este momento.')));
  }
  function paintCommunity({ counts }) {
    community.profiles.value.textContent = count(counts.profiles);
    community.profiles.hint.textContent = fill('+{n} en 24 h', { n: count(counts.newProfiles) });
    community.active.value.textContent = count(counts.activeProfiles);
    community.active.hint.textContent = tr('Últimas 24 h');
    community.reports.value.textContent = count(counts.openReports);
    community.reports.hint.textContent = counts.openReports ? tr('Revisar ahora') : tr('Todo al día');
    community.reports.box.classList.toggle('is-alert', counts.openReports > 0);
    community.suspended.value.textContent = count(counts.suspended);
    community.suspended.hint.textContent = tr('Cuentas');
  }

  async function refreshLive(force = false) {
    if (polling || document.hidden) return;
    polling = true;
    try {
      const next = await api('/estadisticas/directo');
      const first = !live, newDay = live?.today !== next.today;
      live = next;
      placeholder.hidden = gate.hidden = true;
      body.hidden = false;
      sync.classList.remove('is-paused');
      sync.lastChild.textContent = fill('Actualizado {time}', { time: new Date().toLocaleTimeString(lang(), { hour12: false }) });
      if (first) {
        for (const [key, name] of Object.entries(live.titles)) if (key !== 'lobby') gameSelect.add(new Option(tr(name), key));
      }
      paintLive();
      if (newDay) {
        from.max = to.max = live.today;
        if (range.value !== 'custom') preset();
      }
      if (first || force || newDay || Date.now() - refreshed >= 60_000) void loadHistory();
    } catch (error) {
      if (!live) {
        placeholder.hidden = body.hidden = true;
        gate.hidden = false;
        gate.replaceChildren(failure(error, () => refreshLive(true)));
      } else {
        sync.classList.add('is-paused');
        sync.lastChild.textContent = tr('Sin conexión · datos anteriores');
      }
    } finally {
      polling = false;
    }
  }

  function preset() {
    const value = range.value;
    dates.hidden = value !== 'custom';
    if (value === 'custom' || !live) return;
    to.value = live.today;
    from.value = dateKey(Date.parse(live.today) - (Number(value) - 1) * dayMs);
  }

  async function loadHistory() {
    if (!live) return;
    const seq = ++latest;
    const game = gameSelect.value, start = from.value, end = to.value;
    const same = history && start === history.from && end === history.to && game === history.game;
    historyError.hidden = true;
    if (!same) {
      data.classList.add('is-loading');
      exportButton.disabled = true;
      period.textContent = tr('Consultando el histórico…');
    }
    refreshed = Date.now();
    try {
      if (!start || !end || start > end || end > live.today || Date.parse(end) - Date.parse(start) >= 366 * dayMs) {
        throw Error(tr('Elige un periodo de 1 a 366 días que termine hoy o antes.'));
      }
      const result = await api('/estadisticas?' + new URLSearchParams({ from: start, to: end, game }));
      if (seq !== latest) return;
      history = result;
      period.textContent = full.format(Date.parse(start)) + ' — ' + full.format(Date.parse(end)) + ' · ' + (result.since
        ? fill('Medición desde el {date}', { date: full.format(Date.parse(result.since)) }) : tr('Aún no se han registrado vistas'));
      data.hidden = exportButton.disabled = false;
      data.classList.remove('is-loading');
      paintHistory();
    } catch (error) {
      if (seq !== latest) return;
      data.classList.remove('is-loading');
      historyError.replaceChildren(failure(error, () => loadHistory()));
      historyError.hidden = false;
      if (!same) period.textContent = '';
    }
  }

  const totals = rows => Object.fromEntries(Object.keys(fields).map(key => [key, rows.reduce((sum, row) => sum + row[key], 0)]));
  function buckets() {
    const { days, from: start, to: end, since } = history;
    if (!since) return [];
    const index = new Map(days.map(day => [day.day, day]));
    const groups = new Map();
    for (let time = Date.parse(start < since ? since : start); time <= Date.parse(end); time += dayMs) {
      const day = dateKey(time);
      const key = unit === 'day' ? day : unit === 'month' ? day.slice(0, 7) : dateKey(time - ((new Date(time).getUTCDay() + 6) % 7) * dayMs);
      if (!groups.has(key)) groups.set(key, { from: day, rows: [] });
      const group = groups.get(key);
      group.to = day;
      if (index.has(day)) group.rows.push(index.get(day));
    }
    return [...groups.values()].map(({ from: first, to: last, rows }) => ({ from: first, to: last, ...totals(rows) }));
  }

  function chart() {
    if (!history || !chartBox.clientWidth) return;
    const series = buckets(), width = chartBox.clientWidth, height = chartBox.clientHeight;
    measure.textContent = tr(metrics[selected]);
    readout.textContent = '';
    if (!series.length) return chartBox.replaceChildren(empty(tr('Sin mediciones en este periodo.'), 'stats'));
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': tr(metrics[selected]) });
    const left = 42, right = width - 8, top = 12, bottom = height - 26;
    const step = (right - left) / series.length;
    const peak = Math.max(...series.map(point => point[selected]));
    const tick = Math.max(1, Math.ceil(peak / 4));
    const text = (x, y, value, anchor = 'end') => {
      const node = svg('text', { x, y, 'text-anchor': anchor });
      node.textContent = value;
      root.append(node);
    };
    const defs = svg('defs'), gradient = svg('linearGradient', { id: 'adm-bar', x1: 0, x2: 0, y1: 0, y2: 1 });
    gradient.append(svg('stop', { offset: 0, 'stop-color': 'var(--adm-accent)' }), svg('stop', { offset: 1, 'stop-color': 'var(--adm-accent)', 'stop-opacity': .35 }));
    defs.append(gradient);
    root.append(defs);
    for (let i = 0; i <= 4; i++) {
      const y = bottom - i * (bottom - top) / 4;
      root.append(svg('line', { x1: left, x2: right, y1: y, y2: y, class: i ? 'grid' : 'base' }));
      text(left - 8, y + 4, compact(i * tick));
    }
    const stride = Math.ceil(series.length / Math.max(1, Math.floor((right - left) / 78)));
    const bars = series.map((point, i) => {
      const x = left + (i + .5) * step, size = Math.max(point[selected] ? 2 : 0, (bottom - top) * point[selected] / (4 * tick));
      const barWidth = Math.max(2, Math.min(56, step * .72));
      const bar = svg('rect', { x: x - barWidth / 2, y: bottom - size, width: barWidth, height: size, rx: Math.min(6, barWidth / 3), class: 'bar' });
      root.append(bar);
      if (i % stride === 0) text(Math.min(right - 22, Math.max(left + 14, x)), height - 6, short.format(Date.parse(point.from)), 'middle');
      return bar;
    });
    let current = -1;
    const pick = i => {
      if (i === current || !series[i]) return;
      bars[current]?.classList.remove('is-on');
      current = i;
      bars[i].classList.add('is-on');
      const point = series[i];
      readout.textContent = full.format(Date.parse(point.from)) + (point.to === point.from ? '' : ' – ' + full.format(Date.parse(point.to)))
        + ' · ' + count(point[selected]) + ' ' + tr(metrics[selected]).toLowerCase();
    };
    chartBox.replaceChildren(root);
    chartBox.tabIndex = 0;
    chartBox.setAttribute('aria-label', tr('Gráfico. Usa las flechas para consultar cada intervalo.'));
    chartBox.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      pick(current + (event.key === 'ArrowRight' ? 1 : -1));
    };
    root.onpointermove = root.onpointerdown = event => {
      const i = Math.floor((event.clientX - root.getBoundingClientRect().left - left) / step);
      pick(Math.max(0, Math.min(series.length - 1, i)));
    };
    pick(series.length - 1);
  }

  function distribution(box, dimension, rows, total) {
    box.replaceChildren(...rows.map(row => h('div.adm-dist-row', { style: { '--share': row.total / total } },
      h('div', h('span', label(dimension, row.label)), h('b', count(row.total), h('small', ' · ' + share(row.total, total)))),
      h('i'))));
    if (!rows.length) box.append(h('p.adm-muted', tr('Sin vistas en este periodo.')));
  }

  function hours(rows) {
    const peak = rows[0]?.total || 0;
    hourReadout.textContent = '';
    if (!peak) return hoursBox.replaceChildren(h('p.adm-muted', tr('Sin vistas en este periodo.')));
    hoursBox.replaceChildren(...Array.from({ length: 24 }, (_, i) => {
      const hour = String(i).padStart(2, '0');
      const total = rows.find(item => item.label === hour)?.total || 0;
      const text = hour + ':00 – ' + hour + ':59 · ' + fill('{n} vistas', { n: count(total) });
      const select = () => {
        for (const item of hoursBox.children) item.setAttribute('aria-pressed', String(item === bar));
        hourReadout.textContent = text;
      };
      const bar = h('button', { type: 'button', 'aria-label': text, style: { '--share': total / peak }, onclick: select, onfocus: select, onpointerenter: select },
        h('i'), h('span', hour));
      return bar;
    }));
    [...hoursBox.children][Number(rows[0].label)]?.click();
  }

  function advice(total) {
    const { games, breakdown: rows } = history;
    const value = key => rows.find(row => row.dimension === 'device' && row.label === key)?.total || 0;
    const phone = value('mobile'), desktop = value('desktop'), apps = value('android') + value('ios');
    const lobby = games.find(row => row.game === 'lobby')?.views;
    const best = games.filter(row => row.finished).sort((a, b) => b.finished - a.finished)[0];
    const list = [];
    if (lobby) list.push([tr('Lobby'), fill('{n} vistas. Prueba un bloque pequeño bajo la lista de juegos, lejos de los botones para entrar.', { n: count(lobby) })]);
    if (best) list.push([title(best.game), fill('{n} partidas terminadas. Valora un espacio opcional en los resultados, sin retrasar la revancha.', { n: count(best.finished) })]);
    if (apps > phone + desktop) list.push([tr('Apps móviles'), fill('{p} de las vistas llegan de la app. Evalúa un formato nativo en el menú, fuera de la partida.', { p: share(apps, total.views) })]);
    else if (phone > desktop) list.push([tr('Web móvil'), fill('{p} de las vistas. Prueba un banner adaptable que no tape las cartas ni los controles.', { p: share(phone, total.views) })]);
    else if (desktop) list.push([tr('Web de escritorio'), fill('{p} de las vistas. Prueba un lateral solo donde haya espacio libre.', { p: share(desktop, total.views) })]);
    if (total.views < 30) return ideas.replaceChildren(h('p.adm-muted', tr('Muestra pequeña. Espera a reunir al menos 30 vistas para explorar ubicaciones.')));
    ideas.replaceChildren(...list.map(([name, copy]) => h('article', h('strong', name), h('p', copy))));
    if (!list.length) ideas.append(h('p.adm-muted', tr('Aún faltan datos sobre dispositivos y partidas.')));
  }

  function paintHistory() {
    const { games, breakdown: rows } = history;
    const total = totals(games);
    metricRow.replaceChildren(...Object.entries(metrics).map(([key, name]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(key === selected), onclick: () => {
        selected = key;
        for (const item of metricRow.children) item.setAttribute('aria-selected', String(item.dataset.key === key));
        chart();
      }, 'data-key': key
    }, h('span', tr(name)), h('strong', count(total[key])))));
    chart();
    table.replaceChildren(...games.map(row => h('tr',
      h('th', { scope: 'row' }, h('button', { type: 'button', 'aria-pressed': String(history.game === row.game), onclick: () => {
        gameSelect.value = history.game === row.game ? '' : row.game;
        void loadHistory();
      } }, title(row.game))),
      Object.keys(fields).map(key => h('td', row.game === 'lobby' && key !== 'views' ? '—' : count(row[key]))))));
    if (!games.length) table.append(h('tr', h('td.adm-muted', { colSpan: 7 }, tr('No hay actividad registrada para este filtro.'))));
    for (const [key, box] of Object.entries(distributions)) distribution(box, key, rows.filter(row => row.dimension === key), total.views);
    hours(rows.filter(row => row.dimension === 'hour'));
    advice(total);
  }

  async function exportCsv() {
    if (!history) return;
    const { from: start, to: end, games, breakdown: rows } = history;
    const kinds = { device: tr('Dispositivo'), country: tr('País'), hour: tr('Hora'), source: tr('Origen') };
    const lines = [[tr('Desde'), tr('Hasta'), tr('Grupo'), tr('Detalle'), ...Object.values(fields).map(tr)]];
    for (const row of buckets()) lines.push([row.from, row.to, tr('Periodo'), history.game ? title(history.game) : tr('Toda la app'), ...Object.keys(fields).map(key => row[key])]);
    for (const row of games) lines.push([start, end, tr('Pantalla'), title(row.game), ...Object.keys(fields).map(key => row[key])]);
    for (const { dimension, label: key, total } of rows) lines.push([start, end, kinds[dimension], label(dimension, key), total, '', '', '', '', '']);
    const csv = '\ufeff' + lines.map(line => line.map(value => '"' + String(value).replaceAll('"', '""') + '"').join(';')).join('\r\n');
    await mobile.saveFile('have-a-bite-' + start + '-' + end + '.csv', csv, 'text/csv');
  }

  function show() {
    active = true;
    clearInterval(liveTimer);
    void refreshLive(true);
    void overview().then(paintCommunity).catch(() => {});
    let tick = 0;
    liveTimer = setInterval(() => {
      if (!active) return;
      void refreshLive();
      // Los recuentos de la comunidad cambian despacio: cada 30 s basta.
      if (++tick % 6 === 0) void overview().then(paintCommunity).catch(() => {});
    }, 5000);
  }
  function hide() {
    active = false;
    clearInterval(liveTimer);
  }
  return { node, subtitle: tr('Actividad en directo e histórico de toda la app.'), show, hide, refresh: () => refreshLive(true) };
}
