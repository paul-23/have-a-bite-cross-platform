import { cloneShowcase, enableArtworkHover } from '../party/art-motion.js';
import { modes, modeGroups, roundCounts, truthCategories, truthLevels } from './catalog.js';

enableArtworkHover();

const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
const euros = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR' });
const letters = 'ABCDEFGHIJKL';
const votingPhases = new Set(['vote', 'estimate', 'rank', 'vote-memes', 'guess-confessions', 'guess-lies', 'jury']);
let state, session = mobile.savedRoom(), pending = false, toastTimer, timer, sceneKey, identityKey, draft = {};

function node(tag, text, classes) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (classes) item.className = classes;
  return item;
}

function button(label, click, classes, disabled = false) {
  const item = node('button', label, classes);
  item.type = 'button';
  item.disabled = disabled;
  item.addEventListener('click', click);
  return item;
}

function toast(message) {
  const item = $('toast');
  item.textContent = message;
  item.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { item.hidden = true; }, 3500);
}

function send(event, data = {}, done) {
  if (pending) return;
  if (!socket.connected) return toast('Reconectando…');
  pending = true;
  socket.timeout(7000).emit(event, { ...data, match: state?.match, round: state?.round, phase: state?.phase }, (error, result) => {
    pending = false;
    if (error || !result?.ok) return toast(result?.error || 'No hemos recibido confirmación. Comprueba el estado de la mesa.');
    done?.(result);
  });
}

function action(label, event, data, primary = false, disabled = false) {
  return button(label, () => send(event, data), primary ? 'primary' : undefined, disabled);
}

function useInvitation(code) {
  $('create').hidden = !!code;
  $('join').elements.code.value = code || '';
  $('join').elements.code.readOnly = !!code;
}

function enter(result) {
  session = { code: result.code, token: result.token };
  mobile.saveRoom(session);
}

function reset() {
  state = session = sceneKey = identityKey = null;
  pending = false;
  draft = {};
  clearInterval(timer);
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  useInvitation(null);
  $('home').hidden = false;
  $('room').hidden = true;
}

useInvitation(new URL(location.href).searchParams.get('room')?.toUpperCase());
for (const event of ['create', 'join']) $(event).onsubmit = submission => {
  submission.preventDefault();
  send(event, Object.fromEntries(new FormData(submission.target)), enter);
};
$('share').onclick = () => mobile.shareRoom(state?.code);
$('leave').onclick = async () => {
  if (await mobile.confirmExit(false)) send('leave', {}, reset);
};

mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('closed', reason => { reset(); toast(reason); });
socket.on('disconnect', reason => {
  pending = false;
  if (reason !== 'io client disconnect') toast('Conexión perdida. Reconectando…');
});

function name(s, id) { return s.players.find(player => player.id === id)?.name || 'La mesa'; }
function isHost(s) { return s.me === s.host; }
function isMine(s) { return s.me === s.actor; }
function configure(patch) { send('configure', { ...state.settings, ...patch }); }
function selectedItem(label, text, properties) {
  const select = node('select');
  select.setAttribute('aria-label', label);
  for (const [value, display] of properties) {
    const option = node('option', display);
    option.value = value;
    select.append(option);
  }
  select.value = String(text);
  const field = node('label', label);
  field.append(select);
  return { field, select };
}

