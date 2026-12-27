// Estadísticas: el directo cada 5 s y, debajo, un periodo. La métrica elegida arriba manda en toda la página:
// el gráfico, el mapa de horas y la clasificación de juegos hablan siempre de lo mismo.
import { h, icon, tr, fill, count, compact, share, duration, lang, skeleton, failure, empty, action, segmented } from './kit.js';
import { barChart, countTo, heatmap, sparkline } from './charts.js';
import { gameIcon } from '../game-icons.js';

const dayMs = 86_400_000;
// «hour» es el nombre que lleva en los datos lo que se cuenta hora a hora.
const metrics = {
  seconds: { name: 'Tiempo jugado', hour: 'play-hour', when: 'Cuándo se juega', games: 'A qué se juega más rato' },
  started: { name: 'Partidas', hour: 'start-hour', when: 'Cuándo empiezan las partidas', games: 'Los juegos con más partidas' },
  views: { name: 'Visitas', hour: 'hour', when: 'Cuándo entra la gente', games: 'Los juegos más visitados' },
  signups: { name: 'Cuentas nuevas', when: 'Cuándo se crean las cuentas', games: 'A qué se juega más rato' }
};
const columns = { views: 'Visitas', seconds: 'Tiempo jugado', estimated: 'Tiempo estimado', average: 'Duración media', created: 'Salas creadas',
  started: 'Partidas', finished: 'Terminadas', closed: 'Interrumpidas', seats: 'Participaciones' };
const inTime = new Set(['seconds', 'estimated', 'average']);
const sums = ['views', 'seconds', 'starts', 'created', 'started', 'seats', 'finished', 'closed', 'timed', 'lasted'];
const lengths = ['0-2', '2-5', '5-10', '10-20', '20-40', '40+'];
export const names = {
  source: { internal: 'Interno', invite: 'Invitaciones', app: 'Apertura de la app', direct: 'Directo o sin referencia', search: 'Buscadores',
    instagram: 'Instagram', facebook: 'Facebook', whatsapp: 'WhatsApp', tiktok: 'TikTok', youtube: 'YouTube', x: 'X', other: 'Otras webs', campaign: 'Otras campañas' },
  device: { mobile: 'Web móvil', ios: 'App iOS', android: 'App Android', desktop: 'Web de escritorio' },
  player: { member: 'Con cuenta', guest: 'Sin cuenta' },
  result: { finished: 'Terminadas', closed: 'Interrumpidas', other: 'Sin acabar todavía' }
};
const splits = { play: [['result', 'Final'], ['size', 'Jugadores'], ['length', 'Duración'], ['player', 'Cuenta']],
  arrive: [['source', 'Origen'], ['device', 'Dispositivo'], ['country', 'País']] };
const dateKey = time => new Date(time).toISOString().slice(0, 10);
const shift = (day, days) => dateKey(Date.parse(day) + days * dayMs);
const madridHour = () => Number(new Date().toLocaleString('sv-SE', { timeZone: 'Europe/Madrid', hour: '2-digit' }));
const dayFormat = options => new Intl.DateTimeFormat(lang(), { timeZone: 'UTC', ...options });
const total = (rows, key = 'total') => rows.reduce((sum, row) => sum + (Number(row[key]) || 0), 0);
const totals = rows => Object.fromEntries(sums.map(key => [key, total(rows, key)]));
const average = row => row.timed ? row.lasted / row.timed : 0;
const two = hour => String(hour).padStart(2, '0');

