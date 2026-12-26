// Estadísticas: directo cada 5 s y histórico con filtros, gráfico, desgloses y exportación CSV.
import { h, icon, svg, tr, fill, count, compact, share, duration, lang, skeleton, failure, empty, action, segmented } from './kit.js';
import { gameIconSvg } from '../game-icons.js';

const dayMs = 86_400_000;
const metrics = { seconds: 'Tiempo jugado', started: 'Partidas iniciadas', finished: 'Terminadas', views: 'Vistas', created: 'Salas creadas', signups: 'Cuentas nuevas' };
const fields = { views: 'Vistas', seconds: 'Tiempo jugado', average: 'Duración media', created: 'Salas creadas', started: 'Partidas iniciadas', finished: 'Terminadas',
  closed: 'Interrumpidas', seats: 'Participaciones' };
const sums = ['views', 'seconds', 'created', 'started', 'finished', 'closed', 'seats', 'timed', 'lasted'];
// Lo que también se mide hora a hora, con el nombre que lleva en los datos.
const hourly = { seconds: 'play-hour', started: 'start-hour', views: 'hour' };
const lengths = ['0-2', '2-5', '5-10', '10-20', '20-40', '40+'];
const measured = (key, value) => key === 'seconds' || key === 'average' ? value ? duration(value) : '—' : count(value);
const average = row => row.timed ? row.lasted / row.timed : 0;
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
    if (dimension === 'length') return key === '40+' ? tr('Más de 40 min') : key.replace('-', '–') + ' min';
    if (dimension === 'size') return key === '1' ? tr('En solitario') : fill('{n} jugadores', { n: key });
    if (dimension === 'player') return key === 'member' ? tr('Con cuenta') : tr('Sin cuenta');
    return tr((dimension === 'source' ? sources : devices)[key] || 'Sin determinar');
  };

  let live = null, history = null, selected = 'seconds', unit = 'day', rhythm = 'seconds', active = false;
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
    new Option(tr('Ahora por juego'), 'games'), new Option(tr('Partidas en curso'), 'tables'), new Option(tr('Ahora por país'), 'countries'),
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
  const units = h('div.adm-tabs', [['hour', 'Horas'], ['day', 'Días'], ['week', 'Semanas'], ['month', 'Meses']].map(([value, text]) =>
    h('button', { type: 'button', value, onclick: () => {
      unit = value;
      chart();
    } }, tr(text))));
  const chartBox = h('div.adm-chart'), readout = h('p.adm-readout', { 'aria-live': 'polite' });
  const table = h('tbody');
  const distributions = Object.fromEntries(['source', 'device', 'country', 'size', 'length', 'player'].map(key => [key, h('div.adm-dist')]));
  const hoursBox = h('div.adm-hours'), hourReadout = h('p.adm-readout');
  const glance = h('div.adm-glance'), ranking = h('ol.adm-ranking'), funnel = h('div.adm-funnel');
  const weekHeat = h('div.adm-heat'), weekReadout = h('p.adm-readout'), gameHeat = h('div.adm-heat.is-games'), gameReadout = h('p.adm-readout');
  const rhythmTabs = segmented(tr('Métrica'), [['seconds', tr('Tiempo jugado')], ['started', tr('Partidas')], ['views', tr('Vistas')]], rhythm, next => {
    rhythm = next;
    paintRhythm();
  });
  const timedNote = h('p.adm-period');
  const ideas = h('div.adm-ideas');
  const data = h('div.adm-stack', { hidden: true },
    h('section.adm-card', metricRow, h('div.adm-card-head', measure, units), chartBox, readout),
    glance,
    h('section.adm-card', h('div.adm-card-head', h('h3', tr('Cuándo se juega')), rhythmTabs.node), hoursBox, hourReadout, weekHeat, weekReadout,
      h('small.adm-hint', tr('Hora de Madrid. Cuanto más claro, más actividad.'))),
    h('section.adm-card', h('h3', tr('A qué hora se juega a cada juego')), gameHeat, gameReadout),
    h('section.adm-card', h('div.adm-card-head', h('h3', tr('Tiempo jugado por juego')), h('small.adm-hint', tr('Suma del tiempo de todas las personas'))), ranking, timedNote),
    h('section.adm-card', h('h3', tr('De la sala al final')), funnel),
    h('div.adm-columns',
      h('section.adm-card', h('h3', tr('Cuántos juegan juntos')), distributions.size),
      h('section.adm-card', h('h3', tr('Cuánto dura una partida')), distributions.length),
      h('section.adm-card', h('h3', tr('Con cuenta o sin ella')), distributions.player)),
    h('section.adm-card',
      h('div.adm-card-head', h('h3', tr('Pantallas y partidas')), h('small.adm-hint', tr('Pulsa un juego para filtrarlo'))),
      h('div.adm-table-wrap', h('table.adm-table',
        h('thead', h('tr', [tr('Pantalla'), ...Object.values(fields).map(tr)].map(text => h('th', { scope: 'col' }, text)))), table))),
    h('div.adm-columns',
      h('section.adm-card', h('h3', tr('Origen del tráfico')), distributions.source),
      h('section.adm-card', h('h3', tr('Dispositivos')), distributions.device),
      h('section.adm-card', h('h3', tr('Países')), distributions.country)),
    h('section.adm-card.adm-advice', h('span.adm-eyebrow', tr('Planificación publicitaria')), h('h3', tr('Dónde probar anuncios')), ideas,
      h('small.adm-hint', tr('Orientación a partir del tráfico observado. Las vistas y las partidas no equivalen a impresiones publicitarias.'))),
    h('details.adm-card.adm-about', h('summary', tr('Cómo se cuentan los datos')),
      ['En directo se cuentan pantallas visibles conectadas, incluidas las de invitados. Una persona con varias pestañas visibles puede aparecer varias veces. Las salas vacías y las partidas guardadas no cuentan como activas.',
        'Una vista es la apertura visible del lobby o de un juego. Las reconexiones de la misma página se deduplican temporalmente. No se miden usuarios únicos. «Interno» indica navegación dentro de la app. Las invitaciones se clasifican por el enlace y no revelan quién lo compartió.',
        'El país es aproximado y depende de la información del proveedor de red. Las estadísticas se guardan como recuentos agregados sin IP, nombres, URL de origen ni códigos de sala.',
        'Se cuenta cada partida al empezar y al terminar, en la fecha del evento. Una misma sala puede jugar varias partidas. Las participaciones son las plazas ocupadas al empezar. Las partidas interrumpidas se cuentan al cerrarse sin resultado.',
        'El tiempo jugado suma, cada diez segundos, las pantallas visibles con una partida en marcha: si cuatro personas juegan diez minutos, son cuarenta. El móvil bloqueado o una pestaña de fondo no cuentan. La duración media se calcula solo con partidas terminadas de menos de tres horas.',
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
    const rows = filter === 'tables'
      ? live.tables.sort((a, b) => b.seconds - a.seconds).map(table => [title(table.game), table.players, (table.players === 1 ? tr(' jugador') : tr(' jugadores')) + (table.seconds ? ' · ' + duration(table.seconds) : ''), true])
      : filter === 'games'
      ? [...live.games].sort((a, b) => b.playing - a.playing || b.online - a.online)
        .map(row => [title(row.game), row.online, playing(row.playing), row.playing > 0])
      : Object.entries(live[filter]).sort((a, b) => b[1] - a[1])
        .map(([key, n]) => [label(dimension, key), n, playing(live.playingBy[filter][key]), live.playingBy[filter][key] > 0]);
    now.replaceChildren(...rows.map(([name, n, extra, hot]) => h('span.adm-pill' + (hot ? '.is-hot' : ''), h('b', name), ' ' + count(n) + extra)));
    if (!rows.length) now.append(h('span.adm-muted', filter === 'tables' ? tr('No hay partidas en curso.') : tr('Sin pantallas activas en este momento.')));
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
    community.suspended.hint.textContent = tr('Cuentas y dispositivos');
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
    unit = value === '1' ? 'hour' : unit === 'hour' ? 'day' : unit;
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

  const totals = rows => Object.fromEntries(sums.map(key => [key, rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0)]));
  const byHour = (dimension, day) => {
    const list = Array(24).fill(0);
    for (const row of history.hours) if (row.dimension === dimension && row.day === day) list[Number(row.hour)] = row.total;
    return list;
  };
  function buckets() {
    const { days, from: start, to: end, since } = history;
    if (!since) return [];
    if (unit === 'hour' && history.hours && hourly[selected]) {
      const points = [], nowHour = new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid', hour: '2-digit' });
      for (let time = Date.parse(start < since ? since : start); time <= Date.parse(end); time += dayMs) {
        const day = dateKey(time);
        byHour(hourly[selected], day).forEach((total, hour) => {
          if (day < live.today || hour <= Number(nowHour)) points.push({ from: day, to: day, hour, [selected]: total });
        });
      }
      return points;
    }
    const index = new Map(days.map(day => [day.day, day]));
    const groups = new Map();
    for (let time = Date.parse(start < since ? since : start); time <= Date.parse(end); time += dayMs) {
      const day = dateKey(time);
      const key = unit === 'day' ? day : unit === 'month' ? day.slice(0, 7) : dateKey(time - ((new Date(time).getUTCDay() + 6) % 7) * dayMs);
      if (!groups.has(key)) groups.set(key, { from: day, rows: [], signups: 0 });
      const group = groups.get(key);
      group.to = day;
      group.signups += history.signups[day] || 0;
      if (index.has(day)) group.rows.push(index.get(day));
    }
    return [...groups.values()].map(({ from: first, to: last, rows, signups }) => ({ from: first, to: last, ...totals(rows), signups }));
  }

  function chart() {
    if (!history || !chartBox.clientWidth) return;
    const canHour = !!history.hours && !!hourly[selected], shownUnit = unit === 'hour' && !canHour ? 'day' : unit;
    for (const item of units.children) {
      item.setAttribute('aria-pressed', String(item.value === shownUnit));
      if (item.value === 'hour') item.hidden = !canHour;
    }
    const series = buckets(), width = chartBox.clientWidth, height = chartBox.clientHeight;
    measure.textContent = tr(metrics[selected]);
    readout.textContent = '';
    if (!series.length) return chartBox.replaceChildren(empty(tr('Sin mediciones en este periodo.'), 'stats'));
    const { from: start, to: end } = history;
    const root = svg('svg', { viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': tr(metrics[selected]) });
    const left = 42, right = width - 8, top = 12, bottom = height - 26;
    const step = (right - left) / series.length;
    const peak = Math.max(...series.map(point => point[selected]));
    const timed = selected === 'seconds';
    const tick = timed ? [15, 30, 60, 120, 300, 600, 900, 1800, 3600, 7200, 10800, 21600].find(step => step * 4 >= peak) ?? Math.ceil(peak / 4 / 36000) * 36000 : Math.max(1, Math.ceil(peak / 4));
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
      text(left - 8, y + 4, !timed ? compact(i * tick) : !i ? '0' : i * tick >= 3600 ? compact(i * tick / 3600) + ' h' : i * tick >= 60 ? Math.round(i * tick / 6) / 10 + ' m' : i * tick + ' s');
    }
    const stride = Math.ceil(series.length / Math.max(1, Math.floor((right - left) / 78)));
    const bars = series.map((point, i) => {
      const x = left + (i + .5) * step, size = Math.max(point[selected] ? 2 : 0, (bottom - top) * point[selected] / (4 * tick));
      const barWidth = Math.max(2, Math.min(56, step * .72));
      const bar = svg('rect', { x: x - barWidth / 2, y: bottom - size, width: barWidth, height: size, rx: Math.min(6, barWidth / 3), class: 'bar' });
      root.append(bar);
      if (i % stride === 0) text(Math.min(right - 22, Math.max(left + 14, x)), height - 6, point.hour === undefined || !point.hour && end !== start ? short.format(Date.parse(point.from)) : point.hour + ' h', 'middle');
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
        + (point.hour === undefined ? '' : ', ' + hourRange(point.hour)) + ' · ' + (timed ? duration(point.seconds) + ' ' + tr('de juego') : count(point[selected]) + ' ' + tr(metrics[selected]).toLowerCase());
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
    if (!rows.length) box.append(h('p.adm-muted', tr('Sin datos en este periodo.')));
  }

  const hourRange = hour => String(hour).padStart(2, '0') + ':00–' + String(hour).padStart(2, '0') + ':59';
  const amount = value => rhythm === 'seconds' ? value ? duration(value) + ' ' + tr('de juego') : tr('Sin partidas')
    : fill(rhythm === 'views' ? '{n} vistas' : '{n} partidas', { n: count(value) });

  function hours(list) {
    const peak = Math.max(...list);
    hourReadout.textContent = '';
    hoursBox.hidden = !peak;
    if (!peak) return;
    hoursBox.replaceChildren(...list.map((total, hour) => {
      const text = hourRange(hour) + ' · ' + amount(total);
      const select = () => {
        for (const item of hoursBox.children) item.setAttribute('aria-pressed', String(item === bar));
        hourReadout.textContent = text;
      };
      const bar = h('button', { type: 'button', 'aria-label': text, style: { '--share': total / peak }, onclick: select, onfocus: select, onpointerenter: select },
        h('i'), h('span', String(hour).padStart(2, '0')));
      return bar;
    }));
    hoursBox.children[list.indexOf(peak)].click();
  }

  // Mapa de calor de 24 horas por fila. Se recorre con el dedo, el ratón o las flechas.
  function heat(box, output, rows) {
    const peak = Math.max(0, ...rows.flatMap(row => row.values));
    output.textContent = '';
    if (!peak) return box.replaceChildren(h('p.adm-muted', tr('Sin datos en este periodo.')));
    const cells = [];
    box.replaceChildren(...rows.flatMap((row, y) => [h('span.adm-heat-label', { title: row.name }, row.label), ...row.values.map((value, x) => {
      const cell = h('i', { style: { '--v': value ? (.16 + .84 * Math.sqrt(value / peak)).toFixed(3) : 0 } });
      cells.push(Object.assign(cell, { at: [y, x] }));
      return cell;
    })]), h('span'), ...Array.from({ length: 24 }, (_, hour) => h('small', hour % 3 ? '' : String(hour))));
    let current;
    const pick = cell => {
      if (!cell || cell === current) return;
      current?.classList.remove('is-on');
      current = cell;
      cell.classList.add('is-on');
      const [y, x] = cell.at;
      output.textContent = rows[y].name + ', ' + hourRange(x) + ' · ' + amount(rows[y].values[x]);
    };
    box.tabIndex = 0;
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', tr('Mapa por horas. Usa las flechas para consultar cada una.'));
    box.onkeydown = event => {
      const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -24, ArrowDown: 24 }[event.key];
      if (!step) return;
      event.preventDefault();
      pick(cells[cells.indexOf(current) + step]);
    };
    box.onpointermove = box.onpointerdown = event => {
      const cell = document.elementFromPoint(event.clientX, event.clientY);
      if (cell?.at && box.contains(cell)) pick(cell);
    };
    pick(cells.reduce((best, cell) => rows[cell.at[0]].values[cell.at[1]] > rows[best.at[0]].values[best.at[1]] ? cell : best));
  }

  const gameMark = id => {
    const mark = h('span.profile-game-mark', { 'aria-hidden': 'true' });
    mark.innerHTML = gameIconSvg(id);
    return mark;
  };
  // Lunes primero. El 5 de enero de 2026 fue lunes.
  const weekdays = Array.from({ length: 7 }, (_, i) => ({ index: (i + 1) % 7, long: dayFormat({ weekday: 'long' }).format(Date.UTC(2026, 0, 5 + i)), short: dayFormat({ weekday: 'short' }).format(Date.UTC(2026, 0, 5 + i)) }));
  function matrix(rows, match) {
    const list = Array(24).fill(0);
    for (const row of rows) if (row.dimension === hourly[rhythm] && match(row)) list[Number(row.hour)] += row.total;
    return list;
  }
  function paintRhythm() {
    hours(matrix(history.week, () => true));
    heat(weekHeat, weekReadout, weekdays.map(day => ({ name: day.long, label: day.short, values: matrix(history.week, row => row.weekday === day.index) })));
    const games = [...new Set(history.perGame.map(row => row.game))].map(id => ({ id, name: title(id), label: [gameMark(id), h('span', title(id))], values: matrix(history.perGame, row => row.game === id) }))
      .map(row => ({ ...row, total: row.values.reduce((sum, value) => sum + value, 0) })).filter(row => row.total).sort((a, b) => b.total - a.total);
    heat(gameHeat, gameReadout, games);
  }

  function paintRanking(games) {
    const played = games.filter(row => row.seconds).sort((a, b) => b.seconds - a.seconds);
    ranking.replaceChildren(...played.map(row => h('li', { style: { '--share': row.seconds / played[0].seconds } }, gameMark(row.game),
      h('div', h('p', h('strong', title(row.game)), h('b', duration(row.seconds))), h('i'),
        h('small', [row.started && (row.started === 1 ? tr('1 partida') : fill('{n} partidas', { n: count(row.started) })), row.timed && fill('{time} de media', { time: duration(average(row)) }),
          row.seats && row.started && fill('{n} jugadores por partida', { n: (row.seats / row.started).toLocaleString(lang(), { maximumFractionDigits: 1 }) })].filter(Boolean).join(' · '))))));
    if (!played.length) ranking.append(h('li.adm-muted', tr('Todavía no hay tiempo de juego registrado en este periodo.')));
    timedNote.textContent = history.timedSince ? fill('El tiempo, las horas de juego y la duración se miden desde el {date}.', { date: full.format(Date.parse(history.timedSince)) }) : tr('El tiempo de juego empieza a medirse con la primera partida.');
  }

  function paintFunnel(total) {
    const steps = [['Salas creadas', total.created], ['Partidas iniciadas', total.started], ['Terminadas', total.finished]];
    const top = Math.max(1, ...steps.map(([, value]) => value));
    funnel.replaceChildren(...steps.map(([name, value], i) => h('div', { style: { '--share': value / top } }, h('p', h('span', tr(name)), h('b', count(value),
      i === 2 && total.started ? h('small', ' · ' + fill('{p} de las iniciadas', { p: share(value, total.started) })) : null)), h('i'))),
    h('small.adm-hint', tr('Una misma sala puede jugar varias partidas, así que puede haber más partidas que salas.')));
  }

  // Lo que se saca en claro del periodo, en frases cortas.
  function paintGlance(games, total) {
    const facts = [];
    const add = (emoji, value, text) => facts.push(h('article', h('span', { 'aria-hidden': 'true' }, emoji), h('strong', value), h('small', text)));
    const play = history.week.filter(row => row.dimension === (total.seconds ? 'play-hour' : 'hour')).sort((a, b) => b.total - a.total)[0];
    if (play) add('🕘', weekdays.find(day => day.index === play.weekday).long + ', ' + Number(play.hour) + ' h', total.seconds ? tr('El rato con más juego') : tr('La hora con más vistas'));
    const top = [...games].sort((a, b) => b.seconds - a.seconds)[0];
    if (top?.seconds) add('🏆', title(top.game), fill('{p} del tiempo jugado', { p: share(top.seconds, total.seconds) }));
    if (total.timed) add('⏱️', duration(average(total)), tr('Duración media de una partida'));
    if (total.seconds && total.seats) add('🙋', duration(total.seconds / total.seats), tr('Juega cada persona por partida'));
    const { peaks } = history;
    if (peaks?.playing) add('🔥', count(peaks.playing.total), fill('Récord jugando a la vez, {date} a las {hour} h', { date: short.format(Date.parse(peaks.playing.day)), hour: Number(peaks.playing.label) }));
    if (peaks?.online) add('👥', count(peaks.online.total), fill('Récord en línea, {date} a las {hour} h', { date: short.format(Date.parse(peaks.online.day)), hour: Number(peaks.online.label) }));
    const waits = history.breakdown.filter(row => row.dimension === 'stay'), stay = key => waits.find(row => row.label === key)?.total || 0;
    if (stay('wait') && total.started) add('⏳', duration(stay('wait') / Math.max(1, total.seats)), tr('Espera cada persona en la sala antes de empezar'));
    glance.hidden = !facts.length;
    glance.replaceChildren(...facts);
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

  // Comparación con el periodo anterior de la misma longitud, solo si entonces ya se medía.
  function change(key, value) {
    const since = key === 'seconds' ? history.timedSince : history.since;
    const length = Date.parse(history.to) - Date.parse(history.from) + dayMs, before = Number(history.previous[key]) || 0;
    if (!since || Date.parse(since) > Date.parse(history.from) - length || !before) return null;
    const delta = (value - before) / before;
    return h('small.adm-delta' + (delta >= 0 ? '.is-up' : ''), { title: tr('Frente al periodo anterior') }, (delta >= 0 ? '▲ ' : '▼ ') + share(Math.abs(delta), 1));
  }

  function paintHistory() {
    const { games, breakdown: rows } = history;
    const total = totals(games);
    total.signups = Object.values(history.signups).reduce((sum, value) => sum + value, 0);
    if (history.game && selected === 'signups') selected = 'seconds';
    metricRow.replaceChildren(...Object.entries(metrics).filter(([key]) => key !== 'signups' || !history.game).map(([key, name]) => h('button', {
      type: 'button', role: 'tab', 'aria-selected': String(key === selected), onclick: () => {
        selected = key;
        for (const item of metricRow.children) item.setAttribute('aria-selected', String(item.dataset.key === key));
        chart();
      }, 'data-key': key
    }, h('span', tr(name)), h('strong', measured(key, total[key])), key !== 'signups' && change(key, total[key]))));
    chart();
    table.replaceChildren(...games.map(row => h('tr',
      h('th', { scope: 'row' }, h('button', { type: 'button', 'aria-pressed': String(history.game === row.game), onclick: () => {
        gameSelect.value = history.game === row.game ? '' : row.game;
        void loadHistory();
      } }, title(row.game))),
      Object.keys(fields).map(key => h('td', row.game === 'lobby' && key !== 'views' ? '—' : measured(key, key === 'average' ? average(row) : row[key]))))));
    if (!games.length) table.append(h('tr', h('td.adm-muted', { colSpan: Object.keys(fields).length + 1 }, tr('No hay actividad registrada para este filtro.'))));
    for (const [key, box] of Object.entries(distributions)) {
      const list = rows.filter(row => row.dimension === key);
      if (key === 'size') list.sort((a, b) => a.label - b.label);
      if (key === 'length') list.sort((a, b) => lengths.indexOf(a.label) - lengths.indexOf(b.label));
      distribution(box, key, list, list.reduce((sum, row) => sum + row.total, 0));
    }
    paintGlance(games, total);
    paintRhythm();
    paintRanking(games);
    paintFunnel(total);
    advice(total);
  }

  async function exportCsv() {
    if (!history) return;
    const { from: start, to: end, games, breakdown: rows } = history;
    const kinds = { device: tr('Dispositivo'), country: tr('País'), source: tr('Origen'), size: tr('Cuántos juegan juntos'), length: tr('Cuánto dura una partida'), player: tr('Con cuenta o sin ella') };
    // En la hoja, los tiempos van en minutos para poder sumarlos.
    const cells = row => Object.keys(fields).map(key => key === 'average' ? Math.round(average(row) / 6) / 10 : key === 'seconds' ? Math.round((row.seconds || 0) / 6) / 10 : row[key] ?? '');
    const lines = [[tr('Desde'), tr('Hasta'), tr('Grupo'), tr('Detalle'), ...Object.entries(fields).map(([key, name]) => tr(name) + (key === 'seconds' || key === 'average' ? ' (min)' : ''))]];
    const shown = unit;
    if (unit === 'hour') unit = 'day';
    for (const row of buckets()) lines.push([row.from, row.to, tr('Periodo'), history.game ? title(history.game) : tr('Toda la app'), ...cells(row)]);
    unit = shown;
    for (const row of games) lines.push([start, end, tr('Pantalla'), title(row.game), ...cells(row)]);
    // Hora a hora, para cada juego: vistas, tiempo y partidas empezadas.
    const slots = new Map();
    for (const { dimension, game, hour, total } of history.perGame) {
      const key = game + '|' + hour;
      slots.set(key, { ...slots.get(key), [Object.keys(hourly).find(name => hourly[name] === dimension)]: total });
    }
    for (const [key, row] of [...slots].sort(([a], [b]) => a.localeCompare(b))) {
      const [game, hour] = key.split('|');
      lines.push([start, end, tr('Hora'), title(game) + ' · ' + hour + ' h', ...cells(row).map((value, i) => ['views', 'seconds', 'started'].includes(Object.keys(fields)[i]) ? value || 0 : '')]);
    }
    for (const { dimension, label: key, total } of rows) if (kinds[dimension]) lines.push([start, end, kinds[dimension], label(dimension, key), total, ...Array(Object.keys(fields).length - 1).fill('')]);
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
