import { localCard } from '../language.js';
import { randomUUID } from 'node:crypto';
import { check, normalize, phrase, shuffled } from '../party/rules.js';
import { modes, modeIds, roundCounts, playerLimit, truthCategories, truthLevels } from '../../src/bite-party/catalog.js';
import * as social from './social-cards.js';
import { count as countCards, emoji, fact, identity, lies, memes, price, quiz, seconds, truthCards } from './challenge-cards.js';

const defaults = { mode: 'mix', rounds: 5, spicy: false, category: 'any', level: 'chill' };
const casual = new Set(['likely', 'never', 'truth', 'would', 'ranking']);
const takingTurns = new Set(['truth', 'seconds', 'identity', 'lies']);
const binary = ['Sí', 'No'];
const neverOptions = ['Sí, lo he hecho', 'Nunca'];
const factOptions = ['Real', 'Bulo'];
const fixedStages = {
  truth: 'choose', seconds: 'ready', price: 'estimate', ranking: 'rank', confessions: 'write-confessions',
  memes: 'write-memes', lies: 'write-lies', identity: 'identify', count: 'count'
};
// Minijuegos de respuesta correcta y contrarreloj: cuánto tiempo tiene la mesa para contestar.
const timedAnswers = { quiz: 18_000, emoji: 18_000, fact: 15_000 };
const readingMs = 3000, secondsMs = 5000;
const decks = { ...social, count: countCards, emoji, fact, identity, lies, memes, price, quiz, seconds };

function configure(room, player, { mode, rounds, spicy, category, level }) {
  check(room.phase === 'lobby' && room.host === player.id);
  check(Object.hasOwn(modes, mode) && roundCounts.includes(rounds) && typeof spicy === 'boolean'
    && Object.hasOwn(truthCategories, category) && Object.hasOwn(truthLevels, level), 'Comprueba los ajustes de la mesa.');
  room.settings = { mode, rounds, spicy, category, level };
}

function draw(room, key, cards) {
  const stack = room.stacks[key] ||= [];
  if (!stack.length) stack.push(...shuffled(cards));
  return stack.pop();
}

// Quien tiene el turno sale de una bolsa barajada por minijuego: todos lo tienen antes de que alguien repita,
// y nadie lo tiene dos veces seguidas si hay alternativa.
function nextActor(room, mode) {
  const bags = room.actorBags ||= {};
  const present = room.players.map(p => p.id);
  let bag = (bags[mode] || []).filter(id => present.includes(id));
  if (!bag.length) bag = shuffled(present);
  if (bag.length > 1 && bag.at(-1) === room.lastActor) [bag[0], bag[bag.length - 1]] = [bag.at(-1), bag[0]];
  const actor = bag.pop();
  bags[mode] = bag;
  room.lastActor = actor;
  return actor;
}

function begin(room, now) {
  const { mode: selected, spicy } = room.settings;
  const eligible = modeIds.filter(id => modes[id].min <= room.players.length);
  const mode = selected === 'mix' ? draw(room, 'mix', eligible) : selected;
  const tone = spicy && modes[mode].spicy ? 'spicy' : 'chill';
  const baseDeck = decks[mode];
  const drawn = baseDeck ? draw(room, mode, baseDeck[tone] || baseDeck) : null;
  const card = localCard(room, drawn);
  const actor = takingTurns.has(mode) ? nextActor(room, mode) : null;
  const turn = { mode, tone, card, actor, votes: {}, written: {}, questions: [], attempts: [], options: [] };
  room.round++;
  room.active = turn;
  room.phase = fixedStages[mode] || 'vote';
  room.deadline = timedAnswers[mode] ? now + timedAnswers[mode] : null;
  room.readUntil = null;
  if (mode === 'quiz' || mode === 'emoji') {
    turn.options = shuffled(card.options);
  } else if (mode === 'fact') {
    turn.options = factOptions;
  } else if (['majority', 'minority', 'would'].includes(mode)) {
    turn.options = card.slice(1);
  } else if (mode === 'never') {
    turn.options = neverOptions;
  } else if (mode === 'likely') {
    turn.options = room.players.map(p => p.id);
  }
}

