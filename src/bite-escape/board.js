import { icon } from '../icons.js';
import { tr } from '../mobile-utils.js';
import { filled, make, region } from '../party/dom.js';
import { keyIcon, lockIcon, medal, scenery } from './art.js';
import { clueContent, glyph } from './clues.js';
import { createLock, medalLabel } from './locks.js';
import { escapeLevels, escapeThemes, hintCost } from './rules.js';
import { arrows, bells, levels, rooms, themes } from './themes.js';

const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const clock = ms => [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map(n => String(n).padStart(2, '0')).join(':');
const text = (template, values) => filled(template, values).join('');

export function createEscape({ socket, send, showScene, person, toast }) {
  const mobile = window.mobile;
  const feedback = type => mobile.feedback(type);
  let state, setup, ui, lock, timer, offset = 0, asking, counted = new Set();
  const me = () => state.me;
  const who = id => id === state.me ? tr('Tú') : person(state, id);
  const button = (content, onClick, cls = '', disabled = false) => {
    const item = make('button', cls, content);
    item.type = 'button';
    item.disabled = disabled;
    item.onclick = onClick;
    return item;
  };
  const face = id => {
    const player = state.players.find(item => item.id === id);
    return player ? mobile.avatar(player.profile || player) : make('span');
  };

  // Varias personas juegan a la vez, así que las jugadas no esperan unas a otras.
  function emit(event, data = {}, done) {
    if (!socket.connected) {
      toast(tr('Reconectando…'));
      return done?.(false);
    }
    const { rev, round, match } = state;
    socket.timeout(5500).emit(event, { ...data, rev, round, match }, (error, result) => {
      const ok = !error && !!result?.ok;
      if (!ok) toast(result?.error || tr('Sin respuesta del servidor.'));
      done?.(ok);
    });
  }

  function dress(theme) { document.body.dataset.theme = theme; }
  function stop() {
    clearInterval(timer);
    clearTimeout(asking);
    lock?.stop?.();
    lock = ui = asking = null;
  }

  /* Sala de espera */
  function lobby(s) {
    state = s;
    stop();
    const host = s.host === s.me;
    showScene('es-lobby:' + host, () => {
      const pick = (content, value, patch, cls) => {
        const item = button(content, () => send('configure', { ...state.settings, ...patch }), cls, !host);
        item.dataset.value = value;
        return item;
      };
      const stories = make('div', 'es-stories', ...escapeThemes.map(id => pick([scenery(id), make('span', 'es-story-name', make('i', '', icon(themes[id].icon)), make('strong', '', themes[id].name))], id, { theme: id }, 'es-story')),
        pick([icon('dice', 'es-story-random'), make('span', 'es-story-name', make('strong', '', tr('Sorpresa')))], 'random', { theme: 'random' }, 'es-story es-story--random'));
      const steps = make('div', 'game-segments', ...Object.entries(levels).map(([id, [name]]) => pick(name, id, { level: id })));
      const note = make('p', 'game-setup-note'), time = make('span', 'game-setup-total');
      setup = { stories, steps, note, time };
      return make('section', 'game-panel game-setup es-setup',
        make('div', 'game-setup-head', make('h3', '', tr('Aventura'))), stories,
        make('div', 'game-setup-head', make('h3', '', tr('Dificultad')), time), steps, note,
        !host && make('p', 'game-setup-note', tr('Quien ha creado la sala elige la aventura.')));
    });
    const { theme, level } = s.settings;
    for (const [box, value] of [[setup.stories, theme], [setup.steps, level]]) {
      for (const item of box.children) item.setAttribute('aria-pressed', String(item.dataset.value === value));
    }
    setup.note.textContent = levels[level][1];
    setup.time.textContent = text(tr('{n} minutos'), { n: escapeLevels[level].minutes });
    dress(theme === 'random' ? 'faro' : theme);
  }

  /* Marco común: decorado, título, progreso y reloj */
  function frame(content) {
    const time = make('time', 'es-clock'), title = make('h2', ''), step = make('small', '');
    const track = make('ol', 'es-track');
    track.setAttribute('aria-hidden', 'true');
    const head = make('header', 'es-top', scenery(state.theme), make('div', 'es-heading', step, title), make('div', 'es-time', time), track);
    ui = { time, title, step, track, head };
    return make('section', 'es-board', head, content);
  }
  function paintHead(s, title, step) {
    ui.title.textContent = title;
    ui.step.textContent = step;
    region(ui.track, [s.round, s.rounds, s.phase], () => Array.from({ length: s.rounds }, (_, i) =>
      make('li', i + 1 < s.round || (i + 1 === s.round && ['cleared', 'finished'].includes(s.phase) && (s.phase === 'cleared' || s.escaped)) ? 'is-done' : i + 1 === s.round ? 'is-here' : '')));
    clearInterval(timer);
    const show = () => {
      const left = s.phase === 'escape' ? Math.max(0, s.deadline - Date.now() - offset) : s.clock;
      const label = clock(left);
      if (ui.time.textContent !== label) ui.time.textContent = label;
      ui.time.classList.toggle('is-urgent', s.phase === 'escape' && left < 60_000);
      if (ui.wait) ui.wait.textContent = text(tr('Continúa en {n} s'), { n: Math.max(0, Math.ceil((s.deadline - Date.now() - offset) / 1000)) });
    };
    show();
    if (s.phase !== 'finished') timer = setInterval(show, 250);
  }

  // Botón de «listo», común a la introducción y al descanso entre salas.
  function readyBar(s, label) {
    region(ui.ready, [s.ready, s.players.map(p => [p.id, p.online]), s.host], () => {
      const mine = s.ready.includes(s.me), alone = s.players.filter(p => p.online).length === 1;
      const faces = make('ul', 'es-faces', ...s.players.filter(p => p.online).map(p => {
        const item = make('li', s.ready.includes(p.id) ? 'is-ready' : '', face(p.id));
        item.title = p.name;
        return item;
      }));
      return [!alone && faces, !mine ? button(label, () => emit('ready'), 'primary es-go')
        : s.host === s.me ? button(tr('Seguir sin esperar'), () => emit('go'), 'es-go') : make('p', 'es-waiting', tr('Listo. Esperando al resto…'))];
    });
  }
  function briefing(s) {
    const alone = s.players.length === 1;
    const steps = alone ? [
      ['scroll', tr('Todas las pistas son tuyas'), tr('Léelas con calma: juntas solo dejan una solución.')],
      ['wrench', tr('Mueve el cierre'), tr('Toca las piezas hasta que todo cuadre con las pistas.')],
      ['key', tr('Abre'), tr('Si fallas pierdes 20 segundos. Hay ayudas, pero cuestan tiempo.')]
    ] : [
      ['whisper', tr('Cada pantalla tiene pistas distintas'), tr('Las tuyas solo las ves tú. Léelas en voz alta: nadie puede resolverlo por su cuenta.')],
      ['wrench', tr('El cierre es de todos'), tr('Lo que mueve una persona lo ven las demás al momento. Poneos de acuerdo.')],
      ['key', tr('Hacen falta dos llaves'), tr('Cuando lo tengáis, dos personas giran su llave. Si falla, perdéis 20 segundos.')]
    ];
    showScene('es:' + s.match + ':briefing', () => {
      stop();
      const ready = make('div', 'es-ready'), wait = make('p', 'es-auto');
      const node = frame(make('div', 'es-page', make('p', 'es-story-text', themes[s.theme].story),
        make('ol', 'es-how', ...steps.map(([picture, title, detail]) => make('li', '', make('span', '', icon(picture)), make('div', '', make('strong', '', title), make('p', '', detail))))), ready, wait));
      Object.assign(ui, { ready, wait });
      return node;
    });
    paintHead(s, themes[s.theme].name, text(tr('{n} salas · {m} minutos'), { n: s.rounds, m: escapeLevels[s.level].minutes }));
    readyBar(s, tr('¡Entrar!'));
  }

  // La solución, dibujada igual que el cierre.
  function answer({ type, answer: value, medal: real }, theme) {
    switch (type) {
      case 'order': return make('div', 'es-answer', ...value.map(item => make('span', '', icon(themes[theme].items[item][0]))));
      case 'code': return make('div', 'es-answer es-try', ...value.map(digit => make('b', '', String(digit))));
      case 'sums': return make('div', 'es-answer', ...value.map((digit, i) => make('span', 'es-pair', glyph(i), make('b', '', String(digit)))));
      case 'levers': return make('div', 'es-answer es-try', ...value.map((up, i) => make('span', 'es-pair', make('small', '', String(i + 1)), make('b', '', up ? '↑' : '↓'))));
      case 'medals': return make('div', 'es-answer es-answer--medal', medal(real), make('span', '', medalLabel(real)));
      case 'ritual': return make('div', 'es-answer', ...value.map(bell => {
        const dot = make('i', 'es-note');
        dot.style.background = bells[bell][1];
        dot.title = bells[bell][0];
        return dot;
      }));
      default: return null;
    }
  }
  function cleared(s) {
    showScene(['es', s.match, s.round, 'cleared'].join(':'), () => {
      stop();
      const ready = make('div', 'es-ready'), wait = make('p', 'es-auto');
      const [picture, name] = rooms[s.next];
      const node = frame(make('div', 'es-page es-page--center', make('p', 'es-win', icon('unlocked'), ' ' + text(tr('Superada en {time}'), { time: clock(s.splits.at(-1)) })),
        answer(s.solution, s.theme), make('div', 'es-next', make('span', '', icon(picture)), make('div', '', make('small', '', tr('Siguiente sala')), make('strong', '', name), make('p', '', themes[s.theme].scenes[s.next]))), ready, wait));
      Object.assign(ui, { ready, wait });
      return node;
    });
    paintHead(s, rooms[s.solution.type][1], text(tr('Sala {n} de {m} superada'), { n: s.round, m: s.rounds }));
    readyBar(s, tr('Siguiente sala'));
  }
  function finished(s) {
    showScene(['es', s.match, 'finished'].join(':'), () => {
      stop();
      const done = s.splits.length;
      const facts = [[tr('Salas'), done + '/' + s.rounds], [s.escaped ? tr('Tiempo restante') : tr('Tiempo'), clock(s.escaped ? s.clock : 0)], [tr('Fallos'), String(s.mistakes)], [tr('Ayudas'), String(s.hints)]];
      const rating = make('p', 'es-stars', ...[1, 2, 3].map(n => make('span', n <= s.stars ? 'is-on' : '', '★')));
      rating.setAttribute('role', 'img');
      rating.setAttribute('aria-label', text(tr('{n} de 3 estrellas'), { n: s.stars }));
      const missed = !s.escaped && s.solution && answer(s.solution, s.theme);
      return frame(make('div', 'es-page es-page--center' + (s.escaped ? ' is-win' : ''), s.escaped ? rating : make('span', 'es-lost', '⏳'),
        make('p', 'es-story-text', s.escaped ? themes[s.theme].ending : themes[s.theme].failure),
        make('dl', 'es-facts', ...facts.map(([label, value]) => make('div', '', make('dt', '', label), make('dd', '', value)))),
        missed && make('div', 'es-missed', make('small', '', tr('Os faltó esto:')), missed),
        done > 0 && make('ol', 'es-splits', ...s.splits.map((ms, i) => make('li', '', make('span', '', String(i + 1)), make('b', '', clock(ms)))))));
    });
    paintHead(s, s.escaped ? tr('¡Habéis escapado!') : tr('Se acabó el tiempo'), themes[s.theme].name);
  }

  /* Sala en juego */
  function buildRoom(s) {
    stop();
    counted = new Set();
    const { type } = s.puzzle;
    const [, , goal, how] = rooms[type];
    lock = createLock(type, { emit, me, feedback, theme: themes[s.theme], person: who });
    const lockBox = make('section', 'es-lock es-lock--' + type, lock.node), keys = make('div', 'es-keys'), known = make('p', 'es-tip');
    const clues = make('section', 'es-clues'), team = make('ul', 'es-team'), log = make('ol', 'es-log');
    log.setAttribute('role', 'log');
    const field = make('input', '');
    Object.assign(field, { type: 'text', maxLength: 140, placeholder: tr('Escribe al equipo'), autocomplete: 'off' });
    field.setAttribute('aria-label', tr('Mensaje para el equipo'));
    const form = make('form', 'es-say', field, make('button', '', tr('Enviar')));
    form.onsubmit = event => {
      event.preventDefault();
      const message = field.value.trim();
      if (!message) return;
      field.value = '';
      emit('say', { text: message }, ok => { if (!ok && !field.value) field.value = message; });
    };
    const hint = make('div', 'es-hint');
    const node = frame(make('div', 'es-room',
      make('div', 'es-goal', make('p', 'es-flavour', themes[s.theme].scenes[type]), make('strong', '', goal), !s.puzzle.solo && make('span', '', how)),
      make('div', 'es-main', lockBox, known, keys),
      make('aside', 'es-side', clues, team, hint, make('section', 'es-chat', log, form))));
    Object.assign(ui, { lockBox, keys, known, clues, team, log, field, hint, chat: log.parentNode });
    return node;
  }

  function paintKeys({ puzzle }) {
    if (['floor', 'ritual'].includes(puzzle.type)) return ui.keys.remove();
    const single = puzzle.type !== 'medals' || puzzle.board.out.filter(out => !out).length === 1;
    region(ui.keys, [puzzle.keys, puzzle.need, single, state.me], () => {
      const mine = puzzle.keys.includes(state.me), alone = puzzle.need < 2;
      const slots = make('span', 'es-slots', ...Array.from({ length: puzzle.need }, (_, i) =>
        puzzle.keys[i] ? make('span', 'is-turned', face(puzzle.keys[i])) : make('span', '', keyIcon())));
      const label = alone ? tr('Abrir') : mine ? tr('Soltar mi llave') : tr('Girar mi llave');
      const status = alone ? '' : mine ? tr('Falta otra persona: ¡que gire la suya!') : puzzle.keys.length ? text(tr('{name} ya ha girado la suya. ¿Estás de acuerdo?'), { name: who(puzzle.keys[0]) })
        : tr('Abren dos llaves a la vez. Si algo cambia, se sueltan.');
      return [button([alone ? lockIcon() : slots, make('span', '', label)], () => {
        feedback('select');
        emit('turn', { version: state.puzzle.version });
      }, 'es-key' + (mine ? ' is-mine' : '') + (puzzle.keys.length && !mine ? ' is-calling' : ''), !single), status && make('p', '', status)];
    });
  }
  function paintClues(s) {
    const { puzzle } = s, { type } = puzzle;
    const alone = s.players.filter(p => p.online).length === 1;
    region(ui.clues, [type, puzzle.clues, puzzle.traps?.length, puzzle.solo, alone, type === 'ritual' && puzzle.bells], () => {
      if (type === 'floor') return [make('h3', '', alone ? tr('Lo que ves') : tr('Lo que solo ves tú')), make('p', 'es-legend', make('i', 'es-tile is-trap'), make('span', '', alone
        ? tr('Las baldosas rotas se iluminan por turnos. Recuérdalas y llega a la puerta.')
        : text(tr('Tienes {n} baldosas rotas en rojo. Avisa antes de que alguien las pise.'), { n: puzzle.traps.length })))];
      if (type === 'ritual') return [make('h3', '', alone ? tr('Cómo se toca') : tr('Lo que solo ves tú')), make('p', 'es-legend', make('i', 'es-legend-bell', icon('bell')), make('span', '', alone
        ? tr('Escucha la melodía y repítela con las campanas. Puedes oírla las veces que quieras.')
        : tr('Arriba ves algunos pasos: di en voz alta qué campana toca. Cada «?» lo ve la persona que sale debajo.')))];
      return [make('h3', '', alone ? tr('Las pistas') : tr('Tus pistas'), !alone && make('small', '', tr('Solo las ves tú'))),
        make('ul', '', ...puzzle.clues.map(clue => {
          const key = JSON.stringify(clue);
          const card = make('button', 'es-clue es-clue--' + type, make('span', 'es-clue-body', clueContent(type, clue, themes[s.theme])), make('i', 'es-check', '✓'));
          card.type = 'button';
          card.title = tr('Toca para marcarla como contada');
          card.setAttribute('aria-pressed', String(counted.has(key)));
          card.onclick = () => {
            if (counted.has(key)) counted.delete(key);
            else counted.add(key);
            card.setAttribute('aria-pressed', String(counted.has(key)));
            feedback('select');
          };
          return make('li', '', card);
        })),
        make('p', 'es-note-small', alone ? tr('Toca una pista para marcarla como usada.') : tr('Toca una pista cuando ya la hayas contado.'))];
    });
  }
  function paintTeam(s) {
    const { puzzle } = s;
    ui.team.hidden = s.players.length < 2;
    region(ui.team, [s.players.map(p => [p.id, p.online, p.name]), puzzle.shares, puzzle.movers, puzzle.bells, puzzle.last], () => s.players.filter(p => p.id !== s.me).map(p => {
      const share = puzzle.shares?.[p.id], own = puzzle.bells?.filter(id => id === p.id).length;
      const note = !p.online ? tr('Sin conexión') : puzzle.movers ? tr('Mueve') + ' ' + arrows.filter((_, dir) => puzzle.movers[dir].includes(p.id)).join(' ')
        : puzzle.bells ? own === 1 ? tr('1 campana') : text(tr('{n} campanas'), { n: own }) : share === 1 ? tr('1 pista') : text(tr('{n} pistas'), { n: share });
      return make('li', [!p.online && 'is-away', puzzle.last === p.id && 'is-active'].filter(Boolean).join(' '), face(p.id), make('span', '', make('strong', '', p.name), make('small', '', note)));
    }));
  }
  function paintHint(s) {
    region(ui.hint, [s.hintsLeft], () => {
      if (!s.hintsLeft) return make('p', 'es-waiting', tr('No quedan ayudas en esta sala.'));
      const label = [make('span', '', icon('bulb'), ' ' + tr('Pedir una ayuda')), make('small', '', text(tr('−{s} s · quedan {n}'), { s: hintCost, n: s.hintsLeft }))];
      const ask = button(label, () => {
        // Cuesta tiempo a todo el equipo: hay que tocar dos veces.
        if (!asking) {
          ask.classList.add('is-sure');
          ask.firstChild.textContent = tr('¿Seguro? Toca otra vez');
          asking = setTimeout(() => {
            asking = null;
            ask.classList.remove('is-sure');
            ask.firstChild.replaceChildren(icon('bulb'), ' ' + tr('Pedir una ayuda'));
          }, 3000);
          return;
        }
        clearTimeout(asking);
        asking = null;
        emit('hint', { count: state.puzzle.tips.length });
      }, 'es-ask');
      return ask;
    });
    const { type, tips } = s.puzzle, tip = tips.at(-1), theme = themes[s.theme];
    region(ui.known, [tips.length, type], () => {
      if (!tip) return null;
      const known = type === 'order' ? text(tr('En el hueco {n} va: {name}.'), { n: tip.slot + 1, name: theme.items[tip.value][1] })
        : type === 'code' ? text(tr('La cifra {n} es un {v}.'), { n: tip.slot + 1, v: tip.value })
        : type === 'sums' ? [glyph(tip.slot), ' = ' + tip.value]
        : type === 'levers' ? text(tip.up ? tr('La palanca {n} va arriba.') : tr('La palanca {n} va abajo.'), { n: tip.lever + 1 })
        : type === 'medals' ? tip.rescued === undefined ? text(tr('Hemos tachado {n} falsos.'), { n: tip.removed }) : tr('Habíais tachado el auténtico: ya está de vuelta.')
        : type === 'floor' ? tr('Las próximas baldosas seguras brillan en verde.') : tr('Todo el mundo ve ahora más pasos de la melodía.');
      return [icon('bulb'), ' ', known].flat();
    });
    ui.known.hidden = !tip;
  }
  let heard = 0;
  function paintChat(s) {
    const latest = s.chat.at(-1);
    ui.chat.hidden = s.players.length < 2;
    if (region(ui.log, s.chat.map(item => item.id), () => s.chat.slice(-12).map(item => make('li', item.player === s.me ? 'is-mine' : '', make('b', '', item.player === s.me ? tr('Tú') : item.name), item.text)))) ui.log.scrollTop = ui.log.scrollHeight;
    if (latest && latest.id > heard && latest.player !== s.me) {
      const box = ui.log.getBoundingClientRect();
      // En el móvil el chat queda abajo: si no está a la vista, el mensaje sale también como aviso.
      if (heard >= 0 && (box.top > innerHeight - 40 || box.bottom < 60)) toast(latest.name + ': ' + latest.text);
    }
    heard = latest?.id ?? 0;
  }
  function room(s) {
    showScene(['es', s.match, s.round].join(':'), () => buildRoom(s));
    paintHead(s, rooms[s.puzzle.type][1], text(tr('Sala {n} de {m}'), { n: s.round, m: s.rounds }));
    lock.update(s.puzzle);
    paintKeys(s);
    paintClues(s);
    paintTeam(s);
    paintHint(s);
    paintChat(s);
  }

  /* Efectos: puerta que se abre, fallos y ayudas */
  function openDoor(s) {
    if (reduced() || document.hidden) return;
    document.querySelector('.es-door')?.remove();
    const door = make('div', 'es-door', make('i', 'es-door-light'), make('i', 'es-door-leaf'), make('i', 'es-door-leaf es-door-leaf--right'), make('span', 'es-door-lock', lockIcon()),
      make('strong', '', s.phase === 'finished' ? tr('¡Fuera!') : tr('¡Abierta!')));
    door.setAttribute('aria-hidden', 'true');
    document.body.append(door);
    setTimeout(() => door.remove(), 2300);
  }
  function react(last, s) {
    const same = last?.match === s.match;
    if (same && last.phase === 'escape' && (s.phase === 'cleared' || (s.phase === 'finished' && s.escaped))) {
      feedback('unlock');
      openDoor(s);
    }
    if (!same || !s.event || s.event.id === last.event?.id) return;
    const { kind, seconds, player } = s.event, name = who(player), mine = player === s.me;
    const message = kind === 'hint' ? (mine ? tr('Has pedido una ayuda.') : name + ' ' + tr('ha pedido una ayuda.'))
      : kind === 'fall' ? (mine ? tr('Has pisado una baldosa rota. Volvéis a la entrada.') : name + ' ' + tr('ha pisado una baldosa rota. Volvéis a la entrada.'))
      : kind === 'note' ? tr('Esa campana no tocaba. La melodía empieza de nuevo.') : tr('No se abre: hay algo que no cuadra.');
    toast(message + ' −' + seconds + ' s');
    if (kind !== 'hint') {
      feedback('ah-miss');
      if (!reduced()) ui?.lockBox?.animate([0, -9, 8, -6, 4, 0].map(x => ({ transform: `translateX(${x}px)` })), { duration: 430, easing: 'ease-out' });
    }
    if (ui?.time && s.phase === 'escape') {
      const loss = make('span', 'es-loss', '−' + seconds + ' s');
      ui.time.parentNode.append(loss);
      setTimeout(() => loss.remove(), 1600);
    }
  }

  function render(s) {
    const last = state;
    state = s;
    if (s.now) offset = s.now - Date.now();
    dress(s.theme);
    const moved = last && (last.phase !== s.phase || last.round !== s.round);
    if (s.phase === 'briefing') briefing(s);
    else if (s.phase === 'cleared') cleared(s);
    else if (s.phase === 'finished') finished(s);
    else room(s);
    react(last, s);
    if (moved && ui.head.getBoundingClientRect().top < 0) ui.head.scrollIntoView({ block: 'start' });
  }

  return { lobby, render, stop };
}
