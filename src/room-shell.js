// La puerta y la sala de espera, iguales en todos los juegos: con un toque se crea la sala y, ya dentro, mandan las personas:
// el botón de invitar primero y, a su lado, todo el que ha llegado. Se monta sobre el HTML de cada juego sin tocar sus reglas ni su mesa.
import { tr } from './mobile-utils.js';

const add = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function dressDoor({ profile, avatar, crew = [] } = {}) {
  const create = document.querySelector('form#create, form#create-form'), join = document.querySelector('form#join, form#join-form');
  const door = create?.parentElement;
  if (!join || door !== join.parentElement) return;
  door.classList.add('hab-door');
  door.dataset.door = 'create';
  for (const button of door.querySelectorAll('form button:not([type=button])')) button.textContent = button.textContent.replace(/\s*[↗→]\s*$/, '');

  // El nombre se escribe una sola vez aunque se cambie de idea. Con perfil ya se sabe: se enseña y se puede cambiar.
  const names = [create, join].map(form => form.querySelector('input[name=name], #create-name, #join-name'));
  names.forEach((input, i) => {
    if (!input) return;
    const label = input.closest('label') || input.form.querySelector(`label[for="${input.id}"]`);
    for (const node of [label, input]) node?.classList.add('hab-door-name');
    input.addEventListener('input', () => { if (names[1 - i]) names[1 - i].value = input.value; });
  });
  if (profile?.name && avatar) {
    const who = add('button', 'hab-door-who'), text = add('span');
    who.type = 'button';
    text.append(add('small', '', tr('Juegas como')), add('strong', '', profile.name));
    who.append(avatar(profile), text, add('b', '', tr('Cambiar')));
    who.addEventListener('click', () => {
      door.dataset.naming = '';
      const input = names[door.dataset.door === 'join' ? 1 : 0];
      input?.focus({ preventScroll: true });
      input?.select();
    });
    // Un campo oculto no puede avisar de su error: si no vale, se enseña.
    for (const form of [create, join]) form.addEventListener('invalid', event => { if (event.target.matches('.hab-door-name')) door.dataset.naming = ''; }, true);
    door.classList.add('knows-name');
    door.prepend(who);
  }

  // Los ajustes que algún juego pide antes de crear la sala se pliegan: con los de siempre se empieza en un toque.
  const submit = create.querySelector('button:not([type=button])');
  const settings = [...create.children].filter(node => node !== submit && !node.matches('small, h2, input[type=hidden], .panel-kicker, .hab-door-name, .ah-solo-start, button'));
  if (settings.length) {
    const more = add('details', 'hab-door-more');
    more.append(add('summary', '', tr('Ajustar la partida')), ...settings);
    submit.before(more);
  }
  if (crew.length) submit.after(add('p', 'hab-door-crew', tr('Al crearla avisaremos a {names}.').replace('{names}', crew.map(friend => friend.name).join(', '))));

  const change = add('button', 'hab-door-switch');
  change.type = 'button';
  const show = id => {
    door.dataset.door = id;
    change.textContent = id === 'create' ? tr('Tengo un código') : tr('Crear una sala nueva');
  };
  change.addEventListener('click', () => {
    const joining = door.dataset.door === 'create';
    show(joining ? 'join' : 'create');
    if (joining) join.querySelector('.hab-room-input')?.focus({ preventScroll: true });
  });
  show('create');
  // Michi Club añade debajo sus partidas en solitario.
  const solo = door.querySelector('.mc-solo');
  if (solo) solo.before(change); else door.append(change);
}