function reveal(room, result, scorers = []) {
  for (const p of room.players) p.score += scorers.filter(id => id === p.id).length;
  if (!casual.has(room.active.mode) && scorers.length) room.scoredRounds++;
  room.active.result = { ...result, scorers };
  room.deadline = null;
  room.phase = room.round >= room.settings.rounds ? 'finished' : 'result';
  if (room.phase === 'finished') {
    const high = Math.max(...room.players.map(p => p.score));
    room.finalWinners = high > 0 ? room.players.filter(p => p.score === high).map(p => p.id) : [];
  }
}

const best = rows => {
  const top = Math.max(...rows.map(row => row.count));
  return rows.filter(row => row.count === top && top > 0).map(row => row.id);
};

function votingResult(room) {
  const { mode, options, votes, card } = room.active;
  const chart = options.map((option, id) => ({
    id, count: Object.values(votes).filter(vote => vote === id).length,
    label: mode === 'likely' ? room.players.find(p => p.id === option).name : option
  }));
  let leaders = [], heading = 'Así ha votado la mesa', note = null;
  if (mode === 'quiz' || mode === 'emoji') {
    leaders = [options.indexOf(card.options[0])];
    heading = 'La respuesta era ' + card.options[0];
  } else if (mode === 'fact') {
    leaders = [card.real ? 0 : 1];
    heading = card.real ? '¡Es real!' : '¡Es un bulo!';
    note = card.note;
  } else if (mode !== 'never' && mode !== 'would') {
    const positive = chart.filter(row => row.count > 0);
    leaders = mode === 'minority'
      ? best(positive.map(row => ({ ...row, count: room.players.length + 1 - row.count })))
      : best(chart);
    if (['majority', 'minority'].includes(mode)) {
      if (mode === 'minority' ? leaders.length === positive.length : leaders.length !== 1) leaders = [];
      heading = leaders.length ? (mode === 'majority' ? 'La opción más votada' : 'La opción menos votada')
        : 'Esta ronda queda sin puntos';
      if (mode === 'minority' && positive.length < 2) note = 'Solo se votó una opción.';
      else if (!leaders.length) note = 'Las opciones elegidas quedaron empatadas.';
    }
  }
  const scores = casual.has(mode) ? [] : Object.keys(votes).filter(id => leaders.includes(votes[id]));
  reveal(room, { heading, note, chart, leaders }, scores);
}

function priceResult(room) {
  const { votes, card } = room.active;
  const chart = Object.entries(votes).map(([id, cents]) => ({
    id, cents, gap: Math.abs(cents - card.cents), label: room.players.find(p => p.id === id).name
  })).sort((a, b) => a.gap - b.gap);
  const leaders = chart.filter(row => row.gap === chart[0].gap).map(row => row.id);
  reveal(room, { heading: 'Precio de referencia', cents: card.cents, chart, leaders }, leaders);
}

function countResult(room) {
  const { votes } = room.active;
  const total = Object.values(votes).filter(vote => vote.yes).length;
  const chart = room.players.filter(p => Object.hasOwn(votes, p.id)).map(p => ({
    id: p.id, label: p.name, count: votes[p.id].guess, gap: Math.abs(votes[p.id].guess - total)
  })).sort((a, b) => a.gap - b.gap);
  const leaders = chart.filter(row => row.gap === chart[0].gap).map(row => row.id);
  reveal(room, { heading: 'Lo han hecho', total, size: chart.length, chart, leaders }, leaders);
}

function rankingResult(room) {
  const chart = room.players.map(p => ({
    label: p.name, id: p.id,
    count: Object.values(room.active.votes).reduce((sum, ranking) => {
      const index = ranking.indexOf(p.id);
      return index < 0 ? sum : sum + ranking.length - index;
    }, 0)
  })).sort((a, b) => b.count - a.count);
  reveal(room, { heading: 'El ranking de la mesa', chart, leaders: best(chart) });
}

function writeResult(room, nextPhase) {
  const turn = room.active;
  turn.entries = shuffled(Object.entries(turn.written).filter(([, text]) => !!text)
    .map(([author, text]) => ({ id: randomUUID(), author, text })));
  turn.written = {};
  if (turn.entries.length < 2) {
    return reveal(room, { heading: 'Otra carta', note: 'Hacen falta al menos dos aportaciones para abrir la votación.' });
  }
  room.phase = nextPhase;
}

