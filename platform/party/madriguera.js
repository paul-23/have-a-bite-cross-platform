import { randomInt } from 'node:crypto';
import { check, shuffled } from './rules.js';

// Madriguera: cada ronda se reparten más cartas y todos dicen a la vez cuántas bazas van a ganar.
// Solo puntúa bien quien clava el número. La luna manda sobre los demás palos y los animales, sobre todo.
export const suits = ['seta', 'bellota', 'helecho', 'luna'];
export const highest = 13;
export const takeMs = 2600, scoreMs = 20000;
const roundChoices = [5, 7, 10];
const animals = [['erizo', 4], ['vibora', 3], ['zorro', 2], ['zarigueya', 1], ['niebla', 4]];
export const deckSize = suits.length * highest + animals.reduce((sum, [, count]) => sum + count, 0);
// Con mucha gente la baraja no da para más: las últimas rondas se quedan en el máximo posible.
export const handFor = (round, players) => Math.min(round, Math.floor(deckSize / players));

// Cada reparto estrena números: la pantalla no puede confundir una carta nueva con otra que ya tenía dibujada.
function newDeck(deal) {
  const cards = suits.flatMap(suit => Array.from({ length: highest }, (_, i) => ({ suit, rank: i + 1 })));
  for (const [kind, count] of animals) for (let i = 0; i < count; i++) cards.push({ kind });
  return shuffled(cards).map((card, i) => ({ id: deal * 100 + i, ...card }));
}

// La zarigüeya es lo que su dueño haya dicho al jugarla: una fiera o una más en la niebla.
const kindOf = ({ card, as }) => card.kind === 'zarigueya' ? as : card.kind;

// El palo que hay que seguir. Lo fija el primer número; si antes sale un animal, esa baza no tiene palo.
export function ledSuit(trick) {
  const first = trick.find(play => kindOf(play) !== 'niebla');
  return first && !first.card.kind ? first.card.suit : null;
}

export function playable(hand, trick) {
  const led = ledSuit(trick);
  if (!led || !hand.some(card => card.suit === led)) return hand;
  return hand.filter(card => card.kind || card.suit === led);
}

// El zorro caza erizos, los erizos cazan víboras y la víbora caza al zorro.
export function winning(trick) {
  if (!trick.length) return null;
  const first = kind => trick.find(play => kindOf(play) === kind);
  const viper = first('vibora'), fox = first('zorro');
  const beast = viper && fox ? viper : fox || first('erizo') || viper;
  if (beast) return beast;
  const led = ledSuit(trick), numbers = trick.filter(play => !play.card.kind);
  const moons = numbers.filter(play => play.card.suit === 'luna');
  const rivals = moons.length ? moons : numbers.filter(play => play.card.suit === led);
  return rivals.length ? rivals.reduce((best, play) => play.card.rank > best.card.rank ? play : best) : trick[0];
}

// Lo que vale de más una baza: presas cazadas y los treces que lleve dentro.
export function prey(trick) {
  const target = { zorro: 'erizo', erizo: 'vibora', vibora: 'zorro' }[kindOf(winning(trick))];
  const hunted = target ? trick.filter(play => kindOf(play) === target).length : 0;
  return 2 * hunted + trick.reduce((sum, { card }) => sum + (card.rank === highest ? card.suit === 'luna' ? 2 : 1 : 0), 0);
}

export function points({ bid, won, prey }, cards) {
  if (bid !== won) return bid ? -Math.abs(bid - won) : -cards;
  return (bid ? 2 * bid : cards) + prey;
}

const settingsOf = room => ({ rounds: roundChoices.includes(room.settings?.rounds) ? room.settings.rounds : 7 });

function record(room, last) {
  room.last = last;
  room.beat++;
}

function turnTo(room, seat) {
  room.turn = seat;
  room.turnRev = room.rev + 1;
}

function beginRound(room) {
  const { length } = room.players;
  room.deals++;
  room.cards = handFor(room.round, length);
  const deck = newDeck(room.deals);
  for (const player of room.players) {
    Object.assign(player, { hand: deck.splice(0, room.cards), bid: null, won: 0, prey: 0 });
  }
  Object.assign(room, { phase: 'bid', trick: [], baza: 1, deadline: null, results: null });
  turnTo(room, (room.first + room.round - 1) % length);
  record(room, { type: 'deal' });
}

function closeRound(room, now) {
  room.results = room.players.map(player => {
    const { id, bid, won, prey } = player, earned = points(player, room.cards);
    player.score += earned;
    return { id, bid, won, prey: bid === won ? prey : 0, points: earned, total: player.score };
  });
  const over = room.round >= room.rounds;
  Object.assign(room, { phase: over ? 'finished' : 'score', trick: [], deadline: over ? null : now + scoreMs });
  record(room, { type: 'score' });
}

function nextRound(room) {
  room.round++;
  beginRound(room);
}