export function statsPage({ api, title, overview, mobile }) {
  const regions = new Intl.DisplayNames([lang()], { type: 'region', fallback: 'code' });
  const short = dayFormat({ day: 'numeric', month: 'short' }), full = dayFormat({ dateStyle: 'medium' }), long = dayFormat({ weekday: 'long', day: 'numeric', month: 'long' });
  const monthName = dayFormat({ month: 'short', year: '2-digit' });
  // Lunes primero. El 5 de enero de 2026 fue lunes.
  const weekdays = Array.from({ length: 7 }, (_, i) => {
    const date = Date.UTC(2026, 0, 5 + i);
    return { index: (i + 1) % 7, long: dayFormat({ weekday: 'long' }).format(date), short: dayFormat({ weekday: 'short' }).format(date) };
  });
  const date = day => full.format(Date.parse(day));
  const amount = (metric, value) => metric === 'seconds' ? duration(value) : count(value);
  const phrase = (metric, value) => metric === 'seconds' ? value ? duration(value) + ' ' + tr('de juego') : tr('Sin partidas')
    : fill({ started: '{n} partidas', views: '{n} visitas', signups: '{n} cuentas' }[metric], { n: count(value) });
  const label = (dimension, key) => {
    if (dimension === 'length') return key === '40+' ? tr('Más de 40 min') : key.replace('-', '–') + ' min';
    if (dimension === 'size') return key === '1' ? tr('En solitario') : fill('{n} jugadores', { n: key });
    if (dimension === 'country' && /^[A-Z]{2}$/.test(key)) return regions.of(key);
    return tr(names[dimension]?.[key] || 'Sin determinar');
  };

  let live = null, history = null, received = '', period = null;
  let selected = 'seconds', unit = 'hour', rows = 'week', everyGame = false;
  const shown = { play: 'result', arrive: 'source' };
  let liveTimer, latest = 0, refreshed = 0, polling = false, accounts = null;

  // Directo
  const kpi = (key, caption) => {
    const value = h('strong', '—');
    return { value, box: h('div.adm-kpi.is-' + key, value, h('span', tr(caption))) };
  };
  const kpis = { online: kpi('online', 'En línea'), playing: kpi('playing', 'Jugando'), waiting: kpi('waiting', 'En espera'), rooms: kpi('rooms', 'Partidas en curso') };
  const sync = h('span.adm-sync', h('i'), h('span', tr('Conectando…')));
  const tables = h('div.adm-tables'), today = h('div.adm-today', { hidden: true });
  const liveCard = h('section.adm-card.adm-livecard', h('div.adm-card-head', h('h2', tr('Ahora mismo')), sync),
    h('div.adm-kpis', Object.values(kpis).map(item => item.box)), tables, today);

  // Periodo y filtros
  const gameSelect = h('select.adm-select', { 'aria-label': tr('Juego'), onchange: () => void loadHistory() }, new Option(tr('Toda la app'), ''));
  let span = '1';
  const range = segmented(tr('Periodo'), [['1', tr('Hoy')], ['7', fill('{n} días', { n: 7 })], ['30', fill('{n} días', { n: 30 })], ['90', fill('{n} días', { n: 90 })], ['365', tr('Año')], ['custom', tr('Fechas')]], '1', value => {
    span = value;
    dates.hidden = value !== 'custom';
    if (preset()) void loadHistory();
  });
  const exportButton = action('', exportCsv, { glyph: 'download', title: tr('Exportar CSV') });
  exportButton.disabled = true;
  const from = h('input.adm-input', { type: 'date', required: true }), to = h('input.adm-input', { type: 'date', required: true });
  const dates = h('form.adm-dates', { hidden: true, onsubmit: event => { event.preventDefault(); void loadHistory(); } },
    h('label', tr('Desde'), from), h('label', tr('Hasta'), to), h('button.adm-button', { type: 'submit' }, tr('Aplicar')));
  const caption = h('p.adm-period'), problem = h('div', { hidden: true });

  // Métrica y gráfico
  const tabs = Object.fromEntries(Object.entries(metrics).map(([key, { name }]) => {
    const value = h('strong'), delta = h('small');
    const node = h('button', { type: 'button', role: 'tab', 'data-key': key, onclick: () => {
      selected = key;
      paint();
    } }, h('span', tr(name)), value, delta);
    return [key, { node, value, delta }];
  }));
  const units = segmented(tr('Agrupar por'), [['hour', tr('Horas')], ['day', tr('Días')], ['week', tr('Semanas')], ['month', tr('Meses')]], unit, value => {
    unit = value;
    chart();
  });
  const chartBox = h('div.adm-chart', { tabIndex: 0, role: 'group', 'aria-label': tr('Gráfico. Usa las flechas para consultar cada intervalo.') });
  const legend = h('p.adm-legend'), note = h('p.adm-hint');
  const mainCard = h('section.adm-card', h('div.adm-metric-tabs', { role: 'tablist', 'aria-label': tr('Métrica') }, Object.values(tabs).map(tab => tab.node)),
    h('div.adm-card-head', legend, units.node), chartBox, note);
  const glance = h('section.adm-glance', { 'aria-label': tr('Lo más destacado') });
  const whenCard = h('section.adm-card'), gamesCard = h('section.adm-card'), playCard = h('section.adm-card'), arriveCard = h('section.adm-card');
  const about = h('details.adm-card.adm-about', h('summary', tr('Cómo se cuentan los datos')),
    ['«Ahora mismo» cuenta pantallas visibles conectadas, con cuenta o sin ella: quien tenga dos pestañas abiertas puede salir dos veces. Una visita es abrir el lobby o un juego; volver a conectarse no suma otra.',
      'El tiempo jugado suma, cada diez segundos, las pantallas visibles con una partida en marcha: si cuatro personas juegan diez minutos, son cuarenta. El móvil bloqueado o una pestaña de fondo no cuentan. La duración media se calcula solo con partidas terminadas de menos de tres horas.',
      'Las partidas de antes de medir el tiempo se rellenan con una estimación: lo que dura de media cada juego desde que se mide. Se dibuja rayada, lleva el signo ≈ y en el CSV va en su propia columna.',
      'Cada partida se cuenta al empezar y al terminar. Las interrumpidas son las que se cierran sin resultado. Las participaciones son las plazas ocupadas al empezar.',
      'Días y horas de Madrid; la semana empieza el lunes. El país es aproximado. Todo se guarda como recuentos, sin IP, nombres ni códigos de sala. El directo se actualiza cada 5 segundos y el resto cada minuto.'
    ].map(text => h('p', tr(text))));
  const data = h('div.adm-stack', { hidden: true }, mainCard, glance, whenCard, gamesCard, h('div.adm-columns', playCard, arriveCard), about);
  const placeholder = h('div.adm-stack', skeleton(4), skeleton(3)), gate = h('div', { hidden: true });
  const body = h('div.adm-stack', { hidden: true }, liveCard, h('div.adm-filters', range.node, gameSelect, exportButton), dates, caption, problem, data);
  const node = h('div.adm-page', placeholder, gate, body);
  new ResizeObserver(() => chart()).observe(chartBox);

  function paintLive() {
    for (const [key, item] of Object.entries(kpis)) countTo(item.value, live[key], count);
    const playing = [...live.tables].sort((a, b) => b.players - a.players || b.seconds - a.seconds);
    const others = live.games.map(row => [row.game, row.online - row.playing]).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]);
    tables.replaceChildren(...playing.map(table => h('div.adm-live-table', gameIcon(table.game), h('div', h('strong', title(table.game)),
      h('small', [table.players === 1 ? tr('1 jugando') : fill('{n} jugando', { n: count(table.players) }), table.seconds !== null && duration(table.seconds)].filter(Boolean).join(' · '))))));
    if (!playing.length) tables.append(h('p.adm-muted', tr('No hay partidas en curso.')));
    if (others.length) tables.append(h('p.adm-hint', tr('Sin jugar:') + ' ' + others.map(([game, n]) => title(game) + ' ' + count(n)).join(' · ')));
  }
  function paintToday() {
    const list = day => Array.from({ length: 24 }, (_, hour) => total(history.online.filter(row => row.day === day && Number(row.hour) === hour)));
    const now = list(live.today).slice(0, madridHour() + 1), peak = Math.max(...now);
    today.hidden = !peak;
    if (!peak) return;
    today.replaceChildren(h('p', h('span', tr('Gente a la vez, hoy')), h('b', fill('Máximo {n}, a las {hour} h', { n: count(peak), hour: now.indexOf(peak) }))),
      sparkline(now, list(shift(live.today, -1))), h('small', h('span', '0 h'), h('span', tr('La línea gris es ayer')), h('span', '23 h')));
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
      if (first) for (const [key, name] of Object.entries(live.titles)) if (key !== 'lobby') gameSelect.add(new Option(tr(name), key));
      paintLive();
      if (newDay) {
        from.max = to.max = live.today;
        preset();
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

  // Fechas del periodo elegido. Las personalizadas esperan a «Aplicar».
  function preset() {
    if (span === 'custom' || !live) return false;
    to.value = live.today;
    from.value = shift(live.today, 1 - Number(span));
    return true;
  }

  async function loadHistory() {
    if (!live) return;
    const seq = ++latest, game = gameSelect.value, start = from.value, end = to.value;
    const same = history && start === history.from && end === history.to && game === history.game;
    problem.hidden = true;
    if (!same) {
      data.classList.add('is-loading');
      exportButton.disabled = true;
    }
    refreshed = Date.now();
    try {
      if (!start || !end || start > end || end > live.today || Date.parse(end) - Date.parse(start) >= 366 * dayMs) {
        throw Error(tr('Elige un periodo de 1 a 366 días que termine hoy o antes.'));
      }
      const [result, counts] = await Promise.all([api('/estadisticas?' + new URLSearchParams({ from: start, to: end, game })), overview().then(({ counts }) => counts, () => accounts)]);
      if (seq !== latest) return;
      const text = JSON.stringify([result, counts]);
      data.classList.remove('is-loading');
      exportButton.disabled = false;
      // Sin datos nuevos no se repinta: así no se pierde lo que se esté consultando.
      if (text === received) return;
      received = text;
      history = result;
      accounts = counts;
      if (!same) {
        const days = (Date.parse(end) - Date.parse(start)) / dayMs + 1;
        unit = days === 1 ? 'hour' : days <= 62 ? 'day' : days <= 190 ? 'week' : 'month';
      }
      data.hidden = false;
      prepare();
      paint(!same);
    } catch (error) {
      if (seq !== latest) return;
      data.classList.remove('is-loading');
      problem.replaceChildren(failure(error, () => loadHistory()));
      problem.hidden = false;
    }
  }

  // Suma cada cosa por día y por juego una sola vez. Los registros de antes de una medida simplemente no la traen: valen cero.
  function prepare() {
    const { from: start, to: end, before, since } = history;
    const inside = row => row.day >= start, earlier = row => row.day < start;
    const days = new Map(history.days.map(row => [row.day, row])), guesses = group(history.estimated, 'day'), accountsOn = group(history.signups, 'day');
    const now = totals(history.days.filter(inside)), then = totals(history.days.filter(earlier));
    const fold = (sum, rows) => Object.assign(sum, { estimated: total(history.estimated.filter(rows), 'seconds'), signups: total(history.signups.filter(rows)) });
    period = {
      now: fold(now, inside), then: fold(then, earlier),
      // Solo se compara con un periodo que ya se medía entero.
      compared: !!since && before.from >= since,
      single: start === end,
      day: (metric, day) => metric === 'signups' ? { value: total(accountsOn.get(day) || []), estimated: 0 }
        : { value: Number(days.get(day)?.[metric]) || 0, estimated: metric === 'seconds' ? total(guesses.get(day) || [], 'seconds') : 0 },
      game: id => total(history.estimated.filter(row => row.game === id && inside(row)), 'seconds'),
      gameBefore: id => total(history.estimated.filter(row => row.game === id && earlier(row)), 'seconds')
    };
  }
  function group(list, key) {
    const map = new Map();
    for (const row of list) map.set(row[key], [...map.get(row[key]) || [], row]);
    return map;
  }
  const hourly = metric => metric === 'signups' ? history.signups : (history.hours || []).filter(row => row.dimension === metrics[metric].hour);
  // Horas de la semana («weekday») o de cada juego («game»). Lo que se jugó sin medir la hora se reparte según a qué hora
  // hubo visitas esos mismos días o en ese mismo juego: es orientativo y se marca con «≈».
  function spread(metric, key) {
    const found = (key === 'game' ? history.perGame : history.week), measured = found.filter(row => row.dimension === metrics[metric].hour);
    const missing = new Map(), add = (id, value) => value > 0 && missing.set(id, (missing.get(id) || 0) + value);
    if (metric === 'seconds') for (const row of history.estimated) row.day >= history.from && add(key === 'game' ? row.game : weekdayOf(row.day), row.seconds);
    if (metric === 'started') for (const row of key === 'game' ? history.games : history.days) (key === 'game' || row.day >= history.from) && add(key === 'game' ? row.game : weekdayOf(row.day), row.started - row.starts);
    const visits = group(found.filter(row => row.dimension === 'hour'), key);
    const guessed = [...missing].flatMap(([id, value]) => {
      const pattern = visits.get(id) || [], whole = total(pattern);
      return pattern.map(row => ({ ...row, total: Math.round(value * row.total / whole), guess: true }));
    });
    return [...measured, ...guessed];
  }
  const weekdayOf = day => new Date(day).getUTCDay();
  const weekly = metric => metric === 'signups' ? history.signups.filter(row => row.day >= history.from).map(row => ({ ...row, weekday: weekdayOf(row.day) })) : spread(metric, 'weekday');
  // Desde qué día hay datos de cada métrica, y desde cuál los hay por horas.
  const startOf = (metric, byHour) => metric === 'signups' ? history.before.from : metric === 'views' || !byHour ? history.since : history.timedSince;

  function change(metric) {
    let now = period.now[metric], then = period.then[metric];
    if (period.single && history.to === live.today) {
      // El día en curso se compara con ayer hasta esta misma hora.
      const hour = madridHour(), begun = startOf(metric, true);
      if (!begun || history.before.from <= begun && metric !== 'signups') return null;
      then = total(hourly(metric).filter(row => row.day === history.before.from && Number(row.hour) <= hour));
    } else if (!period.compared) return null;
    else if (metric === 'seconds') [now, then] = [now + period.now.estimated, then + period.then.estimated];
    return delta(now, then);
  }
  const delta = (now, then) => then ? h('span.adm-delta' + (now >= then ? '.is-up' : ''), (now >= then ? '▲ ' : '▼ ') + share(Math.abs(now - then) / then, 1)) : null;

  // Cada bloque se pinta por separado: si uno falla, los demás siguen.
  function paint(fresh = true) {
    data.classList.toggle('is-fresh', fresh);
    caption.textContent = (period.single ? long.format(Date.parse(history.from)) : date(history.from) + ' — ' + date(history.to))
      + (!history.since ? ' · ' + tr('Aún no se han registrado visitas') : history.since > history.from ? ' · ' + fill('Medición desde el {date}', { date: date(history.since) }) : '');
    if (history.game && selected === 'signups') selected = 'seconds';
    for (const [key, tab] of Object.entries(tabs)) {
      const guess = key === 'seconds' ? period.now.estimated : 0;
      tab.node.hidden = key === 'signups' && !!history.game;
      tab.node.setAttribute('aria-selected', String(key === selected));
      countTo(tab.value, period.now[key] + guess, value => (guess ? '≈ ' : '') + amount(key, value));
      tab.delta.replaceChildren(change(key) || (key === 'signups' && accounts ? fill('{n} en total', { n: count(accounts.profiles) }) : ''));
      tab.delta.title = tr('Frente al periodo anterior');
    }
    if (!history.game) paintToday();
    chart();
    for (const [section, draw] of [[glance, highlights], [whenCard, when], [gamesCard, games], [playCard, () => split('play', 'Cómo se juega')], [arriveCard, () => split('arrive', 'De dónde vienen')]]) {
      try {
        const content = draw();
        section.hidden = !content?.length;
        section.replaceChildren(...(content || []).filter(Boolean));
      } catch (error) {
        section.hidden = false;
        section.replaceChildren(failure(error));
      }
    }
  }

  function buckets(by) {
    const { from: start, to: end, before } = history, first = startOf(selected, by === 'hour');
    if (!first) return [];
    const begin = selected === 'signups' || first < start ? start : first, back = (Date.parse(before.from) - Date.parse(start)) / dayMs;
    if (by === 'hour') {
      const slots = new Map(hourly(selected).map(row => [row.day + Number(row.hour), row.total])), points = [];
      for (let day = begin; day <= end; day = shift(day, 1)) for (let hour = 0; hour < 24; hour++) {
        if (day === live.today && hour > madridHour() && !period.single) break;
        const previous = shift(day, back);
        points.push({ from: day, to: day, hour, value: slots.get(day + hour) || 0, estimated: 0, before: previous > first || selected === 'signups' ? slots.get(previous + hour) || 0 : null });
      }
      return points;
    }
    const groups = new Map();
    for (let day = begin; day <= end; day = shift(day, 1)) {
      const key = by === 'day' ? day : by === 'month' ? day.slice(0, 7) : shift(day, -((new Date(day).getUTCDay() + 6) % 7));
      if (!groups.has(key)) groups.set(key, { from: day, value: 0, estimated: 0, before: null });
      const point = groups.get(key), { value, estimated } = period.day(selected, day);
      point.to = day;
      point.value += value;
      point.estimated += estimated;
      if (by === 'day' && period.compared) {
        const old = period.day(selected, shift(day, back));
        point.before = old.value + old.estimated;
      }
    }
    return [...groups.values()];
  }

  function chart() {
    if (!history || !chartBox.clientWidth) return;
    const days = (Date.parse(history.to) - Date.parse(history.from)) / dayMs + 1;
    const begun = startOf(selected, true), can = { hour: days <= 7 && !!begun && begun <= history.to, day: days > 1, week: days > 13, month: days > 59 };
    const by = can[unit] ? unit : can.day ? 'day' : 'hour';
    units.set(by);
    for (const item of units.node.children) item.hidden = !can[item.dataset.value];
    units.node.hidden = Object.values(can).filter(Boolean).length < 2;
    const points = by === 'hour' && !can.hour ? [] : buckets(by), timed = selected === 'seconds';
    const guessed = points.some(point => point.estimated), compared = points.some(point => point.before !== null);
    legend.replaceChildren(...[['is-now', metrics[selected].name], guessed && ['is-guess', 'Estimado'], compared && ['is-before', 'Periodo anterior']].filter(Boolean)
      .map(([kind, text]) => h('span.' + kind, h('i'), tr(text))));
    const clipped = by === 'hour' && ['seconds', 'started'].includes(selected) && begun > history.from;
    note.hidden = !guessed && !clipped;
    note.textContent = clipped ? fill('Las horas se miden desde el {date}.', { date: date(history.timedSince) })
      : guessed ? fill('El tiempo se mide desde el {date}. Lo rayado es una estimación con las partidas de esos días y lo que dura cada juego.', { date: date(history.timedSince) }) : '';
    const peak = Math.max(0, ...points.map(point => Math.max(point.value + point.estimated, point.before || 0)));
    if (!peak) return chartBox.replaceChildren(empty(tr('Sin datos en este periodo.'), 'stats'));
    const nice = [1, 2, 5].flatMap(n => Array.from({ length: 8 }, (_, power) => n * 10 ** power)).sort((a, b) => a - b);
    const step = (timed ? [15, 30, 60, 120, 300, 600, 900, 1800, ...nice.map(n => n * 3600)] : nice).find(value => value * 4 >= peak);
    const when = point => (point.from === point.to ? long.format(Date.parse(point.from)) : short.format(Date.parse(point.from)) + ' – ' + short.format(Date.parse(point.to)))
      + (point.hour === undefined ? '' : ', ' + two(point.hour) + ':00');
    barChart(chartBox, {
      step, name: tr(metrics[selected].name),
      format: value => !timed || !value ? compact(value) : value >= 3600 ? compact(value / 3600) + ' h' : value >= 60 ? value / 60 + ' m' : value + ' s',
      points: points.map(point => ({
        ...point,
        label: point.hour !== undefined && (period.single || point.hour) ? point.hour + ' h' : by === 'month' ? monthName.format(Date.parse(point.from)) : short.format(Date.parse(point.from)),
        tip: () => [h('small', when(point)), h('strong', (point.estimated ? '≈ ' : '') + phrase(selected, point.value + point.estimated)),
          point.before !== null && h('small', tr('Antes:') + ' ' + amount(selected, point.before))].filter(Boolean)
      }))
    });
  }

  // Lo medido y lo aproximado de una misma hora, juntos.
  const merge = list => list.reduce((map, row) => map.set(row.weekday + row.hour, { ...row, total: row.total + (map.get(row.weekday + row.hour)?.total || 0) }), new Map());

  // Lo que se saca en claro del periodo, de un vistazo.
  function highlights() {
    const { now } = period, facts = [], tile = (glyph, value, text) => facts.push(h('article', typeof glyph === 'string' ? icon(glyph) : glyph, h('strong', value), h('small', text)));
    const metric = weekly('seconds').length ? 'seconds' : 'views', best = [...merge(weekly(metric)).values()].sort((a, b) => b.total - a.total)[0];
    if (best) tile('clock', (period.single ? '' : weekdays.find(day => day.index === best.weekday).long + ', ') + Number(best.hour) + ' h', metric === 'seconds' ? tr('El mejor momento para jugar') : tr('La hora con más visitas'));
    if (!history.game) {
      const list = ranked('seconds');
      if (list[0]) tile(gameIcon(list[0].game), title(list[0].game), fill('{p} del tiempo jugado', { p: share(list[0].value, total(list, 'value')) }));
      const rising = period.compared && list.filter(row => row.before > 0 && row.value > row.before && row.started > 2).sort((a, b) => b.value / b.before - a.value / a.before)[0];
      if (rising && rising.game !== list[0].game) tile('trend', title(rising.game), fill('El que más sube: {p} más de juego', { p: share(rising.value - rising.before, rising.before) }));
    }
    const seats = now.started ? now.seats / now.started : 0;
    if (now.timed) tile('hourglass', duration(average(now)), tr('Duración media de una partida'));
    if (now.starts && now.seconds) tile('play', duration(now.seconds / now.starts / seats), tr('Juega cada persona por partida'));
    const waited = history.breakdown.find(row => row.dimension === 'stay' && row.label === 'wait')?.total;
    if (waited && now.starts) tile('people', duration(waited / now.starts / seats), tr('Espera cada persona en la sala antes de empezar'));
    if (now.started) tile('check', share(Math.min(now.finished, now.started), now.started), tr('de las partidas se terminan'));
    const { playing } = history.peaks || {};
    if (playing) tile('flame', count(playing.total), fill('Récord jugando a la vez, {date} a las {hour} h', { date: short.format(Date.parse(playing.day)), hour: Number(playing.hour) }));
    if (!history.game && accounts?.activeProfiles) tile('person', count(accounts.activeProfiles), tr('Cuentas que han entrado en 24 h'));
    return facts.slice(0, 8);
  }

  function when() {
    // Sin horas medidas para esta métrica, las visitas dan una buena idea de cuándo hay gente.
    const metric = weekly(selected).length ? selected : 'views', list = weekly(metric);
    if (!list.length) return null;
    const perGame = metrics[metric].hour && !history.game ? spread(metric, 'game') : [];
    const mode = perGame.length && (period.single || rows === 'games') ? 'games' : 'week';
    if (period.single && mode === 'week') return null;
    const matrix = found => found.reduce((sum, row) => {
      sum[Number(row.hour)] += Number(row.total);
      return sum;
    }, Array(24).fill(0));
    const lines = mode === 'week' ? weekdays.map(day => ({ name: day.long, label: day.short, values: matrix(list.filter(row => row.weekday === day.index)) }))
      : [...group(perGame, 'game')].map(([id, found]) => ({ name: title(id), label: [gameIcon(id), h('span', title(id))], values: matrix(found), total: total(found) }))
        .sort((a, b) => b.total - a.total);
    const guessed = (mode === 'week' ? list : perGame).some(row => row.guess);
    const choice = perGame.length && !period.single && segmented(tr('Ver por'), [['week', tr('Días')], ['games', tr('Juegos')]], mode, value => {
      rows = value;
      whenCard.replaceChildren(...when().filter(Boolean));
    }).node;
    return [h('div.adm-card-head', h('h3', tr(metrics[metric].when)), choice),
      ...heatmap({ rows: lines, games: mode === 'games', all: tr('En total'), label: tr('Mapa por horas. Usa las flechas para consultar cada una.'),
        describe: (name, hour, value) => name + ', ' + two(hour) + ':00–' + two(hour) + ':59 · ' + (guessed && value ? '≈ ' : '') + phrase(metric, value) }),
      h('p.adm-hint', metric !== selected ? tr('En estos días aún no se medían las horas de juego: se muestran las visitas.') : guessed
        ? fill('Las horas de juego se miden desde el {date}. Las anteriores son aproximadas: siguen el ritmo de las visitas.', { date: date(history.timedSince) })
        : tr('Hora de Madrid. Cuanto más claro, más actividad.'))];
  }

  function ranked(metric) {
    const before = new Map(history.earlier.map(row => [row.game, row])), timed = metric === 'seconds';
    return history.games.filter(row => row.game !== 'lobby').map(row => {
      const guess = timed ? period.game(row.game) : 0;
      return { ...row, measured: row[metric], value: row[metric] + guess, guess, before: (before.get(row.game)?.[metric] || 0) + (timed ? period.gameBefore(row.game) : 0) };
    }).filter(row => row.value).sort((a, b) => b.value - a.value);
  }

  const filterBy = id => {
    gameSelect.value = id;
    void loadHistory();
  };
  function games() {
    const metric = selected === 'signups' ? 'seconds' : selected, list = history.game ? [] : ranked(metric);
    const heads = Object.entries(columns).filter(([key]) => key !== 'estimated' || period.now.estimated);
    const cell = (row, key) => {
      const value = key === 'average' ? average(row) : key === 'estimated' ? period.game(row.game) : row[key];
      return row.game === 'lobby' && key !== 'views' || inTime.has(key) && !value ? '—' : inTime.has(key) ? duration(value) : count(value);
    };
    const table = h('details.adm-details', h('summary', tr('Todos los datos en una tabla')), h('div.adm-table-wrap', h('table.adm-table',
      h('thead', h('tr', [tr('Pantalla'), ...heads.map(([, name]) => tr(name))].map(text => h('th', { scope: 'col' }, text)))),
      h('tbody', [...history.games].sort((a, b) => b.views - a.views).map(row => h('tr', h('th', { scope: 'row' }, title(row.game)), heads.map(([key]) => h('td', cell(row, key)))))))));
    if (history.game) return [h('div.adm-card-head', h('div.adm-game-title', gameIcon(history.game), h('h3', title(history.game))),
      action(tr('Ver toda la app'), () => filterBy(''), { glyph: 'close' })), table];
    if (!history.games.length) return null;
    const line = row => h('li', h('button.adm-rank', { type: 'button', title: fill('Ver solo {name}', { name: title(row.game) }), onclick: () => filterBy(row.game) }, gameIcon(row.game),
      h('span.adm-rank-body', h('span', h('strong', title(row.game)), h('b', (row.guess ? '≈ ' : '') + amount(metric, row.value)), period.compared && delta(row.value, row.before)),
        h('i', { style: { '--a': row.measured / list[0].value, '--b': row.guess / list[0].value } }),
        h('small', [metric !== 'started' && row.started > 0 && (row.started === 1 ? tr('1 partida') : fill('{n} partidas', { n: count(row.started) })),
          row.timed > 0 && fill('{time} de media', { time: duration(average(row)) }),
          row.started > 0 && fill('{p} terminadas', { p: share(Math.min(1, row.finished / row.started), 1) })].filter(Boolean).join(' · '))), icon('arrow')));
    const visible = everyGame ? list : list.slice(0, 6);
    return [h('div.adm-card-head', h('h3', tr(metrics[metric].games)), h('small.adm-hint', tr('Pulsa un juego para ver solo el suyo'))),
      list.length ? h('ol.adm-ranking', visible.map(line)) : h('p.adm-muted', tr('Sin partidas en este periodo.')),
      list.length > 6 && action(everyGame ? tr('Ver menos') : fill('Ver los {n} juegos', { n: list.length }), () => {
        everyGame = !everyGame;
        gamesCard.replaceChildren(...games().filter(Boolean));
      }, { glyph: everyGame ? 'up' : 'down' }), table];
  }

  // Reparto de una sola cosa a la vez. Con pocas partes, una barra con todas juntas; con muchas, una por línea.
  function split(id, heading) {
    const card = id === 'play' ? playCard : arriveCard, dimension = shown[id], { now } = period;
    const list = dimension === 'result'
      ? [['finished', now.finished], ['closed', now.closed], ['other', now.started - now.finished - now.closed]].filter(([, n]) => n > 0).map(([key, n]) => ({ label: key, total: n }))
      : history.breakdown.filter(row => row.dimension === dimension);
    if (dimension === 'size') list.sort((a, b) => a.label - b.label);
    if (dimension === 'length') list.sort((a, b) => lengths.indexOf(a.label) - lengths.indexOf(b.label));
    const whole = total(list), parts = ['result', 'player', 'device'].includes(dimension) && Object.keys(names[dimension]);
    const tone = key => key === 'other' || !parts.includes(key) ? 'rest' : parts.indexOf(key) + 1;
    const line = row => h('div.adm-dist-row', { style: { '--share': row.total / (parts ? whole : Math.max(...list.map(item => item.total))) } },
      h('p', parts && h('i.is-' + tone(row.label)), h('span', label(dimension, row.label)), h('b', count(row.total), h('small', share(row.total, whole)))), !parts && h('i')
    );
    const pieces = parts && whole > 0 && h('div.adm-stackbar', { 'aria-hidden': 'true' }, list.map(row => h('i.is-' + tone(row.label), { style: { 'flex-grow': row.total } })));
    const late = ['size', 'length', 'player'].includes(dimension) && history.timedSince;
    return [h('h3', tr(heading)), segmented(tr(heading), splits[id].map(([key, name]) => [key, tr(name)]), dimension, value => {
      shown[id] = value;
      card.replaceChildren(...split(id, heading).filter(Boolean));
    }).node, pieces, h('div.adm-dist', list.map(line)),
    !whole && h('p.adm-muted', tr('Sin datos en este periodo.')),
    late && late > history.from && h('p.adm-hint', fill('Se mide desde el {date}.', { date: date(late) }))];
  }

  async function exportCsv() {
    if (!history) return;
    const { from: start, to: end } = history, keys = Object.keys(columns), minutes = seconds => Math.round((seconds || 0) / 6) / 10;
    const cells = row => keys.map(key => key === 'average' ? minutes(average(row)) : inTime.has(key) ? minutes(row[key]) : row[key] ?? '');
    const lines = [[tr('Desde'), tr('Hasta'), tr('Grupo'), tr('Detalle'), ...keys.map(key => tr(columns[key]) + (inTime.has(key) ? ' (min)' : ''))]];
    const scope = history.game ? title(history.game) : tr('Toda la app');
    for (const row of history.days) if (row.day >= start) lines.push([row.day, row.day, tr('Día'), scope, ...cells({ ...row, estimated: period.day('seconds', row.day).estimated })]);
    for (const row of history.games) lines.push([start, end, tr('Pantalla'), title(row.game), ...cells({ ...row, estimated: period.game(row.game) })]);
    // Hora a hora de cada juego: visitas, tiempo y partidas empezadas.
    const slots = new Map();
    for (const { dimension, game, hour, total: value } of history.perGame) {
      const key = title(game) + ' · ' + hour + ' h', metric = Object.keys(metrics).find(name => metrics[name].hour === dimension);
      slots.set(key, { ...slots.get(key), [metric]: value });
    }
    for (const [key, row] of [...slots].sort(([a], [b]) => a.localeCompare(b))) {
      lines.push([start, end, tr('Hora'), key, ...keys.map(name => name === 'seconds' && row.seconds ? minutes(row.seconds) : ['views', 'started'].includes(name) ? row[name] ?? '' : '')]);
    }
    const kinds = Object.fromEntries(Object.values(splits).flat());
    for (const row of history.breakdown) if (kinds[row.dimension]) lines.push([start, end, tr(kinds[row.dimension]), label(row.dimension, row.label), row.total, ...Array(keys.length - 1).fill('')]);
    const csv = '\ufeff' + lines.map(line => line.map(value => '"' + (typeof value === 'number' ? value.toLocaleString(lang(), { useGrouping: false }) : String(value)).replaceAll('"', '""') + '"').join(';')).join('\r\n');
    await mobile.saveFile('have-a-bite-' + start + '-' + end + '.csv', csv, 'text/csv');
  }

  function hide() {
    clearInterval(liveTimer);
  }
  function show() {
    hide();
    void refreshLive(true);
    liveTimer = setInterval(() => void refreshLive(), 5000);
  }
  return { node, subtitle: tr('Quién juega, a qué y cuándo.'), show, hide, refresh: () => refreshLive(true) };
}
