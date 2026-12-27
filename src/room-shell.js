// La puerta y la sala de espera, iguales en todos los juegos: se elige crear o entrar con código y, ya dentro, el código
// va en fichas y la gente ocupa sillas. Se monta sobre el HTML de cada juego sin tocar sus reglas ni su mesa.
import { tr } from './mobile-utils.js';

const crown = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m3 7.5 4.6 3.8L12 4l4.4 7.3L21 7.5 19.3 19H4.7Z"/></svg>';
const add = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function dressDoor() {
  const create = document.querySelector('form#create, form#create-form'), join = document.querySelector('form#join, form#join-form');
  const door = create?.parentElement;
  if (!join || door !== join.parentElement) return;
  door.classList.add('hab-door');
  door.dataset.door = 'create';
  const tabs = add('div', 'hab-door-tabs');
  tabs.setAttribute('role', 'group');
  for (const [id, label] of [['create', tr('Crear sala')], ['join', tr('Tengo un código')]]) {
    const tab = add('button', '', label);
    tab.type = 'button';
    tab.setAttribute('aria-pressed', String(id === 'create'));
    tab.addEventListener('click', () => {
      door.dataset.door = id;
      for (const other of tabs.children) other.setAttribute('aria-pressed', String(other === tab));
      const form = id === 'create' ? create : join, field = [...form.querySelectorAll('input:not([type=checkbox], [type=number])')].find(input => !input.value);
      field?.focus({ preventScroll: true });
    });
    tabs.append(tab);
  }
  door.prepend(tabs);
  for (const button of door.querySelectorAll('form button:not([type=button])')) button.textContent = button.textContent.replace(/\s*[↗→]\s*$/, '');
  // El nombre se escribe una sola vez aunque se cambie de idea.
  const names = [create, join].map(form => form.querySelector('input[name=name], #create-name, #join-name'));
  names.forEach((input, i) => input?.addEventListener('input', () => { if (names[1 - i]) names[1 - i].value = input.value; }));
}

export function createWaitingRoom({ avatar, share, people }) {
  const code = document.querySelector('[data-room-code]'), heading = document.querySelector('.hab-room-heading, .game-head');
  if (!code || !heading) return () => {};
  const most = Number(document.body.dataset.max) || 8, least = Number(document.body.dataset.min) || 2;
  const tiles = add('span', 'hab-code-tiles'), hint = add('span', 'hab-code-hint', tr('Toca el código para copiarlo'));
  tiles.setAttribute('aria-hidden', 'true');
  code.after(tiles, hint);
  const room = add('section', 'hab-seats'), head = add('div', 'hab-seats-head'), title = add('h3', '', tr('En la mesa')), total = add('span'), list = add('ul');
  room.setAttribute('aria-label', tr('Jugadores'));
  head.append(title, total);
  room.append(head, list);
  heading.after(room);
  const seats = new Map();

  function seat(player) {
    let item = seats.get(player.id);
    if (!item) {
      item = add('li', 'hab-seat');
      const button = add('button');
      button.type = 'button';
      button.addEventListener('click', () => { if (!people.hidden) people.click(); });
      button.append(add('span', 'hab-seat-face'), add('strong'), add('small'));
      item.append(button);
      seats.set(player.id, item);
    }
    return item;
  }
  function paint(state) {
    const host = state.host ?? state.hostId, me = state.me ?? state.myId, { players } = state;
    if (tiles.textContent !== state.code) tiles.replaceChildren(...[...state.code || ''].map(letter => add('i', '', letter)));
    for (const id of seats.keys()) if (!players.some(player => player.id === id)) seats.delete(id);
    const nodes = players.map(player => {
      const item = seat(player), [face, name, detail] = item.firstElementChild.children;
      const look = JSON.stringify([player.profile, player.name, player.id === host]);
      if (face.dataset.look !== look) {
        face.dataset.look = look;
        face.replaceChildren(avatar(player.profile || { id: player.id, name: player.name }));
        if (player.id === host) face.insertAdjacentHTML('beforeend', crown);
      }
      name.textContent = player.name;
      detail.textContent = player.online === false ? tr('Sin conexión') : player.id === me ? tr('Tú') : player.id === host ? tr('Anfitrión') : '';
      item.classList.toggle('is-away', player.online === false);
      return item;
    });
    // Siempre queda una silla libre a la vista; las que hacen falta para empezar, todas.
    const free = Math.min(most - players.length, Math.max(least - players.length, 1));
    for (let i = 0; i < free; i++) {
      const item = add('li', 'hab-seat is-free' + (players.length + i < least ? ' is-needed' : '')), button = add('button');
      button.type = 'button';
      button.append(add('span', 'hab-seat-face', '+'), add('strong', '', tr('Invitar')));
      button.addEventListener('click', () => share.click());
      item.append(button);
      nodes.push(item);
    }
    list.replaceChildren(...nodes);
    total.textContent = players.length + ' / ' + most;
  }
  return state => {
    const waiting = state.phase === 'lobby' && Array.isArray(state.players);
    document.body.dataset.room = waiting ? 'waiting' : 'playing';
    room.hidden = !waiting;
    if (waiting) paint(state);
  };
}
