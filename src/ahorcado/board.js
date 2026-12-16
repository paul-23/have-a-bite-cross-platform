import { tr } from '../mobile-utils.js';
import { cloneShowcase } from '../party/art-motion.js';
import { alphabet, keyFor, maxMisses } from './letters.js';

const make = (tag, cls, text) => {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text) item.textContent = text;
  return item;
};

function chooser(s, send, person) {
  const panel = make('section', 'ah-choose game-panel');
  const art = cloneShowcase();
  const body = make('div');
  panel.append(art, body);
  if (s.me === s.giver) {
    const form = make('form');
    const field = (title, placeholder, limit) => {
      const label = make('label', '', title);
      const input = make('input');
      input.placeholder = placeholder;
      input.maxLength = limit;
      input.autocomplete = 'off';
      input.spellcheck = false;
      label.append(input);
      form.append(label);
      return input;
    };
    body.append(make('h2', '', tr('Elige el secreto')), form);
    const word = field(tr('Palabra o frase'), tr('Ej. Estrella fugaz'), 24);
    word.required = true;
    const hint = field(tr('Pista opcional'), tr('Ej. Pide un deseo'), 54);
    const submit = make('button', 'primary', tr('Ocultar palabra'));
    form.append(submit);
    form.onsubmit = e => {
      e.preventDefault();
      send('choose', { text: word.value, clue: hint.value.trim() });
    };
  } else {
    body.append(make('h2', '', person(s, s.giver) + tr(' elige la palabra…')),
      make('p', '', tr('En cuanto esté lista, aparecerá el teclado.')));
  }
  if (s.canRandom) {
    const random = make('button', 'ah-random', tr('Elegir al azar'));
    random.onclick = () => send('choose', { random: true });
    body.append(random, make('small', '', tr('Con una palabra al azar, todos podéis jugar.')));
  }
  return panel;
}

function workshop() {
  const stage = make('div', 'ah-stage');
  const art = cloneShowcase();
  art.querySelectorAll('.ah-tile').forEach(tile => tile.remove());
  const meter = make('div', 'ah-meter');
  meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(maxMisses));
  meter.setAttribute('aria-label', tr('Fallos'));
  for (let i = 0; i < maxMisses; i++) meter.append(make('i'));
  stage.append(art, meter);
  return stage;
}

function puzzle(mask) {
  const line = make('div', 'ah-answer');
  line.setAttribute('role', 'img');
  line.setAttribute('aria-live', 'polite');
  for (const word of mask.split(' ')) {
    const group = make('span', 'ah-word');
    for (const c of word) group.append(make('span', c === '_' ? 'ah-slot' : 'ah-punct', c === '_' ? '' : c));
    line.append(group);
  }
  const total = mask.length;
  const widest = Math.max(...mask.split(' ').map(word => word.length));
  line.style.setProperty('--across', Math.max(6, total <= 10 ? total : Math.min(12, Math.max(widest, 8))));
  return line;
}

function keyboard(press) {
  const pad = make('div', 'ah-keys');
  for (const chars of ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNMÇ']) {
    const row = make('div');
    for (const c of chars) {
      const key = make('button', '', c);
      key.dataset.letter = c;
      key.onclick = () => press(c, key);
      row.append(key);
    }
    pad.append(row);
  }
  return pad;
}

function build(s, press) {
  const board = make('section', 'ah-board');
  const play = make('div', 'ah-play');
  const hint = make('div', 'ah-hint', s.hint || tr('Sin pista'));
  if (s.hint) hint.prepend(make('b', '', tr('Pista')));
  const info = make('div', 'ah-info');
  info.setAttribute('role', 'status');
  play.append(hint, puzzle(s.mask.replace(/\p{L}/gu, '_')), info);
  if (s.me === s.giver) {
    play.append(make('div', 'ah-secret', tr('Tu palabra') + ' · ' + s.answer));
  } else if (s.phase === 'play') play.append(keyboard(press));
  board.append(workshop(), play);
  return board;
}

