import { tr } from '../mobile-utils.js';
import { icon as modeIcon } from '../icons.js';
import { filled, make, region } from '../party/dom.js';
import { cards } from './cards.js';
import { ideas } from './ideas.js';
import { clueLimit, dreamModes, lapOptions } from './rules.js';

const language = Math.max(0, ['es', 'ca', 'en'].indexOf(document.documentElement.lang));
const describe = id => cards[id]?.[language] ?? '';
// La huella de la baraja la pone el build: cada imagen se guarda en caché para siempre.
const source = id => id + '.webp?v=' + DREAM_DECK;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const modeInfo = {
  online: ['globe', tr('Online'), tr('Cada uno desde su casa. La pista se escribe.')],
  live: ['sofa', tr('En persona'), tr('Todos juntos. La pista se dice en voz alta, se tararea o se hace con gestos.')]
};
const moonIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.5 3.2A9.3 9.3 0 1 0 21 15 8 8 0 0 1 15.5 3.2Z" fill="currentColor"/></svg>';
const zoomIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7"/></svg>';

function button(content, onClick, cls = '', disabled = false) {
  const item = make('button', cls, ...[content].flat());
  item.type = 'button';
  item.disabled = disabled;
  item.onclick = onClick;
  return item;
}
function icon(svg, cls) {
  const item = make('span', cls);
  item.innerHTML = svg;
  return item;
}
function picture(id) {
  const image = make('img', 'dv-art');
  image.alt = describe(id);
  image.width = 600;
  image.height = 900;
  image.decoding = 'async';
  image.draggable = false;
  image.src = source(id);
  return image;
}

// Baja la baraja poco a poco mientras alguien piensa, para que las cartas de la mesa salgan ya cargadas.
let preloading = false;
function preload() {
  if (preloading || navigator.connection?.saveData) return;
  preloading = true;
  const queue = Object.keys(cards);
  const next = () => {
    const id = queue.shift();
    if (!id) return;
    const image = new Image();
    image.onload = image.onerror = next;
    image.src = source(id);
  };
  setTimeout(() => { next(); next(); }, 1500);
}

