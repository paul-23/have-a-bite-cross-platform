// Temporadas: cuándo empiezan y terminan, qué retos piden y qué premio dan. El cambio llega al momento a todos los lobbies.
import { challengeTypes, editionAt, gifts, seasonAt } from '../rewards.js';
import { challengeText, paintSeason } from '../seasons.js';
import { h, icon, tr, fill, count, lang, skeleton, failure, action, field, toggle } from './kit.js';

const dayMs = 86_400_000;
const today = () => new Date().toISOString().slice(0, 10);
const shift = (day, days) => new Date(Date.parse(day) + days * dayMs).toISOString().slice(0, 10);

export function seasonsCard({ api, mobile, title, gameIds, toast, confirm }) {
  let seasons = [], counts = {}, draft = null, original = null, ready = false;
  const short = day => new Intl.DateTimeFormat(lang(), { day: 'numeric', month: 'short', year: day.slice(0, 4) === today().slice(0, 4) ? undefined : 'numeric', timeZone: 'UTC' }).format(new Date(day));
  const list = h('ol.adm-seasons', h('li', skeleton(2)));
  const create = action(tr('Nueva temporada'), () => edit({
    id: 's-' + Date.now().toString(36), name: '', gift: Object.keys(gifts).find(id => !seasons.some(season => season.gift === id)) || 'party',
    from: today(), to: shift(today(), 14), yearly: false, active: true, challenges: [{ type: 'variety', target: 3 }]
  }, null), { glyph: 'plus' });
  const node = h('section.adm-card', h('div.adm-card-head', h('h3', tr('Temporadas y retos')), create),
    h('p.adm-help', tr('Quien completa todos los retos de una temporada gana su avatar, su marco y su fondo. Los cambios se ven al momento.')), list);

  const prize = (gift, tag = 'span') => {
    const { avatar, style } = gifts[gift];
    return h(tag + '.adm-prize', mobile.avatar({ avatar, frame: style, backdrop: style }));
  };
  // De una temporada que se repite se enseña la edición en marcha o la siguiente, no la primera.
  const shown = season => ({ ...season, ...(({ from, to } = season) => ({ from, to }))(editionAt(season, new Date(), true) ?? season) });

  function status(season) {
    const { from, to } = shown(season), day = today();
    if (!season.active) return h('span.adm-chip', tr('En pausa'));
    if (seasonAt(new Date(), seasons)?.id === season.id) return h('span.adm-chip.is-live', h('i'), tr('En marcha'));
    if (to < day) return h('span.adm-chip', tr('Terminada'));
    const left = Math.round((Date.parse(from) - Date.parse(day)) / dayMs);
    return h('span.adm-chip.is-name', left === 1 ? tr('Empieza mañana') : fill('Faltan {n} días', { n: count(left) }));
  }

  function row(season) {
    const { from, to } = shown(season), { players = 0, winners = 0 } = counts[season.id] || {};
    return h('li.adm-season' + (season.active ? '' : '.is-off'), h('button.adm-season-head', { type: 'button', 'aria-expanded': 'false', onclick: () => edit(shown(season), season) },
      prize(season.gift), h('span', h('span.adm-season-name', h('strong', tr(season.name)), status(season)),
        h('small', short(from) + ' – ' + short(to) + (season.yearly ? ' · ' + tr('cada año') : '')),
        h('small', season.challenges.map(item => challengeText(item, title)).join(' · ')),
        players > 0 && h('small', fill('{n} participan · {m} con premio', { n: count(players), m: count(winners) }))),
      icon('arrow')));
  }
  function paint() {
    const order = [...seasons].sort((a, b) => (b.active - a.active) || shown(a).from.localeCompare(shown(b).from));
    list.replaceChildren(...order.map(season => draft?.id === season.id ? editor() : row(season)));
    if (draft && !original) list.prepend(editor());
    create.hidden = !!draft;
  }
  function edit(next, source) {
    draft = structuredClone(next);
    original = source;
    paint();
    const form = list.querySelector('form');
    form.parentElement.scrollIntoView({ block: 'start', behavior: 'smooth' });
    if (!source) form.querySelector('input').focus({ preventScroll: true });
  }
  function close() {
    draft = original = null;
    paint();
  }
  async function save(next, message) {
    try {
      ({ seasons, counts } = await api('/seasons', 'PUT', { seasons: next }));
      close();
      toast(message);
    } catch (error) {
      toast(error.message, 'error');
    }
  }

  function editor() {
    const preview = h('aside.hab-season'), challenges = h('div.adm-challenges'), item = h('li.adm-season.is-editing');
    // La vista previa se dibuja con lo que haya escrito, aunque aún falte algo.
    const show = () => paintSeason(preview, { ...draft, id: draft.gift, name: draft.name || tr('Nueva temporada'), to: draft.to || today() },
      draft.challenges.map((challenge, i) => ({ ...challenge, target: challenge.target || 1, value: i ? 0 : Math.floor((challenge.target || 1) / 2) })), { title, note: tr('Premio: avatar, marco y fondo.') });
    const set = (key, read = input => input.value) => event => {
      draft[key] = read(event.target);
      show();
    };
    const name = h('input.adm-input', { type: 'text', maxLength: 40, required: true, value: tr(draft.name), placeholder: tr('Ej.: Semana de los piques'), oninput: set('name') });
    const from = h('input.adm-input', { type: 'date', required: true, value: draft.from, onchange: set('from') });
    const to = h('input.adm-input', { type: 'date', required: true, value: draft.to, onchange: set('to') });
    const prizes = h('div.adm-prizes', { role: 'radiogroup', 'aria-label': tr('Premio') }, Object.entries(gifts).map(([id, gift]) => {
      const option = prize(id, 'button');
      Object.assign(option, { type: 'button', title: tr(gift.name) });
      option.setAttribute('role', 'radio');
      option.setAttribute('aria-label', tr(gift.name));
      option.setAttribute('aria-checked', String(draft.gift === id));
      option.addEventListener('click', () => {
        draft.gift = id;
        for (const other of prizes.children) other.setAttribute('aria-checked', String(other === option));
        show();
      });
      return option;
    }));
    function paintChallenges() {
      challenges.replaceChildren(...draft.challenges.map((challenge, i) => {
        const change = (key, value) => {
          challenge[key] = value;
          show();
        };
        const target = h('input.adm-input', { type: 'number', min: 1, max: 500, required: true, inputMode: 'numeric', value: challenge.target, 'aria-label': tr('Cuántas'), oninput: event => change('target', Number(event.target.value)) });
        const type = h('select.adm-select', { 'aria-label': tr('Tipo de reto'), onchange: event => {
          challenge.type = event.target.value;
          if (challenge.type === 'variety') delete challenge.game;
          paintChallenges();
          show();
        } }, Object.entries(challengeTypes).map(([id, [label]]) => new Option(tr(label), id, false, id === challenge.type)));
        const game = challenge.type !== 'variety' && h('select.adm-select', { 'aria-label': tr('Juego'), onchange: event => change('game', event.target.value) },
          new Option(tr('En cualquier juego'), ''), gameIds.map(id => new Option(title(id), id, false, id === challenge.game)));
        return h('div.adm-challenge', target, type, h('button.adm-icon-button', { type: 'button', 'aria-label': tr('Quitar reto'), title: tr('Quitar reto'), disabled: draft.challenges.length === 1, onclick: () => {
          draft.challenges.splice(i, 1);
          paintChallenges();
          show();
        } }, icon('trash')), game);
      }));
      add.hidden = draft.challenges.length >= 6;
    }
    const add = action(tr('Añadir reto'), () => {
      const used = new Set(draft.challenges.map(challenge => challenge.type));
      draft.challenges.push({ type: ['variety', 'play', 'win'].find(type => !used.has(type)) || 'win', target: used.has('play') ? 3 : 5 });
      paintChallenges();
      show();
    }, { glyph: 'plus' });
    const form = h('form', { onsubmit: event => {
      event.preventDefault();
      const next = { ...draft, name: original && draft.name === tr(original.name) ? original.name : draft.name };
      // Sin tocar las fechas, una temporada anual conserva las de su primera edición.
      if (original && draft.from === shown(original).from && draft.to === shown(original).to) Object.assign(next, { from: original.from, to: original.to });
      void save(original ? seasons.map(season => season.id === next.id ? next : season) : [...seasons, next], tr('Temporada guardada para todo el mundo.'));
    } },
    field(tr('Nombre'), name),
    h('div.adm-dates', field(tr('Empieza'), from), field(tr('Termina'), to)),
    h('div.adm-toggles', toggle(tr('Se repite cada año'), draft.yearly, value => { draft.yearly = value; }), toggle(tr('Activa'), draft.active, value => { draft.active = value; })),
    h('div.adm-field', h('span.adm-label', tr('Retos')), challenges, add),
    h('div.adm-field', h('span.adm-label', tr('Premio')), prizes),
    h('div.adm-field', h('span.adm-label', tr('Así se verá en el lobby')), preview),
    h('div.adm-actions', h('button.adm-button.is-primary', { type: 'submit' }, icon('check'), h('span', tr('Guardar'))), action(tr('Cancelar'), close),
      original && action(tr('Eliminar'), async () => {
        if (!await confirm({ title: tr('¿Eliminar esta temporada?'), message: tr('Desaparece del lobby. Quien ya ganó su premio lo conserva.'), accept: tr('Eliminar'), danger: true })) return;
        await save(seasons.filter(season => season.id !== draft.id), tr('Temporada eliminada.'));
      }, { kind: 'is-danger', glyph: 'trash' })));
    paintChallenges();
    show();
    item.append(form);
    return item;
  }

  return {
    node,
    // Mientras se edita no se vuelve a pedir: no debe perderse lo escrito.
    async load() {
      if (draft) return;
      try {
        ({ seasons, counts } = await api('/seasons'));
        ready = true;
        if (!draft) paint();
      } catch (error) {
        if (!ready) list.replaceChildren(h('li', failure(error, () => this.load())));
      }
    }
  };
}