function paint(board, s, person) {
  const done = s.phase !== 'play';
  const recent = board.dataset.moves !== undefined && s.used.length > Number(board.dataset.moves);
  board.dataset.moves = s.used.length;
  const visible = s.mask.replaceAll(' ', '');
  const answer = s.answer?.replaceAll(' ', '');
  const missed = s.misses > Number(board.dataset.errors);
  board.dataset.errors = s.misses;
  board.classList.toggle('ah-success', s.solved);
  board.classList.toggle('ah-lost', done && !s.solved);
  board.querySelectorAll('.ah-part').forEach(part => part.classList.toggle('fitted', +part.dataset.part <= s.misses));
  const meter = board.querySelector('.ah-meter');
  meter.setAttribute('aria-valuenow', String(s.misses));
  [...meter.children].forEach((light, i) => light.classList.toggle('off', i < s.misses));
  const spoken = done ? s.answer : [...s.mask].map(c => c === '_' ? tr('hueco') : c).join(' ');
  board.querySelector('.ah-answer').setAttribute('aria-label', spoken);
  let delay = 0;
  board.querySelectorAll('.ah-word > span').forEach((slot, i) => {
    if (slot.textContent || (!done && visible[i] === '_')) return;
    slot.textContent = done ? answer[i] : visible[i];
    slot.style.animationDelay = Math.min(240, delay++ * 45) + 'ms';
    slot.classList.add(visible[i] === '_' ? 'ah-reveal' : 'ah-hit');
  });
  const found = [...s.mask].map(keyFor);
  for (const key of board.querySelectorAll('[data-letter]')) {
    if (!s.used.includes(key.dataset.letter)) continue;
    key.disabled = true;
    key.className = found.includes(key.dataset.letter) ? 'correct' : 'wrong';
  }
  const info = board.querySelector('.ah-info');
  if (done) {
    board.querySelector('.ah-keys, .ah-secret')?.remove();
    info.textContent = s.solved ? tr('¡Palabra descubierta!') : tr('¡Robot completo!');
    if (s.phase === 'finished') {
      info.append(make('strong', '', s.won ? tr('¡Misión cumplida!') : tr('Fin de la partida')),
        make('small', '', tr('Palabras resueltas') + ' · ' + s.points + '/' + s.rounds));
    }
  } else if (s.lastPlayer) {
    const letter = s.used.slice(-1);
    const who = s.me === s.lastPlayer ? tr('Tú') : person(s, s.lastPlayer);
    info.textContent = who + ' · ' + letter + (found.includes(letter) ? ' ✓' : ' ×');
  } else info.textContent = s.me === s.giver ? tr('Esta ronda adivinan tus amigos.') : tr('Elige una letra');
  if (recent && !s.won) window.mobile.feedback(s.solved ? 'win' : missed ? 'ah-miss' : 'ah-hit');
}

export function createHangman({ socket, send, enter, showScene, person, action, toast }) {
  const create = document.getElementById('create');
  const solo = make('button', 'ah-solo-start', tr('Jugar en solitario'));
  solo.type = 'button';
  solo.onclick = () => {
    send('create', { name: create.elements.name.value.trim() || tr('Jugador') }, result => {
      enter(result);
      socket.once('state', s => {
        if (s.code === result.code && s.phase === 'lobby' && s.players.length === 1) send('start');
      });
    });
  };
  create.append(solo);

  const scene = document.getElementById('scene');
  for (const button of document.querySelectorAll('.hab-room-toolbar [data-room-action]')) {
    if (!button.title) button.title = button.textContent;
  }
  const status = document.getElementById('game-status');
  // A slow acknowledgement should only lock its own key, never the entire keyboard.
  const press = ({ match, round }, letter, key) => {
    if (!socket.connected) return toast(tr('Reconectando…'));
    if (key.disabled || key.classList.contains('pending')) return;
    key.classList.add('pending');
    socket.timeout(5500).emit('guess', { match, round, letter }, (error, result) => {
      key.classList.remove('pending');
      if (!key.isConnected || key.disabled) return;
      if (error || !result?.ok) toast(result?.error || tr('Sin respuesta del servidor.'));
    });
  };
  document.addEventListener('keydown', e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.key.length !== 1
      || e.target.closest('input, textarea, [contenteditable], dialog') || document.querySelector('dialog[open]')) return;
    const letter = keyFor(e.key);
    if (letter.length === 1 && alphabet.includes(letter)) scene.querySelector('[data-letter="' + letter + '"]')?.click();
  });
  return s => {
    const choosing = s.phase === 'choose';
    const key = [s.match, s.round, choosing, s.canRandom].join(':');
    const score = s.points >= s.goal ? '✓ ' + tr('Palabras resueltas') + ' · ' + s.points
      : tr('Objetivo') + ' · ' + s.points + '/' + s.goal;
    const round = tr('Ronda ') + s.round + '/' + s.rounds;
    if (status.textContent !== round + score) status.replaceChildren(make('span', '', round), make('span', '', score));
    showScene(key, () => choosing ? chooser(s, send, person) : build(s, press.bind(null, s)));
    if (!choosing) paint(scene.firstElementChild, s, person);
    return s.phase === 'result' ? [action(tr('Siguiente ronda'), 'next', undefined, true)] : [];
  };
}
