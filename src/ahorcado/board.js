import { icon } from '../icons.js';
import { tr } from '../mobile-utils.js';
import { cloneShowcase } from '../party/art-motion.js';
import { cheer } from '../party/cheer.js';
import { filled, make, region } from '../party/dom.js';
import { burstAt, calm, fireworks, fly } from './fx.js';
import { alphabet, idleLimit, keyFor, maxMisses, newLetters, randomModes } from './letters.js';

const modeInfo = {
  race: ['race', tr('Carrera'), tr('Cada uno en su pantalla con la misma palabra. Gana quien la descubra antes.')],
  team: ['pair', tr('Todos juntos'), tr('Un solo tablero: compartís las letras y los fallos.')]
};
const pointsText = count => count + (count === 1 ? tr(' punto') : tr(' puntos'));
const say = (text, values) => filled(text, values).join('');
const locale = () => document.documentElement.lang || 'es';
const seconds = ms => (Math.max(100, ms) / 1000).toLocaleString(locale(), { minimumFractionDigits: 1, maximumFractionDigits: 1 }) + ' s';
const clock = ms => { const total = Math.max(0, Math.floor(ms / 1000)); return Math.floor(total / 60) + ':' + String(total % 60).padStart(2, '0'); };
const isOver = s => s.phase === 'result' || s.phase === 'finished';

function button(content, onClick, cls = '') {
  const item = make('button', cls, content);
  item.type = 'button';
  item.onclick = onClick;
  return item;
}

/* Piezas de la mesa */
function workshop() {
  const art = cloneShowcase();
  art.querySelectorAll('.ah-tile').forEach(tile => tile.remove());
  // Propulsores, ojos contentos y humo: solo se ven al acabar la ronda.
  const extra = art.querySelector('.ah-bot').cloneNode(false);
  extra.innerHTML = `<g class="ah-flames" stroke="none"><path d="M162 208h28l-14 40Z" fill="#ff8a5c"/><path d="M168 208h16l-8 25Z" fill="#fff0a8"/><path d="M206 208h28l-14 40Z" fill="#ff8a5c"/><path d="M212 208h16l-8 25Z" fill="#fff0a8"/></g>
    <path class="ah-joy" d="M170 91q8-13 16 0M210 91q8-13 16 0" stroke="#73f3e1" stroke-width="5"/>`;
  const bot = art.querySelector('.ah-bot');
  bot.prepend(extra.firstElementChild);
  bot.append(extra.lastElementChild);
  const meter = make('div', 'ah-meter', Array.from({ length: maxMisses }, () => make('i')));
  meter.setAttribute('role', 'meter');
  meter.setAttribute('aria-valuemin', '0');
  meter.setAttribute('aria-valuemax', String(maxMisses));
  meter.setAttribute('aria-label', tr('Fallos'));
  return make('div', 'ah-stage', art, meter);
}

// Renglones que ocupan las palabras; el espacio entre dos cuenta como siete décimas de hueco y las muy largas se parten.
function rowsFor(words, across) {
  let rows = 1, used = -.7;
  for (const { length } of words) {
    if (used + .7 + length > across && used > 0) { rows++; used = -.7; }
    used += .7 + length;
    while (used > across) { rows++; used -= across; }
  }
  return rows;
}

function puzzle(mask, cls = 'ah-answer') {
  const words = mask.split(' ');
  const line = make('div', cls, words.map(word => make('span', 'ah-word', [...word].map(c => make('span', c === '_' ? 'ah-slot' : 'ah-punct', c === '_' ? '' : c)))));
  line.setAttribute('role', 'img');
  const widest = Math.max(...words.map(word => word.length));
  // Huecos por renglón. En pantallas bajas se aprietan lo justo para ocupar dos renglones como mucho.
  const wide = Math.max(6, mask.length <= 10 ? mask.length : Math.min(12, Math.max(widest, 8)));
  let tight = wide;
  while (tight < 15 && rowsFor(words, tight) > 2) tight++;
  line.style.setProperty('--wide', wide);
  line.style.setProperty('--tight', tight);
  return line;
}

