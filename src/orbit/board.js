import { tr } from '../mobile-utils.js';
import { icon } from '../icons.js';
import { cheer } from '../party/cheer.js';
import { filled, make, region } from '../party/dom.js';
import { createDial } from './dial.js';
import { bands, clueLimit, goalFor, maxPoints, modeFor, roundOptions, roundsFor } from './rules.js';

const modeInfo = {
  team: ['team', tr('En equipo'), tr('Los puntos de quienes adivinan hacen media y suman para toda la mesa.')],
  solo: ['trophy', tr('Cada uno lo suyo'), tr('Cada persona suma sus propios puntos. Quien da la pista gana la media.')]
};
// Entre dos no hay mesa ni equipo: es un duelo o una pareja.
const pairInfo = {
  solo: ['swords', tr('Duelo'), tr('Uno contra uno. Os turnáis para dar la pista y suma puntos quien adivina.')],
  team: ['pair', tr('En pareja'), tr('Jugáis juntos: sumad puntos hasta llegar a la meta.')]
};
const verdicts = [tr('Perdidos en el espacio'), tr('Por los pelos'), tr('Buena señal'), tr('¡Casi en el centro!'), tr('¡Diana!')];
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const pointsText = count => count + (count === 1 ? tr(' punto') : tr(' puntos'));
const decimal = value => Number(value.toFixed(1)).toLocaleString(document.documentElement.lang || 'es');

function button(content, onClick, cls = '', disabled = false) {
  const item = make('button', cls, ...[content].flat());
  item.type = 'button';
  item.disabled = disabled;
  item.onclick = onClick;
  return item;
}