function confessionsResult(room) {
  const { entries, votes } = room.active;
  const breakdown = room.players.map(p => ({
    id: p.id, label: p.name, count: entries.reduce((sum, entry) =>
      sum + Number(votes[p.id]?.[entry.id] === entry.author), 0)
  })).sort((a, b) => b.count - a.count);
  reveal(room, { heading: 'Las confesiones, al descubierto', chart: breakdown, leaders: best(breakdown),
    entries: entries.map(entry => ({ ...entry, name: room.players.find(p => p.id === entry.author).name })) },
  breakdown.flatMap(row => Array.from({ length: row.count }, () => row.id)));
}

function memesResult(room) {
  const { entries, votes } = room.active;
  const captions = entries.map(entry => ({ ...entry, name: room.players.find(p => p.id === entry.author).name,
    count: Object.values(votes).filter(id => id === entry.id).length })).sort((a, b) => b.count - a.count);
  const leaders = best(captions);
  reveal(room, { heading: 'El veredicto de la mesa', entries: captions, leaders },
    captions.filter(entry => leaders.includes(entry.id)).map(entry => entry.author));
}

function liesResult(room) {
  const { votes, authorCards, lie, actor } = room.active;
  const chart = authorCards.map((label, id) => ({
    label, id, count: Object.values(votes).filter(option => option === id).length
  }));
  const scorers = Object.keys(votes).filter(id => votes[id] === lie);
  if (!scorers.length) scorers.push(actor);
  reveal(room, { heading: 'La mentira sale a la luz', chart, leaders: [lie] }, scorers);
}

function juryResult(room) {
  const { votes, actor } = room.active;
  const yes = Object.values(votes).filter(vote => vote === 0).length;
  const passed = yes > Object.keys(votes).length / 2;
  reveal(room, {
    heading: passed ? '¡Tres en cinco!' : 'Por los pelos',
    note: yes + ' de ' + Object.keys(votes).length + ' votos dieron el reto por válido.'
  }, passed ? [actor] : []);
}

function submit(room, player, data) {
  const turn = room.active;
  const { mode, actor, options, votes, written } = turn;
  const { value } = data;
  const peers = room.players.filter(p => p.id !== player.id);
  const isActor = player.id === actor;
  const isChoice = (index, length) => Number.isInteger(index) && index >= 0 && index < length;
  if (room.phase === 'write-confessions' || room.phase === 'write-memes') {
    check(!Object.hasOwn(written, player.id), 'Ya enviaste tu aportación.');
    written[player.id] = value === null ? null : phrase(value, mode === 'memes' ? 120 : 180);
    if (Object.keys(written).length === room.players.length) {
      writeResult(room, mode === 'memes' ? 'vote-memes' : 'guess-confessions');
    }
    return;
  }
  if (room.phase === 'write-lies') {
    check(isActor && Array.isArray(value) && value.length === 3 && isChoice(data.lie, 3));
    const cards = value.map(text => phrase(text, 120));
    check(new Set(cards.map(normalize)).size === 3 && cards.every(text => normalize(text)), 'Escribe tres frases diferentes.');
    turn.authorCards = shuffled(cards);
    turn.lie = turn.authorCards.indexOf(cards[data.lie]);
    room.phase = 'guess-lies';
    return;
  }

  check(!Object.hasOwn(votes, player.id), 'Ya has respondido a esta carta.');
  let count = room.players.length, resolve, response = value;
  switch (room.phase) {
    case 'vote':
      check(isChoice(value, options.length) && (mode !== 'likely' || options[value] !== player.id), 'Elige una opción válida.');
      resolve = votingResult;
      break;
    case 'estimate':
      check(typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100_000, 'Escribe un precio válido.');
      response = Math.round(value * 100);
      resolve = priceResult;
      break;
    case 'count':
      check(value && typeof value === 'object' && typeof value.yes === 'boolean' && Number.isInteger(value.guess)
        && value.guess >= 0 && value.guess <= room.players.length, 'Responde y elige cuántos crees que dirán que sí.');
      response = { yes: value.yes, guess: value.guess };
      resolve = countResult;
      break;
    case 'rank':
      check(Array.isArray(value) && value.length === peers.length && peers.every(p => value.includes(p.id)), 'Ordena a toda la mesa una vez.');
      resolve = rankingResult;
      break;
    case 'vote-memes':
      check(turn.entries.some(entry => entry.id === value && entry.author !== player.id), 'Vota un meme de otra persona.');
      resolve = memesResult;
      break;
    case 'guess-confessions': {
      const targets = turn.entries.filter(entry => entry.author !== player.id);
      check(value && typeof value === 'object' && !Array.isArray(value)
        && Object.keys(value).length === targets.length && targets.every(entry => peers.some(p => p.id === value[entry.id])),
      'Elige un autor para cada confesión.');
      response = Object.fromEntries(targets.map(entry => [entry.id, value[entry.id]]));
      resolve = confessionsResult;
      break;
    }
    case 'guess-lies':
      check(!isActor && isChoice(value, 3), 'Elige cuál crees que es la mentira.');
      count--;
      resolve = liesResult;
      break;
    case 'jury':
      check(!isActor && isChoice(value, 2));
      count--;
      resolve = juryResult;
      break;
    default: throw Error('Esta fase no admite respuestas.');
  }
  votes[player.id] = response;
  if (Object.keys(votes).length === count) resolve(room);
}

