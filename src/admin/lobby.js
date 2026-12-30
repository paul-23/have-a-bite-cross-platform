// Lobby: orden y visibilidad de los juegos, y el aviso que ve todo el mundo.
import { gameIcon } from '../game-icons.js';
import { noticeBody, noticeGlyph, noticeIcon, noticeIcons, noticeLink, toneIcons } from '../notice-icons.js';
import { isPicked, rotatingGame } from '../lobby/today.js';
import { errorsCard } from './errors.js';
import { h, icon, tr, fill, count, stamp, ago, skeleton, failure, action, segmented } from './kit.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const same = (a, b) => a.length === b.length && a.every((item, i) => item === b[i]);

export function gamesPage(context) {
  const { api, title, toast, overview, applyConfig, mobile } = context, faults = errorsCard(context);
  let order = [], defaults = [], hidden = new Set(), saved = null, online = {}, drag = null, ready = false;
  const rows = new Map();
  const list = h('ol.adm-order', { 'aria-label': tr('Orden del lobby') });
  const summary = h('p.adm-muted');
  const reset = action(tr('Orden original'), () => {
    order = defaults.slice();
    paint(true);
  }, { glyph: 'refresh' });
  const discard = action(tr('Descartar'), () => {
    order = saved.order.slice();
    hidden = new Set(saved.hidden);
    paint(true);
  });
  const save = action(tr('Guardar'), async () => {
    const next = { order: order.slice(), hidden: order.filter(id => hidden.has(id)), today };
    try {
      const lobby = await api('/lobby', 'PUT', next);
      saved = { order: lobby.order.slice(), hidden: lobby.hidden.slice() };
      paintToday();
      applyConfig({ lobby });
      void overview(true).catch(() => {});
      paint();
      toast(tr('Lobby actualizado para todo el mundo.'));
    } catch (error) {
      toast(error.message, 'error');
    }
  }, { kind: 'is-primary', glyph: 'check' });
  // «El de hoy» se guarda al elegirlo y no toca un orden que esté a medio cambiar.
  let today = null, onlyToday = true;
  const todaySwitch = h('input.adm-switch', { type: 'checkbox', role: 'switch', 'aria-label': tr('Mostrar «El de hoy» en el lobby'), onchange: () => void setToday() });
  const todayNote = h('p.adm-help');
  const todayMark = h('span.adm-today-mark');
  const todayChoice = h('select.adm-select', { 'aria-label': tr('El de hoy'), onchange: () => void setToday() });
  const todayLength = segmented(tr('Hasta cuándo'), [['day', tr('Solo hoy')], ['always', tr('Hasta que lo cambie')]], 'day', value => {
    onlyToday = value === 'day';
    if (todayChoice.value) void setToday();
  });
  const todayCard = h('section.adm-card.adm-today-card', todayMark, h('div', h('h3', tr('El de hoy')), todayNote), todaySwitch, todayChoice, todayLength.node);
  async function setToday() {
    const next = !todaySwitch.checked ? false : todayChoice.value ? { game: todayChoice.value, until: onlyToday ? new Date().setHours(24, 0, 0, 0) : null } : null;
    try {
      const lobby = await api('/lobby', 'PUT', { ...saved, today: next });
      today = lobby.today;
      applyConfig({ lobby });
      void overview(true).catch(() => {});
      toast(next === false ? tr('El lobby ya no destaca ningún juego.') : next ? fill('{game} es el de hoy para todo el mundo.', { game: title(next.game) }) : tr('El de hoy vuelve a cambiar solo cada día.'));
    } catch (error) {
      toast(error.message, 'error');
    }
    paintToday();
  }
  function paintToday() {
    const visible = saved.order.filter(id => !saved.hidden.includes(id)), picked = isPicked(today, visible), current = picked ? today.game : rotatingGame(visible);
    todaySwitch.checked = today !== false;
    todayChoice.replaceChildren(new Option(tr('Automático'), ''), ...visible.map(id => new Option(title(id), id)));
    todayChoice.value = picked ? today.game : '';
    if (picked) onlyToday = !!today.until;
    todayLength.set(onlyToday ? 'day' : 'always');
    todayLength.node.hidden = !picked;
    todayCard.classList.toggle('is-off', today === false);
    todayMark.replaceChildren(...(current ? [gameIcon(current)] : []));
    todayNote.textContent = today === false ? tr('Apagado: todos los juegos salen igual de grandes.') : !picked ? fill('Hoy toca {game}. Cambia solo cada día y no se repite hasta que han salido todos.', { game: title(current) })
      : today.until ? tr('Mañana volverá a cambiar solo.') : tr('Se queda fijo hasta que elijas otro o vuelvas a Automático.');
  }
  const savebar = h('div.adm-savebar', { 'aria-hidden': 'true' }, h('span', tr('Cambios sin guardar')), discard, save);
  const body = h('div.adm-stack', { hidden: true },
    todayCard,
    h('div.adm-toolbar', summary, reset),
    h('p.adm-help', tr('Arrastra desde el asa para ordenar. Los juegos ocultos desaparecen del lobby y no admiten salas nuevas; las partidas en curso siguen.')),
    list, savebar);
  const status = h('div.adm-stack', skeleton(4), skeleton(4));
  const node = h('div.adm-page', status, body, faults.node);

  const dirty = () => saved && (!same(order, saved.order) || !same(order.filter(id => hidden.has(id)), saved.hidden));

  function row(id) {
    const position = h('small');
    const toggle = h('input.adm-switch', { type: 'checkbox', role: 'switch', 'aria-label': fill('Mostrar {game} en el lobby', { game: title(id) }), onchange: () => {
      if (toggle.checked) hidden.delete(id);
      else hidden.add(id);
      paint();
    } });
    const grip = h('button.adm-grip', { type: 'button', 'aria-label': fill('Mover {game}', { game: title(id) }), title: tr('Arrastra o usa las flechas') }, icon('grip'));
    const up = h('button.adm-icon-button.adm-step', { type: 'button', 'aria-label': fill('Subir {game}', { game: title(id) }), onclick: () => move(id, -1) }, icon('up'));
    const down = h('button.adm-icon-button.adm-step', { type: 'button', 'aria-label': fill('Bajar {game}', { game: title(id) }), onclick: () => move(id, 1) }, icon('down'));
    const item = h('li.adm-game-row', { 'data-game': id }, grip, gameIcon(id),
      h('span.adm-game-name', h('strong', title(id)), position), up, down, toggle);
    grip.addEventListener('pointerdown', event => start(event, item));
    grip.addEventListener('keydown', event => {
      const step = { ArrowUp: -1, ArrowDown: 1 }[event.key];
      if (!step) return;
      event.preventDefault();
      move(id, step, grip);
    });
    rows.set(id, { item, position, toggle, up, down });
    return item;
  }

  function paint(changed = false) {
    for (const [index, id] of order.entries()) {
      const { item, position, toggle, up, down } = rows.get(id) || (row(id), rows.get(id));
      const off = hidden.has(id);
      item.classList.toggle('is-off', off);
      toggle.checked = !off;
      up.disabled = index === 0;
      down.disabled = index === order.length - 1;
      position.textContent = off ? tr('Oculto · no admite salas nuevas')
        : (index + 1) + 'º' + (online[id] ? ' · ' + fill('{n} en línea', { n: count(online[id]) }) : '');
      if (list.children[index] !== item) list.insertBefore(item, list.children[index] || null);
    }
    const shown = order.filter(id => !hidden.has(id)).length;
    summary.textContent = fill('{shown} de {total} juegos visibles', { shown, total: order.length });
    const pending = !!dirty();
    savebar.classList.toggle('is-shown', pending);
    savebar.setAttribute('aria-hidden', String(!pending));
    for (const control of [save, discard]) control.tabIndex = pending ? 0 : -1;
    reset.disabled = same(order, defaults);
    if (changed) mobile.feedback?.('select');
  }

  // Reordena con animación FLIP: cada fila sale de donde estaba y llega a su nuevo sitio.
  function flip(mutate) {
    const before = new Map([...rows].map(([id, { item }]) => [id, item.getBoundingClientRect().top]));
    mutate();
    if (reduced()) return;
    for (const [id, { item }] of rows) {
      const delta = before.get(id) - item.getBoundingClientRect().top;
      if (!delta) continue;
      item.style.transition = 'none';
      item.style.transform = `translateY(${delta}px)`;
      requestAnimationFrame(() => {
        item.style.transition = '';
        item.style.transform = '';
      });
    }
  }
  function move(id, step, focus) {
    const from = order.indexOf(id), to = from + step;
    if (to < 0 || to >= order.length) return;
    flip(() => {
      order.splice(from, 1);
      order.splice(to, 0, id);
      paint(true);
    });
    const { up, down } = rows.get(id);
    (focus || (step < 0 ? up : down)).focus({ preventScroll: false });
    if (up.disabled && step < 0) down.focus();
    if (down.disabled && step > 0) up.focus();
  }

  // Arrastre: las demás filas se apartan con transform; el DOM solo cambia al soltar, así nada salta ni se queda enganchado.
  function start(event, item) {
    if (drag || !event.isPrimary || event.button > 0) return;
    event.preventDefault();
    const grip = event.currentTarget;
    const scroller = node.closest('.adm-scroll');
    const items = [...list.children];
    const index = items.indexOf(item);
    const tops = items.map(node => node.getBoundingClientRect().top);
    const pitch = items.length > 1 ? tops[1] - tops[0] : item.offsetHeight;
    grip.setPointerCapture(event.pointerId);
    drag = { item, items, index, target: index, pitch, grip, scroller, startY: event.clientY, y: event.clientY,
      startScroll: scroller.scrollTop, frame: 0, pointer: event.pointerId };
    list.classList.add('is-sorting');
    item.classList.add('is-lifted');
    mobile.feedback?.('select');
    grip.addEventListener('pointermove', track);
    grip.addEventListener('pointerup', drop);
    grip.addEventListener('pointercancel', cancel);
    grip.addEventListener('lostpointercapture', cancel);
    schedule();
  }
  function track(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    drag.y = event.clientY;
    schedule();
  }
  function schedule() {
    if (drag && !drag.frame) drag.frame = requestAnimationFrame(frame);
  }
  function frame() {
    if (!drag) return;
    drag.frame = 0;
    const { item, items, index, pitch, scroller } = drag;
    // Desplazamiento automático cerca de los bordes, más rápido cuanto más cerca.
    const box = scroller.getBoundingClientRect();
    const bar = scroller.parentElement.parentElement.querySelector('.adm-tabbar');
    const bottom = Math.min(box.bottom, bar && bar.offsetParent ? bar.getBoundingClientRect().top : box.bottom);
    const edge = 72;
    const speed = drag.y < box.top + edge ? -(box.top + edge - drag.y) / 4 : drag.y > bottom - edge ? (drag.y - bottom + edge) / 4 : 0;
    if (speed) scroller.scrollTop += Math.max(-18, Math.min(18, speed));
    const min = -index * pitch, max = (items.length - 1 - index) * pitch;
    const offset = Math.max(min, Math.min(max, drag.y - drag.startY + scroller.scrollTop - drag.startScroll));
    drag.offset = offset;
    item.style.transform = `translate3d(0, ${offset}px, 0)`;
    const target = Math.max(0, Math.min(items.length - 1, Math.round(index + offset / pitch)));
    if (target !== drag.target) {
      drag.target = target;
      mobile.feedback?.('select');
      for (const [i, other] of items.entries()) {
        if (other === item) continue;
        const shift = i > index && i <= target ? -pitch : i < index && i >= target ? pitch : 0;
        other.style.transform = shift ? `translate3d(0, ${shift}px, 0)` : '';
      }
    }
    if (speed) schedule();
  }
  function release() {
    const { grip, frame: pending } = drag;
    cancelAnimationFrame(pending);
    grip.removeEventListener('pointermove', track);
    grip.removeEventListener('pointerup', drop);
    grip.removeEventListener('pointercancel', cancel);
    grip.removeEventListener('lostpointercapture', cancel);
    const state = drag;
    drag = null;
    return state;
  }
  function settle({ item, items }, offset) {
    list.classList.remove('is-sorting');
    for (const other of items) {
      other.style.transition = 'none';
      other.style.transform = '';
    }
    item.classList.remove('is-lifted');
    if (offset && !reduced()) item.style.transform = `translate3d(0, ${offset}px, 0)`;
    // Aplicar ya el estado sin transición; si no, las filas apartadas volverían animando desde su hueco.
    void list.offsetWidth;
    requestAnimationFrame(() => {
      for (const other of items) other.style.transition = '';
      item.style.transform = '';
    });
  }
  function drop(event) {
    if (!drag || event.pointerId !== drag.pointer) return;
    const state = release();
    const { item, index, target, pitch } = state;
    const id = item.dataset.game;
    if (target !== index) {
      order.splice(index, 1);
      order.splice(target, 0, id);
    }
    paint();
    settle(state, (state.offset ?? 0) - (target - index) * pitch);
  }
  function cancel() {
    if (!drag) return;
    const state = release();
    settle(state, state.offset ?? 0);
  }

  async function load() {
    try {
      const data = await overview(!ready);
      online = Object.fromEntries(data.live.games.map(item => [item.game, item.online]));
      defaults = data.games.filter(id => title(id) !== id);
      if (!ready || !dirty()) {
        const known = new Set(defaults);
        order = [...data.lobby.order.filter(id => known.has(id)), ...defaults.filter(id => !data.lobby.order.includes(id))];
        hidden = new Set(data.lobby.hidden.filter(id => known.has(id)));
        saved = { order: order.slice(), hidden: order.filter(id => hidden.has(id)) };
      }
      today = data.lobby.today ?? null;
      paintToday();
      ready = true;
      status.hidden = true;
      body.hidden = false;
      paint();
    } catch (error) {
      if (!ready) status.replaceChildren(failure(error, load));
      else toast(error.message, 'error');
    }
  }

  const reload = () => { void load(); void faults.load(); };

  return {
    node, subtitle: tr('Ordena el lobby, elige qué juegos se ven y mira los fallos.'),
    // Lo que no se ha guardado sigue aquí al volver a la sección o al panel.
    show: reload, hide: () => drag && cancel(), refresh: reload
  };
}