export function createOrbit({ send, showScene }) {
  const mobile = window.mobile;
  let ui, setup, state, stage, dial, value = 50, draft = '', timers = [];

  const isGiver = () => state.giver === state.me;
  const ended = () => state.phase === 'result' || state.phase === 'finished';
  const solo = () => state.mode === 'solo';
  const pair = () => state.players.length === 2;
  const find = id => state.players.find(player => player.id === id);
  const nameOf = id => find(id)?.name ?? tr('Alguien que se ha ido');
  const face = (id, name) => { const player = find(id); return mobile.avatar(player?.profile || player || { name }); };
  const strong = text => make('strong', '', text);
  // Mientras dura el revelado, el marcador sigue enseñando los puntos de antes.
  const gainOf = id => !stage?.held ? 0 : id === state.giver ? state.recap.gain ?? state.recap.points : state.recap.guesses.find(guess => guess.id === id)?.points ?? 0;
  const scoreOf = player => solo() ? player.score - gainOf(player.id) : player.score;
  const pips = points => make('span', 'ob-pips', ...Array.from({ length: maxPoints }, (_, i) => make('i', i < points ? 'is-on' : '')));

  /* Sala de espera */
  function buildSetup(host, two) {
    const apply = patch => send('configure', { ...state.settings, ...patch });
    const option = (content, choice, patch, cls = '') => {
      const item = button(content, () => apply(patch), cls, !host);
      item.dataset.value = choice;
      return item;
    };
    const info = two ? pairInfo : modeInfo;
    const modes = make('div', 'ob-modes', ...Object.keys(info).map(id => {
      const [picture, title, note] = info[id];
      return option([icon(picture, 'ob-mode-icon'), strong(title), make('small', '', note)], id, { mode: id }, 'ob-mode');
    }));
    const rounds = make('div', 'game-segments', ...roundOptions.map(count => option(String(count), String(count), { rounds: count })));
    const scale = make('div', 'ob-scale', ...[...bands].reverse().concat(bands.slice(1)).map(({ points }) => make('span', 'ob-scale-' + points, String(points))));
    scale.setAttribute('aria-hidden', 'true');
    setup = { modes, rounds, total: make('span', 'ob-total'), scoring: make('div', 'ob-block', make('h3', '', two ? tr('¿Cómo jugáis?') : tr('¿Cómo puntuáis?')), modes) };
    return make('section', 'ob-setup game-panel',
      !host && make('p', 'ob-note', tr('Quien ha creado la sala elige cómo se juega.')),
      setup.scoring,
      make('div', 'ob-block', make('div', 'ob-block-head', make('h3', '', tr('Rondas')), setup.total), rounds),
      make('div', 'ob-block', make('div', 'ob-block-head', make('h3', '', tr('Cuanto más cerca, más puntos'))), scale));
  }
  function lobby(s) {
    state = s;
    ui = stage = null;
    stopTimers();
    const { rounds } = s.settings, count = s.players.length, mode = modeFor(s.settings.mode, count), host = s.host === s.me;
    showScene(['orbit-lobby', host, count === 2].join(':'), () => buildSetup(host, count === 2));
    const press = (box, choice) => { for (const item of box.children) item.setAttribute('aria-pressed', String(item.dataset.value === String(choice))); };
    press(setup.modes, mode);
    press(setup.rounds, rounds);
    // A solas en la sala todavía no hay nada que elegir: depende de cuántos vengáis.
    setup.scoring.hidden = count < 2;
    const played = roundsFor(mode, rounds, count);
    setup.total.hidden = count < 2;
    setup.total.textContent = mode === 'team' ? tr('Meta: ') + pointsText(goalFor(played))
      : filled(count === 2 ? tr('{n} rondas, {each} pistas cada uno') : tr('{n} rondas, todos dais pista las mismas veces'), { n: String(played), each: String(played / count) }).join('');
  }

  /* Partida */
  function buildBoard() {
    ui = { people: make('ul', 'ob-people'), trip: make('div', 'ob-trip'), banner: make('div', 'ob-banner'), dial: make('div', 'ob-stage'), actions: make('div', 'ob-actions'), recap: make('div', 'ob-recap') };
    ui.people.setAttribute('aria-label', tr('Marcador'));
    ui.banner.setAttribute('role', 'status');
    ui.root = make('div', 'ob-board', ui.people, ui.trip, ui.banner, ui.dial, ui.actions, ui.recap);
    return ui.root;
  }

  function paintPeople(s) {
    const best = Math.max(...s.players.map(scoreOf));
    region(ui.people, [s.giver, s.committed, s.mode, ended(), s.players.map(p => [p.id, p.name, scoreOf(p), p.online])], () => s.players.map(player => {
      const giving = player.id === s.giver, ready = !ended() && s.committed.includes(player.id);
      const status = !player.online ? tr('Sin conexión') : giving ? tr('Da la pista') : ready ? tr('Listo') : '';
      return make('li', 'ob-person' + (giving ? ' is-giver' : '') + (ready ? ' is-ready' : '') + (player.online ? '' : ' is-away'),
        make('span', 'ob-person-pic', mobile.avatar(player.profile || player), (giving || ready) && make('span', 'ob-badge', giving ? icon('antenna') : '✓')),
        make('span', 'ob-person-name', player.id === s.me ? tr('Tú') : player.name),
        solo() ? make('span', 'ob-person-score', String(scoreOf(player)), best > 0 && scoreOf(player) === best && make('i', '', '★')) : null,
        status && make('span', 'ob-sr', status));
    }));
  }

  // En equipo, el cohete avanza hacia la meta; las marcas son las rondas.
  function paintTrip(s) {
    ui.trip.hidden = solo();
    if (solo()) return;
    region(ui.trip, [s.goal], () => [make('div', 'ob-trip-line', make('span', 'ob-trip-fill'), icon('rocket', 'ob-rocket')), make('span', 'ob-trip-text')]);
    const points = s.points - (stage.held ? s.recap.points : 0);
    ui.trip.style.setProperty('--done', Math.min(1, points / s.goal));
    ui.trip.querySelector('.ob-trip-text').textContent = points + ' / ' + s.goal + tr(' puntos');
  }

  function paintBanner(s) {
    const giver = isGiver(), locked = s.selection !== undefined, name = strong(nameOf(s.giver));
    region(ui.banner, [s.round, s.rounds, s.phase, s.clue, s.giver, locked], () => {
      const step = make('span', 'ob-round', tr('Ronda ') + s.round + tr(' de ') + s.rounds);
      const clue = s.clue && make('p', 'ob-clue', '«' + s.clue + '»');
      if (ended()) return [step, clue];
      const lead = giver ? s.clue ? pair() ? filled(tr('Señal enviada. {name} está sintonizando…'), { name: strong(nameOf(s.players.find(player => player.id !== s.me).id)) }) : tr('Señal enviada. La mesa está sintonizando…') : tr('Solo tú ves la zona. Da una pista que lleve hasta ahí.')
        : locked ? tr('Posición fijada. Esperando al resto…')
          : s.clue ? filled(tr('¿Dónde lo pondría {name}? Gira el dial.'), { name }) : filled(tr('Escucha a {name} y gira el dial.'), { name });
      return [step, clue, make('p', 'ob-lead', ...[lead].flat())];
    });
  }

  function paintDial(s) {
    const locked = s.selection !== undefined, live = !ended() && !isGiver() && !locked;
    region(ui.dial, [s.round, s.axes, ended(), locked, s.target, s.giver], () => {
      const [left, right] = s.axes;
      if (live && stage.fresh) value = 50;
      dial = createDial({
        value: ended() ? s.target : isGiver() ? s.target : s.selection ?? value, target: s.target, interactive: live,
        guesses: s.recap?.guesses.map(guess => ({ ...guess, avatar: face(guess.id, guess.name) })),
        label: filled(tr('Posición entre {a} y {b}'), { a: left, b: right }).join(''),
        change(next, crossed) {
          value = next;
          if (crossed) mobile.feedback('select');
        }
      });
      dial.root.classList.toggle('is-locked', locked && !ended());
      dial.root.classList.toggle('is-secret', isGiver() && !ended());
      dial.root.classList.toggle('is-reveal', ended());
      return [dial.root, make('div', 'ob-poles', make('span', 'ob-pole ob-pole--left', left), make('span', 'ob-pole ob-pole--right', right))];
    });
  }

  function clueForm() {
    const field = make('input');
    Object.assign(field, { type: 'text', maxLength: clueLimit, autocomplete: 'off', value: draft, enterKeyHint: 'send', placeholder: tr('Tu pista, sin cifras') });
    field.setAttribute('aria-label', tr('Tu pista, sin cifras'));
    const go = make('button', 'primary', tr('Enviar'));
    go.type = 'submit';
    go.disabled = !draft.trim();
    field.oninput = () => { draft = field.value; go.disabled = !draft.trim(); };
    const form = make('form', 'ob-form', field, go);
    form.onsubmit = event => {
      event.preventDefault();
      if (draft.trim()) send('clue', { text: draft });
    };
    return form;
  }

  function paintActions(s) {
    const giver = isGiver(), host = s.host === s.me, locked = s.selection !== undefined;
    // Solo se mira quién falta cuando ya no queda nada por hacer: así los botones no se rehacen bajo el dedo.
    const missing = !ended() && (locked || giver && s.clue || giver && s.committed.length) ? s.players.filter(player => player.id !== s.giver && !s.committed.includes(player.id)) : [];
    const lost = !ended() && host && !giver && !find(s.giver)?.online && !s.committed.length;
    const force = !ended() && (host || giver) && s.committed.length > 0 && missing.length > 0;
    region(ui.actions, [s.round, s.phase, giver, host, locked, s.canSwap, !!s.clue, missing.map(player => player.name), lost, force], () => {
      if (s.phase === 'finished') return button(tr('Ver resultado final'), () => showFinale(s), 'primary ob-main');
      if (s.phase === 'result') return giver || host ? button(tr('Siguiente ronda'), () => send('next'), 'primary ob-main') : make('p', 'ob-note', filled(tr('{name} abre la siguiente ronda.'), { name: nameOf(s.giver) }).join(''));
      const wait = missing.length > 0 && !pair() && make('p', 'ob-note', tr('Faltan: ') + missing.map(player => player.name).join(', '));
      const hurry = force && button(tr('Revelar sin esperar'), () => send('reveal'), 'ob-quiet');
      if (giver) return [!s.clue && clueForm(), !s.clue && make('p', 'ob-note', tr('También puedes decirla en voz alta.')),
        s.canSwap && button([icon('shuffle'), ' ' + tr('Cambiar de tema')], () => send('swap'), 'ob-quiet'), wait, hurry];
      if (locked) return [wait, make('div', 'ob-row', button(tr('Cambiar mi posición'), () => send('unlock'), 'ob-quiet'), hurry)];
      const nudge = (step, text) => {
        const item = button(step < 0 ? '−' : '+', () => dial.nudge(step), 'ob-nudge');
        item.setAttribute('aria-label', text);
        return item;
      };
      return [make('div', 'ob-tune', nudge(-1, tr('Un punto a la izquierda')), button(tr('Fijar mi posición'), () => send('lock', { value }), 'primary ob-main'), nudge(1, tr('Un punto a la derecha'))),
        lost && button(tr('Pasar el turno'), () => send('reveal'), 'ob-quiet')];
    });
  }

  function headline(s) {
    const { points, guesses } = s.recap, mine = guesses.find(guess => guess.id === s.me);
    return verdicts[solo() && mine ? mine.points : points];
  }
  function paintRecap(s) {
    ui.recap.hidden = !ended();
    region(ui.recap, [s.round, ended()], () => {
      if (!ended()) return null;
      const { guesses, mean, points, gain = points } = s.recap;
      const rows = guesses.map((guess, i) => {
        const row = make('li', guess.id === s.me ? 'is-me' : '', face(guess.id, guess.name), strong(guess.id === s.me ? tr('Tú') : guess.name),
          make('small', '', guess.distance ? filled(tr('a {n} del centro'), { n: String(guess.distance) }).join('') : tr('en el centro exacto')), pips(guess.points), make('b', '', '+' + guess.points));
        row.style.setProperty('--i', i);
        return row;
      });
      const total = solo() && guesses.length < 2 && pair() ? !gain ? tr('La pista no suma: hacía falta un 3 o un 4.')
        : isGiver() ? tr('Tu pista era buena: ganas 1 punto.') : filled(tr('La pista era buena: {name} gana 1 punto.'), { name: nameOf(s.giver) }).join('')
        : solo() ? filled(isGiver() ? tr('Ganas {points} por tu pista: la media de la mesa.') : tr('{name} gana {points} por la pista: la media de la mesa.'), { name: nameOf(s.giver), points: pointsText(points) }).join('')
        : guesses.length > 1 ? filled(tr('Media de la mesa: {mean} → {points}'), { mean: decimal(mean), points: pointsText(points) }).join('') : (pair() ? tr('Sumáis ') : tr('El equipo suma ')) + pointsText(points);
      return [make('h2', 'ob-verdict', headline(s)), make('ul', 'ob-tally', ...rows), make('p', 'ob-sum', total)];
    });
  }

  /* Revelado: la aguja barre el dial, se abre la zona y caen las jugadas una a una. */
  function stopTimers() { timers.forEach(clearTimeout); timers = []; }
  function celebrate(s) {
    const { points, guesses } = s.recap, mine = guesses.find(guess => guess.id === s.me), quick = still();
    const later = (delay, run) => timers.push(setTimeout(run, quick ? 0 : delay));
    if (!quick) [...guesses].sort((a, b) => a.value - b.value).forEach((guess, i) => later(1750 + i * 260, () => mobile.feedback('chime-' + guess.points)));
    later(2100, () => {
      stage.held = false;
      paintPeople(state);
      paintTrip(state);
    });
    // Compitiendo, la diana lleva el nombre de quien la ha hecho; en equipo es de todos, o de los dos.
    const star = solo() ? mine ?? (pair() ? guesses[0] : undefined) : undefined;
    const perfect = star ? star.points === maxPoints : points === maxPoints;
    if (perfect) later(2000 + guesses.length * 260, () => cheer({ picture: 'target', title: tr('¡Diana!'), name: star ? star.name : solo() ? tr('Pista perfecta') : pair() ? tr('Los dos en la misma órbita') : tr('Todos en la misma órbita'), detail: '+' + pointsText(maxPoints), color: '#ffe08a', second: '#b69cff' }));
  }

  /* Final */
  function finale(s) {
    const ranking = [...s.players].sort((a, b) => b.score - a.score), best = ranking[0].score;
    const champions = best > 0 ? ranking.filter(player => player.score === best) : [];
    const won = s.points >= s.goal, share = s.points / (s.rounds * maxPoints);
    const title = !solo() ? !won ? tr('Señal perdida') : share >= .85 ? tr('Telepatía total') : share >= .7 ? tr('Mentes en órbita') : tr('¡Órbita alcanzada!')
      : !champions.length ? tr('Fin de la partida') : champions.length === 1 && champions[0].id === s.me ? tr('¡Has ganado!') : pair() && champions.length > 1 ? tr('¡Empate!') : champions.map(player => player.name).join(' · ');
    const note = !solo() ? won ? tr('Meta superada con ') + pointsText(s.points) : filled(tr('Os habéis quedado a {points} de la meta.'), { points: pointsText(s.goal - s.points) }).join('')
      : champions.length > 1 ? pair() ? tr('Los dos con ') + pointsText(best) : tr('comparten la victoria') : champions.length && champions[0].id !== s.me ? tr('gana la partida') : '';
    const aims = new Map();
    for (const { target, guesses } of s.history) for (const { name, value: guess } of guesses) aims.set(name, [...aims.get(name) ?? [], Math.abs(guess - target)]);
    const mean = list => list.reduce((sum, item) => sum + item, 0) / list.length;
    const [sharp] = [...aims].map(([name, list]) => [name, mean(list)]).sort((a, b) => a[1] - b[1]);
    const hero = make('div', 'ob-hero' + (solo() || won ? '' : ' is-lost'), make('span', 'ob-hero-ring'), make('span', 'ob-hero-ring'), make('span', 'ob-hero-planet', solo() ? icon('trophy') : String(s.points)));
    hero.setAttribute('aria-hidden', 'true');
    const podium = solo() && make('ol', 'ob-podium', ...ranking.map((player, i) => {
      const row = make('li', player.score === best && best > 0 ? 'is-best' : '', make('span', '', String(ranking.findIndex(other => other.score === player.score) + 1)),
        mobile.avatar(player.profile || player), strong(player.name + (player.id === s.me ? tr(' (tú)') : '')), make('b', '', String(player.score)));
      row.style.setProperty('--i', i);
      return row;
    }));
    const log = s.history.map((round, i) => {
      const line = make('div', 'ob-log-line', ...round.guesses.map(({ name, value: guess }) => {
        const dot = make('i');
        dot.title = name;
        dot.style.left = guess + '%';
        return dot;
      }), make('span', 'ob-log-target'));
      line.style.setProperty('--at', round.target + '%');
      const item = make('li', '', make('p', 'ob-log-clue', strong(round.clue ? '«' + round.clue + '»' : tr('Pista en voz alta')), make('b', '', (solo() && pair() ? round.guesses[0].name + ' ' : '') + '+' + round.points)),
        line, make('p', 'ob-log-poles', make('span', '', round.axes[0]), make('small', '', round.by), make('span', '', round.axes[1])));
      item.style.setProperty('--i', i);
      return item;
    });
    return make('div', 'ob-finale', hero, make('h2', 'ob-finale-title', title), note && make('p', 'ob-note', note), podium,
      s.players.length > 2 && sharp && make('p', 'ob-award', icon('antenna'), ' ', ...filled(tr('Mejor antena: {name}, a {n} del centro de media.'), { name: strong(sharp[0]), n: decimal(sharp[1]) })),
      log.length > 0 && make('section', 'ob-log', make('h3', '', tr('Cuaderno de a bordo')), make('ol', '', ...log)));
  }

  function showFinale(s) {
    stopTimers();
    ui = null;
    showScene('orbit-end:' + s.match, () => finale(s));
    document.querySelector('.ob-finale').scrollIntoView({ block: 'start', behavior: 'instant' });
  }

  function render(s) {
    if (s.phase === 'finished' && !ui && stage) return [];
    const before = stage?.key, key = [s.match, s.round].join(':');
    state = s;
    document.getElementById('game-status').textContent = '';
    showScene('orbit:' + s.match, buildBoard);
    const revealing = before === key && ended() && !!s.recap && !stage.shown;
    stage = { key, fresh: before !== key, shown: ended(), held: revealing ? !still() : before === key && stage.held };
    if (stage.fresh) {
      stopTimers();
      draft = '';
    }
    ui.root.dataset.phase = s.phase;
    paintPeople(s);
    paintTrip(s);
    paintBanner(s);
    // Si alguien se va a media ronda no hay jugadas que enseñar.
    if (!ended() || s.recap) {
      paintDial(s);
      paintRecap(s);
    }
    paintActions(s);
    // En cada ronda nueva, la mesa se coloca entera a la vista, con sitio para la pista que está por llegar.
    if (stage.fresh) requestAnimationFrame(() => {
      if (!ui) return;
      const { top, bottom } = ui.root.getBoundingClientRect();
      if (top < 40 || bottom + 80 > innerHeight) ui.root.scrollIntoView({ block: 'start', behavior: still() ? 'instant' : 'smooth' });
    });
    if (revealing) celebrate(s);
    // Tras la última ronda se ve primero el revelado; al volver a una partida acabada, directamente el final.
    if (s.phase === 'finished' && (before !== key || !s.recap)) showFinale(s);
    return [];
  }
  return { lobby, render };
}