// La baza se queda un momento a la vista antes de recogerse.
function collect(room, now) {
  const seat = room.players.findIndex(player => player.id === room.taker);
  room.trick = [];
  room.deadline = null;
  if (!room.players[seat].hand.length) return closeRound(room, now);
  room.phase = 'play';
  room.baza++;
  turnTo(room, seat);
  record(room, { type: 'lead', by: room.taker });
}

export const madriguera = {
  minPlayers: 2, maxPlayers: 8,
  start(room) {
    const { rounds } = settingsOf(room);
    Object.assign(room, { round: 1, rounds, deals: 0, beat: 0, taker: null, first: randomInt(room.players.length) });
    for (const player of room.players) player.score = 0;
    beginRound(room);
  },
  playerView: player => ({ count: player.hand.length, score: player.score, won: player.won }),
  lobbyView: room => ({ settings: settingsOf(room) }),
  view(room, player) {
    const mine = room.phase === 'play' && room.players[room.turn] === player, hidden = room.phase === 'bid';
    return {
      round: room.round, rounds: room.rounds, cards: room.cards, baza: room.baza,
      actor: room.phase === 'play' ? room.players[room.turn]?.id : null,
      lead: room.players[room.turn]?.id,
      hand: player.hand, options: mine ? playable(player.hand, room.trick).map(card => card.id) : [],
      // Mientras se apuesta solo se sabe quién ha hablado ya, no qué ha dicho.
      bids: Object.fromEntries(room.players.filter(other => other.bid !== null)
        .map(other => [other.id, hidden && other !== player ? true : other.bid])),
      trick: room.trick, led: ledSuit(room.trick), leading: winning(room.trick)?.by ?? null,
      taker: room.phase === 'take' ? room.taker : null, results: room.results,
      last: room.last, beat: room.beat, settings: settingsOf(room),
      remaining: room.deadline ? Math.max(0, room.deadline - Date.now()) : null
    };
  },
  // Todos apuestan a la vez: la apuesta de uno no caduca porque otro haya hablado antes.
  acceptsConcurrent: (room, event, rev) => event === 'bid' && room.phase === 'bid'
    && Number.isInteger(rev) && rev >= room.turnRev && rev <= room.rev,
  tick(room, now) {
    if (!room.deadline || now < room.deadline) return false;
    if (room.phase === 'take') collect(room, now);
    else if (room.phase === 'score') nextRound(room);
    else return false;
    room.rev++;
    return true;
  },
  // Si alguien se va a media ronda, sus cartas ya no están: se reparte otra vez esa misma ronda.
  leave(room, player, index) {
    if (room.phase === 'finished' || room.players.length < 2) return false;
    if (index < room.first) room.first--;
    room.first %= room.players.length;
    if (room.phase === 'score') {
      room.results = room.results.filter(result => result.id !== player.id);
      room.turn = 0;
      record(room, { type: 'leave' });
    } else {
      beginRound(room);
      room.last = { type: 'deal', again: true };
    }
    return true;
  },
  actions: {
    configure(room, player, data) {
      check(room.phase === 'lobby' && room.host === player.id, 'Solo quien ha creado la sala elige las reglas.');
      check(roundChoices.includes(data.rounds));
      room.settings = { rounds: data.rounds };
    },
    // Se puede cambiar de idea hasta que hable la última persona.
    bid(room, player, { bid }) {
      check(room.phase === 'bid', 'Ya están todas las apuestas.');
      check(Number.isInteger(bid) && bid >= 0 && bid <= room.cards);
      player.bid = bid;
      if (room.players.some(other => other.bid === null)) return record(room, { type: 'bid', by: player.id });
      room.phase = 'play';
      room.turnRev = room.rev + 1;
      record(room, { type: 'reveal' });
    },
    play(room, player, { card: id, as }, now) {
      check(room.phase === 'play' && room.players[room.turn] === player, 'No es tu turno.');
      const card = player.hand.find(item => item.id === id);
      check(card && playable(player.hand, room.trick).includes(card), 'Tienes que seguir el palo.');
      const play = { by: player.id, card };
      if (card.kind === 'zarigueya') {
        check(as === 'erizo' || as === 'niebla', 'Elige qué hace la zarigüeya.');
        play.as = as;
      }
      player.hand.splice(player.hand.indexOf(card), 1);
      room.trick.push(play);
      record(room, { type: 'play', by: player.id, card, ...play.as && { as } });
      if (room.trick.length < room.players.length) return turnTo(room, (room.turn + 1) % room.players.length);
      const winner = room.players.find(other => other.id === winning(room.trick).by);
      const extra = prey(room.trick);
      winner.won++;
      winner.prey += extra;
      room.taker = winner.id;
      Object.assign(room.last, { taker: winner.id, prey: extra });
      room.phase = 'take';
      room.deadline = now + takeMs;
    },
    // Quien crea la sala puede saltarse la espera entre rondas.
    next(room, player) {
      check(room.phase === 'score' && room.host === player.id);
      nextRound(room);
    }
  },
  winners(room) {
    const best = Math.max(...room.players.map(player => player.score));
    return room.players.filter(player => player.score === best).map(player => player.id);
  }
};
