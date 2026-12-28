// «Juega con tus amigos»: se marcan en la portada, se elige juego y, al crear la sala, les llega la invitación sola.
// La selección viaja en la sesión de la pestaña; quien la envía es la sala (bridge.js).
export const crewKey = 'hab:crew';
const most = 7;

export function createCrew({ mobile, client, tr, openFriends, openProfile }) {
  const $ = id => document.getElementById(id);
  const box = $('crew'), list = $('crew-list'), text = $('crew-text'), bar = $('crew-bar');
  let friends = client.get('crew') || [], account = null, chosen = new Set();
  try { chosen = new Set(JSON.parse(sessionStorage.getItem(crewKey))?.map(friend => friend.id)); } catch { /* Nadie marcado. */ }

  const names = people => new Intl.ListFormat(document.documentElement.lang || 'es', { type: 'conjunction' }).format(people.map(friend => friend.name));
  const selected = () => friends.filter(friend => chosen.has(friend.id));
  function save() {
    const people = selected().map(({ id, name }) => ({ id, name }));
    try {
      if (people.length) sessionStorage.setItem(crewKey, JSON.stringify(people));
      else sessionStorage.removeItem(crewKey);
    } catch { /* La sala no los invitará sola. */ }
  }
  function paintBar() {
    const people = selected();
    bar.hidden = !people.length;
    document.body.classList.toggle('has-crew', !!people.length);
    if (!people.length) return;
    $('crew-faces').replaceChildren(...people.slice(0, 3).map(friend => mobile.avatar(friend)));
    $('crew-names').textContent = tr('Elige juego y avisamos a {names}').replace('{names}', names(people));
  }
  function person(face, label, action, className = '') {
    const item = document.createElement('li'), button = document.createElement('button'), name = document.createElement('span');
    button.type = 'button';
    button.className = 'crew-person ' + className;
    name.textContent = label;
    button.append(face, name);
    button.addEventListener('click', action);
    item.append(button);
    return [item, button];
  }
  function paint() {
    box.hidden = false;
    box.classList.toggle('is-empty', !friends.length);
    const plus = document.createElement('i');
    plus.className = 'crew-plus';
    plus.textContent = '+';
    if (!account || !friends.length) {
      text.textContent = account ? tr('Añádelos una vez e invítalos con un toque, sin pasar códigos.') : tr('Con tu perfil los invitas con un toque, sin pasar códigos.');
      const start = document.createElement('button'), item = document.createElement('li');
      start.type = 'button';
      start.className = 'crew-start';
      start.textContent = account ? tr('Añadir amigos') : tr('Crear mi perfil');
      start.addEventListener('click', account ? openFriends : openProfile);
      item.append(start);
      list.replaceChildren(item);
      paintBar();
      return;
    }
    text.textContent = tr('Marca a quién quieres en la mesa.');
    const items = friends.map(friend => {
      const [item, button] = person(mobile.avatar(friend), friend.name, () => {
        if (chosen.has(friend.id)) chosen.delete(friend.id);
        else if (chosen.size < most) chosen.add(friend.id);
        button.setAttribute('aria-pressed', String(chosen.has(friend.id)));
        save();
        paintBar();
      });
      button.setAttribute('aria-pressed', String(chosen.has(friend.id)));
      return item;
    });
    list.replaceChildren(...items, person(plus, tr('Añadir'), openFriends, 'is-add')[0]);
    paintBar();
  }
  $('crew-clear').addEventListener('click', () => {
    chosen.clear();
    save();
    paint();
  });
  return {
    // Desde la lista de amigos: queda marcado y solo falta elegir juego.
    choose(id) {
      if (friends.some(friend => friend.id === id)) chosen.add(id);
      save();
      paint();
    },
    show(next) {
      if (next?.id !== account?.id && account) { friends = []; chosen.clear(); save(); }
      account = next;
      if (!account) friends = [];
      paint();
    },
    async refresh() {
      if (!account?.token) return;
      const { token } = account, next = await client.api('/friends');
      if (account?.token !== token) return;
      friends = next.map(({ id, name, username, avatar, photo, frame, backdrop }) => ({ id, name, username, avatar, photo, frame, backdrop }));
      client.set('crew', friends);
      for (const id of chosen) if (!friends.some(friend => friend.id === id)) chosen.delete(id);
      save();
      paint();
    },
    // La sala ya los ha invitado: al volver, se empieza de cero.
    forget() {
      let left = null;
      try { left = sessionStorage.getItem(crewKey); } catch { /* Nada que limpiar. */ }
      if (left || !chosen.size) return;
      chosen.clear();
      paint();
    }
  };
}
