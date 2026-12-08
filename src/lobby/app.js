import QRCode from 'qrcode';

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
  const titles = { profile: 'Perfil', notifications: 'Notificaciones' };
  const sections = {
    profile: { activity: 'Actividad', friends: 'Amigos', account: 'Cuenta', preferences: 'Ajustes' }
  };
  let currentTab, view, socket, inbox = [], accountRooms = [];
  let account = client.get('profile');
  let deviceCode, googleFlow;
  const setup = client.api('/config').catch(() => null);
  const friendCode = new URL(location.href).searchParams.get('friend');
  let pendingFriend = /^[A-Fa-f0-9]{12}$/.test(friendCode || '') ? friendCode : null;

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
      if (error.name !== 'AbortError') status(error.message || 'No se pudo completar la acción.');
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
  const handleField = value => {
    const label = field('Nombre de usuario', 'username', { value, maxLength: 24, minLength: 3, autocomplete: 'username' });
    const input = label.querySelector('input');
    input.pattern = '[A-Za-z0-9_]{3,24}';
    input.autocapitalize = 'none';
    input.spellcheck = false;
    input.placeholder = 'ej. laura_23';
    return label;
  };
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
    $('open-notifications').setAttribute('aria-label', count ? 'Notificaciones, ' + count + ' sin leer' : 'Notificaciones');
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
  async function loadInbox() {
    const token = account?.token;
    if (!token) return;
    const result = await client.api('/notifications');
    if (account?.token !== token) return;
    inbox = result;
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
    await render('profile', pendingFriend ? 'friends' : 'activity');
  }
  async function googleButton(parent, linking = false) {
    if (!(await setup)?.google || !parent.isConnected) return;
    const start = button(linking ? 'Vincular Google' : 'Continuar con Google', async () => {
      const popup = mobile.isNative ? null : window.open('', '_blank', 'popup,width=500,height=680');
      if (popup) popup.opener = null;
      start.disabled = true;
      let flow;
      try {
        flow = await client.api('/auth/google/start', 'POST');
        googleFlow = flow;
        if (mobile.isNative) await mobile.open(flow.url);
        else if (popup) popup.location.replace(flow.url);
        else {
          const link = element('a', 'Abrir Google', 'profile-google-link');
          link.href = flow.url;
          link.target = '_blank';
          link.rel = 'noopener noreferrer';
          start.after(link);
        }
        status('Completa el acceso en Google y vuelve aquí.');
        const deadline = Date.now() + 590_000;
        while (dialog.open && googleFlow === flow && Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 2200));
          if (!dialog.open || googleFlow !== flow) return;
          const result = await client.api('/auth/google/complete', 'POST', { ticket: flow.ticket });
          if (result.status === 'pending') continue;
          popup?.close();
          if (result.status === 'linked') {
            remember({ google: true });
            await render('profile', 'account');
            status('Google vinculado.');
          } else if (result.status === 'signed-in') await entered(result.account);
          else {
            const registration = element('div', undefined, 'profile-google-registration');
            registration.append(element('h3', 'Elige tu nombre de usuario'), form('Terminar registro',
              [nameField(result.name || ''), handleField('')], async data => {
                const complete = await client.api('/auth/google/complete', 'POST', { ...data, ticket: flow.ticket });
                await entered(complete.account);
              }));
            if (view?.contains(parent)) view.replaceChildren(registration);
            status();
          }
          return;
        }
        if (googleFlow === flow && dialog.open) status('La solicitud ha caducado. Vuelve a intentarlo.');
      } finally {
        if (flow && googleFlow === flow) googleFlow = null;
        popup?.close();
        start.disabled = false;
      }
    }, 'profile-google');
    const mark = element('span', 'G');
    mark.setAttribute('aria-hidden', 'true');
    start.prepend(mark);
    parent.append(start);
  }
  function showWelcome(parent) {
    const intro = element('div', undefined, 'profile-welcome');
    intro.append(mobile.avatar(null), element('h3', 'Tu sitio en la mesa'),
      element('p', 'Crea un perfil para llevar tus partidas, victorias y amigos contigo.'));
    const create = form('Crear perfil', [nameField(''), handleField('')], data => enteredFrom('/profile', data));
    const login = form('Entrar', [emailField(), passwordField()], data => enteredFrom('/profile/login', data));
    const register = form('Crear cuenta', [nameField(''), handleField(''), emailField(), passwordField(true)], data => enteredFrom('/profile', data));
    const link = form('Vincular perfil', [field('Código de vinculación', 'code', { maxLength: 32 })],
      data => enteredFrom('/profile/claim', data));
    const providers = element('div', undefined, 'profile-providers');
    parent.append(intro, create, providers, details('Iniciar sesión con correo', login), details('Crear cuenta con correo', register),
      details('Vincular desde otro dispositivo', link));
    void googleButton(providers);
  }
  async function enteredFrom(path, data) {
    await entered(await client.api(path, 'POST', data));
  }

  function showActivity(parent, stats) {
    const hero = element('div', undefined, 'profile-identity');
    const identity = element('div');
    identity.append(element('h3', account.name), element('p', account.username ? '@' + account.username : 'Elige tu nombre de usuario en Cuenta'));
    hero.append(mobile.avatar(account), identity, button('Editar perfil', () => render('profile', 'account')));
    const totals = stats.reduce((total, game) => {
      for (const key of Object.keys(total)) total[key] += game[key] || 0;
      return total;
    }, { played: 0, wins: 0, losses: 0, closed: 0 });
    const summary = element('dl', undefined, 'profile-metrics');
    for (const [label, value] of [['Jugadas', totals.played], ['Ganadas', totals.wins], ['Perdidas', totals.losses], ['Cerradas', totals.closed]]) {
      const tile = element('div');
      tile.append(element('dt', label), element('dd', value));
      summary.append(tile);
    }
    parent.append(hero, summary);
    if (!stats.length) {
      parent.append(element('p', 'Tus partidas aparecerán aquí.', 'profile-empty'));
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
      const counts = [game.played + ' jugadas', game.losses + ' perdidas'];
      if (game.closed) counts.push(game.closed + ' cerradas');
      detail.append(element('strong', name), element('small', counts.join(' · ')));
      row.append(mark, detail, element('span', game.wins + ' ganadas', 'profile-win'));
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
    parent.append(profile, form('Guardar perfil', [nameField(account.name), handleField(account.username || ''), style], async data => {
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
    if (account.google) parent.append(element('p', 'Google vinculado', 'profile-email'));
    else void googleButton(parent, true);
    const pairing = element('div', undefined, 'profile-pairing');
    parent.append(details('Vincular otro dispositivo por QR', button('Generar QR', async () => {
      const { code } = await client.api('/profile/link', 'POST');
      const url = new URL('/link-device.html#device=' + code, client.endpoint).href;
      const image = element('img');
      image.src = await QRCode.toDataURL(url, { width: 240, margin: 3 });
      image.alt = 'QR para vincular otro dispositivo';
      image.width = image.height = 192;
      pairing.replaceChildren(image, element('p', 'Escanéalo con la cámara del otro dispositivo. Caduca en 10 minutos y se puede usar una vez.'),
        element('code', code), button('Copiar enlace de acceso', async () => {
          if (!await mobile.copy(url)) throw Error('No se pudo copiar el enlace de acceso.');
          status('Enlace de acceso copiado.');
        }));
    }), pairing));
    parent.append(button('Cerrar sesión', async () => {
      if (!account.email && !account.google && !window.confirm(
        'Este perfil solo se puede recuperar desde otro dispositivo vinculado. ¿Cerrar sesión en este dispositivo?'
      )) return;
      if (client.get('push')) await mobile.disableNotices().catch(() => {});
      await client.api('/profile/logout', 'POST');
      disconnectInbox();
      for (const id of Object.keys(games)) client.forgetProfileRooms(id, account.id);
      account = null; inbox = []; accountRooms = [];
      client.set('profile', null);
      client.set('push', null);
      $('platform-live').hidden = true;
      updateHeader();
      showCount();
      if (deviceCode) await claimDevice();
      else await render('profile', 'activity');
    }, 'profile-signout'));
  }

  function friendEntry(friend, action, callback) {
    const row = element('li');
    const detail = element('div');
    detail.append(element('strong', friend.name));
    if (friend.username) detail.append(element('small', '@' + friend.username));
    row.append(mobile.avatar(friend), detail, button(action, callback));
    return row;
  }

  function clearFriendLink() {
    pendingFriend = null;
    const url = new URL(location.href);
    url.searchParams.delete('friend');
    history.replaceState(history.state, '', url);
  }

  async function showFriends(parent) {
    const friends = await client.api('/friends');
    if (!parent.isConnected) return;
    const row = element('div', undefined, 'profile-friend-code');
    row.append(element('div', account.username ? '@' + account.username : account.name),
      button('Compartir enlace de amistad', async () => {
        const url = new URL('/add-friend.html?friend=' + account.id, client.endpoint);
        if (await mobile.shareLink(url.href, 'Añádeme en Have a Bite') === 'copied') status('Enlace de amistad copiado.');
      }));
    const found = element('ul', undefined, 'profile-game-list profile-friend-result');
    const search = async code => {
      if (code === account.id) {
        clearFriendLink();
        return;
      }
      const friend = await client.api('/friends/search?username=' + encodeURIComponent(code));
      if (friends.some(item => item.id === friend.id)) {
        if (pendingFriend) clearFriendLink();
        status('Ya tienes a esta persona entre tus amigos.');
        return;
      }
      found.replaceChildren(friendEntry(friend, 'Añadir', async () => {
        await client.api('/friends', 'POST', { code: friend.id });
        if (pendingFriend) clearFriendLink();
        await render('profile', 'friends');
        status('Amigo añadido.');
      }));
      if (pendingFriend) {
        const dismiss = element('li');
        dismiss.append(button('Ignorar enlace', () => {
          clearFriendLink();
          found.replaceChildren();
        }));
        found.append(dismiss);
      }
    };
    parent.append(row, form('Buscar', [field('Usuario o código de amigo', 'code', { maxLength: 25 })], async data => {
      found.replaceChildren();
      await search(data.code);
    }), found);
    if (!friends.length) parent.append(element('p', 'Añade a alguien para invitarlo desde una sala.', 'profile-empty'));
    const list = element('ul', undefined, 'profile-game-list');
    for (const friend of friends) list.append(friendEntry(friend, 'Quitar', async () => {
      await client.api('/friends/' + friend.id, 'DELETE');
      await render('profile', 'friends');
    }));
    parent.append(list);
    if (pendingFriend) await search(pendingFriend);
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
    if (account) parent.append(button(client.get('push') ? 'Desactivar avisos push' : 'Activar avisos push', async () => {
      if (client.get('push')) await mobile.disableNotices();
      else await mobile.enableNotices((await setup)?.push);
      await render('profile', 'preferences');
    }));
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
    const tools = element('div', undefined, 'hab-actions inbox-tools');
    if (inbox.some(notice => !notice.read)) tools.append(button('Marcar todo como leído', async () => {
      await client.api('/notifications/read-all', 'POST');
      await loadInbox();
      showInbox(parent);
    }));
    if (inbox.length) tools.append(button('Limpiar notificaciones', async () => {
      if (!window.confirm('¿Eliminar todas tus notificaciones?')) return;
      await client.api('/notifications', 'DELETE');
      await loadInbox();
      showInbox(parent);
    }, 'profile-danger'));
    parent.append(tools);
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
      actions.append(button('Eliminar', async () => {
        await client.api('/notifications/' + notice.id, 'DELETE');
        inbox = inbox.filter(item => item.id !== notice.id);
        showCount();
        showInbox(parent);
      }));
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
    tabs.hidden = name !== 'profile';
    if (!tabs.hidden) {
      const entries = account ? sections.profile : { activity: 'Acceso', preferences: 'Ajustes' };
      for (const [key, text] of Object.entries(entries)) {
        const item = button(text, () => render(name, key));
        item.setAttribute('aria-current', key === tab ? 'true' : 'false');
        tabs.append(item);
      }
    }
    if (name === 'notifications') {
      if (account) await loadInbox();
      if (view === section) showInbox(section);
    } else if (tab === 'preferences') showPreferences(section);
    else if (!account) {
      showWelcome(section);
      if (pendingFriend) status('Inicia sesión o crea un perfil para aceptar el enlace de amistad.');
    }
    else if (tab === 'friends') await showFriends(section);
    else {
      const profile = await loadProfile();
      if (!profile || view !== section) return;
      if (tab === 'activity') showActivity(section, profile.stats);
      else showAccount(section);
    }
  }

  for (const [name, tab] of [['profile', 'activity'], ['notifications', 'inbox']]) {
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
  async function claimDevice() {
    if (!dialog.open) dialog.showModal();
    if (account) {
      await render('profile', 'account');
      status('Cierra la sesión de este dispositivo para abrir el perfil del QR.');
      return;
    }
    const code = deviceCode;
    deviceCode = null;
    await render('profile', 'activity');
    await enteredFrom('/profile/claim', { code });
    status('Dispositivo vinculado. Ya puedes usar tu perfil.');
  }
  function receiveDevice() {
    const match = /^#device=([A-F0-9]{24})$/.exec(location.hash);
    if (!match) return;
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
    deviceCode = match[1];
    void run(claimDevice);
  }
  window.addEventListener('hab-device-link', receiveDevice);
  window.addEventListener('hashchange', receiveDevice);
  receiveDevice();
  if (pendingFriend && !deviceCode && !dialog.open) {
    dialog.showModal();
    void run(() => render('profile', account ? 'friends' : 'activity'));
  }
  window.addEventListener('storage', () => {
    const saved = client.get('profile');
    if (saved?.token === account?.token) return showRecovery();
    account = saved;
    inbox = [];
    accountRooms = [];
    if (account) connectInbox();
    else disconnectInbox();
    updateHeader();
    showCount();
    if (dialog.open) void run(() => render(currentTab === 'inbox' ? 'notifications' : 'profile',
      currentTab === 'inbox' ? 'inbox' : 'activity'));
  });
  window.addEventListener('hab-resume', refreshRecovery);
  window.addEventListener('pageshow', refreshRecovery);
  if ('requestIdleCallback' in window) requestIdleCallback(mobile.warmConnection, { timeout: 1200 });
  else setTimeout(mobile.warmConnection, 400);
}