export function noticePage({ api, title, gameIds, toast, confirm, overview, applyConfig }) {
  const tones = [['info', tr('Información')], ['warning', tr('Importante')], ['party', tr('Novedad')]];
  const lengths = [['0', tr('Sin límite')], ['1', tr('1 hora')], ['6', tr('6 horas')], ['24', tr('1 día')], ['72', tr('3 días')], ['168', tr('1 semana')]];
  let tone = 'info', hours = '0', current = null, ready = false;
  // Mientras no se elija uno a mano, el icono acompaña al tipo de aviso.
  let glyph = toneIcons[tone], picked = false;
  const preview = notice => h('aside.lobby-notice.adm-notice-preview.' + notice.tone, noticeBody(notice, { games: gameIds, title, tr }), h('span.adm-notice-x', { 'aria-hidden': 'true' }, icon('close')));
  const live = h('section.adm-card.adm-current');
  const text = h('textarea.adm-input', { maxLength: 280, rows: 3, placeholder: tr('Ej.: Esta noche a las 22:00 actualizamos el servidor.'), 'aria-label': tr('Mensaje para todo el lobby') });
  const counter = h('small.adm-counter', '0/280');
  const draft = h('div.adm-draft');
  // Un mismo aviso en tres idiomas: el cuadro enseña el elegido y los otros dos se quedan guardados.
  const languages = [['es', 'Castellano'], ['ca', 'Català'], ['en', 'English']];
  let language = 'es', words = { es: '', ca: '', en: '' };
  const languageChoice = segmented(tr('Idioma del aviso'), languages, language, value => {
    language = value;
    text.value = words[value];
    paintDraft();
    text.focus();
  });
  const write = next => {
    words = { es: '', ca: '', en: '', ...next };
    language = 'es';
    languageChoice.set(language);
    text.value = words.es;
  };
  const missing = () => languages.filter(([id]) => id !== 'es' && !words[id].trim()).map(([, name]) => name);
  const paintDraft = () => {
    counter.textContent = text.value.length + '/280';
    for (const item of languageChoice.node.children) item.classList.toggle('is-written', !!words[item.dataset.value].trim());
    draft.replaceChildren(preview({ text: words[language].trim() || words.es.trim() || tr('Así se verá tu aviso en el lobby.'), tone, icon: glyph, link: link.value }));
  };
  // A dónde lleva el aviso. Al elegir el icono de un juego se propone ese mismo juego, salvo que ya se haya decidido.
  let linked = false;
  const link = h('select.adm-select', { 'aria-label': tr('Al pulsar el aviso'), onchange: () => { linked = true; paintDraft(); } },
    new Option(tr('No abre nada'), ''), gameIds.map(id => new Option(title(id), id)));
  text.addEventListener('input', () => {
    words[language] = text.value;
    paintDraft();
  });
  const setIcon = value => {
    glyph = value;
    for (const item of icons.querySelectorAll('button')) item.setAttribute('aria-pressed', String(item.dataset.icon === value));
    paintDraft();
  };
  const iconButton = (value, label) => h('button.adm-notice-icon', { type: 'button', title: label, 'aria-label': label, 'data-icon': value,
    onclick: () => {
      picked = true;
      if (!linked) link.value = value.startsWith('game:') ? value.slice(5) : '';
      setIcon(value);
    } }, noticeGlyph(value));
  const icons = h('div.adm-notice-icons',
    h('div', { role: 'group', 'aria-label': tr('Iconos generales') }, Object.entries(noticeIcons).map(([id, [label]]) => iconButton(id, tr(label)))),
    h('div', { role: 'group', 'aria-label': tr('Iconos de los juegos') }, gameIds.map(id => iconButton('game:' + id, title(id)))));
  const toneChoice = segmented(tr('Tipo'), tones, tone, value => {
    tone = value;
    if (picked) paintDraft();
    else setIcon(toneIcons[value]);
  });
  const lengthChoice = segmented(tr('Duración'), lengths, hours, value => { hours = value; });
  const publish = action(tr('Publicar aviso'), async () => {
    const message = words.es.trim();
    if (!message) {
      write(words);
      paintDraft();
      text.focus();
      return toast(tr('Escribe el mensaje del aviso en castellano.'), 'error');
    }
    const absent = missing();
    if (!await confirm({ title: tr('¿Publicar el aviso?'), message: tr('Aparecerá al momento en el lobby de todo el mundo, en la web y en las apps.')
      + (absent.length ? ' ' + fill('Sin texto en {languages}, ahí se verá en castellano.', { languages: absent.join(tr(' ni en ')) }) : ''), accept: tr('Publicar') })) return;
    try {
      const { notice } = await api('/notice', 'PUT', { text: message, texts: { ca: words.ca, en: words.en }, tone, icon: glyph, link: link.value, hours: Number(hours) });
      current = notice;
      applyConfig({ notice });
      write({});
      picked = linked = false;
      link.value = '';
      setIcon(toneIcons[tone]);
      paintCurrent();
      toast(tr('Aviso publicado para todo el mundo.'));
      void overview(true).catch(() => {});
    } catch (error) {
      toast(error.message, 'error');
    }
  }, { kind: 'is-primary', glyph: 'notice' });
  const editor = h('section.adm-card.adm-editor',
    h('div.adm-card-head', h('h3', tr('Nuevo aviso')), counter), h('div.adm-notice-words', languageChoice.node, text,
      h('p.adm-help', tr('Cada persona lo leerá en su idioma. Lo que dejes vacío sale en castellano.'))),
    h('div.adm-field', h('span.adm-eyebrow', tr('Tipo')), toneChoice.node),
    h('div.adm-field', h('span.adm-eyebrow', tr('Icono')), icons),
    h('div.adm-field', h('span.adm-eyebrow', tr('Al pulsar el aviso')), link, h('p.adm-help', tr('Quien lo toque irá directo a ese juego.'))),
    h('div.adm-field', h('span.adm-eyebrow', tr('Duración')), lengthChoice.node),
    h('div.adm-field', h('span.adm-eyebrow', tr('Vista previa')), draft),
    h('div.adm-actions', publish));
  const status = h('div', skeleton(3));
  const body = h('div.adm-stack', { hidden: true }, live, editor);
  const node = h('div.adm-page', status, body);
  setIcon(glyph);

  function paintCurrent() {
    const active = current && (!current.until || current.until > Date.now()) ? current : null;
    if (!active) return live.replaceChildren(h('div.adm-card-head', h('h3', tr('Aviso publicado')), h('span.adm-chip', tr('Ninguno'))),
      h('p.adm-muted', tr('Ahora mismo el lobby no muestra ningún aviso.')));
    const remove = action(tr('Retirar aviso'), async () => {
      if (!await confirm({ title: tr('¿Retirar el aviso?'), message: tr('Desaparecerá del lobby de todo el mundo.'), accept: tr('Retirar'), danger: true })) return;
      try {
        await api('/notice', 'PUT', { text: '' });
        current = null;
        applyConfig({ notice: null });
        paintCurrent();
        toast(tr('Aviso retirado.'));
      } catch (error) {
        toast(error.message, 'error');
      }
    }, { kind: 'is-danger' });
    const reuse = action(tr('Editar como nuevo'), () => {
      write({ es: active.text, ...active.texts });
      tone = active.tone;
      toneChoice.set(tone);
      picked = linked = true;
      link.value = noticeLink(active.link, gameIds) ?? '';
      setIcon(noticeIcon(active.icon, tone, gameIds));
      text.focus();
    });
    live.replaceChildren(
      h('div.adm-card-head', h('h3', tr('Aviso publicado')), h('span.adm-chip.is-live', h('i'), tr('Visible ahora'))),
      preview(active),
      h('p.adm-meta', active.texts?.ca || active.texts?.en
        ? fill('También en {languages}', { languages: languages.filter(([id]) => active.texts?.[id]).map(([, name]) => name).join(' · ') })
        : tr('Solo en castellano')),
      h('p.adm-meta', [fill('Publicado {when}', { when: ago(parseInt(active.id, 36)) }),
        active.until ? fill('Caduca el {date}', { date: stamp(active.until) }) : tr('Sin fecha de caducidad')].join(' · ')),
      h('div.adm-actions', reuse, remove));
  }

  async function load() {
    try {
      const data = await overview(!ready);
      current = data.notice;
      ready = true;
      status.hidden = true;
      body.hidden = false;
      paintCurrent();
    } catch (error) {
      if (!ready) status.replaceChildren(failure(error, load));
    }
  }
  return { node, subtitle: tr('Un mensaje arriba del lobby para todo el mundo.'), show: load, hide() {}, refresh: load };
}