function modeIcon(mode) {
  const icon = node('span', mode.icon, 'party-mode-icon');
  icon.dataset.color = mode.color;
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function modeTile(id, s) {
  const mode = modes[id];
  const item = s ? button(undefined, () => configure({ mode: id }), 'party-mode') : node('article', undefined, 'party-mode');
  if (s) {
    item.dataset.mode = id;
    item.setAttribute('aria-pressed', String(s.settings.mode === id));
  }
  const info = node('span', undefined, 'party-mode-info');
  info.append(node('strong', mode.title), node('small', mode.description));
  item.append(modeIcon(mode), info);
  if (s) item.append(node('span', mode.min + '+', 'party-mode-count'));
  return item;
}

function catalog(s) {
  const list = node('div', undefined, 'party-library');
  if (s) list.append(modeTile('mix', s));
  for (const group of modeGroups) {
    const section = node('section', undefined, 'party-group');
    const cards = node('div', undefined, 'party-mode-grid');
    cards.append(...group.ids.map(id => modeTile(id, s)));
    section.append(node('h3', group.title), cards);
    list.append(section);
  }
  return list;
}

const catalogTitle = node('h2', 'Los minijuegos', 'party-section-title');
catalogTitle.id = 'party-catalog-title';
$('party-catalog').append(catalogTitle, catalog());

function lobby(s) {
  const settings = s.settings;
  const mode = modes[settings.mode];
  const missing = Math.max(0, mode.min - s.players.length);
  const disconnected = s.players.some(p => !p.online);
  const setup = node('div', undefined, 'party-setup');
  const panel = node('section', undefined, 'party-setup-card game-panel');
  const heading = node('div', undefined, 'party-setup-heading');
  const description = node('div');
  description.append(node('h2', mode.title), node('p', mode.description));
  heading.append(modeIcon(mode), description);
  panel.append(heading);
  const readiness = missing ? 'Faltan ' + missing + (missing === 1 ? ' participante.' : ' participantes.')
    : disconnected ? 'Esperando a que toda la mesa se conecte.' : 'Todo listo para empezar.';

  if (!isHost(s)) {
    const tone = settings.spicy && (mode.spicy || settings.mode === 'mix') ? ' · Picante disponible' : '';
    panel.append(node('p', settings.rounds + ' rondas' + tone + ' · ' + readiness),
      node('p', 'El anfitrión elige el minijuego y arranca la mesa.', 'party-muted'));
    setup.append(panel);
    return setup;
  }

  const options = node('div', undefined, 'party-settings');
  const rounds = selectedItem('Rondas', settings.rounds, roundCounts.map(value => [value, String(value)]));
  rounds.select.dataset.setting = 'rounds';
  rounds.select.onchange = () => configure({ rounds: Number(rounds.select.value) });
  options.append(rounds.field);
  if (mode.spicy || settings.mode === 'mix') {
    const tone = selectedItem('Tono', settings.spicy ? 'spicy' : 'chill', [['chill', 'Tranquilo'], ['spicy', 'Picante +18']]);
    tone.select.dataset.setting = 'tone';
    tone.select.onchange = () => configure({ spicy: tone.select.value === 'spicy' });
    options.append(tone.field);
  }
  if (settings.mode === 'truth' || settings.mode === 'mix') {
    const categories = selectedItem('Categoría de verdad o reto', settings.category, Object.entries(truthCategories));
    const intensity = selectedItem('Intensidad de los retos', settings.level, Object.entries(truthLevels));
    categories.select.dataset.setting = 'category';
    intensity.select.dataset.setting = 'intensity';
    categories.select.onchange = () => configure({ category: categories.select.value });
    intensity.select.onchange = () => configure({ level: intensity.select.value });
    options.append(categories.field, intensity.field);
  }
  const footer = node('div', undefined, 'party-setup-footer');
  footer.append(node('span', readiness), action('Empezar partida', 'start', undefined, true, !!missing || disconnected));
  panel.append(options, footer);
  setup.append(panel, catalog(s));
  return setup;
}

function renderRoster(s) {
  const list = $('players');
  list.replaceChildren(...s.players.map(p => {
    const item = node('li', undefined, p.id === s.actor ? 'active' : '');
    const info = node('div');
    const status = !p.online ? 'Sin conexión' : s.phase === 'lobby'
      ? p.id === s.host ? 'Anfitrión' : 'En sala'
      : p.score + (p.score === 1 ? ' punto' : ' puntos');
    info.append(node('strong', p.name + (p.id === s.me ? ' (tú)' : '')), node('small', status));
    item.append(mobile.avatar(p.profile || p), info);
    return item;
  }));
}

function submission(value) {
  send('submit', { value });
}

function choiceList(choices) {
  const options = node('div', undefined, 'party-choices');
  for (const [index, choice] of choices.entries()) {
    const { label, handler } = choice;
    const item = button(undefined, handler, 'party-choice');
    item.dataset.card = '';
    item.append(node('span', letters[index], 'party-choice-index'), node('strong', label));
    options.append(item);
  }
  return options;
}

function waiting(text) {
  const box = node('p', text, 'party-waiting');
  box.setAttribute('role', 'status');
  return box;
}

function textForm({ key, label, placeholder, limit = 120, submit, area = false }) {
  const form = node('form', undefined, 'party-input');
  const field = node(area ? 'textarea' : 'input');
  if (area) field.rows = 2;
  field.setAttribute('aria-label', placeholder);
  field.placeholder = placeholder;
  field.required = true;
  field.maxLength = limit;
  field.autocomplete = 'off';
  field.dataset.draft = key;
  field.value = draft[key] || '';
  field.oninput = () => { draft[key] = field.value; };
  const submitButton = node('button', label, 'primary');
  submitButton.type = 'submit';
  form.append(field, submitButton);
  form.onsubmit = event => {
    event.preventDefault();
    submit(field.value, () => { draft[key] = ''; field.value = ''; });
  };
  return form;
}

function choiceOptions(s) {
  return choiceList(s.options.map((option, value) => ({ option, value }))
    .filter(({ option }) => s.mode !== 'likely' || option !== s.me)
    .map(({ option, value }) => ({ label: s.mode === 'likely' ? name(s, option) : option, handler: () => submission(value) })));
}

function estimateForm() {
  const form = node('form', undefined, 'party-input party-estimate');
  const input = node('input');
  input.type = 'number';
  input.min = '0';
  input.max = '100000';
  input.step = '0.01';
  input.inputMode = 'decimal';
  input.required = true;
  input.placeholder = '0,00';
  input.setAttribute('aria-label', 'Tu estimación en euros');
  input.value = draft.price ?? '';
  input.oninput = () => { draft.price = input.value; };
  const entry = node('label', undefined, 'party-price-field');
  entry.append(input, node('span', '€'));
  const submit = node('button', 'Confirmar precio', 'primary');
  submit.type = 'submit';
  form.append(entry, submit);
  form.onsubmit = event => {
    event.preventDefault();
    if (input.value) submission(input.valueAsNumber);
  };
  return form;
}

function ranking(s) {
  const order = draft.order ||= s.players.filter(p => p.id !== s.me).map(p => p.id);
  const box = node('div', undefined, 'party-stack');
  const list = node('ol', undefined, 'party-order');
  function rows(focusIndex, direction) {
    list.replaceChildren(...order.map((id, i) => {
      const row = node('li');
      const move = (offset, label) => {
        const to = i + offset;
        const arrow = button(offset === -1 ? '↑' : '↓', () => {
          [order[i], order[to]] = [order[to], order[i]];
          rows(to, offset);
        }, undefined, to < 0 || to >= order.length);
        arrow.setAttribute('aria-label', label + ' a ' + name(s, id));
        arrow.dataset.move = String(offset);
        return arrow;
      };
      row.append(node('span', String(i + 1), 'party-choice-index'), node('strong', name(s, id)), move(-1, 'Subir'), move(1, 'Bajar'));
      return row;
    }));
    if (focusIndex === undefined) return;
    const row = list.children[focusIndex];
    const current = row.querySelector(`[data-move="${direction}"]:not(:disabled)`)
      || row.querySelector('button:not(:disabled)');
    current?.focus({ preventScroll: true });
  }
  rows();
  box.append(list, button('Guardar mi ranking', () => submission(order), 'primary'));
  return box;
}

function meme(s) {
  const ns = 'http://www.w3.org/2000/svg';
  const picture = document.createElementNS(ns, 'svg');
  const title = document.createElementNS(ns, 'title');
  title.textContent = s.memo.alt;
  picture.setAttribute('role', 'img');
  picture.setAttribute('viewBox', '0 0 360 200');
  picture.classList.add('party-meme-image');
  const use = document.createElementNS(ns, 'use');
  use.setAttribute('href', 'meme-art.svg#' + s.memo.art);
  picture.append(title, use);
  return picture;
}

function guessConfessions(s) {
  const form = node('form', undefined, 'party-stack');
  const fields = [];
  for (const entry of s.entries) {
    const card = node('div', undefined, 'party-confession');
    card.append(node('blockquote', entry.text));
    if (entry.mine) card.append(node('span', 'Tu confesión', 'party-muted'));
    else {
      const field = selectedItem('¿Quién la escribió?', draft[entry.id] || '',
        [['', 'Elige a alguien'], ...s.players.filter(p => p.id !== s.me).map(p => [p.id, p.name])]);
      field.select.required = true;
      field.select.onchange = () => { draft[entry.id] = field.select.value; };
      fields.push([entry.id, field.select]);
      card.append(field.field);
    }
    form.append(card);
  }
  const submit = node('button', 'Confirmar autores', 'primary');
  submit.type = 'submit';
  form.append(submit);
  form.onsubmit = event => {
    event.preventDefault();
    submission(Object.fromEntries(fields.map(([id, field]) => [id, field.value])));
  };
  return form;
}

function writeLies() {
  const form = node('form', undefined, 'party-stack');
  const options = node('fieldset', undefined, 'party-lies');
  options.append(node('legend', 'Escribe tres frases y marca la mentira'));
  const fields = [0, 1, 2].map(index => {
    const row = node('div', undefined, 'party-lie-row');
    const field = node('input');
    const label = 'Afirmación ' + letters[index];
    field.placeholder = label;
    field.setAttribute('aria-label', label);
    field.required = true;
    field.maxLength = 120;
    field.value = draft['lie' + index] || '';
    field.oninput = () => { draft['lie' + index] = field.value; };
    const flag = node('input');
    flag.type = 'radio';
    flag.name = 'lie';
    flag.value = String(index);
    flag.required = true;
    flag.checked = draft.falseIndex === index;
    flag.onchange = () => { draft.falseIndex = index; };
    const falseLabel = node('label', 'Mentira');
    falseLabel.prepend(flag);
    flag.setAttribute('aria-label', label + ' es la mentira');
    row.append(field, falseLabel);
    options.append(row);
    return field;
  });
  const submit = node('button', 'Enviar mis tres frases', 'primary');
  submit.type = 'submit';
  form.append(options, submit);
  form.onsubmit = event => {
    event.preventDefault();
    send('submit', { value: fields.map(field => field.value), lie: Number(form.elements.lie.value) });
  };
  return form;
}

function identity(s) {
  const children = [];
  const mine = isMine(s);
  const openQuestion = s.questions.length && !s.questions.at(-1).answer;
  if (s.questions.length) {
    const list = node('ul', undefined, 'party-questions');
    for (const q of s.questions) {
      const row = node('li', q.text);
      row.append(node('span', q.answer || 'Pendiente', 'party-badge'));
      list.append(row);
    }
    children.push(list);
  }
  if (mine) {
    if (openQuestion) children.push(waiting('La mesa está contestando.'));
    else if (s.questions.length < 8) children.push(textForm({
      key: 'question', label: 'Preguntar', placeholder: '¿Soy real?', limit: 130,
      submit: (value, done) => send('identity', { kind: 'ask', value }, done)
    }));
    else children.push(node('p', 'Ya hiciste las ocho preguntas.', 'party-muted'));
    children.push(textForm({
      key: 'guess', label: 'Adivinar', placeholder: 'Creo que soy…', limit: 90,
      submit: (value, done) => send('identity', { kind: 'guess', value }, done)
    }));
    if (s.attempts.length) children.push(node('p', 'Intentos: ' + s.attempts.join(' · ') + ' (' + s.attempts.length + '/4)', 'party-muted'));
    children.push(action('Revelar y pasar', 'turn', { kind: 'pass' }));
  } else if (openQuestion) {
    children.push(choiceList(['Sí', 'No', 'Depende'].map(value => ({
      label: value, handler: () => send('identity', { kind: 'answer', value })
    }))));
  }
  return children;
}

function response(s) {
  const mine = isMine(s);
  if (s.submitted) return [waiting('Respuesta guardada. Esperando a la mesa…')];
  switch (s.phase) {
    case 'vote': return [choiceOptions(s)];
    case 'estimate': return [estimateForm()];
    case 'rank': return [ranking(s)];
    case 'choose': return mine ? [choiceList([
      { label: 'Verdad', handler: () => send('choose', { choice: 'truth' }) },
      { label: 'Reto', handler: () => send('choose', { choice: 'dare' }) },
      { label: 'Pasar', handler: () => send('choose', { choice: 'pass' }) }
    ])] : [waiting(name(s, s.actor) + ' está eligiendo.')];
    case 'perform': return mine ? [
      action('Hecho', 'turn', { kind: 'done' }, true),
      action('Pasar', 'turn', { kind: 'pass' })
    ] : [waiting(name(s, s.actor) + ' tiene la palabra.')];
    case 'ready': return mine ? [action('Activar mis 5 segundos', 'turn', { kind: 'timer' }, true)]
      : [waiting(name(s, s.actor) + ' arrancará el cronómetro.')];
    case 'timed': return mine ? [action('He dicho tres', 'turn', { kind: 'jury' }, true)]
      : [waiting('Escucha las tres respuestas en voz alta.')];
    case 'jury': return mine ? [waiting('La mesa decide si las tres valen.')] : [choiceOptions(s)];
    case 'write-memes':
    case 'write-confessions': {
      const writingMeme = s.phase === 'write-memes';
      return [textForm({
        key: 'text', label: writingMeme ? 'Enviar meme' : 'Enviar confesión',
        placeholder: writingMeme ? 'Escribe el pie de la imagen' : 'Escribe tu confesión',
        limit: writingMeme ? 120 : 180, area: true, submit: submission
      }), button('Pasar esta carta', () => submission(null))];
    }
    case 'vote-memes':
      return [choiceList(s.entries.filter(entry => !entry.mine).map(entry => ({
        label: entry.text, handler: () => submission(entry.id)
      })))];
    case 'guess-confessions': return [guessConfessions(s)];
    case 'write-lies': return mine ? [writeLies()] : [waiting(name(s, s.actor) + ' está preparando sus tres frases.')];
    case 'guess-lies': return mine ? [waiting('La mesa intenta detectar tu mentira.')] : [choiceOptions(s)];
    case 'identify': return identity(s);
    default: return [];
  }
}

function promptText(s) {
  if (s.phase === 'choose') return isMine(s) ? '¿Verdad o reto?' : name(s, s.actor) + ' elige';
  if (s.phase === 'ready') return 'Tres respuestas. Cinco segundos.';
  if (s.phase === 'jury') return '¿Ha dicho tres respuestas válidas?';
  if (s.mode === 'identity') return isMine(s) ? '¿Quién soy?' : s.identity || 'Identidad secreta';
  if (s.mode === 'lies' && s.phase === 'guess-lies') return '¿Qué afirmación es falsa?';
  return s.prompt;
}

function promptHelp(s) {
  if (s.mode === 'price') return 'Precios orientativos en euros en España. Gana la estimación más cercana.';
  if (s.mode === 'identity') return isMine(s)
    ? 'Haz preguntas de sí o no por escrito o en voz alta. Tienes cuatro intentos para acertar.'
    : 'Guárdate el nombre. Puedes responder en voz alta o con los botones.';
  if (s.mode === 'never') return 'Respuestas privadas. Solo se publica el total.';
  if (s.phase === 'ready') return 'La carta se abre al arrancar. Responde en voz alta.';
  if (s.phase === 'rank') return 'Pon primero a quien mejor encaje. Usa las flechas para ordenar.';
  if (s.phase === 'guess-confessions') return 'Elige un nombre para cada confesión. Puedes repetir nombres.';
  if (s.phase === 'vote-memes') return 'Elige el pie que más te haga reír. Tu propio meme queda fuera de tus opciones.';
  return null;
}

function resultDetails(s) {
  const details = node('div', undefined, 'party-result-card');
  const { heading, note, cents, chart, leaders = [], entries, scorers } = s.result;
  details.append(node('h2', heading));
  if (typeof cents === 'number') details.append(node('p', euros.format(cents / 100), 'party-price-result'));
  if (note) details.append(node('p', note, 'party-muted'));
  if (chart?.length) {
    const list = node('ul', undefined, 'party-chart');
    const scale = Math.max(1, ...chart.map(row => row.count || 0));
    for (const row of chart) {
      const item = node('li');
      if (leaders.includes(row.id)) item.classList.add('leader');
      const meta = node('div');
      meta.append(node('strong', row.label), node('span', typeof row.cents === 'number'
        ? euros.format(row.cents / 100) : String(row.count)));
      item.style.setProperty('--result-fill', ((row.count || 0) / scale * 100) + '%');
      item.append(meta);
      list.append(item);
    }
    details.append(list);
  }
  if (entries) {
    const gallery = node('div', undefined, 'party-reveal-entries');
    for (const entry of entries) {
      const card = node('article', undefined, 'party-confession');
      if (leaders.includes(entry.id)) card.classList.add('leader');
      const text = entry.name + (entry.count === undefined ? '' : ' · ' + entry.count + (entry.count === 1 ? ' voto' : ' votos'));
      card.append(node('blockquote', entry.text), node('span', text));
      gallery.append(card);
    }
    details.append(gallery);
  }
  const points = scorers?.filter(id => id === s.me).length || 0;
  if (points) details.append(node('span', '+' + points + (points === 1 ? ' punto' : ' puntos'), 'party-badge party-own-point'));
  return details;
}

function scoreboard(s) {
  const board = node('section', undefined, 'game-panel party-scoreboard');
  if (!s.competitive) {
    board.append(node('h2', 'Sesión terminada'), node('p', 'La mesa ha jugado ' + s.round + ' rondas.'));
    return board;
  }
  board.append(node('h2', 'Marcador final'));
  const list = node('ol');
  const standings = [...s.players].sort((a, b) => b.score - a.score);
  for (const player of standings) {
    const item = node('li');
    const winner = s.winners.includes(player.id);
    item.append(node('span', winner ? '✦' : '·', 'party-choice-index'),
      node('strong', player.name), node('span', player.score + (player.score === 1 ? ' punto' : ' puntos')));
    list.append(item);
  }
  board.append(list);
  return board;
}

function playScene(s) {
  const grid = node('div', undefined, 'party-play');
  const card = node('article', undefined, 'party-prompt');
  const mode = modes[s.mode];
  card.dataset.color = mode.color;
  const label = node('div', undefined, 'party-prompt-label');
  label.append(modeIcon(mode), node('span', mode.title));
  if (s.tone === 'spicy') label.append(node('span', 'Picante', 'party-badge'));
  if (s.truthType) label.append(node('span', s.truthType === 'truth' ? 'Verdad' : 'Reto', 'party-badge'));
  card.append(cloneShowcase(), label);
  if (s.deadline) {
    const clock = node('div', undefined, 'party-clock');
    clock.id = 'party-clock';
    clock.setAttribute('role', 'timer');
    clock.setAttribute('aria-label', 'Segundos restantes');
    card.append(clock);
  }
  const prompt = promptText(s);
  if (prompt && !(s.mode === 'identity' && s.result)) card.append(node('h2', prompt));
  if (s.memo) card.append(meme(s));
  const help = promptHelp(s);
  if (!s.result && help) card.append(node('p', help));
  grid.append(card);
  if (s.result) {
    grid.append(resultDetails(s));
    if (s.phase === 'finished') grid.append(scoreboard(s));
  } else {
    const controls = node('div', undefined, 'party-response');
    controls.append(...response(s));
    grid.append(controls);
  }
  return grid;
}

function updateTimer(s) {
  clearInterval(timer);
  const display = $('party-clock');
  if (!display || !s.deadline) return;
  const time = performance.now() + Math.max(0, s.deadline - s.serverNow);
  const duration = s.mode === 'quiz' ? 18_000 : 5000;
  const renderTime = () => {
    const remaining = Math.max(0, time - performance.now());
    display.textContent = Math.ceil(remaining / 1000) + ' s';
    display.style.setProperty('--time-left', Math.min(1, remaining / duration) * 100 + '%');
    if (!remaining) clearInterval(timer);
  };
  timer = setInterval(renderTime, 100);
  renderTime();
}

function controls(s) {
  if (!isHost(s)) return s.phase === 'result' ? [waiting('El anfitrión abrirá la siguiente ronda.')] : [];
  if (s.phase === 'result') return [action('Siguiente ronda', 'next', undefined, true)];
  if (s.phase === 'finished') return [action('Volver a la sala', 'reset', undefined, true)];
  if (s.phase === 'lobby') return [];
  return [button('Saltar ronda', async () => {
    const current = state;
    if (await mobile.ask({ title: '¿Saltar esta ronda?', message: 'La carta se cerrará sin puntos para nadie.',
      accept: 'Saltar ronda', cancel: 'Seguir jugando' }) && current.match === state?.match && current.round === state.round
      && current.phase === state.phase) send('skip');
  }, 'party-skip')];
}

function render(s) {
  const nextIdentity = JSON.stringify([s.code, s.match, s.round, s.phase]);
  const sameStage = nextIdentity === identityKey;
  if (!sameStage) {
    identityKey = nextIdentity;
    draft = {};
    if (s.round && state && (s.round !== state.round || s.match !== state.match)) mobile.feedback('deal');
  }
  state = s;
  $('home').hidden = true;
  $('room').hidden = false;
  const label = document.querySelector('[data-room-code]');
  if (label.textContent !== s.code) label.textContent = s.code;
  renderRoster(s);

  let heading = s.phase === 'lobby' ? 'Preparad la mesa' : s.matchClosed
    ? 'Partida cerrada' : 'Ronda ' + s.round + ' / ' + s.settings.rounds;
  if (!s.result && (votingPhases.has(s.phase) || s.phase === 'write-confessions' || s.phase === 'write-memes')) {
    heading += ' · ' + s.responseCount + ' de ' + (s.players.length - Number(['guess-lies', 'jury'].includes(s.phase))) + ' respuestas';
  }
  if ($('game-status').textContent !== heading) $('game-status').textContent = heading;

  const key = JSON.stringify([identityKey, s.host, s.submitted,
    s.phase === 'lobby' ? [s.settings, s.players.map(p => [p.id, p.online])] : null,
    s.questions, s.attempts, s.matchClosed]);
  if (key !== sceneKey) {
    const active = document.activeElement;
    const selected = active?.dataset.mode;
    const setting = active?.dataset.setting;
    const field = sameStage && active?.dataset.draft;
    const selection = field ? [active.selectionStart, active.selectionEnd] : null;
    sceneKey = key;
    $('scene').replaceChildren(s.phase === 'lobby' ? lobby(s) : s.matchClosed
      ? node('p', 'Podéis regresar a la sala y elegir otro minijuego.', 'game-panel')
      : playScene(s));
    $('controls').replaceChildren(...controls(s));
    if (selected) $('scene').querySelector(`[data-mode="${selected}"]`)?.focus({ preventScroll: true });
    if (setting) $('scene').querySelector(`[data-setting="${setting}"]`)?.focus({ preventScroll: true });
    if (selection) {
      const input = $('scene').querySelector(`[data-draft="${field}"]`);
      input?.focus({ preventScroll: true });
      input?.setSelectionRange(...selection);
    }
  }
  updateTimer(s);
}

socket.on('state', render);
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
