import { tr } from '../mobile-utils.js';
import { categories, categoryIds, maxHints, roundOptions } from './categories.js';

const make = (tag, cls, text) => {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text !== undefined && text !== null) item.textContent = text;
  return item;
};
const motion = () => !matchMedia('(prefers-reduced-motion: reduce)').matches;
const answerLabels = { yes: tr('Sí'), no: tr('No'), maybe: tr('A veces') };
const answerMarks = { yes: '✓', no: '✕', maybe: '≈' };
const presets = [
  [tr('Todo'), categoryIds],
  [tr('Personas reales'), categoryIds.filter(id => categories[id].real)],
  [tr('Ficción'), categoryIds.filter(id => !categories[id].real)]
];

function button(label, onClick, cls = '', disabled = false) {
  const item = make('button', cls, label);
  item.type = 'button';
  item.disabled = disabled;
  item.onclick = onClick;
  return item;
}

function tint(item, cat) {
  item.style.setProperty('--fz-color', categories[cat]?.color || '#dcfa86');
  return item;
}

function badge(cat) {
  const info = categories[cat];
  const tag = tint(make('span', 'fz-tag'), cat);
  tag.append(make('span', '', info.icon), make('span', '', info.short));
  return tag;
}

// Medallón del personaje: emoji sobre anillos del color de su categoría. Sin fotos ni retratos.
function medallion(character, size = '') {
  const disc = tint(make('span', 'fz-medal ' + size), character?.cat);
  disc.setAttribute('aria-hidden', 'true');
  disc.append(make('span', 'fz-medal-ring'), make('span', 'fz-medal-face', character ? character.emoji : '?'));
  return disc;
}

