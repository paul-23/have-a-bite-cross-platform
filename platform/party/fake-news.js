import { localCard } from '../language.js';
import { randomUUID } from 'node:crypto';
import { headlines } from './fake-news-headlines.js';
import { check, normalize, phrase, shuffled } from './rules.js';

const rounds = 5;
const has = (entries, player) => Object.hasOwn(entries, player.id);

function nextRound(room) {
  room.round++;
  room.story = room.stories.pop();
  room.lies = {};
  room.votes = {};
  room.phase = 'write';
  delete room.options;
  delete room.recap;
}

function openVoting(room) {
  const { truth, aliases, decoys } = room.story;
  const options = [{ text: truth, truth: true }];
  const reserved = new Set([truth, ...aliases].map(normalize));
  const drafts = Object.entries(room.lies).filter(([, text]) => text);
  const keys = drafts.map(([, text]) => normalize(text));
  for (const [index, [author, text]] of drafts.entries()) {
    const key = keys[index];
    if (!reserved.has(key) && keys.indexOf(key) === keys.lastIndexOf(key)) options.push({ text, author });
  }
  for (const text of decoys) {
    if (options.length >= 3) break;
    if (options.every(option => normalize(option.text) !== normalize(text))) options.push({ text });
  }
  room.options = shuffled(options.map(option => ({ ...option, id: randomUUID() })));
  room.phase = 'vote';
}

function reveal(room) {
  const tally = room.options.map(option => ({ ...option, votes: 0 }));
  const points = Object.fromEntries(room.players.map(player => [player.id, { found: 0, fooled: 0 }]));
  for (const [voter, selection] of Object.entries(room.votes)) {
    const option = tally.find(item => item.id === selection);
    if (!option) continue;
    option.votes++;
    if (option.truth) points[voter].found = 2;
    else if (option.author) points[option.author].fooled++;
  }
  for (const player of room.players) {
    const { found, fooled } = points[player.id];
    player.score += found + fooled;
  }
  const { truth, fact, url, source } = room.story;
  room.recap = { truth, fact, url, source, options: tally, points };
  room.phase = room.round === rounds ? 'finished' : 'result';
}

const entriesFor = room => room.phase === 'write' ? room.lies : room.votes;
const finishPhase = room => room.phase === 'write' ? openVoting(room) : reveal(room);
const ready = (room, onlineOnly = false) => room.players.every(player =>
  (onlineOnly && !player.online) || has(entriesFor(room), player));
const active = room => room.phase === 'write' || room.phase === 'vote';

function writeLie(value) {
  if (value === null) return;
  const text = phrase(value, 80);
  const key = normalize(text);
  check(key.length >= 2, 'Escribe al menos dos letras o cifras.');
  return text;
}

function pickOption(room, player, value) {
  if (value === null) return;
  const option = room.options.find(item => item.id === value);
  check(option && option.author !== player.id, 'Elige una respuesta que no sea tuya.');
  return option.id;
}

export const fakeNews = {
  minPlayers: 3,
  maxPlayers: 8,
  start(room) {
    for (const player of room.players) player.score = 0;
    Object.assign(room, { round: 0, stories: shuffled(localCard(room, headlines)).slice(0, rounds) });
    nextRound(room);
  },
  playerView: player => ({ score: player.score }),
  view(room, player) {
    return {
      round: room.round, rounds, headline: room.story.headline,
      committed: active(room) ? Object.keys(entriesFor(room)) : [],
      canClosePhase: active(room) && player.id === room.host && ready(room, true) && !ready(room),
      options: room.phase === 'vote' ? room.options.map(({ id, text, author }) =>
        ({ id, text, own: author === player.id })) : undefined,
      selected: room.phase === 'vote' ? room.votes[player.id] : undefined,
      recap: room.recap,
      winners: room.recap && room.phase === 'finished' ? fakeNews.winners(room) : []
    };
  },
  actions: {
    lock(room, player, { phase, value }) {
      check(active(room) && phase === room.phase);
      const entries = entriesFor(room);
      check(!has(entries, player), 'Ya has confirmado en esta fase.');
      const answer = phase === 'write' ? writeLie(value) : pickOption(room, player, value);
      entries[player.id] = answer ?? null;
      if (ready(room)) finishPhase(room);
    },
    closePhase(room, player) {
      check(active(room) && player.id === room.host && ready(room, true) && !ready(room));
      finishPhase(room);
    },
    next(room, player) {
      check(room.phase === 'result' && room.host === player.id);
      nextRound(room);
    }
  },
  winners(room) {
    if (room.phase !== 'finished' || !room.recap) return [];
    const high = Math.max(...room.players.map(player => player.score));
    return high > 0 ? room.players.filter(player => player.score === high).map(player => player.id) : [];
  },
  competitive: room => fakeNews.winners(room).length > 0
};