export function createDuermevela({ send, showScene, toast }) {
  const mobile = window.mobile;
  let ui, setup, state, stage, picked = [], moon = false, viewer, text = '';

  const me = () => state.players.find(player => player.id === state.me);
  const nameOf = id => state.players.find(player => player.id === id)?.name ?? tr('Alguien que se ha ido');
  const isDreamer = () => state.dreamer === state.me;
  const live = () => state.settings.mode === 'live';
  const strong = value => make('strong', '', value);
  const clueText = clue => clue ? '«' + clue + '»' : tr('Pista en voz alta');

  /* Sala de espera */
  function buildSetup(host) {
    const apply = patch => send('configure', { ...state.settings, ...patch });
    const choice = (content, value, patch, cls = '') => {
      const item = button(content, () => apply(patch), cls, !host);
      item.dataset.value = value;
      return item;
    };
    const modes = make('div', 'dv-modes', ...dreamModes.map(id => {
      const [name, title, note] = modeInfo[id];
      return choice([modeIcon(name, 'dv-mode-icon'), strong(title), make('small', '', note)], id, { mode: id }, 'dv-mode');
    }));
    const laps = make('div', 'game-segments', ...lapOptions.map(count => choice(String(count), String(count), { laps: count })));
    const total = make('span', 'dv-total');
    const showcase = make('div', 'dv-sample', ...['bombilla', 'pulpo', 'puerta', 'tejados', 'montana'].map((id, i) => {
      const card = make('div', 'dv-sample-card', picture(id));
      card.style.setProperty('--i', i - 2);
      return card;
    }));
    showcase.setAttribute('aria-hidden', 'true');
    setup = { modes, laps, total };
    return make('section', 'dv-setup game-panel', showcase,
      !host && make('p', 'dv-note', tr('Quien ha creado la sala elige cómo se juega.')),
      make('div', 'dv-block', make('h3', '', tr('¿Cómo jugáis?')), modes),
      make('div', 'dv-block', make('div', 'dv-block-head', make('h3', '', tr('Vueltas')), total), laps));
  }
  function lobby(s) {
    state = s;
    ui = stage = null;
    viewer?.close();
    showScene('dv-lobby:' + (s.host === s.me), () => buildSetup(s.host === s.me));
    const press = (box, value) => { for (const item of box.children) item.setAttribute('aria-pressed', String(item.dataset.value === String(value))); };
    press(setup.modes, s.settings.mode);
    press(setup.laps, s.settings.laps);
    setup.total.textContent = Math.max(3, s.players.length) * s.settings.laps + tr(' sueños');
  }

  /* Cartas */
  // Visor a pantalla completa: se pasa de carta con el dedo, las flechas o el teclado.
  function view(ids, current, choose) {
    viewer?.close();
    const strip = make('div', 'dv-strip', ...ids.map(id => make('figure', 'dv-slide', picture(id))));
    strip.tabIndex = 0;
    const at = () => Math.round(strip.scrollLeft / strip.clientWidth);
    const go = (index, smooth = true) => strip.scrollTo({ left: index * strip.clientWidth, behavior: smooth && !still() ? 'smooth' : 'instant' });
    const back = button('‹', () => go(at() - 1), 'dv-step dv-step--back'), next = button('›', () => go(at() + 1), 'dv-step dv-step--next');
    back.setAttribute('aria-label', tr('Carta anterior'));
    next.setAttribute('aria-label', tr('Carta siguiente'));
    const close = button('✕', () => dialog.close(), 'dv-close');
    close.setAttribute('aria-label', tr('Cerrar'));
    const pick = choose && button('', () => { choose.pick(ids[at()]); dialog.close(); }, 'primary dv-view-pick');
    const caption = make('p', 'dv-view-text');
    const dialog = make('dialog', 'dv-view', make('div', 'dv-view-box', close, strip, ids.length > 1 && [back, next], make('div', 'dv-view-foot', caption, pick)));
    dialog.setAttribute('aria-label', tr('Carta ampliada'));
    const sync = () => {
      const index = Math.min(ids.length - 1, Math.max(0, at()));
      back.disabled = index === 0;
      next.disabled = index === ids.length - 1;
      caption.textContent = ids.length > 1 ? index + 1 + ' / ' + ids.length : '';
      if (pick) {
        const label = choose.label(ids[index]);
        pick.disabled = !label;
        pick.textContent = label || tr('Es tu carta');
      }
    };
    strip.addEventListener('scroll', sync, { passive: true });
    dialog.addEventListener('keydown', event => {
      const move = { ArrowLeft: -1, ArrowRight: 1 }[event.key];
      if (!move) return;
      event.preventDefault();
      go(at() + move);
    });
    dialog.addEventListener('click', event => { if (event.target === dialog || event.target.classList.contains('dv-slide')) dialog.close(); });
    dialog.addEventListener('close', () => { dialog.remove(); if (viewer === dialog) viewer = null; });
    document.body.append(dialog);
    viewer = dialog;
    dialog.showModal();
    go(ids.indexOf(current), false);
    sync();
  }

  // options: pick(id) al tocar, single si solo cabe una, label(id) para el visor, locked(id), tag(id) y extra(id).
  function card(id, i, ids, { pick, single, label, locked, tag, extra } = {}) {
    const enlarge = () => view(ids, id, pick && { pick, label });
    // Tocar otra vez la carta elegida la amplía.
    const face = button([picture(id)], () => pick && !locked?.(id) && !(single && picked.includes(id)) ? pick(id) : enlarge(), 'dv-face');
    if (pick && !locked?.(id)) face.setAttribute('aria-pressed', 'false');
    const zoom = pick && button(icon(zoomIcon), enlarge, 'dv-zoom');
    zoom?.setAttribute('aria-label', tr('Ampliar carta'));
    const note = tag?.(id);
    const item = make('div', 'dv-card', face, zoom, note && make('span', 'dv-tag', note), extra?.(id));
    item.dataset.card = id;
    item.style.setProperty('--i', i);
    if (locked?.(id)) item.classList.add('is-locked');
    return item;
  }
  function grid(ids, options, cls = '') {
    const box = make('div', 'dv-grid ' + cls, ...ids.map((id, i) => card(id, i, ids, options)));
    box.style.setProperty('--n', ids.length);
    box.dataset.count = ids.length;
    return box;
  }
  function mark() {
    for (const item of ui.root.querySelectorAll('.dv-card')) {
      const on = picked.includes(item.dataset.card), face = item.querySelector('.dv-face');
      item.classList.toggle('is-picked', on);
      if (face.hasAttribute('aria-pressed')) face.setAttribute('aria-pressed', String(on));
    }
  }
  function choose(id, limit) {
    if (limit === 1) picked = [id];
    else picked = picked.includes(id) ? picked.filter(card => card !== id) : [...picked, id].slice(-limit);
    mobile.feedback('select');
    mark();
    paintActions();
  }

  /* Partida */
  function buildBoard() {
    ui = { people: make('ul', 'dv-people'), banner: make('div', 'dv-banner'), table: make('div', 'dv-table'), actions: make('div', 'dv-actions'), hand: make('div', 'dv-hand') };
    ui.people.setAttribute('aria-label', tr('Marcador'));
    ui.banner.setAttribute('role', 'status');
    ui.root = make('div', 'dv-board', ui.people, ui.banner, ui.table, ui.actions, ui.hand);
    return ui.root;
  }

  function paintPeople(s) {
    const best = Math.max(...s.players.map(player => player.score));
    const done = s.phase === 'result' ? s.ready : s.done ?? [];
    region(ui.people, [s.phase, s.dreamer, done, s.gains, s.players.map(p => [p.id, p.name, p.score, p.online, p.moon])], () => s.players.map(player => {
      const dreaming = player.id === s.dreamer && s.phase !== 'finished', gain = s.phase === 'result' ? s.gains[player.id] : 0;
      const status = !player.online ? tr('Sin conexión') : dreaming ? tr('Sueña') : done.includes(player.id) ? tr('Listo') : '';
      const item = make('li', 'dv-person' + (dreaming ? ' is-dreamer' : '') + (done.includes(player.id) ? ' is-done' : '') + (player.online ? '' : ' is-away'),
        make('span', 'dv-person-pic', mobile.avatar(player.profile || player), dreaming ? icon(moonIcon, 'dv-person-badge') : done.includes(player.id) && make('span', 'dv-person-badge', '✓')),
        make('span', 'dv-person-name', player.id === s.me ? tr('Tú') : player.name),
        make('span', 'dv-person-score', String(player.score), best > 0 && player.score === best && make('span', 'dv-crown', '★')),
        status && make('span', 'dv-sr', status), gain ? make('span', 'dv-gain' + (gain < 0 ? ' is-loss' : ''), (gain > 0 ? '+' : '−') + Math.abs(gain)) : null);
      return item;
    }));
  }

  function outcome(s) {
    const name = isDreamer() ? null : strong(nameOf(s.dreamer));
    if (s.faded) return s.hits ? tr('Todo el mundo lo ha visto claro: el sueño se desvanece.') : tr('Nadie ha dado con la carta: el sueño se desvanece.');
    return filled(name ? tr('{hits} de {all} han entendido a {name}.') : tr('{hits} de {all} te han entendido.'), { hits: String(s.hits), all: String(s.voters), name });
  }
  function paintBanner(s) {
    const mine = isDreamer(), name = strong(nameOf(s.dreamer)), done = s.done?.includes(s.me);
    region(ui.banner, [s.phase, s.round, s.rounds, s.dreamer, s.clue, done, s.players.length], () => {
      const step = make('span', 'dv-round', tr('Sueño ') + s.round + tr(' de ') + s.rounds);
      const quote = clue => make('p', 'dv-clue' + (clue ? '' : ' is-spoken'), clueText(clue));
      const line = content => make('p', 'dv-lead', ...[content].flat());
      if (s.phase === 'dream') return [step, line(mine ? tr('Te toca soñar. Elige una carta y da una pista.') : filled(tr('{name} está buscando un sueño…'), { name })),
        make('p', 'dv-note', mine ? tr('Ni muy clara ni imposible: ganas si te entiende alguien, pero no todo el mundo.') : tr('Mientras tanto, mira bien tus cartas.'))];
      if (s.phase === 'offer') return [step, quote(s.clue), line(mine ? tr('La mesa busca cartas que se confundan con la tuya.')
        : done ? tr('Carta en la mesa. Esperando al resto…')
          : s.offers > 1 ? tr('Elige dos cartas tuyas que encajen con la pista.') : tr('Elige una carta tuya que encaje con la pista.'))];
      if (s.phase === 'vote') return [step, quote(s.clue), line(mine ? tr('La mesa está votando. ¡Cara de póquer!')
        : done ? tr('Voto guardado. Puedes cambiarlo hasta que voten todos.') : filled(tr('¿Cuál es la carta de {name}?'), { name }))];
      return [step, quote(s.clue), line(outcome(s)), s.neat && make('p', 'dv-neat', tr('Pista redonda: media mesa sí y media no. +1'))];
    });
  }

  function votersOf(s, item) {
    return make('span', 'dv-votes', ...item.votes.map(({ id, moon: full }) => {
      const player = s.players.find(p => p.id === id);
      const chip = make('span', 'dv-vote' + (full ? ' is-moon' : ''), mobile.avatar(player?.profile || player || { name: '?' }), make('span', 'dv-sr', nameOf(id)));
      chip.title = nameOf(id);
      return chip;
    }));
  }
  function paintTable(s) {
    const { phase } = s;
    region(ui.table, [phase, s.round, phase === 'result' ? s.table : s.table ?? null, phase === 'offer' && s.done, phase === 'offer' && s.mine, s.players.length], () => {
      if (phase === 'offer') {
        // Mientras eliges, el sitio es para tu mano.
        if (!s.mine.length) return null;
        const count = s.done.length * s.offers + 1;
        const pile = make('div', 'dv-pile', ...Array.from({ length: count }, (_, i) => {
          const back = icon(moonIcon, 'dv-back');
          back.style.setProperty('--i', i - (count - 1) / 2);
          back.style.setProperty('--tilt', ((i * 37) % 11 - 5) * 1.6 + 'deg');
          return back;
        }));
        pile.setAttribute('aria-hidden', 'true');
        return [pile, s.mine.length ? make('div', 'dv-mine', make('span', 'dv-label', isDreamer() ? tr('Tu sueño') : tr('Has puesto')), grid(s.mine, {}, 'dv-grid--mini')) : null];
      }
      if (phase === 'vote') {
        const own = id => s.mine.includes(id);
        return grid(s.table, isDreamer() ? { tag: id => own(id) && tr('Tu sueño') } : {
          pick: id => choose(id, 1), single: true, locked: own, tag: id => own(id) && tr('Tu carta'), label: id => own(id) ? '' : tr('Es esta')
        }, 'dv-grid--table is-dealt');
      }
      if (phase === 'result') {
        const byCard = new Map(s.table.map(item => [item.card, item]));
        return grid(s.table.map(item => item.card), {
          tag: id => byCard.get(id).owner === s.dreamer ? tr('El sueño') : byCard.get(id).owner === s.me ? tr('Tu carta') : nameOf(byCard.get(id).owner),
          extra: id => byCard.get(id).votes.length > 0 && votersOf(s, byCard.get(id))
        }, 'dv-grid--table is-reveal');
      }
      return null;
    });
    if (phase === 'result') ui.table.querySelector(`[data-card="${s.dream}"]`)?.classList.add('is-dream');
  }

  function paintHand(s) {
    const busy = s.phase === 'vote' || s.phase === 'result';
    ui.hand.hidden = busy || !s.hand.length;
    if (ui.hand.hidden) return;
    const picks = s.phase === 'dream' && isDreamer() ? 1 : s.phase === 'offer' && !isDreamer() && !s.done.includes(s.me) ? s.offers : 0;
    region(ui.hand, [s.round, s.hand, picks], () => [make('span', 'dv-label', tr('Tu mano')),
      grid(s.hand, picks ? { pick: id => choose(id, picks), single: picks === 1, label: id => picks > 1 && picked.includes(id) ? tr('Quitar') : tr('Elegir esta carta') } : {}, 'dv-grid--hand')]);
  }

  function dreamForm() {
    const field = make('input');
    Object.assign(field, { type: 'text', maxLength: clueLimit, autocomplete: 'off', value: text, enterKeyHint: 'send',
      placeholder: live() ? tr('Pista (opcional, para el álbum)') : tr('Tu pista') });
    field.setAttribute('aria-label', tr('Tu pista'));
    const go = make('button', 'primary', tr('Soñar'));
    go.type = 'submit';
    const hint = make('p', 'dv-idea');
    hint.setAttribute('role', 'status');
    let last = -1;
    const inspire = button([modeIcon('dice'), ' ' + tr('Inspírame')], () => {
      last = (last + 1 + Math.floor(Math.random() * (ideas.length - 1))) % ideas.length;
      hint.textContent = ideas[last];
    }, 'dv-quiet');
    const form = make('form', 'dv-form', field, go);
    const ready = () => { go.disabled = picked.length !== 1 || !live() && !field.value.trim(); };
    field.oninput = () => { text = field.value; ready(); };
    form.onsubmit = event => {
      event.preventDefault();
      if (picked.length !== 1) return toast(tr('Elige primero una carta de tu mano.'));
      send('dream', { card: picked[0], text: field.value.trim() });
    };
    form.ready = ready;
    return [live() && make('p', 'dv-note', tr('Di la pista en voz alta. Si la escribes, se guardará en el álbum.')), form, make('div', 'dv-inspire', inspire, hint)];
  }
  function paintActions() {
    const s = state, { phase } = s, mine = isDreamer(), done = s.done?.includes(s.me);
    // Solo se mira quién falta cuando ya has jugado: así el botón no se rehace bajo el dedo.
    const missing = (mine || done) && s.done && s.players.filter(player => player.id !== s.dreamer && !s.done.includes(player.id));
    const ready = !!s.ready?.includes(s.me);
    const canHurry = s.host === s.me && missing && missing.length > 0 && s.done.length >= (phase === 'offer' ? 2 : 1);
    region(ui.actions, [phase, s.round, mine, done, s.vote, canHurry, missing && missing.map(player => player.name), ready, me().moon, s.offers], () => {
      const wait = missing && missing.length ? make('p', 'dv-note', tr('Faltan: ') + missing.map(player => player.id === s.me ? tr('tú') : player.name).join(', ')) : null;
      const hurry = canHurry && button(phase === 'offer' ? tr('Destapar sin esperar') : tr('Contar votos sin esperar'), () => send('hurry'), 'dv-quiet');
      if (phase === 'dream') return mine ? dreamForm() : null;
      if (phase === 'offer') {
        if (mine) return [wait, hurry];
        if (done) return [wait, make('div', 'dv-row', button(tr('Cambiar mi carta'), () => send('takeBack'), 'dv-quiet'), hurry)];
        return button('', () => send('offer', { cards: picked }), 'primary dv-main');
      }
      if (phase === 'vote') {
        if (mine) return [wait, hurry];
        const full = me().moon && button([icon(moonIcon, 'dv-moon-icon'), make('span', '', strong(tr('Luna llena')), make('small', '', '+2 / −1'))], () => {
          moon = !moon;
          full.setAttribute('aria-pressed', String(moon));
          tip.hidden = !moon;
          mobile.feedback('select');
          paintMain();
        }, 'dv-moon');
        const tip = make('p', 'dv-note', tr('Una vez por partida: +2 si aciertas, −1 si fallas.'));
        tip.setAttribute('role', 'status');
        tip.hidden = !moon;
        full && full.setAttribute('aria-pressed', String(moon));
        return [tip, make('div', 'dv-cast', full, button('', () => send('vote', { card: picked[0], moon }), 'primary dv-main')), done && wait, hurry];
      }
      const last = s.round === s.rounds;
      const bar = make('span', 'dv-timer');
      bar.style.setProperty('--from', s.left / s.wait);
      bar.style.setProperty('--left', s.left + 'ms');
      return [make('div', 'dv-row', button([ready ? tr('Esperando al resto…') : last ? tr('Ver el álbum') : tr('Siguiente sueño'), bar], () => send('ready'), 'primary dv-main', ready),
        s.host === s.me && ready && button(tr('Seguir sin esperar'), () => send('go'), 'dv-quiet'))];
    });
    paintMain();
  }
  function paintMain() {
    const s = state;
    ui.actions.querySelector('.dv-form')?.ready();
    const main = ui.actions.querySelector('.dv-main');
    if (!main || s.phase === 'result') return;
    if (s.phase === 'offer') {
      main.disabled = picked.length !== s.offers;
      main.textContent = s.offers > 1 ? tr('Poner en la mesa ') + picked.length + '/' + s.offers : tr('Poner en la mesa');
    } else {
      const same = s.vote && s.vote.card === picked[0] && s.vote.moon === moon;
      main.disabled = !picked.length || !!same;
      main.textContent = same ? tr('Voto guardado') : s.vote ? tr('Cambiar mi voto') : tr('Es esta');
    }
  }

  /* Final: podio y álbum */
  function finale(s) {
    const ranking = [...s.players].sort((a, b) => b.score - a.score), best = ranking[0].score;
    const champions = best > 0 ? ranking.filter(player => player.score === best) : [];
    const names = champions.length === 1 && champions[0].id === s.me ? tr('Tú') : champions.map(player => player.name).join(' · ');
    const album = s.album.map(item => item.card);
    const podium = make('ol', 'dv-podium', ...ranking.map((player, i) => {
      const row = make('li', player.score === best && best > 0 ? 'is-best' : '', make('span', 'dv-place', String(ranking.findIndex(other => other.score === player.score) + 1)),
        mobile.avatar(player.profile || player), strong(player.id === s.me ? player.name + tr(' (tú)') : player.name), make('b', '', String(player.score)));
      row.style.setProperty('--i', i);
      return row;
    }));
    const trick = s.trick && make('section', 'dv-trick', button(picture(s.trick.card), () => view([s.trick.card], s.trick.card), 'dv-face'),
      make('div', '', make('span', 'dv-label', tr('El mejor engaño')), make('p', '', ...filled(tr('Con esta carta, {name} se llevó {count} votos para la pista {clue}.'),
        { name: strong(s.trick.by), count: String(s.trick.count), clue: clueText(s.trick.clue) }))));
    const pages = s.album.map((item, i) => {
      const page = make('figure', 'dv-page', button(picture(item.card), () => view(album, item.card), 'dv-face'),
        make('figcaption', '', strong(clueText(item.clue)), make('span', '', item.by), make('small', '', filled(tr('La vieron {hits} de {all}'), { hits: String(item.hits), all: String(item.voters) }).join(''))));
      page.style.setProperty('--i', i);
      return page;
    });
    return make('div', 'dv-finale',
      make('header', 'dv-finale-head', icon(moonIcon, 'dv-finale-moon'), make('h2', '', !champions.length ? tr('Fin de la partida') : names),
        make('p', 'dv-note', !champions.length ? tr('Esta noche no ha soñado nadie.') : champions.length > 1 ? tr('comparten la mejor noche') : champions[0].id === s.me ? tr('has tenido la mejor noche') : tr('ha tenido la mejor noche'))),
      podium, trick, pages.length > 0 && make('section', 'dv-album', make('h3', '', tr('Álbum de sueños')), make('div', 'dv-pages', ...pages)));
  }

  // Al cambiar de fase, la mesa vuelve a la vista si se había quedado fuera de la pantalla.
  function reveal() {
    const { top } = ui.root.getBoundingClientRect();
    if (top < 40 || top > innerHeight / 2) ui.root.scrollIntoView({ block: 'start', behavior: still() ? 'instant' : 'smooth' });
  }

  function render(s) {
    state = s;
    document.getElementById('game-status').textContent = '';
    if (s.phase === 'finished') {
      viewer?.open && stage && viewer.close();
      ui = stage = null;
      showScene('dv-end:' + s.match, () => finale(s));
      return [];
    }
    showScene('dv:' + s.match, buildBoard);
    const now = [s.match, s.round, s.phase].join(':');
    if (now !== stage) {
      stage = now;
      viewer?.close();
      reveal();
      picked = s.vote ? [s.vote.card] : [];
      moon = !!s.vote?.moon;
      if (s.phase !== 'dream') text = '';
      preload();
    }
    // Una carta que ya no está en la mano (porque se ha jugado o devuelto) no puede seguir marcada.
    if (s.phase !== 'vote') picked = picked.filter(id => s.hand.includes(id)).slice(-s.offers);
    ui.root.dataset.phase = s.phase;
    paintPeople(s);
    paintBanner(s);
    paintTable(s);
    paintHand(s);
    paintActions();
    mark();
    return [];
  }

  return { lobby, render };
}
