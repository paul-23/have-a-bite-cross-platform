// La puerta y la sala de espera, iguales en todos los juegos: con un toque se crea la sala y, ya dentro, mandan las personas:
// el botón de invitar primero y, a su lado, todo el que ha llegado. Se monta sobre el HTML de cada juego sin tocar sus reglas ni su mesa.
import { tr } from './mobile-utils.js';
import { icon } from './icons.js';

const add = (tag, className, text) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
};

export function dressDoor({ profile, avatar } = {}) {
  const create = document.querySelector('form#create, form#create-form'), join = document.querySelector('form#join, form#join-form');
  const door = create?.parentElement;
  if (!join || door !== join.parentElement) return;
  door.classList.add('hab-door');
  if (document.body.dataset.screen === 'simbolos') document.querySelector('#home .demo')?.replaceChildren(drawings.simbolos());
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
  door.append(change);
  // Michi Club empieza por sus partidas en solitario; debajo, la mesa con amigos.
  const solo = door.querySelector('.mc-solo');
  if (solo) {
    door.prepend(solo);
    solo.after(add('h3', 'hab-door-title', tr('Con amigos')));
  }
}

// Ojo Avizor y Lengua Suelta no tienen dibujo en su página: dos discos con una figura en común y dos cartas.
const drawings = {
  simbolos() {
    const disc = (...names) => { const item = add('div'); item.append(...names.map(name => icon(name))); return item; };
    const box = add('div', 'hab-discs');
    box.append(disc('rocket', 'star', 'guitar', 'bell', 'globe'), disc('chili', 'key', 'star', 'ball', 'crown'));
    return box;
  },
  frases() {
    const box = add('div', 'hab-phrases');
    box.append(add('b', '', tr('Toma 2 tazas.')), add('b', '', tr('Piedra, papel o ________.').replace(/_+/, '____')));
    return box;
  }
};
// El dibujo de la puerta acompaña también en la sala. Cada juego lo llama de una manera.
function artwork() {
  const own = drawings[document.body.dataset.screen];
  if (own) return [own()];
  const source = document.querySelector('#room-intro .game-hero-art > *, #home :is(.an-hero, .preview, .hero-art)');
  if (!source) return [];
  // El original queda escondido: si la copia usara sus mismos degradados, se dibujaría sin color.
  const box = add('div');
  box.innerHTML = source.outerHTML.replace(/(\sid="|url\((?:&quot;|")?#|href="#)([\w-]+)/g, '$1room-$2');
  return [...box.childNodes];
}

export function createWaitingRoom({ avatar, invite, openPlayer }) {
  const code = document.querySelector('[data-room-code]'), heading = document.querySelector('.hab-room-heading, .game-head');
  if (!code || !heading) return () => {};
  const most = Number(document.body.dataset.max) || 8, least = document.body.dataset.screen === 'michi-club' ? 2 : Number(document.body.dataset.min) || 2;
  const room = add('section', 'hab-seats'), stage = add('div', 'hab-stage'), title = add('h3', 'hab-seats-title'), total = add('span', 'hab-seats-count'), list = add('ul');
  const call = add('button', 'hab-call', tr('Invitar'));
  room.setAttribute('aria-label', tr('Jugadores'));
  stage.setAttribute('aria-hidden', 'true');
  title.setAttribute('role', 'status');
  call.type = 'button';
  call.addEventListener('click', () => invite());
  room.append(stage, title, total, list, call);
  heading.after(room);
  const seats = new Map(), online = new Map(), free = [];
  let roomCode;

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
  // Un asiento por cada persona que falta para empezar y, después, uno más mientras quepa alguien.
  function empty(index) {
    if (free[index]) return free[index];
    const item = add('li', 'hab-seat is-free'), button = add('button');
    button.type = 'button';
    button.setAttribute('aria-label', tr('Asiento libre: invitar'));
    button.append(add('span', 'hab-seat-face', '+'));
    button.addEventListener('click', () => invite());
    item.append(button);
    return free[index] = item;
  }
  function paint(state) {
    const host = state.host ?? state.hostId, me = state.me ?? state.myId, { players } = state;
    // Al entrar ya están todos sentados; se anima a quien llega o vuelve después.
    const first = roomCode !== state.code;
    if (first) { seats.clear(); online.clear(); roomCode = state.code; }
    if (!stage.firstChild) stage.append(...artwork());
    for (const id of seats.keys()) if (!players.some(player => player.id === id)) { seats.delete(id); online.delete(id); }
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
      if (!first && here && !online.get(player.id)) item.classList.add('hab-arriving');
      online.set(player.id, here);
      return item;
    });
    const missing = Math.max(least - players.length, 0), alone = players.length < 2, room = most - players.length;
    for (let i = 0; i < Math.min(room, Math.max(missing, 1)); i++) nodes.push(empty(i));
    // Recolocar una silla reiniciaría su animación: solo se toca la fila si cambia.
    if (nodes.length !== list.children.length || nodes.some((node, i) => list.children[i] !== node)) list.replaceChildren(...nodes);
    // Mientras falta gente, lo que toca es invitar; después, empezar.
    const calling = missing > 0 || alone;
    document.body.dataset.calling = calling ? missing ? 'needed' : 'solo' : '';
    call.hidden = !calling;
    const away = players.find(player => player.online === false), boss = players.find(player => player.id === host);
    title.textContent = missing === 1 ? tr('Falta 1 persona para empezar') : missing ? tr('Faltan {n} personas para empezar').replace('{n}', missing)
      : away ? tr('Esperando a que vuelva {name}').replace('{name}', away.name)
      : alone ? tr('Juega en solitario o invita a alguien')
      : host === me || !boss ? tr('Ya podéis empezar') : tr('{name} puede empezar cuando quiera').replace('{name}', boss.name);
    total.textContent = players.length + ' / ' + most;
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