// Descubre las letras nuevas y devuelve cuánto tarda en llegar la última.
// En directo, cada una salta desde su tecla y el hueco se gira al recibirla.
const filledSlots = new WeakMap();
function fill(line, mask, answer, live) {
  if (!filledSlots.has(line)) filledSlots.set(line, new Set());
  const slots = line.querySelectorAll('.ah-word > span');
  let last = 0;
  newLetters(mask, answer, filledSlots.get(line)).forEach(({ index, char, missed }, order) => {
    const slot = slots[index], key = live && !missed && live.querySelector(`[data-letter="${keyFor(char)}"]`);
    const place = () => {
      slot.textContent = char;
      slot.classList.add(missed ? 'ah-reveal' : 'ah-hit');
    };
    if (!live || calm() || document.hidden) return place();
    last = key ? fly(char, key, slot, order, () => {
      slot.classList.add('ah-land');
      place();
      if (slot.isConnected) burstAt(slot, { count: 7, reach: 28, fall: 14 });
    }) : order * 70;
    if (!key) setTimeout(place, last);
  });
  line.setAttribute('aria-label', answer || [...mask].map(c => c === '_' ? tr('hueco') : c).join(' '));
  return last;
}

function keyboard(press) {
  return make('div', 'ah-keys', ['QWERTYUIOP', 'ASDFGHJKLÑ', 'ZXCVBNMÇ'].map(row => make('div', '', [...row].map(c => {
    const key = button(c, () => press(c, key));
    key.dataset.letter = c;
    return key;
  }))));
}

