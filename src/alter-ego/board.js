import { tr } from '../mobile-utils.js';
import { cheer } from '../party/cheer.js';
import { categories, categoryIds, maxHints, playModes, roundOptions } from './categories.js';
import { closeButton, openDialog, openWiki } from './wiki.js';

const make = (tag, cls, ...children) => {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  item.append(...children.filter(child => child || child === 0));
  return item;
};
const answerLabels = { yes: tr('Sí'), no: tr('No'), maybe: tr('A veces') };
const answerMarks = { yes: '✓', no: '✕', maybe: '≈' };
const modeInfo = {
  online: ['🌐', tr('Online'), tr('Cada uno desde su casa. La app lleva los turnos y las preguntas.')],
  live: ['🛋️', tr('En persona'), tr('Todos juntos. Habláis en voz alta y solo apuntáis quién acierta.')]
};
const presets = [
  [tr('Todo'), categoryIds],
  [tr('Personas reales'), categoryIds.filter(id => categories[id].real)],
  [tr('Ficción'), categoryIds.filter(id => !categories[id].real)]
];

function button(content, onClick, cls = '', disabled = false) {
  const item = make('button', cls, ...[content].flat());
  item.type = 'button';
  item.disabled = disabled;
  item.onclick = onClick;
  return item;
}
function tint(item, cat) {
  item.style.setProperty('--ae-color', categories[cat]?.color || 'var(--accent)');
  return item;
}
function badge(cat) {
  const { icon, short } = categories[cat];
  return tint(make('span', 'ae-tag', make('span', '', icon), short), cat);
}
// Medallón del personaje: emoji sobre anillos del color de su categoría.
function medallion(character, size = '') {
  const disc = tint(make('span', 'ae-medal ' + size, make('span', 'ae-medal-ring'), make('span', 'ae-medal-face', character.emoji)), character.cat);
  disc.setAttribute('aria-hidden', 'true');
  return disc;
}
// El interrogante es un dibujo, no una letra: con texto recortado, algunos navegadores cortaban los bordes.
let marks = 0;
function questionMark() {
  const box = make('span', 'ae-mark');
  const id = 'ae-mark-' + ++marks;
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `<svg viewBox="0 0 100 130"><defs><linearGradient id="${id}" x1="20" y1="8" x2="80" y2="122" gradientUnits="userSpaceOnUse">
    <stop stop-color="#fff"/><stop offset=".5" stop-color="var(--ae-color)"/><stop offset="1" stop-color="#8af0ff"/></linearGradient></defs>
    <g fill="none" stroke="url(#${id})" stroke-width="19" stroke-linecap="round" stroke-linejoin="round">
    <path d="M22 40C22 21 34 12 50 12s28 10 28 26c0 22-28 23-28 46"/><path d="M50 114h.01"/></g></svg>`;
  return box;
}

// Cada zona de la mesa se rehace solo si cambia lo que muestra: así ni las animaciones ni lo que se escribe se cortan.
const painted = new WeakMap();
function region(node, key, build) {
  const next = JSON.stringify(key);
  if (painted.get(node) === next) return false;
  painted.set(node, next);
  node.replaceChildren(...[build()].flat().filter(Boolean));
  return true;
}

