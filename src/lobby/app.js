const mobile = window.mobile;
const client = mobile.platform;
const prefetched = new Set();
for (const link of document.querySelectorAll('[data-game]')) {
  link.href = './' + link.dataset.game + '/index.html';
  function warm() {
    if (prefetched.has(link.href) || navigator.connection?.saveData) return;
    prefetched.add(link.href);
    const prefetch = document.createElement('link');
    prefetch.rel = 'prefetch';
    prefetch.href = link.href;
    document.head.append(prefetch);
  }
  link.addEventListener('pointerenter', warm, { once: true });
  link.addEventListener('focus', warm, { once: true });
  link.addEventListener('click', event => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    mobile.navigate(link.href);
  });
}

if (client) {
  const $ = id => document.getElementById(id);
  const games = {
    hdp: ['HDP', '♠'], virus: ['Virus!', '✚'], dobble: ['Dobble', '✿'],
    mind: ['The Mind', '✧'], stop: ['Alto el Lápiz', '✎']
  };
  const dialog = $('platform-dialog'), content = $('platform-content');
  const titles = { profile: 'Perfil', settings: 'Ajustes' };
  const sections = {
    profile: { activity: 'Actividad', friends: 'Amigos', account: 'Cuenta' },
    settings: { preferences: 'Preferencias', inbox: 'Avisos' }
  };
  let currentTab, view, socket, inbox = [], accountRooms = [];
  let account = client.get('profile');

  function element(tag, text, className) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  }
  function button(text, action, className) {
    const node = element('button', text, className);
    node.type = 'button';
    node.addEventListener('click', () => run(action));
    return node;
  }
  function status(text = '') {
    $('platform-status').hidden = !text;
    $('platform-status').textContent = text;
  }
  async function run(action) {
    try {
      status();
      await action();
    } catch (error) {
      status(error.message || 'No se pudo completar la acción.');
    }
  }
  function field(text, name, { value = '', maxLength = 36, type = 'text', autocomplete, minLength } = {}) {
    const label = element('label', text);
    const input = element('input');
    input.type = type;
    input.name = name;
    input.value = value;
    input.maxLength = maxLength;
    input.required = true;
    if (autocomplete) input.autocomplete = autocomplete;
    if (minLength) input.minLength = minLength;
    label.append(input);
    return label;
  }
  function form(text, fields, action) {
    const node = element('form', undefined, 'platform-form');
    const submit = element('button', text, 'profile-primary');
    node.append(...fields, submit);
    node.addEventListener('submit', event => {
      event.preventDefault();
      submit.disabled = true;
      void run(async () => {
        try { await action(Object.fromEntries(new FormData(node))); }
        finally { submit.disabled = false; }
      });
    });
    return node;
  }
  function details(text, ...children) {
    const node = element('details', undefined, 'profile-details');
    node.append(element('summary', text), ...children);
    return node;
  }
  const nameField = value => field('Nombre', 'name', { value, autocomplete: 'name' });
  const emailField = () => field('Correo', 'email', { type: 'email', maxLength: 254, autocomplete: 'email' });
  const passwordField = (creating = false) => field('Contraseña', 'password', {
    type: 'password', maxLength: 128, autocomplete: creating ? 'new-password' : 'current-password', minLength: creating ? 10 : undefined
  });

  function showRecovery() {
    const local = mobile.savedRooms();
    const keys = new Set(local.map(room => room.game + ':' + room.code));
    const rooms = [...local, ...accountRooms.filter(room => !keys.has(room.game + ':' + room.code))];
    rooms.sort((a, b) => b.activity - a.activity);
    $('recovery').hidden = !rooms.length;
    $('recovery-list').replaceChildren(...rooms.slice(0, 8).map(room =>
      button(games[room.game][0] + ' · ' + room.code, () => mobile.openRoom(room.game, room.code, !!account))
    ));
  }
  function updateHeader() {
    $('open-profile').replaceChildren(mobile.avatar(account));
    $('open-profile').title = account?.name || 'Perfil';
    showRecovery();
  }
  function showCount() {
    const count = inbox.filter(notice => !notice.read).length;
    $('notice-count').hidden = !count;
    $('notice-count').textContent = count > 9 ? '9+' : count;
    $('open-settings').setAttribute('aria-label', count ? 'Ajustes, ' + count + ' avisos sin leer' : 'Ajustes');
  }
  async function loadProfile() {
    const token = account?.token;
    if (!token) return null;
    const profile = await client.api('/profile');
    if (account?.token !== token) return null;
    accountRooms = profile.rooms;
    const { rooms, stats, ...summary } = profile;
    remember(summary);
    return profile;
  }
  let pushConfig;
  async function loadInbox() {
    const token = account?.token;
    if (!token) return;
    const [result, setup] = await Promise.all([
      client.api('/notifications'), client.api('/config').catch(() => null)
    ]);
    if (account?.token !== token) return;
    inbox = result;
    pushConfig = setup?.push;
    showCount();
  }
  function disconnectInbox() {
    if (!socket) return;
    socket.disconnect();
    socket.removeAllListeners();
    socket = null;
  }
  function connectInbox() {
    disconnectInbox();
    socket = mobile.platformSocket();
    socket.on('connect', () => {
      void loadProfile().catch(() => {});
      void loadInbox().then(() => {
        if (currentTab === 'inbox' && dialog.open) showInbox(view);
      }).catch(() => {});
    });
    socket.on('notification', notice => {
      inbox = [notice, ...inbox.filter(item => item.id !== notice.id)].slice(0, 50);
      showCount();
      if (currentTab === 'inbox' && dialog.open) showInbox(view);
      if (mobile.relayNotice(notice)) return;
      mobile.feedback('notice');
      const live = $('platform-live');
      live.textContent = notice.text;
      live.hidden = false;
      clearTimeout(connectInbox.timer);
      connectInbox.timer = setTimeout(() => { live.hidden = true; }, 5000);
    });
    socket.connect();
  }
  function remember(data) {
    account = { ...account, ...data };
    client.set('profile', account);
    updateHeader();
  }
  async function entered(data) {
    remember(data);
    connectInbox();
    await render('profile', 'activity');
  }
  function showWelcome(parent) {
    const intro = element('div', undefined, 'profile-welcome');
    intro.append(mobile.avatar(null), element('h3', 'Tu sitio en la mesa'),
      element('p', 'Crea un perfil para llevar tus partidas, victorias y amigos contigo.'));
    const create = form('Crear perfil', [nameField('')], data => enteredFrom('/profile', data));
    const login = form('Entrar', [emailField(), passwordField()], data => enteredFrom('/profile/login', data));
    const register = form('Crear cuenta', [nameField(''), emailField(), passwordField(true)], data => enteredFrom('/profile', data));
    const link = form('Vincular perfil', [field('Código de vinculación', 'code', { maxLength: 32 })],
      data => enteredFrom('/profile/claim', data));
    parent.append(intro, create, details('Iniciar sesión con correo', login), details('Crear cuenta con correo', register),
      details('Vincular desde otro dispositivo', link));
  }
  async function enteredFrom(path, data) {
    await entered(await client.api(path, 'POST', data));
  }

  function showActivity(parent, stats) {
    const hero = element('div', undefined, 'profile-identity');
    const identity = element('div');
    identity.append(element('h3', account.name), element('p', 'Tu actividad en Have a Bite'));
    hero.append(mobile.avatar(account), identity, button('Editar perfil', () => render('profile', 'account')));
    const totals = stats.reduce((total, game) => [total[0] + game.played, total[1] + game.wins], [0, 0]);
    const summary = element('dl', undefined, 'profile-metrics');
    for (const [label, value] of [['Partidas', totals[0]], ['Victorias', totals[1]], ['Tasa de victoria', totals[0] ? Math.round(totals[1] * 100 / totals[0]) + ' %' : '—']]) {
      const tile = element('div');
      tile.append(element('dt', label), element('dd', value));
      summary.append(tile);
    }
    parent.append(hero, summary);
    if (!stats.length) {
      parent.append(element('p', 'Tu primera partida completada aparecerá aquí.', 'profile-empty'));
      return;
    }
    parent.append(element('h3', 'Por juego'));
    const list = element('ul', undefined, 'profile-game-list');
    for (const [id, [name, icon]] of Object.entries(games)) {
      const game = stats.find(item => item.game === id);
      if (!game) continue;
      const row = element('li');
      const mark = element('span', icon, 'profile-game-mark ' + id);
      mark.setAttribute('aria-hidden', 'true');
      const detail = element('div');
      detail.append(element('strong', name), element('small', game.played + (game.played === 1 ? ' partida' : ' partidas')));
      row.append(mark, detail, element('span', game.wins + (game.wins === 1 ? ' victoria' : ' victorias'), 'profile-win'));
      list.append(row);
    }
    parent.append(list);
  }

  async function photoPayload(file) {
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 12_000_000) {
      throw Error('Elige una imagen JPG, PNG o WebP de hasta 12 MB.');
    }
    const source = URL.createObjectURL(file);
    try {
      const image = new Image();
      image.src = source;
      await image.decode();
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 256;
      const side = Math.min(image.naturalWidth, image.naturalHeight);
      const context = canvas.getContext('2d');
      context.fillStyle = '#1a1921';
      context.fillRect(0, 0, 256, 256);
      context.drawImage(image, (image.naturalWidth - side) / 2, (image.naturalHeight - side) / 2, side, side, 0, 0, 256, 256);
      return canvas.toDataURL('image/jpeg', .88).split(',')[1];
    } finally { URL.revokeObjectURL(source); }
  }
  function showAccount(parent) {
    const profile = element('div', undefined, 'profile-identity');
    profile.append(mobile.avatar(account));
    const photoTools = element('div', undefined, 'hab-actions');
    const upload = element('input');
    upload.type = 'file';
    upload.accept = 'image/jpeg,image/png,image/webp';
    upload.hidden = true;
    photoTools.append(button('Subir foto', () => upload.click()), upload);
    if (account.photo) {
      photoTools.append(button('Quitar foto', async () => {
        remember(await client.api('/profile/photo', 'DELETE'));
        await render('profile', 'account');
      }));
    }
    upload.onchange = () => void run(async () => {
      const file = upload.files[0];
      if (!file) return;
      remember(await client.api('/profile/photo', 'POST', { image: await photoPayload(file) }));
      await render('profile', 'account');
      status('Foto actualizada.');
    });
    profile.append(photoTools);
    const avatar = element('select');
    avatar.name = 'avatar';
    const choices = { initials: 'Iniciales', person: 'Silueta' };
    if (account.avatar && !choices[account.avatar]) choices[account.avatar] = 'Avatar anterior';
    for (const [value, label] of Object.entries(choices)) {
      const option = element('option', label);
      option.value = value;
      option.selected = account.avatar === value;
      avatar.append(option);
    }
    const style = element('label', account.photo ? 'Avatar de reserva' : 'Estilo del avatar');
    style.append(avatar);
    parent.append(profile, form('Guardar perfil', [nameField(account.name), style], async data => {
      remember(await client.api('/profile', 'POST', data));
      await render('profile', 'account');
      status('Perfil actualizado.');
    }));
    if (account.email) parent.append(element('p', account.email, 'profile-email'));
    else parent.append(details('Vincular un correo', form('Guardar acceso', [emailField(), passwordField(true)], async data => {
      remember(await client.api('/profile/credentials', 'POST', data));
      await render('profile', 'account');
      status('Correo vinculado.');
    })));
    const link = element('p', undefined, 'profile-link');
    const copy = button('Copiar código', async () => {
      if (!await mobile.copy(link.querySelector('strong').textContent)) throw Error('Selecciona el código para copiarlo.');
      status('Código copiado.');
    });
    copy.hidden = true;
    parent.append(details('Vincular otro dispositivo',
      button('Generar código', async () => {
        const { code } = await client.api('/profile/link', 'POST');
        link.replaceChildren(element('strong', code));
        link.append(document.createTextNode(' · Válido 10 minutos y para un solo uso.'));
        copy.hidden = false;
      }), link, copy));
    if (account.email) parent.append(button('Cerrar sesión', async () => {
      if (client.get('push')) await mobile.disableNotices();
      await client.api('/profile/logout', 'POST');
      disconnectInbox();
      for (const id of Object.keys(games)) client.forgetProfileRooms(id, account.id);
      account = null; inbox = []; accountRooms = [];
      client.set('profile', null);
      updateHeader();showCount();
      await render('profile', 'activity');
    }, 'profile-signout'));
  }

  async function showFriends(parent) {
    const friends = await client.api('/friends');
    const row = element('div', undefined, 'profile-friend-code');
    row.append(element('span', 'Tu código'), element('strong', account.id),
      button('Copiar', async () => {
        if (!await mobile.copy(account.id)) throw Error('Selecciona el código para copiarlo.');
        status('Código copiado.');
      }));
    parent.append(row, form('Añadir amigo', [field('Código de amigo', 'code', { maxLength: 12 })], async data => {
      await client.api('/friends', 'POST', data);
      await render('profile', 'friends');
    }));
    if (!friends.length) parent.append(element('p', 'Añade a alguien para invitarlo desde una sala.', 'profile-empty'));
    const list = element('ul', undefined, 'profile-game-list');
    for (const friend of friends) {
      const entry = element('li');
      entry.append(mobile.avatar(friend), element('strong', friend.name), button('Quitar', async () => {
        await client.api('/friends/' + friend.id, 'DELETE');
        await render('profile', 'friends');
      }));
      list.append(entry);
    }
    parent.append(list);
  }

  function showPreferences(parent) {
    const options = [
      ['sound', 'Sonidos', 'Cartas, victorias y avisos dentro de la app.'],
      ['haptics', 'Vibración', 'Respuesta táctil en dispositivos compatibles.']
    ];
    for (const [key, title, description] of options) {
      const label = element('label', undefined, 'preference-row');
      const text = element('span');
      text.append(element('strong', title), element('small', description));
      const checkbox = element('input');
      checkbox.type = 'checkbox';
      checkbox.setAttribute('role', 'switch');
      checkbox.setAttribute('aria-label', title);
      checkbox.checked = client.get(key, true);
      checkbox.onchange = () => client.set(key, checkbox.checked);
      label.append(text, checkbox);
      parent.append(label);
    }
    parent.append(button('Probar sonido', () => {
      if (!client.get('sound', true)) throw Error('Activa los sonidos para escucharlos.');
      mobile.feedback('notice');
    }));
  }
  function showInbox(parent) {
    parent.replaceChildren();
    if (!account) {
      parent.append(element('p', 'Crea un perfil para recibir invitaciones de tus amigos.', 'profile-empty'),
        button('Abrir perfil', () => render('profile', 'activity')));
      return;
    }
    parent.append(button(client.get('push') ? 'Desactivar avisos push' : 'Activar avisos push', async () => {
      if (client.get('push')) await mobile.disableNotices();
      else await mobile.enableNotices(pushConfig);
      showInbox(parent);
    }));
    if (!inbox.length) parent.append(element('p', 'Aquí aparecerán tus invitaciones y avisos de partida.', 'profile-empty'));
    const list = element('ul', undefined, 'profile-notices');
    for (const notice of inbox) {
      const row = element('li', undefined, notice.read ? '' : 'notice-unread');
      const detail = element('div');
      detail.append(element('strong', notice.text), element('small', new Intl.DateTimeFormat('es', {
        dateStyle: 'short', timeStyle: 'short'
      }).format(notice.created)));
      const actions = element('div', undefined, 'hab-actions');
      if (notice.type !== 'finish' || mobile.savedRooms().some(room => room.game === notice.game && room.code === notice.room)) {
        actions.append(button(notice.type === 'invite' ? 'Abrir invitación' : 'Abrir partida', () => {
          void client.api('/notifications/' + notice.id + '/read', 'POST').catch(() => {});
          dialog.close();
          mobile.openRoom(notice.game, notice.room);
        }));
      }
      if (!notice.read) {
        actions.append(button('Marcar como leído', async () => {
          await client.api('/notifications/' + notice.id + '/read', 'POST');
          notice.read = 1;
          showCount();
          showInbox(parent);
        }));
      }
      row.append(detail, actions);
      list.append(row);
    }
    parent.append(list);
  }

  async function render(name, tab) {
    currentTab = tab;
    $('platform-title').textContent = titles[name];
    const section = element('div');
    const tabs = $('platform-tabs');
    view = section;
    content.replaceChildren(section);
    tabs.replaceChildren();
    tabs.hidden = name === 'profile' && !account;
    if (!tabs.hidden) for (const [key, text] of Object.entries(sections[name])) {
      const item = button(text + (key === 'inbox' && inbox.some(notice => !notice.read) ? ' •' : ''), () => render(name, key));
      item.setAttribute('aria-current', key === tab ? 'true' : 'false');
      tabs.append(item);
    }
    if (name === 'settings') {
      if (tab === 'preferences') showPreferences(section);
      else {
        if (account) await loadInbox();
        if (view === section) showInbox(section);
      }
    } else if (!account) showWelcome(section);
    else if (tab === 'friends') await showFriends(section);
    else {
      const profile = await loadProfile();
      if (!profile || view !== section) return;
      if (tab === 'activity') showActivity(section, profile.stats);
      else showAccount(section);
    }
  }

  for (const [name, tab] of [['profile', 'activity'], ['settings', 'preferences']]) {
    $('open-' + name).addEventListener('click', () => run(async () => {
      dialog.showModal();
      await render(name, tab);
    }));
  }
  $('platform-close').onclick = () => dialog.close();
  if (account) connectInbox();
  $('platform').hidden = false;
  updateHeader();
  const refreshRecovery = () => {
    showRecovery();
    void loadProfile().catch(() => {});
  };
  window.addEventListener('storage', showRecovery);
  window.addEventListener('hab-resume', refreshRecovery);
  window.addEventListener('pageshow', refreshRecovery);
  if ('requestIdleCallback' in window) requestIdleCallback(mobile.warmConnection, { timeout: 1200 });
  else setTimeout(mobile.warmConnection, 400);
}