export function createHangman({ socket, send, enter, showScene, person, action, toast }) {
  const status = document.getElementById('game-status'), scene = document.getElementById('scene'), room = document.getElementById('room');
  let state, setup, ui, stage = {}, ticker, idle;

  /* Sin amigos: una partida empieza con un solo toque. */
  const create = document.getElementById('create');
  create.append(button(tr('Jugar en solitario'), () => {
    send('create', { name: create.elements.name.value.trim() || tr('Jugador') }, result => {
      enter(result);
      socket.once('state', s => {
        if (s.code === result.code && s.phase === 'lobby' && s.players.length === 1) send('start');
      });
    });
  }, 'ah-solo-start'));

  const avatarOf = id => { const player = state.players.find(item => item.id === id); return window.mobile.avatar(player.profile || player); };
  const watching = s => !!s.race && s.giver === s.me;

  // Una respuesta lenta solo bloquea su tecla, nunca todo el teclado.
  function press(letter, key) {
    if (!socket.connected) return toast(tr('Reconectando…'));
    if (key.disabled || key.classList.contains('pending') || ui.root.classList.contains('is-waiting')) return;
    key.classList.add('pending');
    socket.timeout(5500).emit('guess', { match: state.match, round: state.round, letter }, (error, result) => {
      key.classList.remove('pending');
      if (!key.isConnected || key.disabled) return;
      if (error || !result?.ok) toast(result?.error || tr('Sin respuesta del servidor.'));
    });
  }
  document.addEventListener('keydown', e => {
    if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || e.isComposing || e.key.length !== 1
      || e.target.closest('input, textarea, [contenteditable], dialog') || document.querySelector('dialog[open]')) return;
    const letter = keyFor(e.key);
    if (letter.length === 1 && alphabet.includes(letter)) scene.querySelector('[data-letter="' + letter + '"]')?.click();
  });

  /* Sala de espera */
  function lobby(s) {
    state = s;
    stopClocks();
    ui = null;
    stage = {};
    room.classList.remove('ah-live', 'ah-solo');
    const host = s.host === s.me;
    showScene('ah-lobby:' + host, () => {
      const modes = make('div', 'ah-modes', randomModes.map(id => {
        const [picture, title, note] = modeInfo[id];
        const item = button([make('span', '', icon(picture)), make('strong', '', title), make('small', '', note)], () => send('configure', { random: id }), 'ah-mode');
        item.dataset.value = id;
        item.disabled = !host;
        return item;
      }));
      setup = make('section', 'ah-setup game-panel', make('h3', '', tr('Si la palabra sale al azar…')), modes,
        make('p', '', tr('Quien elige el azar en su turno mira la ronda, como si la hubiera escrito.')));
      return setup;
    });
    setup.hidden = s.players.length < 2;
    for (const item of setup.querySelectorAll('.ah-mode')) item.setAttribute('aria-pressed', String(item.dataset.value === s.settings.random));
    setup.lastElementChild.hidden = s.settings.random !== 'race';
  }

  /* Elegir la palabra */
  function chooser(s) {
    const body = make('div');
    if (s.me === s.giver) {
      const field = (title, placeholder, limit) => {
        const input = make('input');
        Object.assign(input, { placeholder, maxLength: limit, autocomplete: 'off', spellcheck: false });
        return [make('label', '', title, input), input];
      };
      const [wordLabel, word] = field(tr('Palabra o frase'), tr('Ej. Estrella fugaz'), 24);
      const [hintLabel, hint] = field(tr('Pista opcional'), tr('Ej. Pide un deseo'), 54);
      word.required = true;
      const form = make('form', '', wordLabel, hintLabel, make('button', 'primary', tr('Ocultar palabra')));
      form.onsubmit = e => {
        e.preventDefault();
        send('choose', { text: word.value, clue: hint.value.trim() });
      };
      body.append(make('h2', '', tr('Elige el secreto')), form);
    } else {
      body.append(make('h2', '', person(s, s.giver) + tr(' elige la palabra…')), make('p', '', tr('En cuanto esté lista, aparecerá el teclado.')));
    }
    if (s.canRandom) {
      const note = !s.versus ? tr('Con una palabra al azar, todos podéis jugar.') : s.me === s.giver ? tr('Empieza una carrera: los demás juegan cada uno en su pantalla y tú miras.') : tr('Empieza una carrera: cada uno juega en su pantalla.');
      body.append(button([icon('dice'), ' ' + tr('Elegir al azar')], () => send('choose', { random: true }), 'ah-random'), make('small', '', note));
    }
    return make('section', 'ah-choose game-panel', cloneShowcase(), body);
  }

  /* Marcador entre rivales: aro con lo descubierto y mecha con los fallos. */
  function paintPeople(s) {
    if (!s.versus) return;
    region(ui.people, s.players.map(player => [player.id, player.name, player.online]), () => s.players.map(player => {
      const pic = make('span', 'ah-pic');
      pic.innerHTML = '<svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="20" pathLength="100"/><circle class="ah-ring" cx="22" cy="22" r="20" pathLength="100"/></svg>';
      pic.append(avatarOf(player.id), make('span', 'ah-mark'));
      const item = make('li', player.online ? '' : 'is-away', pic, make('span', 'ah-name', player.id === s.me ? tr('Tú') : player.name), make('span', 'ah-score'), make('span', 'ah-fuse'));
      item.dataset.id = player.id;
      return item;
    }));
    const best = Math.max(...s.players.map(player => player.score));
    for (const item of ui.people.children) {
      const { score } = s.players.find(player => player.id === item.dataset.id), racer = s.race?.racers.find(entry => entry.id === item.dataset.id);
      const winner = !!s.race?.winner && s.race.winner === item.dataset.id;
      item.style.setProperty('--found', racer ? Math.round(racer.found * 100) : 0);
      item.style.setProperty('--misses', racer?.misses ?? 0);
      item.classList.toggle('is-giver', item.dataset.id === s.giver);
      item.classList.toggle('is-out', racer?.misses === maxMisses);
      item.classList.toggle('is-winner', winner);
      item.classList.toggle('is-racing', !!racer);
      const badge = item.children[0].lastElementChild, sign = winner ? 'trophy' : racer?.misses === maxMisses ? 'robot' : item.dataset.id === s.giver ? s.phase === 'choose' ? 'pencil' : 'eye' : '';
      if ((badge.dataset.sign ?? '') !== sign) { badge.dataset.sign = sign; badge.replaceChildren(...(sign ? [icon(sign)] : [])); }
      const text = (best > 0 && score === best ? '★ ' : '') + score;
      if (item.children[2].textContent !== text) item.children[2].textContent = text;
    }
  }

  /* Tablero propio */
  function buildBoard(s) {
    const hint = make('div', 'ah-hint', s.hint && make('b', '', tr('Pista')), s.hint || tr('Sin pista'));
    ui = { people: make('ul', 'ah-people'), info: make('div', 'ah-info') };
    ui.people.setAttribute('aria-label', tr('Marcador'));
    ui.people.hidden = !s.versus;
    ui.info.setAttribute('role', 'status');
    const blank = s.mask.replace(/\p{L}/gu, '_');
    if (watching(s)) {
      ui.lanes = s.race.racers.map(({ id }) => {
        const line = puzzle(blank, 'ah-answer ah-mini');
        const item = make('li', '', avatarOf(id), make('div', '', make('strong', '', person(s, id)), line), make('span', 'ah-fuse'));
        item.dataset.id = id;
        return item;
      });
      ui.root = make('section', 'ah-board ah-watch', ui.people, make('div', 'ah-play', hint, make('div', 'ah-secret', tr('Palabra al azar') + ' · ' + s.answer), ui.info, make('ul', 'ah-lanes', ui.lanes)));
    } else {
      ui.stage = workshop();
      ui.answer = puzzle(blank);
      ui.answer.setAttribute('aria-live', 'polite');
      const author = s.me === s.giver;
      ui.keys = !author && s.phase === 'play' && s.misses < maxMisses ? keyboard(press) : null;
      ui.root = make('section', 'ah-board', ui.people, ui.stage, make('div', 'ah-play', hint, ui.answer, ui.info,
        author && make('div', 'ah-secret', tr('Tu palabra') + ' · ' + s.answer), ui.keys));
    }
    return ui.root;
  }

  // Titular al acabar la ronda y, en la última, el de la partida.
  function headline(s) {
    const { race } = s;
    let title, note;
    if (race) {
      const misses = race.racers.find(racer => racer.id === race.winner)?.misses ?? 0;
      title = !race.winner ? tr('Nadie la ha descubierto') : race.racers.length < 2 ? tr('¡Palabra descubierta!') : race.winner === s.me ? tr('¡La has descubierto antes que nadie!') : say(tr('¡{name} gana la carrera!'), { name: person(s, race.winner) });
      note = race.winner && say(misses > 1 ? tr('En {time} y con {n} fallos') : misses ? tr('En {time} y con un solo fallo') : tr('En {time} y sin un solo fallo'), { time: seconds(race.time), n: String(misses) });
    } else {
      title = s.solved ? tr('¡Palabra descubierta!') : tr('¡Robot completo!');
      note = !s.versus ? '' : s.solved ? tr('Un punto para cada persona que adivinaba') : s.giver ? say(tr('Un punto para {name}'), { name: person(s, s.giver) }) : '';
    }
    const lines = [title, note && make('small', '', note)];
    if (s.phase !== 'finished') return lines;
    if (!s.versus) return [...lines, make('strong', '', s.won ? tr('¡Misión cumplida!') : tr('Fin de la partida')), make('small', '', tr('Palabras resueltas') + ' · ' + s.points + '/' + s.rounds)];
    const ranking = [...s.players].sort((a, b) => b.score - a.score), best = ranking[0].score;
    const champions = best > 0 ? ranking.filter(player => player.score === best) : [];
    const final = !champions.length ? tr('Fin de la partida') : champions.length > 1 ? tr('¡Empate en lo más alto!') : s.won ? tr('¡Has ganado la partida!') : say(tr('{name} gana la partida'), { name: champions[0].name });
    return [...lines, make('strong', '', final), make('ol', 'ah-podium', ranking.map((player, i) => {
      const row = make('li', best > 0 && player.score === best ? 'is-best' : '', make('span', '', best > 0 && player.score === best ? icon('trophy') : String(ranking.findIndex(other => other.score === player.score) + 1)),
        avatarOf(player.id), make('span', 'ah-name', player.name), make('b', '', pointsText(player.score)));
      row.style.setProperty('--i', i);
      return row;
    }))];
  }

  function paintInfo(s) {
    const over = isOver(s), out = !!s.race && s.misses === maxMisses;
    region(ui.info, [s.phase, s.used, s.lastPlayer, s.won, s.race?.winner, over && s.players.map(player => [player.name, player.score])], () => {
      if (over) return headline(s);
      if (watching(s)) return tr('Te toca mirar. Que no se te escape la palabra.');
      if (out) return tr('¡Robot completo! Espera a que acabe la carrera.');
      const letter = s.used.slice(-1);
      if (!letter) return s.me === s.giver ? tr('Esta ronda adivinan tus amigos.') : tr('Elige una letra');
      const right = [...s.mask].some(c => keyFor(c) === letter);
      return (s.race ? '' : (s.me === s.lastPlayer ? tr('Tú') : person(s, s.lastPlayer)) + ' · ') + letter + (right ? ' ✓' : ' ×');
    });
  }

  function paintBoard(s, live) {
    const over = isOver(s), missed = live && s.misses > stage.misses;
    const landed = fill(ui.answer, s.mask, over ? s.answer : undefined, live && (ui.keys || ui.root));
    ui.stage.querySelectorAll('.ah-part').forEach(part => part.classList.toggle('fitted', +part.dataset.part <= s.misses));
    const meter = ui.stage.lastElementChild;
    meter.setAttribute('aria-valuenow', String(s.misses));
    [...meter.children].forEach((light, i) => light.classList.toggle('off', i < s.misses));
    const found = [...s.mask].map(keyFor);
    for (const key of ui.keys?.querySelectorAll('button') ?? []) if (s.used.includes(key.dataset.letter)) {
      key.disabled = true;
      key.className = found.includes(key.dataset.letter) ? 'correct' : 'wrong';
    }
    if (missed) {
      ui.stage.classList.remove('is-hit');
      void ui.stage.offsetWidth;
      ui.stage.classList.add('is-hit');
      const part = ui.stage.querySelector(`.ah-part[data-part="${s.misses}"]`);
      setTimeout(() => { if (part.isConnected) burstAt(part, { count: 9, reach: 34, colors: ['#ffd383', '#ff91a3', '#fff'] }); }, 190);
    }
    if (over || s.race && s.misses === maxMisses) {
      ui.keys?.remove();
      ui.keys = null;
    }
    return landed;
  }
  function paintLanes(s, live) {
    for (const lane of ui.lanes) {
      const racer = s.race.racers.find(item => item.id === lane.dataset.id);
      lane.hidden = !racer;
      if (!racer) continue;
      fill(lane.querySelector('.ah-answer'), racer.mask, undefined, live && lane);
      lane.style.setProperty('--misses', racer.misses);
      lane.classList.toggle('is-out', racer.misses === maxMisses);
      lane.classList.toggle('is-winner', s.race.winner === racer.id);
    }
  }

  /* Relojes: cuenta atrás, cronómetro y botón para cerrar una ronda parada. */
  function stopClocks() { clearInterval(ticker); clearTimeout(idle); ticker = idle = undefined; }
  function startRace(s) {
    const began = performance.now() - s.race.elapsed, timer = status.querySelector('.ah-clock');
    let shown;
    const count = make('div', 'ah-count');
    count.setAttribute('aria-hidden', 'true');
    const tick = () => {
      if (!ui?.root.isConnected) return stopClocks();
      const now = performance.now() - began, step = now < 0 ? Math.ceil(-now / 1000) : 0;
      if (timer) timer.textContent = '⏱ ' + clock(now);
      if (step === shown) return;
      if (step) {
        ui.root.classList.add('is-waiting');
        count.replaceChildren(make('b', '', String(step)));
        if (!count.isConnected) ui.root.append(count);
        window.mobile.feedback('chime-' + (3 - step));
      } else {
        ui.root.classList.remove('is-waiting');
        if (shown) {
          count.replaceChildren(make('b', 'ah-go', tr('¡Ya!')));
          window.mobile.feedback('unlock');
          setTimeout(() => count.remove(), 650);
        }
      }
      shown = step;
    };
    tick();
    ticker = setInterval(tick, 100);
  }

  function celebrate(s, landed) {
    const later = (delay, run) => { const { root } = ui; setTimeout(() => { if (root.isConnected) run(); }, calm() ? 0 : delay); };
    const good = s.solved || s.won || watching(s) && !!s.race.winner;
    if (good) later(landed + 420, () => fireworks(ui.stage ?? ui.root, s.phase === 'finished' && s.won ? 16 : 8));
    // Primero despega el robot; luego, el nombre de quien ha ganado la carrera.
    if (s.race?.winner && s.phase !== 'finished' && s.race.racers.length > 1) later(landed + 1700, () => cheer({ picture: 'bolt', title: tr('Descubierta en ') + seconds(s.race.time), name: s.race.winner === s.me ? tr('¡Primer puesto!') : person(s, s.race.winner), detail: s.answer, color: '#73f3e1', second: '#ffd383' }));
  }

  function render(s) {
    const before = state;
    state = s;
    room.classList.add('ah-live');
    room.classList.toggle('ah-solo', s.players.length === 1);
    room.classList.toggle('ah-versus', s.versus);
    const choosing = s.phase === 'choose', key = [s.match, s.round, s.phase === 'choose'].join(':');
    const mine = s.players.find(player => player.id === s.me);
    region(status, [s.match, s.round, s.rounds, s.points, s.goal, mine?.score, s.versus, !!s.race && s.phase === 'play'], () => [make('span', '', tr('Ronda ') + s.round + '/' + s.rounds),
      s.race && s.phase === 'play' ? make('span', 'ah-clock') : make('span', '', s.versus ? pointsText(mine.score) : (s.points >= s.goal ? '✓ ' + tr('Palabras resueltas') + ' · ' + s.points : tr('Objetivo') + ' · ' + s.points + '/' + s.goal))]);
    if (choosing) {
      stopClocks();
      showScene([key, s.canRandom].join(':'), () => {
        ui = { people: make('ul', 'ah-people') };
        ui.people.hidden = !s.versus;
        return make('div', 'ah-turn', ui.people, chooser(s));
      });
      paintPeople(s);
      stage = { key };
      return [];
    }
    showScene(key, () => buildBoard(s));
    const same = stage.key === key, over = isOver(s), live = same && before?.rev !== s.rev, ending = live && over && !stage.over;
    paintPeople(s);
    const landed = ui.stage ? paintBoard(s, live) : paintLanes(s, live) ?? 0;
    // Las letras llegan antes de cantar victoria.
    const finish = () => {
      ui.root.classList.toggle('ah-success', over && (s.solved || !!s.race && watching(s) && !!s.race.winner));
      ui.root.classList.toggle('ah-lost', over && !s.solved && !s.race || !!s.race && s.misses === maxMisses);
      ui.root.classList.toggle('ah-over', over);
      paintInfo(s);
    };
    if (landed && s.solved) { const { root } = ui; setTimeout(() => { if (root === ui?.root) finish(); }, landed + 120); } else finish();
    if (over) ui.answer?.querySelectorAll('.ah-word > span').forEach((slot, i) => slot.style.setProperty('--i', i));
    if (!same) stopClocks();
    if (over) stopClocks();
    else if (s.race && !ticker) startRace(s);
    if (live && !over && s.used.length > (stage.used ?? 0)) window.mobile.feedback(s.misses > stage.misses ? 'ah-miss' : 'ah-hit');
    if (ending) {
      if (s.solved && !s.won) window.mobile.feedback('win');
      celebrate(s, landed);
    }
    stage = { key, over, misses: s.misses, used: s.used.length, endedAt: ending ? performance.now() : stage.endedAt };
    // Si nadie toca nada durante un rato, quien mira puede seguir adelante.
    clearTimeout(idle);
    const close = s.phase === 'play' && s.canFinish && action(tr('Terminar la ronda'), 'finish');
    if (close) {
      const someone = s.players.some(player => player.online && (s.race ? s.race.racers.some(racer => racer.id === player.id && racer.misses < maxMisses) : player.id !== s.giver));
      close.hidden = someone;
      if (someone) idle = setTimeout(() => { close.hidden = false; }, idleLimit + 1000);
    }
    if (s.phase !== 'result') return close ? [close] : [];
    // El botón sale donde estaba el teclado: se activa un poco después para que nadie lo pulse sin querer.
    const next = action(tr('Siguiente ronda'), 'next', undefined, true), wait = 1300 - (performance.now() - (stage.endedAt ?? -Infinity));
    if (wait > 0) {
      next.disabled = true;
      setTimeout(() => { next.disabled = false; }, wait);
    }
    return [next];
  }
  return { lobby, render };
}
