// Al acabar una partida: la revancha con un toque o el siguiente juego, votado entre todos. Es una barra fija abajo, igual en
// todos los juegos, que llega cuando ya se ha visto el final. Quien creó la sala decide; si toda la mesa coincide, empieza sola.
import { tr } from './mobile-utils.js';
import { gameIcon } from './game-icons.js';

const endings = new Set(['finished', 'won', 'lost']);
const add = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  if (tag === 'button') node.type = 'button';
  return node;
};
const say = (text, values) => tr(text).replace(/\{(\w+)\}/g, (_, key) => values[key]);

export function createAgain({ socket, game, title, avatar, send, delay = 1500 }) {
  const root = document.documentElement;
  const bar = add('section', 'hab-again'), note = add('p', 'hab-again-note'), row = add('div', 'hab-again-row');
  const other = add('button', 'hab-again-other'), same = add('button', 'hab-again-same'), room = add('button', 'hab-again-room', tr('Volver a la sala'));
  bar.setAttribute('aria-label', tr('Al terminar'));
  note.setAttribute('role', 'status');
  for (const [button, text] of [[other, tr('Otro juego')], [same, '']]) button.append(add('span', '', text), add('i', 'hab-again-faces'));
  row.append(other, same);
  bar.append(note, row, room);
  let state = null, shown = null, timer, moving = false, dialog = null;

  const me = () => state.me ?? state.myId, hostId = () => state.host ?? state.hostId;
  // Si quien creó la sala no está, decide la primera persona conectada, igual que en el servidor.
  const host = () => state.players.find(player => player.id === hostId() && player.online !== false) ?? state.players.find(player => player.online !== false);
  const leads = () => host()?.id === me();
  const people = choice => state.players.filter(player => state.again.votes[player.id] === choice);
  // Si no caben todas las fotos, la última dice cuántas personas más hay.
  const faces = (list, limit = 4) => [
    ...list.slice(0, list.length > limit ? limit - 1 : limit).map(player => avatar(player.profile || { id: player.id, name: player.name })),
    ...list.length > limit ? [add('b', '', '+' + (list.length - limit + 1))] : []
  ];
  const names = list => list.map(player => player.name).join(', ').replace(/, ([^,]*)$/, ' ' + tr('y') + ' $1');
  // Lo más votado; con empate, lo que haya votado quien decide.
  function favourite() {
    const count = new Map();
    for (const choice of Object.values(state.again.votes)) count.set(choice, (count.get(choice) || 0) + 1);
    const most = Math.max(0, ...count.values()), first = [...count.keys()].filter(choice => count.get(choice) === most);
    const mine = state.again.votes[host()?.id];
    return first.includes(mine) ? mine : first[0] ?? null;
  }

  async function ask(event, choice) {
    note.textContent = '';
    for (const button of [other, same]) button.disabled = true;
    const problem = await send(event, { game: choice });
    for (const button of [other, same]) button.disabled = moving;
    if (problem) {
      note.textContent = problem;
      place();
    }
    return !problem;
  }

  function place() {
    if (bar.isConnected) root.style.setProperty('--hab-again', Math.ceil(bar.offsetHeight) + 'px');
  }
  function paint() {
    const { again, players } = state, mine = again.votes[me()], alone = players.filter(player => player.online !== false).length < 2;
    same.firstChild.textContent = alone ? tr('Otra partida') : tr('Revancha');
    same.setAttribute('aria-pressed', String(mine === game));
    other.setAttribute('aria-pressed', String(!!mine && mine !== game));
    same.lastChild.replaceChildren(...faces(people(game)));
    other.lastChild.replaceChildren(...faces(players.filter(player => again.votes[player.id] && again.votes[player.id] !== game)));
    other.hidden = !again.games.length;
    room.hidden = !again.room || !leads();
    const pending = players.filter(player => player.online !== false && again.votes[player.id] !== mine), best = favourite(), fans = best ? people(best) : [];
    note.textContent = moving ? say('Vamos a {game}…', { game: title(moving) })
      : mine && pending.length ? say('Esperando a {names}', { names: names(pending) })
        : !best ? ''
          : best === game ? say(fans.length > 1 ? '{names} quieren la revancha' : '{names} quiere la revancha', { names: names(fans) })
            : say(fans.length > 1 ? '{names} quieren jugar a {game}' : '{names} quiere jugar a {game}', { names: names(fans), game: title(best) });
    place();
    dialog?.paint();
  }

  // La lista de juegos para esta mesa. Tocar uno es votarlo; volver a tocarlo quita el voto.
  function choose() {
    if (document.querySelector('dialog[open]')) return;
    const node = add('dialog', 'hab-dialog hab-next'), heading = add('h2', '', tr('¿A qué jugamos ahora?')), hint = add('p'), grid = add('div', 'hab-next-games');
    const foot = add('div', 'hab-dialog-actions'), close = add('button', 'hab-dialog-cancel', tr('Cerrar')), go = add('button', 'hab-dialog-accept');
    heading.id = 'hab-next-title';
    node.setAttribute('aria-labelledby', heading.id);
    foot.append(close, go);
    node.append(heading, hint, grid, foot);
    let listed = '';
    const cards = new Map();
    dialog = {
      node,
      paint() {
        const { games, votes } = state.again, key = games.join(' '), best = favourite();
        if (!games.length) return node.close();
        if (listed !== key) {
          listed = key;
          cards.clear();
          for (const id of games) {
            const card = add('button', 'hab-next-game'), who = add('i', 'hab-again-faces');
            card.append(gameIcon(id), add('span', '', title(id)), who);
            card.addEventListener('click', () => ask('again', state.again.votes[me()] === id ? null : id));
            cards.set(id, card);
          }
          grid.replaceChildren(...cards.values());
        }
        for (const [id, card] of cards) {
          card.setAttribute('aria-pressed', String(votes[me()] === id));
          card.lastChild.replaceChildren(...faces(people(id), 3));
        }
        const lead = leads(), chosen = best && best !== game ? best : null;
        hint.textContent = note.textContent || (lead ? tr('Vota con la mesa o decide tú. Pasáis todos a la vez, sin repartir otro código.')
          : say('Empieza cuando coincidáis todos o cuando lo decida {name}.', { name: host()?.name ?? '' }));
        go.hidden = !lead;
        go.disabled = !chosen;
        go.textContent = chosen ? say('Jugar a {game}', { game: title(chosen) }) : tr('Elegid un juego');
        foot.classList.toggle('is-list', !lead);
      }
    };
    go.addEventListener('click', () => { const best = favourite(); if (best && best !== game) void ask('playAgain', best).then(() => dialog?.paint()); });
    close.addEventListener('click', () => node.close());
    node.addEventListener('click', event => { if (event.target === node) node.close(); });
    node.addEventListener('close', () => { node.remove(); dialog = null; }, { once: true });
    document.body.append(node);
    dialog.paint();
    node.showModal();
    grid.scrollTop = 0;
  }

  other.addEventListener('click', choose);
  same.addEventListener('click', () => {
    if (leads()) void ask('playAgain', game);
    else void ask('again', state.again.votes[me()] === game ? null : game);
  });
  // Cada juego tiene su propio botón para volver a la sala; aquí solo se pulsa.
  room.addEventListener('click', () => document.querySelector('.hab-own-again')?.click());

  function hide() {
    clearTimeout(timer);
    shown = null;
    bar.remove();
    dialog?.node.close();
    delete root.dataset.ended;
    root.style.removeProperty('--hab-again');
  }
  socket.on('state', next => {
    const ended = endings.has(next.phase) && next.again && Array.isArray(next.players);
    if (!ended) { if (shown) hide(); state = next; return; }
    const key = next.code + ':' + next.match, late = !state || state.code !== next.code;
    state = next;
    if (shown !== key) {
      hide();
      shown = key;
      root.dataset.ended = '';
      note.textContent = '';
      // Al volver a una partida ya terminada no hay final que esperar.
      timer = setTimeout(() => {
        document.body.append(bar);
        paint();
      }, late || next.matchClosed ? 0 : delay);
    } else if (bar.isConnected) paint();
  });
  addEventListener('resize', place);
  return {
    // La mesa cambia de juego: se avisa un instante antes de saltar.
    leaving(id) {
      moving = id;
      if (!state?.again) return;
      if (!bar.isConnected) document.body.append(bar);
      dialog?.node.close();
      for (const button of [other, same]) button.disabled = true;
      paint();
    }
  };
}