export function createFrentazo({ send, showScene, person, toast }) {
  let dialog, focusMemory = null, dealt = '', lastSeen = '', drafts = { ask: '', guess: '' };

  function info(character, owner) {
    dialog?.remove();
    dialog = tint(make('dialog', 'fz-info'), character.cat);
    const card = make('div', 'fz-info-card');
    const close = button('×', () => dialog.close(), 'fz-info-close');
    close.setAttribute('aria-label', tr('Cerrar'));
    const link = make('a', 'fz-wiki', tr('Ver en Wikipedia') + ' ↗');
    link.href = character.wiki;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    card.append(close, medallion(character, 'fz-medal--big'), badge(character.cat), make('h2', '', character.name),
      make('p', 'fz-info-owner', owner ? tr('Lo lleva ') + owner : ''), make('p', 'fz-info-desc', character.desc), link,
      make('small', '', tr('Las fotos y la biografía completa están en Wikipedia.')));
    dialog.append(card);
    dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
    dialog.addEventListener('close', () => dialog.remove());
    document.body.append(dialog);
    dialog.showModal();
  }

  function lobby(s) {
    const host = s.host === s.me;
    const { settings, counts = {} } = s;
    const panel = make('section', 'fz-setup game-panel');
    const apply = patch => send('configure', { ...settings, ...patch });
    const total = settings.categories.reduce((sum, id) => sum + (counts[id] || 0), 0);
    panel.append(make('h2', '', tr('¿A quién vais a adivinar?')),
      make('p', 'fz-note', host ? tr('Elige los tipos de personaje. Se reparten sin repetir.') : tr('Quien ha creado la sala elige los personajes.')));
    const quick = make('div', 'fz-presets');
    for (const [label, ids] of presets) {
      const same = ids.length === settings.categories.length && ids.every(id => settings.categories.includes(id));
      const item = button(label, () => apply({ categories: ids }), 'fz-preset', !host);
      item.setAttribute('aria-pressed', String(same));
      quick.append(item);
    }
    const grid = make('div', 'fz-cats');
    for (const id of categoryIds) {
      const on = settings.categories.includes(id);
      const item = tint(button('', () => {
        const next = on ? settings.categories.filter(c => c !== id) : [...settings.categories, id];
        if (!next.length) return toast(tr('Elige al menos un tipo de personaje.'));
        apply({ categories: next });
      }, 'fz-cat', !host), id);
      item.setAttribute('aria-pressed', String(on));
      item.append(make('span', 'fz-cat-icon', categories[id].icon), make('strong', '', categories[id].label),
        make('small', '', (counts[id] || 0) + tr(' personajes')));
      grid.append(item);
    }
    const rounds = make('div', 'fz-rounds');
    rounds.setAttribute('role', 'group');
    rounds.setAttribute('aria-label', tr('Rondas'));
    rounds.append(make('span', '', tr('Rondas')));
    for (const n of roundOptions) {
      const item = button(String(n), () => apply({ rounds: n }), 'fz-round', !host);
      item.setAttribute('aria-pressed', String(settings.rounds === n));
      rounds.append(item);
    }
    panel.append(quick, grid, rounds, make('p', 'fz-total', total + tr(' personajes en juego')));
    return panel;
  }

  function lastText(s) {
    const { last } = s;
    if (!last) return '';
    const who = person(s, last.by);
    if (last.by === s.me) {
      switch (last.type) {
        case 'ask': return tr('Preguntas a la mesa.');
        case 'solved': return '🎉 ' + tr('¡Has acertado! Eras ') + last.text + ' (+' + last.points + ')';
        case 'miss': return '💥 ' + tr('Has dicho «') + last.text + tr('» y no es.');
        case 'hint': return '💡 ' + tr('Has pedido una pista.');
        case 'pass': return tr('Pasas el turno.');
        case 'giveup': return '🏳️ ' + tr('Te has rendido. Eras ') + last.text + '.';
        case 'skip': return tr('Has perdido el turno.');
      }
    }
    switch (last.type) {
      case 'deal': return tr('¡Cartas repartidas! Empieza ') + (s.actor === s.me ? tr('tú') : person(s, s.actor)) + '.';
      case 'ask': return who + tr(' pregunta a la mesa.');
      case 'solved': return '🎉 ' + who + tr(' ha acertado: ') + last.text + ' (+' + last.points + ')';
      case 'miss': return '💥 ' + who + tr(' ha dicho «') + last.text + tr('» y no es.');
      case 'hint': return '💡 ' + who + tr(' ha pedido una pista.');
      case 'pass': return who + tr(' pasa el turno.');
      case 'giveup': return '🏳️ ' + who + tr(' se rinde. Era ') + last.text + '.';
      case 'skip': return who + tr(' pierde el turno.');
      default: return '';
    }
  }

  function field(kind, placeholder, limit) {
    const input = make('input');
    input.maxLength = limit;
    input.autocomplete = 'off';
    input.spellcheck = false;
    input.placeholder = placeholder;
    input.setAttribute('aria-label', placeholder);
    input.dataset.fzField = kind;
    input.value = drafts[kind];
    input.oninput = () => { drafts[kind] = input.value; };
    return input;
  }

  function tally(s, question) {
    const row = make('div', 'fz-tally');
    for (const value of ['yes', 'no', 'maybe']) {
      const names = Object.entries(question.answers).filter(([, v]) => v === value).map(([id]) => person(s, id));
      const chip = make('span', 'fz-chip fz-chip--' + value);
      chip.append(make('b', '', answerMarks[value] + ' ' + answerLabels[value] + ' · ' + names.length));
      if (names.length) chip.append(make('small', '', names.join(', ')));
      row.append(chip);
    }
    return row;
  }

  function myTurn(s) {
    const panel = make('section', 'fz-turn fz-turn--mine');
    panel.append(make('h2', '', tr('¡Te toca!')));
    const { question } = s;
    if (question) {
      panel.append(make('p', 'fz-question', question.text ? '«' + question.text + '»' : tr('Pregunta en voz alta')), tally(s, question));
      const votes = Object.values(question.answers);
      const yes = votes.filter(v => v === 'yes').length, no = votes.filter(v => v === 'no').length;
      if (votes.length && !s.canAsk) panel.append(make('p', 'fz-note fz-note--no', yes === no
        ? tr('Empate. Ahora adivina o pasa el turno.') : tr('Gana el no. Ahora adivina o pasa el turno.')));
      else if (s.canAsk) panel.append(make('p', 'fz-note fz-note--yes', tr('¡Gana el sí! Puedes seguir preguntando.')));
      else panel.append(make('p', 'fz-note', tr('Esperando respuestas…')));
    }
    if (s.canAsk) {
      const form = make('form', 'fz-form');
      const input = field('ask', tr('¿Soy una persona real?'), 90);
      const submit = make('button', 'secondary', question ? tr('Otra pregunta') : tr('Preguntar'));
      submit.type = 'submit';
      form.append(input, submit);
      form.onsubmit = event => {
        event.preventDefault();
        send('ask', { text: input.value.trim() }, () => { drafts.ask = ''; });
      };
      panel.append(make('small', 'fz-help', tr('Escríbela o hazla en voz alta y pulsa Preguntar.')), form);
    }
    const guess = make('form', 'fz-form fz-form--guess');
    const input = field('guess', tr('¿Quién eres?'), 60);
    const submit = make('button', 'primary', tr('¡Lo tengo!'));
    submit.type = 'submit';
    guess.append(input, submit);
    guess.onsubmit = event => {
      event.preventDefault();
      if (!input.value.trim()) return input.focus();
      send('guess', { text: input.value }, () => { drafts.guess = ''; });
    };
    panel.append(guess, button(tr('Pasar turno'), () => send('pass'), 'fz-link'));
    return panel;
  }

  function theirTurn(s) {
    const panel = make('section', 'fz-turn');
    const target = s.cards.find(card => card.id === s.actor)?.character;
    const heading = make('div', 'fz-turn-head');
    if (target) heading.append(medallion(target, 'fz-medal--small'));
    const text = make('div');
    text.append(make('h2', '', tr('Turno de ') + person(s, s.actor)));
    if (target) text.append(make('p', 'fz-note', tr('Su personaje: ') + target.name));
    heading.append(text);
    panel.append(heading);
    const { question } = s;
    if (!question) {
      panel.append(make('p', 'fz-waiting', tr('Esperando su pregunta…')));
      return panel;
    }
    panel.append(make('p', 'fz-question', question.text ? '«' + question.text + '»' : tr('Pregunta en voz alta. Escucha y responde.')));
    const mine = question.answers[s.me];
    const buttons = make('div', 'fz-answers');
    for (const value of ['yes', 'no', 'maybe']) {
      const item = button('', () => send('answer', { q: question.id, value }), 'fz-answer fz-answer--' + value);
      item.append(make('span', '', answerMarks[value]), make('strong', '', answerLabels[value]));
      item.setAttribute('aria-pressed', String(mine === value));
      buttons.append(item);
    }
    panel.append(buttons, tally(s, question));
    return panel;
  }

  function myCard(s) {
    const mine = s.cards.find(card => card.id === s.me);
    const revealed = !s.secret;
    const card = make('article', 'fz-me' + (revealed ? ' fz-me--revealed' : ''));
    if (mine?.character) tint(card, mine.character.cat);
    else if (s.secret) tint(card, s.secret.cat);
    const inner = make('div', 'fz-me-inner');
    const front = make('div', 'fz-me-face fz-me-front');
    front.append(make('span', 'fz-me-label', tr('Tu personaje')), make('span', 'fz-me-mark', '?'));
    if (s.secret) front.append(badge(s.secret.cat));
    const back = make('div', 'fz-me-face fz-me-back');
    if (mine?.character) {
      back.append(make('span', 'fz-me-label', tr('Eras…')), medallion(mine.character, 'fz-medal--big'),
        make('strong', 'fz-me-name', mine.character.name),
        make('span', 'fz-me-result', mine.done?.gaveUp ? tr('Te has rendido') : mine.done ? '+' + mine.done.points + tr(' puntos') : tr('Sin adivinar')));
      back.onclick = () => info(mine.character);
    }
    inner.append(front, back);
    card.append(inner);
    const tools = make('div', 'fz-me-tools');
    if (s.secret) {
      const hints = make('ol', 'fz-hints');
      s.secret.hints.forEach(hint => hints.append(make('li', '', hint)));
      if (s.secret.hints.length) tools.append(hints);
      tools.append(button('💡 ' + tr('Pista') + ' (' + s.secret.hints.length + '/' + maxHints + ') · −1', () => send('hint'), 'fz-hint', !s.secret.canHint),
        button(tr('Me rindo'), async () => {
          if (await window.mobile.ask({ title: tr('¿Te rindes?'), message: tr('Verás tu personaje y no sumarás puntos esta ronda.'),
            accept: tr('Me rindo'), cancel: tr('Seguir jugando') })) send('giveUp');
        }, 'fz-link'));
    }
    return [card, tools];
  }

  function table(s, includeMe) {
    const grid = make('div', 'fz-grid');
    const order = s.order?.length ? s.order : s.cards.map(card => card.id);
    const items = order.map(id => s.cards.find(card => card.id === id)).filter(Boolean);
    items.forEach((card, index) => {
      if (!includeMe && card.id === s.me) return;
      const { character } = card;
      const item = button('', () => character && info(character, card.id === s.me ? tr('tú') : person(s, card.id)), 'fz-card');
      if (character) tint(item, character.cat);
      item.style.setProperty('--fz-i', String(index));
      if (card.id === s.actor) item.classList.add('fz-card--active');
      if (card.done) item.classList.add(card.done.gaveUp ? 'fz-card--out' : 'fz-card--done');
      const owner = make('span', 'fz-card-owner', card.id === s.me ? tr('Tú') : person(s, card.id));
      const name = make('strong', 'fz-card-name', character?.name || '?');
      const meta = make('span', 'fz-card-meta');
      if (card.done && !card.done.gaveUp) meta.append(make('b', 'fz-pill fz-pill--win', '✓ +' + card.done.points));
      else if (card.done) meta.append(make('b', 'fz-pill', '🏳️'));
      else if (card.id === s.actor) meta.append(make('b', 'fz-pill fz-pill--turn', tr('Pregunta')));
      if (card.hints) meta.append(make('b', 'fz-pill', '💡 ' + card.hints));
      item.append(owner, medallion(character), name, character ? badge(character.cat) : make('span'), meta);
      item.setAttribute('aria-label', (card.id === s.me ? tr('Tú') : person(s, card.id)) + ': ' + (character?.name || '?'));
      grid.append(item);
    });
    return grid;
  }

  function scoreboard(s) {
    const board = make('section', 'fz-scores game-panel');
    board.append(make('h2', '', s.phase === 'finished' ? tr('Clasificación final') : tr('Fin de la ronda ') + s.round));
    const list = make('ol');
    const rows = [...s.players].sort((a, b) => (b.score ?? 0) - (a.score ?? 0));
    const top = rows[0]?.score ?? 0;
    rows.forEach(player => {
      const card = s.cards.find(item => item.id === player.id);
      const row = make('li', top > 0 && player.score === top ? 'fz-lead' : '');
      const who = make('span', 'fz-score-who');
      who.append(make('strong', '', player.id === s.me ? player.name + tr(' (tú)') : player.name),
        make('small', '', (card?.character?.emoji || '') + ' ' + (card?.character?.name || '')));
      const round = card?.done?.gaveUp ? '🏳️' : card?.done ? '+' + card.done.points : '0';
      row.append(make('span', 'fz-score-medal', top > 0 && player.score === top ? '👑' : '·'), who,
        make('span', 'fz-score-round', round), make('b', '', (player.score ?? 0) + tr(' pts')));
      list.append(row);
    });
    board.append(list);
    return board;
  }

  function build(s) {
    const board = make('section', 'fz-board');
    const dealKey = [s.match, s.round].join(':');
    if (dealKey !== dealt) {
      dealt = dealKey;
      if (motion()) board.classList.add('fz-deal');
    }
    const message = lastText(s);
    const banner = make('div', 'fz-banner', message);
    banner.setAttribute('role', 'status');
    const seen = JSON.stringify([dealKey, s.last]);
    if (seen !== lastSeen) {
      lastSeen = seen;
      banner.classList.add('fz-banner--new');
      if (s.last?.type === 'solved') window.mobile.feedback(s.last.by === s.me ? 'win' : 'ah-hit');
      else if (s.last?.type === 'miss') window.mobile.feedback('ah-miss');
    }
    if (message) board.append(banner);
    const live = s.phase === 'play';
    const stage = make('div', 'fz-stage');
    const side = make('div', 'fz-side');
    side.append(...myCard(s));
    const main = make('div', 'fz-main');
    main.append(live ? s.actor === s.me ? myTurn(s) : theirTurn(s) : scoreboard(s));
    if (live && s.host === s.me && s.actor !== s.me) {
      const actor = s.players.find(p => p.id === s.actor);
      if (actor && !actor.online) main.append(button(tr('Saltar el turno de ') + actor.name, () => send('skip'), 'fz-link fz-skip'));
    }
    main.append(make('h3', 'fz-section', live ? tr('La mesa') : tr('Todos los personajes')), table(s, !live));
    stage.append(side, main);
    board.append(stage);
    return board;
  }

  function render(s) {
    const active = document.activeElement;
    focusMemory = active?.dataset?.fzField ? [active.dataset.fzField, active.selectionStart, active.selectionEnd] : null;
    const status = document.getElementById('game-status');
    const label = tr('Ronda ') + s.round + '/' + s.rounds + (s.phase === 'play' && s.actor
      ? ' · ' + (s.actor === s.me ? tr('Tu turno') : tr('Turno de ') + person(s, s.actor)) : '');
    if (status.textContent !== label) status.textContent = label;
    const key = JSON.stringify([s.match, s.round, s.phase, s.actor, s.last, s.question, s.canAsk, s.secret,
      s.cards.map(card => [card.done, card.hints]), s.players.map(p => [p.online, p.score]), s.host]);
    showScene('fz:' + key, () => build(s));
    if (focusMemory) {
      const [kind, start, end] = focusMemory;
      const input = document.querySelector(`[data-fz-field="${kind}"]`);
      if (input && document.activeElement !== input) {
        input.focus({ preventScroll: true });
        input.setSelectionRange(start, end);
      }
    }
    if (s.phase === 'result' && s.host === s.me) {
      const next = make('button', 'primary', tr('Siguiente ronda'));
      next.type = 'button';
      next.onclick = () => send('next');
      return [next];
    }
    return [];
  }

  return { lobby, render };
}