export function createWaitingRoom({ avatar, invite, openPlayer }) {
  const code = document.querySelector('[data-room-code]'), heading = document.querySelector('.hab-room-heading, .game-head');
  if (!code || !heading) return () => {};
  const most = Number(document.body.dataset.max) || 8, least = Number(document.body.dataset.min) || 2;
  const room = add('section', 'hab-seats'), head = add('div', 'hab-seats-head'), title = add('h3', '', tr('En la mesa')), total = add('span'), list = add('ul');
  room.setAttribute('aria-label', tr('Jugadores'));
  head.append(title, total);
  room.append(head);
  heading.after(room);
  const seats = new Map(), online = new Map();
  let roomCode;

  // Invitar se queda fijo al principio; lo que se desliza es la gente.
  const row = add('div', 'hab-seats-row'), free = add('div', 'hab-seat is-free'), call = add('button');
  call.type = 'button';
  call.append(add('span', 'hab-seat-face', '+'), add('strong', '', tr('Invitar')));
  call.addEventListener('click', () => invite());
  free.append(call);
  row.append(free, list);
  room.append(row);
  list.addEventListener('scroll', () => list.classList.toggle('is-moved', list.scrollLeft > 4), { passive: true });

  function seat(player, me) {
    let item = seats.get(player.id);
    if (!item) {
      item = add('li', 'hab-seat');
      const button = add('button');
      button.type = 'button';
      button.append(add('span', 'hab-seat-face'), add('strong'), add('small'));
      if (player.id === me) button.disabled = true;
      else button.addEventListener('click', () => openPlayer(item.player));
      item.append(button);
      item.addEventListener('animationend', event => { if (event.animationName === 'hab-ring') item.classList.remove('hab-arriving'); });
      seats.set(player.id, item);
    }
    item.player = player;
    return item;
  }
  function paint(state) {
    const host = state.host ?? state.hostId, me = state.me ?? state.myId, { players } = state;
    // Al entrar ya están todos sentados; se anima a quien llega o vuelve después.
    const first = roomCode !== state.code;
    if (first) { seats.clear(); online.clear(); roomCode = state.code; }
    for (const id of seats.keys()) if (!players.some(player => player.id === id)) { seats.delete(id); online.delete(id); }
    let arrived;
    const nodes = players.map(player => {
      const item = seat(player, me), [face, name, detail] = item.firstElementChild.children, here = player.online !== false;
      const look = JSON.stringify([player.profile, player.name, player.id === host]);
      if (face.dataset.look !== look) {
        face.dataset.look = look;
        face.replaceChildren(avatar(player.profile || { id: player.id, name: player.name }));
        if (player.id === host) face.append(add('i', 'hab-host', tr('Anfitrión')));
      }
      name.textContent = player.name;
      detail.textContent = !here ? tr('Sin conexión') : player.id === me ? tr('Tú') : '';
      item.classList.toggle('is-away', !here);
      if (!first && here && !online.get(player.id)) { item.classList.add('hab-arriving'); arrived = item; }
      online.set(player.id, here);
      return item;
    });
    free.hidden = players.length >= most;
    // Recolocar una silla reiniciaría su animación: solo se toca la fila si cambia.
    if (nodes.length !== list.children.length || nodes.some((node, i) => list.children[i] !== node)) list.replaceChildren(...nodes);
    if (arrived && list.scrollWidth > list.clientWidth) list.scrollTo?.({ left: arrived.offsetLeft - list.clientWidth / 2, behavior: 'smooth' });
    const missing = Math.max(least - players.length, 0);
    // Muchos juegos ya dicen cuánta gente falta; aquí, solo donde no lo hacen.
    const told = document.querySelector('#game-status')?.checkVisibility?.();
    total.textContent = told ? players.length + ' / ' + most : missing === 1 ? tr('Falta 1 persona para empezar') : missing ? tr('Faltan {n} personas para empezar').replace('{n}', missing) : players.length + ' / ' + most;
  }
  return state => {
    const waiting = state.phase === 'lobby' && Array.isArray(state.players);
    document.body.dataset.room = waiting ? 'waiting' : 'playing';
    // El lobby lo lee al volver: quien ha jugado empieza por arriba; quien solo ha mirado, donde estaba.
    if (!waiting) try { sessionStorage.setItem('hab:played', '1'); } catch { /* Se quedará donde estaba. */ }
    room.hidden = !waiting;
    if (waiting) paint(state);
  };
}