function truthChoice(room, player, { choice }) {
  check(room.phase === 'choose' && room.active.actor === player.id && ['truth', 'dare', 'pass'].includes(choice));
  if (choice === 'pass') return reveal(room, { heading: 'Carta pasada' });
  const { category, level } = room.settings;
  const deck = truthCards.chill.concat(room.active.tone === 'spicy' ? truthCards.spicy : [])
    .filter(card => card.type === choice && card.level === level && (category === 'any' || card.group === category));
  // When enabled, take a spicy card first and alternate with the regular deck.
  const hot = room.active.tone === 'spicy' && (room.truthDraws++ % 2 === 0);
  const pack = hot ? deck.filter(card => truthCards.spicy.includes(card)) : deck.filter(card => truthCards.chill.includes(card));
  room.active.card = localCard(room, draw(room, choice + (hot ? '-hot' : ''), pack));
  room.phase = 'perform';
}

function identityAction(room, player, { kind, value }) {
  check(room.phase === 'identify');
  const turn = room.active;
  const mine = turn.actor === player.id;
  const last = turn.questions.at(-1);
  if (kind === 'ask') {
    check(mine && turn.questions.length < 8 && (!last || last.answer), 'Espera a que la mesa conteste.');
    turn.questions.push({ text: phrase(value, 130) });
  } else if (kind === 'answer') {
    check(!mine && last && !last.answer && ['Sí', 'No', 'Depende'].includes(value));
    last.answer = value;
  } else if (kind === 'guess') {
    check(mine && turn.attempts.length < 4);
    const guess = phrase(value, 90);
    turn.attempts.push(guess);
    if (turn.card.some(name => normalize(name) === normalize(guess))) {
      reveal(room, { heading: '¡Identidad descubierta!', note: turn.card[0] }, [turn.actor]);
    } else if (turn.attempts.length === 4) {
      reveal(room, { heading: 'La identidad era…', note: turn.card[0] });
    }
  } else {
    throw Error('Acción no disponible.');
  }
}

function collect(room, player, data) {
  check(room.active && data.match === room.match?.id && data.round === room.round && data.phase === room.phase,
    'La ronda ha cambiado. Inténtalo en la nueva carta.');
  submit(room, player, data);
}

function turnControl(room, player, { kind }) {
  const turn = room.active;
  check(turn && turn.actor === player.id, 'Es el turno de otra persona.');
  if (room.phase === 'ready' && kind === 'timer') {
    // Unos segundos para leer la carta en voz alta antes de que empiece la cuenta atrás.
    room.phase = 'timed';
    room.readUntil = Date.now() + readingMs;
    room.deadline = room.readUntil + secondsMs;
  } else if (room.phase === 'timed' && kind === 'jury') {
    room.phase = 'jury';
    room.deadline = room.readUntil = null;
  } else if (room.phase === 'perform' && ['done', 'pass'].includes(kind)) {
    reveal(room, { heading: kind === 'done' ? '¡Carta superada!' : 'Carta pasada' });
  } else if (room.phase === 'identify' && kind === 'pass') {
    reveal(room, { heading: 'La identidad era…', note: turn.card[0] });
  } else {
    throw Error('Acción no disponible.');
  }
}

function lobbyState(room) {
  return { settings: room.settings || defaults };
}