export function createAlterEgo({ send, showScene, person, toast }) {
  const mobile = window.mobile;
  const drafts = { ask: '', guess: '' };
  let ui, setup, state, seen, voteTimer;

  const isMe = id => id === state.me;
  const who = id => isMe(id) ? tr('Tú') : person(state, id);
  const live = () => state.settings.mode === 'live';

  function info(character, owner) {
    const dialog = tint(make('dialog', 'ae-info'), character.cat);
    dialog.setAttribute('aria-label', character.name);
    dialog.append(make('div', 'ae-info-card', closeButton(dialog), medallion(character, 'ae-medal--big'), badge(character.cat),
      make('h2', '', character.name), owner && make('p', 'ae-info-owner', owner), make('p', 'ae-info-desc', character.desc),
      character.wiki && button(tr('Ver en Wikipedia'), () => { dialog.close(); openWiki(character); }, 'ae-info-wiki')));
    openDialog(dialog);
  }

  /* Sala de espera */
  function buildSetup(host) {
    const apply = patch => send('configure', { ...state.settings, ...patch });
    const choice = (label, value, patch, cls = 'ae-choice') => {
      const item = button(label, () => apply(patch()), cls, !host);
      item.dataset.value = value;
      return item;
    };
    const modes = make('div', 'ae-modes', ...playModes.map(id => {
      const [icon, title, text] = modeInfo[id];
      return choice([make('span', 'ae-mode-icon', icon), make('strong', '', title), make('small', '', text)], id, () => ({ mode: id }), 'ae-mode');
    }));
    const quick = make('div', 'game-segments', ...presets.map(([label, ids], i) => choice(label, String(i), () => ({ categories: ids }))));
    const grid = make('div', 'ae-cats', ...categoryIds.map(id => {
      const { icon, label } = categories[id];
      const item = tint(button([make('span', 'ae-cat-icon', icon), make('strong', '', label), make('small', '')], () => {
        const on = state.settings.categories;
        const next = on.includes(id) ? on.filter(c => c !== id) : [...on, id];
        if (!next.length) return toast(tr('Elige al menos un tipo de personaje.'));
        apply({ categories: next });
      }, 'ae-cat', !host), id);
      item.dataset.value = id;
      return item;
    }));
    const rounds = make('div', 'game-segments', ...roundOptions.map(n => choice(String(n), String(n), () => ({ rounds: n }))));
    const total = make('span', 'ae-total');
    const block = (title, extra, ...content) => make('div', 'ae-block', make('div', 'ae-block-head', make('h3', '', title), extra), ...content);
    setup = { modes, quick, grid, rounds, total };
    return make('section', 'ae-setup game-panel',
      !host && make('p', 'ae-note', tr('Quien ha creado la sala elige cómo se juega.')),
      block(tr('¿Cómo jugáis?'), null, modes),
      block(tr('¿A quién vais a adivinar?'), total, quick, grid),
      block(tr('Rondas'), null, rounds));
  }
  function lobby(s) {
    state = s;
    ui = seen = null;
    const { settings, counts } = s;
    showScene('ae-lobby:' + (s.host === s.me), () => buildSetup(s.host === s.me));
    const press = (box, test) => { for (const item of box.children) item.setAttribute('aria-pressed', String(test(item.dataset.value))); };
    press(setup.modes, id => id === settings.mode);
    press(setup.quick, i => presets[i][1].join() === settings.categories.join());
    press(setup.grid, id => settings.categories.includes(id));
    press(setup.rounds, n => Number(n) === settings.rounds);
    for (const item of setup.grid.children) item.lastChild.textContent = counts[item.dataset.value] + tr(' personajes');
    setup.total.textContent = settings.categories.reduce((sum, id) => sum + counts[id], 0) + tr(' personajes');
  }

  /* Partida */
  function lastText({ last, actor }) {
    if (!last) return '';
    const name = person(state, last.by), mine = isMe(last.by);
    switch (last.type) {
      case 'deal': return live() ? tr('¡Cartas repartidas! Elegid quién empieza.')
        : tr('¡Cartas repartidas! Empieza ') + (isMe(actor) ? tr('tú') : person(state, actor)) + '.';
      case 'turn': return mine ? tr('Te toca a ti.') : tr('Le toca a ') + name + '.';
      case 'ask': return mine ? tr('Preguntas a la mesa.') : name + tr(' pregunta a la mesa.');
      case 'solved': return '🎉 ' + (mine ? tr('¡Has acertado! Eras ') : name + tr(' ha acertado: ')) + last.text + ' (+' + last.points + ')';
      case 'miss': return '💥 ' + (last.text ? (mine ? tr('Has dicho «') : name + tr(' ha dicho «')) + last.text + tr('» y no es.')
        : mine ? tr('Has fallado.') : name + tr(' ha fallado.'));
      case 'hintAsk': return '💡 ' + (mine ? tr('Has pedido una pista. La mesa decide.') : name + tr(' pide una pista.'));
      case 'hint': return '💡 ' + (mine ? tr('¡La mesa te da la pista!') : tr('La mesa le da una pista a ') + name + '.');
      case 'refused': return '🙅 ' + (mine ? tr('La mesa no te da la pista.') : tr('La mesa no le da la pista a ') + name + '.');
      case 'pass': return mine ? tr('Pasas el turno.') : name + tr(' pasa el turno.');
      case 'giveup': return '🏳️ ' + (mine ? tr('Te has rendido. Eras ') : name + tr(' se rinde. Era ')) + last.text + '.';
      case 'skip': return mine ? tr('Has perdido el turno.') : name + tr(' pierde el turno.');
      default: return '';
    }
  }

  function buildBoard() {
    const front = make('div', 'ae-face ae-front', make('span', 'ae-label', tr('Tu personaje')), questionMark(), make('span', 'ae-slot'));
    const back = make('div', 'ae-face ae-back');
    const flip = make('div', 'ae-flip', make('div', 'ae-flip-inner', front, back));
    const side = make('div', 'ae-me-side'), actions = make('div', 'ae-me-actions');
    const me = make('section', 'ae-panel ae-me', flip, side, actions);
    const banner = make('div', 'ae-banner');
    banner.setAttribute('role', 'status');
    const vote = make('div', 'ae-vote-slot'), turn = make('section', 'ae-panel ae-turn'), question = make('div', 'ae-question-slot');
    const title = make('h3', ''), grid = make('div', 'ae-grid');
    const mesa = make('section', 'ae-panel ae-mesa', title, grid);
    ui = { root: make('div', 'ae-board', banner, make('div', 'ae-layout', me, make('div', 'ae-main', vote, turn, mesa))),
      flip, front, back, side, actions, me, banner, vote, turn, question, title, grid, cards: new Map() };
    return ui.root;
  }

  function paintMe(s) {
    const mine = s.cards.find(card => card.id === s.me);
    const { secret } = s;
    const character = secret ? null : mine.character;
    tint(ui.me, secret?.cat || character?.cat);
    region(ui.front.lastChild, secret?.cat, () => secret && badge(secret.cat));
    region(ui.back, character?.id, () => character && [make('span', 'ae-label', tr('Eras…')), medallion(character, 'ae-medal--big'), make('strong', '', character.name)]);
    ui.flip.classList.toggle('is-open', !!character);
    ui.back.setAttribute('aria-hidden', String(!character));
    ui.front.setAttribute('aria-hidden', String(!!character));
    region(ui.side, [secret?.hints, character?.id, mine.done, s.phase], () => {
      if (secret) {
        return Array.from({ length: maxHints }, (_, i) => {
          const text = secret.hints[i];
          return make('div', 'ae-hint' + (text ? ' is-open' : ''), make('b', '', text ? '💡' : '🔒'), make('span', '', text || tr('Pista ') + (i + 1)));
        });
      }
      const { done } = mine;
      return [make('strong', 'ae-me-result' + (done?.points ? ' is-win' : ''),
        done?.gaveUp ? tr('Te has rendido') : done ? '+' + done.points + (done.points === 1 ? tr(' punto') : tr(' puntos')) : tr('Sin adivinar')),
      make('p', 'ae-me-desc', character.desc)];
    });
    const voting = s.hintVote?.by === s.me;
    region(ui.actions, [!!secret, secret?.canHint, secret?.refused, voting, secret?.hints.length], () => secret ? [
      button(voting ? tr('Votando…') : secret.hints.length >= maxHints ? tr('Sin pistas') : secret.refused ? tr('Pista denegada') : tr('Pedir pista (−1)'),
        () => send('hint'), 'ae-hint-button', !secret.canHint),
      button(tr('Me rindo'), async () => {
        if (await mobile.ask({ title: tr('¿Te rindes?'), message: tr('Verás tu personaje y no sumarás puntos esta ronda.'),
          accept: tr('Me rindo'), cancel: tr('Seguir jugando') })) send('giveUp');
      }, 'ae-quiet')
    ] : button(tr('Ver ficha'), () => info(state.cards.find(card => card.id === state.me).character)));
  }

  function paintVote(s) {
    const vote = s.hintVote;
    clearInterval(voteTimer);
    ui.vote.hidden = !vote;
    region(ui.vote, vote && [vote.id, vote.yes, vote.no, vote.mine], () => {
      if (!vote) return null;
      const mine = vote.by === s.me;
      const option = (yes, mark, label) => {
        const item = button([make('span', '', mark), label], () => send('voteHint', { v: vote.id, yes }), 'ae-answer ae-answer--' + (yes ? 'yes' : 'no'));
        item.setAttribute('aria-pressed', String(vote.mine === yes));
        return item;
      };
      return make('section', 'ae-panel ae-vote', make('div', 'ae-vote-head', make('span', 'ae-vote-icon', '💡'), make('div', '',
        make('h2', '', mine ? tr('La mesa está votando tu pista') : person(s, vote.by) + tr(' pide una pista')),
        make('p', 'ae-note', '✓ ' + vote.yes + ' · ✕ ' + vote.no + ' · ' + (vote.needed === 1 ? tr('Basta un sí') : tr('Hacen falta ') + vote.needed + tr(' votos a favor'))))),
      !mine && make('div', 'ae-answers ae-answers--two', option(true, '✓', tr('Dársela')), option(false, '✕', tr('Que se esfuerce'))),
      make('div', 'ae-vote-time', make('i')));
    });
    if (!vote) return;
    const end = performance.now() + s.deadline - s.serverNow;
    const tick = () => ui?.vote.querySelector('.ae-vote-time i')?.style.setProperty('--left', Math.max(0, end - performance.now()) / 300 + '%');
    tick();
    voteTimer = setInterval(tick, 250);
  }

  function field(kind, placeholder, limit) {
    const input = make('input');
    Object.assign(input, { maxLength: limit, autocomplete: 'off', spellcheck: false, placeholder, value: drafts[kind] });
    input.setAttribute('aria-label', placeholder);
    input.dataset.aeField = kind;
    return input;
  }
  function form(kind, title, placeholder, limit, label, cls, submit) {
    const input = field(kind, placeholder, limit);
    const go = make('button', cls);
    go.type = 'submit';
    const sync = () => { drafts[kind] = input.value; go.textContent = typeof label === 'function' ? label(input.value.trim()) : label; };
    input.oninput = sync;
    sync();
    const box = make('form', 'ae-form', make('label', '', title), input, go);
    box.onsubmit = event => {
      event.preventDefault();
      submit(input, () => { input.value = ''; sync(); });
    };
    return box;
  }
  const guessForm = () => form('guess', tr('¿Ya sabes quién eres?'), tr('Escribe su nombre'), 60, tr('¡Lo tengo!'), 'primary', (input, clear) => {
    if (!input.value.trim()) return input.focus();
    send('guess', { text: input.value }, clear);
  });
  const askForm = () => form('ask', tr('Haz una pregunta de sí o no'), tr('¿Soy una persona real?'), 90,
    text => text ? tr('Preguntar') : tr('En voz alta'), '', (input, clear) => send('ask', { text: input.value.trim() }, clear));

  function tally({ answers }) {
    return make('div', 'ae-tally', ...Object.keys(answerLabels).map(value => {
      const names = Object.entries(answers).filter(([, v]) => v === value).map(([id]) => who(id));
      return make('div', 'ae-chip ae-chip--' + value, make('b', '', answerMarks[value] + ' ' + answerLabels[value] + ' · ' + names.length), make('small', '', names.join(', ') || '—'));
    }));
  }
  const quote = question => make('p', 'ae-question', question.text ? '«' + question.text + '»' : '🎙️ ' + tr('Pregunta en voz alta'));

  function paintQuestion(s) {
    const { question } = s;
    const mine = s.actor === s.me;
    ui.question.hidden = !question;
    region(ui.question, question && [question, s.canAsk], () => {
      if (!question) return null;
      const votes = Object.values(question.answers);
      const yes = votes.filter(v => v === 'yes').length, no = votes.filter(v => v === 'no').length;
      const buttons = mine ? null : make('div', 'ae-answers', ...Object.keys(answerLabels).map(value => {
        const item = button([make('span', '', answerMarks[value]), answerLabels[value]], () => send('answer', { q: question.id, value }), 'ae-answer ae-answer--' + value);
        item.setAttribute('aria-pressed', String(question.answers[s.me] === value));
        return item;
      }));
      const note = !mine ? null : !votes.length ? make('p', 'ae-note', tr('Esperando respuestas…'))
        : s.canAsk ? make('p', 'ae-note is-yes', tr('¡Gana el sí! Puedes seguir preguntando.'))
          : make('p', 'ae-note is-no', yes === no ? tr('Empate. Ahora adivina o pasa el turno.') : tr('Gana el no. Ahora adivina o pasa el turno.'));
      return [quote(question), buttons, tally(question), note];
    });
  }

  function turnHead(title, note, character) {
    return make('div', 'ae-turn-head', character ? medallion(character, 'ae-medal--small') : null, make('div', '', make('h2', '', title), note && make('p', 'ae-note', note)));
  }
  function onlineTurn(s) {
    const mine = s.actor === s.me;
    ui.turn.classList.toggle('is-mine', mine);
    const actor = s.players.find(p => p.id === s.actor);
    const skip = !mine && s.host === s.me && !actor?.online;
    region(ui.turn, ['online', s.turnId, mine, skip, mine || !!s.question], () => mine ? [
      turnHead(tr('¡Te toca!'), tr('Pregunta a la mesa o arriésgate a decir quién eres.')), ui.question,
      ui.ask = askForm(), guessForm(), button(tr('Pasar turno'), () => send('pass'), 'ae-quiet')
    ] : [
      turnHead(tr('Turno de ') + person(s, s.actor), tr('Es ') + s.cards.find(card => card.id === s.actor).character.name + tr(', pero no lo sabe.'),
        s.cards.find(card => card.id === s.actor).character), ui.question,
      !s.question && make('p', 'ae-waiting', tr('Esperando su pregunta…')),
      skip && button(tr('Saltar su turno'), () => send('skip'), 'ae-quiet')
    ]);
    // Se esconde en vez de rehacerse: quien está escribiendo su respuesta no pierde el foco cuando llegan votos.
    if (mine) ui.ask.hidden = !s.canAsk;
    paintQuestion(s);
  }
  function liveTurn(s) {
    const mine = s.actor === s.me;
    ui.turn.classList.toggle('is-mine', mine);
    const left = s.order.filter(id => !s.cards.find(card => card.id === id)?.done);
    const change = left.length > 1 && button(tr('Cambiar de turno'), () => send('choose', { target: null }), 'ae-quiet');
    region(ui.turn, ['live', s.turnId, s.actor, left], () => {
      if (!s.actor) return [turnHead(tr('¿A quién le toca?'), tr('Decididlo en la mesa y tocad su nombre.')),
        make('div', 'ae-people', ...left.map(id => {
          const player = s.players.find(p => p.id === id);
          return button([mobile.avatar(player.profile || player), make('strong', '', isMe(id) ? tr('Me toca a mí') : player.name)], () => send('choose', { target: id }), 'ae-person');
        }))];
      if (mine) return [turnHead(tr('¡Te toca!'), tr('Pregunta en voz alta lo que quieras. Cuando lo sepas, dilo: la mesa apunta si has acertado.')), guessForm(), change];
      const { character } = s.cards.find(card => card.id === s.actor);
      const name = person(s, s.actor);
      const result = (value, mark, label, run) => button([make('span', '', mark), label], run, 'ae-answer ae-answer--' + value);
      return [turnHead(tr('Turno de ') + name, tr('Es ') + character.name + tr('. Escucha y apunta el resultado.'), character),
        make('div', 'ae-answers ae-answers--two',
          result('yes', '✓', tr('Ha acertado'), async () => {
            const turn = state.turnId;
            if (await mobile.ask({ title: tr('¿Ha acertado?'), message: name + tr(' verá que era ') + character.name + tr(' y sumará sus puntos.'),
              accept: tr('Sí, ha acertado'), cancel: tr('Todavía no') })) send('mark', { turn, result: 'solved' });
          }),
          result('no', '✕', tr('Ha fallado'), () => send('mark', { turn: s.turnId, result: 'miss' }))), change];
    });
  }

  function scoreboard(s) {
    ui.turn.classList.remove('is-mine');
    region(ui.turn, ['scores', s.round, s.phase, s.players.map(p => [p.id, p.score])], () => {
      const rows = [...s.players].sort((a, b) => b.score - a.score);
      const top = rows[0].score;
      return [make('h2', '', s.phase === 'finished' ? tr('Clasificación final') : tr('Fin de la ronda ') + s.round),
        make('ol', 'ae-scores', ...rows.map((player, index) => {
          const { character, done } = s.cards.find(item => item.id === player.id) || {};
          const lead = top > 0 && player.score === top;
          const row = make('li', lead ? 'is-lead' : '', make('span', 'ae-place', lead ? '👑' : String(index + 1)),
            make('div', '', make('strong', '', isMe(player.id) ? player.name + tr(' (tú)') : player.name), make('small', '', character ? character.emoji + ' ' + character.name : '')),
            make('span', 'ae-gain', done?.gaveUp ? '🏳️' : '+' + (done?.points || 0)), make('b', '', player.score + tr(' pts')));
          row.style.setProperty('--ae-i', String(index));
          return row;
        }))];
    });
  }

  function paintMesa(s) {
    const over = s.phase !== 'play';
    region(ui.title, over, () => over ? tr('Todos los personajes') : tr('La mesa'));
    const ids = s.order.filter(id => (over || id !== s.me) && s.cards.some(card => card.id === id));
    for (const [id, node] of ui.cards) if (!ids.includes(id)) { node.remove(); ui.cards.delete(id); }
    ids.forEach((id, index) => {
      const card = s.cards.find(item => item.id === id), { character, done } = card;
      if (!character) return;
      let node = ui.cards.get(id);
      if (!node) {
        node = button('', () => {
          const now = state.cards.find(item => item.id === id)?.character;
          if (now) info(now, isMe(id) ? tr('Es tu personaje') : tr('Es el personaje de ') + person(state, id));
        }, 'ae-card');
        node.style.setProperty('--ae-i', String(index));
        ui.cards.set(id, node);
      }
      if (ui.grid.children[index] !== node) ui.grid.insertBefore(node, ui.grid.children[index] || null);
      tint(node, character.cat);
      node.classList.toggle('is-turn', id === s.actor);
      node.classList.toggle('is-done', !!done?.points);
      node.classList.toggle('is-out', !!done?.gaveUp);
      const score = s.players.find(p => p.id === id)?.score ?? 0;
      const status = done?.gaveUp ? tr('Se ha rendido') : done ? '✓ +' + done.points : id === s.actor ? tr('Su turno')
        : card.hints ? '💡 ' + card.hints : over ? tr('Sin adivinar') : tr('Sin pistas');
      region(node, [character.id, who(id), score, status], () => [
        make('span', 'ae-card-top', make('b', '', who(id)), make('small', '', score + tr(' pts'))), medallion(character),
        make('strong', 'ae-card-name', character.name), badge(character.cat), make('span', 'ae-card-status', status)]);
      node.setAttribute('aria-label', who(id) + ': ' + character.name + '. ' + status);
    });
  }

  function react(s) {
    const text = lastText(s);
    const key = [s.match, s.round, s.last?.n].join(':');
    const fresh = key !== seen;
    const first = !seen;
    seen = key;
    if (region(ui.banner, [text, key], () => make('span', '', text)) && !first) ui.banner.firstChild.classList.add('is-new');
    if (!fresh || first) return;
    const { last } = s;
    if (last.type === 'solved') {
      mobile.feedback(isMe(last.by) ? 'win' : 'ah-hit');
      cheer({ emoji: last.emoji, title: isMe(last.by) ? tr('¡Lo has clavado!') : person(s, last.by) + tr(' lo ha clavado'), name: last.text,
        detail: '+' + last.points + (last.points === 1 ? tr(' punto') : tr(' puntos')), color: categories[last.cat].color, second: '#ff86de' });
    } else if (last.type === 'miss') {
      mobile.feedback('ah-miss');
      const target = isMe(last.by) ? ui.me : ui.cards.get(last.by);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches) target?.animate(
        [0, -9, 8, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 430, easing: 'ease-out' });
    } else if (last.type === 'hintAsk' && !isMe(last.by)) mobile.feedback('vote');
  }

  function render(s) {
    state = s;
    setup = null;
    const status = document.getElementById('game-status');
    const label = tr('Ronda ') + s.round + '/' + s.rounds + ' · ' + (live() ? tr('En persona') : tr('Online'));
    if (status.textContent !== label) status.textContent = label;
    showScene('ae:' + [s.match, s.round].join(':'), buildBoard);
    paintMe(s);
    paintVote(s);
    if (s.phase !== 'play') scoreboard(s);
    else if (live()) liveTurn(s);
    else onlineTurn(s);
    paintMesa(s);
    react(s);
    if (s.phase !== 'result') return [];
    return s.host === s.me ? [button(tr('Siguiente ronda'), () => send('next'), 'primary')]
      : [make('p', 'ae-note', tr('Esperando a que ') + person(s, s.host) + tr(' abra la siguiente ronda.'))];
  }

  return { lobby, render };
}
