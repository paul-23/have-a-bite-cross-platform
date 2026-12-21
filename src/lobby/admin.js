// Panel de administración dentro de Ajustes: funciona igual en la web y en las apps porque usa la sesión del perfil.
const reasons = {
  harassment: 'Acoso o insultos', hate: 'Odio o discriminación', sexual: 'Contenido sexual', cheating: 'Trampas',
  spam: 'Spam', name: 'Nombre inapropiado', photo: 'Foto inapropiada', other: 'Otro'
};
const tones = { info: 'Información', warning: 'Importante', party: 'Novedad' };
const number = new Intl.NumberFormat();

export function createAdmin({ client, mobile, tr, element, button, icon, status, done, games, render }) {
  const time = new Intl.DateTimeFormat(document.documentElement.lang, { dateStyle: 'medium', timeStyle: 'short' });
  const pages = { summary: tr('Resumen'), reports: tr('Reportes'), games: tr('Juegos'), people: tr('Usuarios'), notice: tr('Aviso') };
  const api = (route, method, body) => client.api('/admin' + route, method, body);
  const title = id => games[id]?.[0] ?? id;
  let live;

  function header(parent, page) {
    const back = button(tr('Ajustes'), () => render('profile', 'preferences'), 'admin-back');
    back.prepend(icon('back'));
    const nav = element('nav', undefined, 'admin-nav');
    nav.setAttribute('aria-label', tr('Secciones de administración'));
    for (const [key, label] of Object.entries(pages)) {
      const item = button(label, () => render('admin', key));
      item.setAttribute('aria-current', String(key === page));
      nav.append(item);
    }
    parent.append(back, nav);
  }

  function metric(label, value, hint, action) {
    const box = element(action ? 'button' : 'div', undefined, 'admin-metric');
    if (action) {
      box.type = 'button';
      box.onclick = action;
    }
    box.append(element('small', label), element('strong', typeof value === 'number' ? number.format(value) : value));
    if (hint) box.append(element('span', hint));
    return box;
  }

  function bars(rows, value, label) {
    const list = element('ol', undefined, 'admin-bars');
    const top = Math.max(1, ...rows.map(value));
    for (const row of rows) {
      const item = element('li');
      item.style.setProperty('--share', value(row) / top);
      item.append(element('span', label(row)), element('strong', number.format(value(row))));
      list.append(item);
    }
    return list;
  }

  const shift = (day, days) => {
    const date = new Date(day + 'T12:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  };

  async function summary(parent) {
    const overview = await api('/overview');
    const week = await api('/estadisticas?from=' + shift(overview.live.today, -6) + '&to=' + overview.live.today + '&game=').catch(() => null);
    const now = element('section', undefined, 'admin-card');
    const grid = element('div', undefined, 'admin-metrics');
    now.append(element('h3', tr('En directo')), grid);
    const paint = data => grid.replaceChildren(
      metric(tr('En línea'), data.online, tr('Pantallas activas')), metric(tr('Jugando'), data.playing, tr('En plena partida')),
      metric(tr('En espera'), data.waiting, tr('Antes de empezar')), metric(tr('Partidas'), data.rooms, tr('Con alguien activo')));
    paint(overview.live);
    const playing = element('div');
    const paintGames = data => playing.replaceChildren(...data.games.length
      ? [bars(data.games.slice().sort((a, b) => b.online - a.online).slice(0, 8), row => row.online,
        row => row.game === 'lobby' ? tr('Lobby') : title(row.game))]
      : [element('p', tr('Ahora mismo no hay nadie conectado.'), 'admin-empty')]);
    paintGames(overview.live);
    now.append(playing);

    const { counts } = overview;
    const people = element('section', undefined, 'admin-card');
    const community = element('div', undefined, 'admin-metrics');
    community.append(metric(tr('Perfiles'), counts.profiles, '+' + number.format(counts.newProfiles) + tr(' en 24 h')),
      metric(tr('Activos'), counts.activeProfiles, tr('Últimas 24 h')),
      metric(tr('Reportes'), counts.openReports, tr('Pendientes'), () => render('admin', 'reports')),
      metric(tr('Suspendidos'), counts.suspended, tr('Cuentas'), () => render('admin', 'people')));
    people.append(element('h3', tr('Comunidad')), community);

    parent.append(now, people);
    if (week) {
      const total = key => week.days.reduce((sum, day) => sum + Number(day[key] || 0), 0);
      const recent = element('section', undefined, 'admin-card');
      const sums = element('div', undefined, 'admin-metrics');
      sums.append(metric(tr('Vistas'), total('views')), metric(tr('Partidas iniciadas'), total('started')),
        metric(tr('Terminadas'), total('finished')), metric(tr('Jugadores en partida'), total('seats')));
      const ranked = week.games.filter(row => row.game !== 'lobby' && Number(row.started) > 0).slice(0, 10);
      recent.append(element('h3', tr('Últimos 7 días')), sums);
      if (ranked.length) recent.append(element('h4', tr('Partidas por juego')),
        bars(ranked.sort((a, b) => b.started - a.started), row => Number(row.started), row => title(row.game)));
      parent.append(recent);
    }
    if (!mobile.isNative) parent.append(button(tr('Abrir estadísticas completas'), () => mobile.open('/admin/estadisticas'), 'profile-primary admin-wide'));

    // El directo se refresca mientras la pestaña está a la vista.
    clearInterval(live);
    live = setInterval(async () => {
      if (!parent.isConnected || parent.hidden || document.hidden) {
        if (!parent.isConnected) clearInterval(live);
        return;
      }
      try {
        const next = await api('/overview');
        paint(next.live);
        paintGames(next.live);
      } catch { /* El siguiente intento lo vuelve a probar. */ }
    }, 5000);
  }

  async function reports(parent, state = 'open') {
    const tabs = element('div', undefined, 'admin-segment');
    for (const [key, label] of [['open', tr('Pendientes')], ['resolved', tr('Resueltos')], ['dismissed', tr('Descartados')]]) {
      const item = button(label, () => paint(key));
      item.dataset.state = key;
      tabs.append(item);
    }
    const list = element('ol', undefined, 'admin-reports');
    parent.append(tabs, list);

    async function paint(next) {
      for (const item of tabs.children) item.setAttribute('aria-pressed', String(item.dataset.state === next));
      list.replaceChildren(element('li', tr('Cargando…'), 'admin-empty'));
      const found = await api('/reports?status=' + next);
      list.replaceChildren(...found.map(report => card(report, next === 'open')));
      if (!found.length) list.append(element('li', tr('No hay reportes en esta lista.'), 'admin-empty'));
    }

    function card(report, open) {
      const item = element('li', undefined, 'admin-card');
      item.append(element('strong', tr(reasons[report.reason] || report.reason)));
      item.append(element('p', [time.format(report.created), report.game && title(report.game), report.room && tr('Sala ') + report.room,
        tr('Reporta: ') + (report.reporterName || tr('jugador sin cuenta'))].filter(Boolean).join(' · '), 'admin-meta'));
      const who = element('div', undefined, 'admin-person');
      if (report.target && report.targetPhoto) who.append(photo(report.target, report.targetPhoto));
      who.append(element('span', report.target
        ? (report.targetName || tr('(cuenta eliminada)')) + (report.targetUsername ? ' · @' + report.targetUsername : '')
          + (report.targetSuspended ? ' · ' + tr('Suspendida') : '')
        : tr('Jugador sin cuenta')));
      item.append(who);
      if (report.details) item.append(element('p', '«' + report.details + '»'));
      if (report.content) {
        const details = element('details');
        let pretty = report.content;
        try { pretty = JSON.stringify(JSON.parse(report.content), null, 2); } catch { /* Texto sin formato. */ }
        details.append(element('summary', tr('Lo que veía quien reportó')), element('pre', pretty));
        item.append(details);
      }
      if (report.note) item.append(element('p', tr('Resolución: ') + report.note, 'admin-meta'));
      if (!open) return item;
      const note = element('input');
      Object.assign(note, { type: 'text', maxLength: 500, placeholder: tr('Nota (opcional)') });
      note.setAttribute('aria-label', tr('Nota (opcional)'));
      const actions = element('div', undefined, 'admin-actions');
      const choices = [['dismiss', tr('Descartar')], ['resolve', tr('Resuelto sin acción')]];
      if (report.target) choices.push(['remove-photo', tr('Quitar foto')], ['reset-name', tr('Reiniciar nombre')],
        report.targetSuspended ? ['unsuspend', tr('Reactivar cuenta')] : ['suspend', tr('Suspender cuenta')]);
      for (const [action, label] of choices) actions.append(button(label, async () => {
        if (action === 'suspend' && !await mobile.ask({ title: tr('¿Suspender esta cuenta?'), message: tr('No podrá entrar hasta que la reactives.'), accept: tr('Suspender'), cancel: tr('Cancelar'), danger: true })) return;
        await api('/reports/' + report.id, 'POST', { action, note: note.value });
        item.remove();
        done(tr('Reporte actualizado.'));
      }, action === 'suspend' ? 'admin-danger' : ''));
      item.append(note, actions);
      return item;
    }

    await paint(state);
  }

  function photo(id, version) {
    const image = element('img');
    image.src = new URL('/api/photo/' + encodeURIComponent(id) + '/' + encodeURIComponent(version), client.endpoint).href;
    image.alt = '';
    return image;
  }

  // Orden del lobby: se arrastra por el asa o se usan las flechas; el interruptor oculta el juego.
  async function gamesPage(parent) {
    const overview = await api('/overview');
    const known = overview.games.filter(id => games[id]);
    let order = [...overview.lobby.order.filter(id => known.includes(id)), ...known.filter(id => !overview.lobby.order.includes(id))];
    let hidden = new Set(overview.lobby.hidden);
    const list = element('ol', undefined, 'admin-games');
    const save = button(tr('Guardar cambios'), async () => {
      const next = await api('/lobby', 'PUT', { order, hidden: [...hidden] });
      client.set('appConfig', { ...client.get('appConfig', {}), lobby: next });
      save.disabled = true;
      done(tr('Lobby actualizado para todo el mundo.'));
    }, 'profile-primary');
    save.disabled = true;
    const reset = button(tr('Orden original'), () => {
      order = known.slice();
      changed();
    });
    const changed = () => {
      save.disabled = false;
      paint();
    };
    function move(id, step) {
      const from = order.indexOf(id), to = from + step;
      if (to < 0 || to >= order.length) return;
      order.splice(from, 1);
      order.splice(to, 0, id);
      changed();
      list.querySelector('[data-game="' + id + '"] .admin-move-' + (step < 0 ? 'up' : 'down'))?.focus();
    }
    function row(id, index) {
      const item = element('li');
      item.dataset.game = id;
      item.classList.toggle('is-off', hidden.has(id));
      const grip = element('span', undefined, 'admin-grip');
      grip.setAttribute('aria-hidden', 'true');
      grip.append(icon('grip'));
      const mark = element('span', games[id][1], 'profile-game-mark ' + id);
      mark.setAttribute('aria-hidden', 'true');
      const name = element('span', undefined, 'admin-game-name');
      name.append(element('strong', title(id)), element('small', hidden.has(id) ? tr('Oculto · no se pueden crear salas') : (index + 1) + 'º'));
      const up = button(undefined, () => move(id, -1), 'account-icon-button admin-move-up');
      up.append(icon('up'));
      up.setAttribute('aria-label', tr('Subir ') + title(id));
      up.disabled = index === 0;
      const down = button(undefined, () => move(id, 1), 'account-icon-button admin-move-down');
      down.append(icon('down'));
      down.setAttribute('aria-label', tr('Bajar ') + title(id));
      down.disabled = index === order.length - 1;
      const toggle = element('input');
      toggle.type = 'checkbox';
      toggle.setAttribute('role', 'switch');
      toggle.setAttribute('aria-label', tr('Mostrar ') + title(id));
      toggle.checked = !hidden.has(id);
      toggle.onchange = () => {
        if (toggle.checked) hidden.delete(id);
        else hidden.add(id);
        changed();
      };
      item.append(grip, mark, name, up, down, toggle);
      grip.addEventListener('pointerdown', event => drag(event, item, id));
      return item;
    }
    function paint() {
      list.replaceChildren(...order.map(row));
    }
    // Arrastre con puntero: la fila sigue al dedo y el orden cambia al cruzar el centro de otra.
    function drag(event, item, id) {
      if (!event.isPrimary) return;
      event.preventDefault();
      const grip = event.currentTarget;
      grip.setPointerCapture(event.pointerId);
      item.classList.add('is-dragging');
      let lastY = event.clientY, offset = 0;
      const moveTo = move => {
        offset += move.clientY - lastY;
        lastY = move.clientY;
        item.style.translate = '0 ' + offset + 'px';
        const rows = [...list.children];
        const index = rows.indexOf(item);
        const neighbour = rows[index + Math.sign(offset)];
        if (!neighbour) return;
        const box = neighbour.getBoundingClientRect();
        const middle = box.top + box.height / 2;
        if (offset > 0 ? move.clientY > middle : move.clientY < middle) {
          const step = Math.sign(offset);
          order.splice(index, 1);
          order.splice(index + step, 0, id);
          if (step > 0) neighbour.after(item);
          else neighbour.before(item);
          offset -= step * (box.height + 6);
          item.style.translate = '0 ' + offset + 'px';
          save.disabled = false;
        }
      };
      const finish = () => {
        grip.removeEventListener('pointermove', moveTo);
        item.classList.remove('is-dragging');
        item.style.translate = '';
        paint();
      };
      grip.addEventListener('pointermove', moveTo);
      grip.addEventListener('pointerup', finish, { once: true });
      grip.addEventListener('pointercancel', finish, { once: true });
    }
    paint();
    const actions = element('div', undefined, 'admin-actions admin-sticky');
    actions.append(save, reset);
    parent.append(element('p', tr('Arrastra desde el asa o usa las flechas. Los juegos ocultos desaparecen del lobby y no admiten salas nuevas; las partidas en curso siguen.'), 'admin-help'), list, actions);
  }

  async function people(parent) {
    const form = element('form', undefined, 'admin-search');
    const input = element('input');
    Object.assign(input, { type: 'search', minLength: 2, maxLength: 40, placeholder: tr('Nombre, @usuario o ID'), enterKeyHint: 'search' });
    input.setAttribute('aria-label', tr('Buscar perfiles'));
    const go = element('button', tr('Buscar'), 'profile-primary');
    go.type = 'submit';
    form.append(input, go);
    const list = element('ol', undefined, 'admin-reports');
    form.onsubmit = event => {
      event.preventDefault();
      void search().catch(error => status(error.message));
    };
    async function search() {
      list.replaceChildren(element('li', tr('Buscando…'), 'admin-empty'));
      const found = await api('/profiles?q=' + encodeURIComponent(input.value.trim()));
      list.replaceChildren(...found.map(person));
      if (!found.length) list.append(element('li', tr('No hay perfiles que coincidan.'), 'admin-empty'));
    }
    function person(profile) {
      const item = element('li', undefined, 'admin-card');
      const who = element('div', undefined, 'admin-person');
      if (profile.photo) who.append(photo(profile.id, profile.photo));
      const name = element('span');
      name.append(element('strong', profile.name), element('small', [profile.username && '@' + profile.username, profile.id,
        profile.admin && tr('Admin'), profile.suspended && tr('Suspendida')].filter(Boolean).join(' · ')));
      who.append(name);
      item.append(who, element('p', [profile.created && tr('Alta: ') + time.format(profile.created),
        profile.lastSeen && tr('Última vez: ') + time.format(profile.lastSeen),
        tr('Reportes recibidos: ') + profile.reports].filter(Boolean).join(' · '), 'admin-meta'));
      const actions = element('div', undefined, 'admin-actions');
      const act = (action, label, warning) => button(label, async () => {
        if (warning && !await mobile.ask({ title: warning, message: profile.name, accept: label, cancel: tr('Cancelar'), danger: action === 'suspend' })) return;
        await client.api('/admin/profiles/' + profile.id, 'POST', { action });
        done(tr('Perfil actualizado.'));
        await search();
      }, action === 'suspend' ? 'admin-danger' : '');
      actions.append(button(tr('Copiar ID'), async () => {
        await navigator.clipboard.writeText(profile.id);
        done(tr('ID copiado.'));
      }));
      if (profile.photo) actions.append(act('remove-photo', tr('Quitar foto'), tr('¿Quitar la foto de perfil?')));
      actions.append(act('reset-name', tr('Reiniciar nombre'), tr('¿Reiniciar el nombre y el usuario?')));
      if (!profile.admin) actions.append(profile.suspended ? act('unsuspend', tr('Reactivar cuenta'))
        : act('suspend', tr('Suspender cuenta'), tr('¿Suspender esta cuenta?')));
      item.append(actions);
      return item;
    }
    parent.append(element('p', tr('Busca por nombre, nombre de usuario o ID de perfil.'), 'admin-help'), form, list);
  }

  async function notice(parent) {
    const { notice: current } = await api('/overview');
    const form = element('form', undefined, 'platform-form admin-notice');
    const text = element('textarea');
    Object.assign(text, { maxLength: 280, rows: 3, value: current?.text ?? '', placeholder: tr('Ej.: Esta noche a las 22:00 actualizamos el servidor.') });
    const kind = element('select');
    for (const [value, label] of Object.entries(tones)) kind.append(new Option(tr(label), value));
    kind.value = current?.tone ?? 'info';
    const length = element('select');
    for (const [value, label] of [[0, tr('Hasta que lo quite')], [1, tr('1 hora')], [6, tr('6 horas')], [24, tr('1 día')], [72, tr('3 días')], [168, tr('1 semana')]]) {
      length.append(new Option(label, value));
    }
    const label = (caption, control) => {
      const wrap = element('label', caption);
      wrap.append(control);
      return wrap;
    };
    form.append(label(tr('Mensaje para todo el lobby'), text), label(tr('Tipo'), kind), label(tr('Duración'), length));
    const publish = element('button', tr('Publicar aviso'), 'profile-primary');
    publish.type = 'submit';
    const actions = element('div', undefined, 'admin-actions');
    actions.append(publish);
    if (current) actions.append(button(tr('Quitar aviso'), async () => {
      await api('/notice', 'PUT', { text: '' });
      done(tr('Aviso retirado.'));
      await render('admin', 'notice');
    }));
    form.append(actions);
    form.onsubmit = event => {
      event.preventDefault();
      void (async () => {
        if (!text.value.trim()) throw Error(tr('Escribe el mensaje del aviso.'));
        await api('/notice', 'PUT', { text: text.value, tone: kind.value, hours: Number(length.value) });
        done(tr('Aviso publicado. Lo verá todo el mundo al abrir el lobby.'));
        await render('admin', 'notice');
      })().catch(error => status(error.message));
    };
    parent.append(element('p', tr('Aparece arriba del lobby para todo el mundo, en la web y en las apps. Cada persona puede cerrarlo.'), 'admin-help'));
    if (current) {
      const preview = element('div', undefined, 'admin-card');
      preview.append(element('small', tr('Publicado ahora') + (current.until ? ' · ' + tr('hasta ') + time.format(current.until) : '')), element('p', current.text));
      parent.append(preview);
    }
    parent.append(form);
  }

  const views = { summary, reports, games: gamesPage, people, notice };
  async function show(section, page) {
    clearInterval(live);
    section.classList.add('admin-view');
    header(section, page);
    const body = element('div', undefined, 'admin-body');
    section.append(body);
    await views[page](body);
  }
  return { show, pages };
}