function activeState(room, player) {
  const turn = room.active;
  if (!turn) return {};
  const { mode, tone, actor, card, options, votes, written, entries, authorCards, result, questions, attempts } = turn;
  const actorIsMe = player.id === actor;
  const settled = room.phase === 'result' || room.phase === 'finished';
  let prompt = card?.prompt ?? (mode === 'identity' ? '' : Array.isArray(card) ? card[0] : card ?? '');
  if (mode === 'seconds' && room.phase === 'ready') prompt = '';
  return {
    ...lobbyState(room), round: room.round, mode, tone, actor, prompt,
    options: room.phase === 'jury' ? binary : mode === 'lies' ? authorCards : options,
    deadline: room.deadline, readUntil: room.phase === 'timed' ? room.readUntil : undefined, serverNow: Date.now(),
    hint: card?.hint,
    submitted: Object.hasOwn(votes, player.id) || Object.hasOwn(written, player.id),
    responseCount: room.phase.startsWith('write') ? Object.keys(written).length : Object.keys(votes).length,
    entries: !settled ? entries?.map(({ id, text, author }) => ({ id, text, mine: author === player.id })) : undefined,
    memo: mode === 'memes' ? { art: card.art, alt: card.alt } : undefined,
    identity: mode === 'identity' && !actorIsMe ? card[0] : undefined,
    questions: mode === 'identity' ? questions : undefined,
    attempts: mode === 'identity' ? attempts : undefined,
    truthType: mode === 'truth' ? card?.type : undefined,
    result, competitive: room.scoredRounds > 0, winners: room.finalWinners
  };
}

export function biteParty(simpleGame) {
  const game = simpleGame({
    maxPlayers: playerLimit,
    maxName: 24,
    player: name => ({ id: randomUUID(), token: randomUUID(), name, online: true, score: 0 }),
    remove(room, player) {
      room.players = room.players.filter(p => p !== player);
      if (room.host === player.id) room.host = (room.players.find(p => p.online) || room.players[0]).id;
      if (room.phase !== 'lobby' && room.phase !== 'finished') {
        room.phase = 'finished';
        room.deadline = null;
        delete room.active;
      }
      room.rev++;
    },
    state(room, player) {
      return {
        code: room.code, host: room.host, me: player.id, phase: room.phase, rev: room.rev,
        players: room.players.map(({ id, name, online, score }) => ({ id, name, online, score })),
        ...(room.phase === 'lobby' ? lobbyState(room) : activeState(room, player))
      };
    },
    winners: room => room.finalWinners || [],
    actions: {
      configure,
      start(room, player) {
        check(room.phase === 'lobby' && room.host === player.id);
        room.settings ||= { ...defaults };
        const { min } = modes[room.settings.mode];
        check(room.players.length >= min && room.players.every(p => p.online),
          'Hacen falta ' + min + ' jugadores como mínimo, todos conectados.');
        for (const p of room.players) p.score = 0;
        Object.assign(room, { round: 0, truthDraws: 0, scoredRounds: 0, stacks: {}, actorBags: {}, lastActor: null, finalWinners: [] });
        begin(room, Date.now());
      },
      reset(room, player) {
        check(room.phase === 'finished' && room.host === player.id);
        room.phase = 'lobby';
        delete room.active;
        delete room.stacks;
      },
      next(room, player) {
        check(room.phase === 'result' && room.host === player.id);
        begin(room, Date.now());
      },
      skip(room, player) {
        check(room.host === player.id && !['lobby', 'result', 'finished'].includes(room.phase));
        reveal(room, { heading: 'Carta saltada', note: 'La ronda queda sin puntos.' });
      },
      submit: collect,
      choose: truthChoice,
      turn: turnControl,
      identity: identityAction
    }
  });
  for (const [event, handler] of Object.entries(game.actions)) {
    game.actions[event] = (room, player, data) => {
      if (['choose', 'turn', 'identity', 'skip', 'next'].includes(event)) {
        check(data.match === room.match?.id && room.round === data.round && room.phase === data.phase,
          'La ronda ya ha cambiado.');
      }
      handler(room, player, data);
      room.rev++;
    };
  }
  game.competitive = room => room.scoredRounds > 0;
  game.tick = room => {
    if (!room.deadline || Date.now() < room.deadline || !room.players.some(p => p.online)) return false;
    if (room.phase === 'timed') {
      room.phase = 'jury';
      room.deadline = room.readUntil = null;
    } else if (room.phase === 'vote' && timedAnswers[room.active.mode]) {
      votingResult(room);
    } else return false;
    room.rev++;
    return true;
  };
  return game;
}
