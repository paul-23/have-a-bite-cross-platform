// Usuarios: quién está en línea, búsqueda y la ficha de cada cuenta con todas las medidas.
import { gifts } from '../rewards.js';
import { gameIcon } from '../game-icons.js';
import { h, icon, tr, fill, count, stamp, ago, skeleton, empty, failure, action, segmented, field, viewer } from './kit.js';
import { logEntry, person, reasons } from './labels.js';
import { names } from './stats.js';

const doings = {
  play: 'Jugando a {game}', wait: 'En la sala de espera de {game}', end: 'Viendo el resultado de {game}', menu: 'Mirando {game}'
};
const where = ({ game, doing }, title) => game === 'lobby' ? tr('En el lobby') : fill(doings[doing] ?? doings.menu, { game: title(game) });
const suspensions = [[24, '24 horas'], [168, '7 días'], [720, '30 días'], [0, 'Hasta que la reactives']];
const reportStatus = { open: 'Pendiente', resolved: 'Resuelto', dismissed: 'Descartado' };

// Ficha completa. Se vuelve a pedir después de cada medida para enseñar siempre lo que hay guardado.
export function openProfile({ api, client, mobile, title, toast, confirm, overview }, id, changed = () => {}) {
  const body = h('div.adm-card-body', skeleton(4), skeleton(3));
  const dialog = viewer(icon('person'), tr('Ficha de usuario'), id, body);

  async function run(choice, options = {}, message = tr('Hecho.')) {
    try {
      await api('/profiles/' + id, 'POST', { action: choice, ...options });
    } catch (error) {
      toast(error.message, 'error');
      return false;
    }
    if (choice === 'delete') dialog.close();
    toast(message);
    changed();
    void overview(true).catch(() => {});
    if (choice !== 'delete') await load();
    return true;
  }
  const ask = (choice, label, question, detail, { danger, options, message, ...look } = {}) => action(label, async () => {
    if (await confirm({ title: question, message: detail, accept: label, danger })) await run(choice, options, message);
  }, { kind: danger ? 'is-danger' : '', ...look });
  // Una medida que necesita datos: se despliega, se rellena y se envía.
  const panel = (glyph, label, detail, controls, submit) => h('details.adm-tool', { name: 'adm-tools' }, h('summary', icon(glyph), h('span', h('strong', label), h('small', detail)), icon('down')),
    h('form', { onsubmit: event => {
      event.preventDefault();
      if (!submit.disabled) submit.click();
    } }, controls, submit));

  function tools(profile) {
    const name = h('input.adm-input', { type: 'text', maxLength: 36, value: profile.name, autocomplete: 'off', spellcheck: false });
    const text = h('textarea.adm-input', { maxLength: 280, placeholder: tr('Escribe aquí el mensaje…') });
    let gift = Object.keys(gifts).find(key => !profile.festival.unlocked.includes(key));
    const prizes = h('div.adm-prizes', { role: 'radiogroup', 'aria-label': tr('Premio') }, Object.entries(gifts).map(([key, item]) => {
      const owned = profile.festival.unlocked.includes(key);
      return h('button.adm-prize', { type: 'button', role: 'radio', 'aria-checked': String(key === gift), disabled: owned, title: tr(item.name), 'aria-label': tr(item.name) + (owned ? ' · ' + tr('Ya lo tiene') : ''), onclick: event => {
        gift = key;
        for (const other of prizes.children) other.setAttribute('aria-checked', String(other === event.currentTarget));
      } }, mobile.avatar({ avatar: item.avatar, frame: item.style }));
    }));
    const hours = h('select.adm-select', suspensions.map(([value, label]) => new Option(tr(label), value, value === 168, value === 168)));
    const reason = h('select.adm-select', Object.entries(reasons).map(([value, label]) => new Option(tr(label), value)));
    const typed = h('input.adm-input', { type: 'text', autocomplete: 'off', autocapitalize: 'none', spellcheck: false, placeholder: profile.username || profile.name });
    return h('section', h('h3', tr('Medidas')),
      h('div.adm-actions',
        profile.rooms.length > 0 && ask('kick', tr('Sacar de sus salas'), tr('¿Sacar a esta persona de sus salas?'), tr('Sale al momento de todas las partidas en las que está.')),
        profile.photo && ask('remove-photo', tr('Quitar foto'), tr('¿Quitar la foto de perfil?'), tr('La foto desaparece al momento en todas las salas.')),
        ask('reset-name', tr('Reiniciar nombre'), tr('¿Reiniciar el nombre y el usuario?'), tr('Tendrá que elegir un nombre nuevo.')),
        ask('logout', tr('Cerrar sesiones'), tr('¿Cerrar sus sesiones?'), tr('Tendrá que volver a entrar en todos sus dispositivos.'), { glyph: 'logout' })),
      panel('edit', tr('Cambiar nombre'), tr('Le pones tú otro, sin reiniciar su usuario.'), field(tr('Nombre'), name),
        action(tr('Guardar nombre'), () => run('rename', { name: name.value }, tr('Nombre cambiado.')), { kind: 'is-primary' })),
      panel('mail', tr('Enviar un mensaje'), tr('Le llega a sus avisos y, si las tiene activas, como notificación.'), field(tr('Mensaje'), text),
        action(tr('Enviar'), () => run('message', { text: text.value }, tr('Mensaje enviado.')), { kind: 'is-primary' })),
      gift && panel('gift', tr('Regalar un premio'), tr('El avatar, el marco y el fondo de una temporada.'), prizes,
        action(tr('Regalar'), () => run('gift', { gift }, tr('Premio entregado.')), { kind: 'is-primary' })),
      !profile.admin && !profile.suspended && panel('block', tr('Suspender'), tr('Sale de sus salas, se cierra su sesión y no puede entrar.'),
        h('div.adm-dates', field(tr('Cuánto dura'), hours), field(tr('Motivo'), reason)),
        action(tr('Suspender'), async () => {
          if (await confirm({ title: tr('¿Suspender esta cuenta?'), message: tr('Sale de sus salas y no podrá entrar mientras dure.'), accept: tr('Suspender'), danger: true })) {
            await run('suspend', { hours: Number(hours.value), reason: reason.value }, tr('Cuenta suspendida.'));
          }
        }, { kind: 'is-danger' })),
      !profile.admin && panel('trash', tr('Eliminar la cuenta'), tr('Borra todos sus datos. No se puede deshacer.'),
        field(fill('Escribe «{name}» para confirmar', { name: profile.username || profile.name }), typed),
        action(tr('Eliminar para siempre'), () => run('delete', { confirm: typed.value }, tr('Cuenta eliminada.')), { kind: 'is-danger' })));
  }

  function paint(profile) {
    const fact = (label, value, alert) => h('div' + (alert ? '.is-alert' : ''), h('dt', label), h('dd', { title: typeof value === 'string' ? value : undefined }, value));
    const { email, google, apple } = profile.access;
    const access = [email, google && 'Google' + (google === true ? '' : ' · ' + google), apple && 'Apple' + (apple === true ? '' : ' · ' + apple)].filter(Boolean);
    const seat = profile.online, me = client.get('profile')?.id === id;
    const games = profile.stats.filter(item => item.played).sort((a, b) => b.played - a.played);
    const played = games.reduce((sum, item) => sum + item.played, 0), won = games.reduce((sum, item) => sum + (item.wins || 0), 0);
    const copy = h('button.adm-id', { type: 'button', title: tr('Copiar ID'), onclick: async () => {
      toast(await mobile.copy(id) ? tr('ID copiado.') : tr('No se pudo copiar'), 'ok');
    } }, h('code', id), icon('copy'));
    body.replaceChildren(...[
      h('section', h('div.adm-card-head', person(mobile, profile, [profile.username && '@' + profile.username, profile.admin && tr('Admin'), me && tr('Es tu perfil.')].filter(Boolean).join(' · ')), copy),
        h('p.adm-where' + (seat ? '.is-online' : ''), h('i'), seat
          ? [where(seat, title), seat.room && fill('Sala {code}', { code: seat.room }), tr(names.device[seat.device] ?? '')].filter(Boolean).join(' · ')
          : profile.lastSeen ? fill('Última vez: {when}', { when: ago(profile.lastSeen) }) : tr('Sin conexión')),
        profile.suspended && h('div.adm-alert', icon('block'), h('span', h('strong', profile.suspendedUntil ? fill('Suspendida hasta el {date}', { date: stamp(profile.suspendedUntil) }) : tr('Suspendida hasta que la reactives')),
          profile.suspendedReason && h('small', tr(reasons[profile.suspendedReason] || reasons.other))),
        ask('unsuspend', tr('Reactivar'), tr('¿Reactivar esta cuenta?'), tr('Podrá volver a iniciar sesión.'))),
        // La foto se ve aunque ahora lleve puesto otro avatar.
        profile.photo && profile.avatar !== 'photo' && h('div.adm-spare', mobile.avatar({ ...profile, avatar: 'photo', frame: null }), h('small.adm-muted', tr('Foto subida, aunque ahora usa otro avatar.')))),
      h('dl.adm-facts.adm-facts-wide',
        fact(tr('Alta'), profile.created ? stamp(profile.created) : '—'),
        fact(tr('Partidas'), played ? fill('{n} · {m} ganadas', { n: count(played), m: count(won) }) : count(0)),
        fact(tr('Amistades'), count(profile.friends)),
        fact(tr('Reportes recibidos'), count(profile.reports.length), profile.reports.length > 0),
        fact(tr('Reportes enviados'), count(profile.reportsSent)),
        fact(tr('Bloqueos'), fill('{n} hechos · {m} recibidos', { n: count(profile.blocks), m: count(profile.blockedBy) })),
        fact(tr('Sesiones abiertas'), count(profile.sessions)),
        fact(tr('Notificaciones'), profile.push ? tr('Activas') : tr('Desactivadas')),
        fact(tr('Contenido +18'), profile.adult ? tr('Confirmado') : tr('Sin confirmar')),
        fact(tr('Entra con'), access.length ? access.join(' / ') : tr('Solo desde su dispositivo'))),
      profile.rooms.length > 0 && h('section', h('h3', tr('Salas abiertas')), h('ul.adm-channels', profile.rooms.map(room => h('li', h('span', h('strong', title(room.game)), h('small', fill('Sala {code}', { code: room.code }))))))),
      games.length > 0 && h('section', h('h3', tr('A qué juega')), h('ul.adm-played', games.slice(0, 8).map(item => h('li', gameIcon(item.game), h('strong', title(item.game)),
        h('span', fill('{n} · {m} ganadas', { n: count(item.played), m: count(item.wins || 0) })))))),
      profile.festival.unlocked.length > 0 && h('section', h('h3', tr('Premios ganados')), h('div.adm-prizes', profile.festival.unlocked.filter(key => gifts[key]).map(key => h('span.adm-prize', { title: tr(gifts[key].name) }, mobile.avatar({ avatar: gifts[key].avatar, frame: gifts[key].style }))))),
      !me && tools(profile),
      profile.reports.length > 0 && h('section', h('h3', tr('Reportes recibidos')), h('ol.adm-log', profile.reports.map(report => h('li',
        h('div', h('strong', tr(reasons[report.reason] || reasons.other)), h('span.adm-muted', [report.game && title(report.game), tr(reportStatus[report.status] ?? '')].filter(Boolean).map(text => ' · ' + text))),
        h('time.adm-muted', { title: stamp(report.created) }, ago(report.created)))))),
      profile.log.length > 0 && h('section', h('h3', tr('Medidas anteriores')), h('ol.adm-log', profile.log.map(entry => logEntry(entry, true))))
    ].filter(Boolean));
  }
  async function load() {
    try {
      paint(await api('/profiles/' + id));
    } catch (error) {
      body.replaceChildren(failure(error, load));
    }
  }
  void load();
}

export function peoplePage(context) {
  const { api, mobile, title, toast, confirm, overview } = context;
  let view = 'online', request = 0, typing, polling;
  const input = h('input.adm-input', { type: 'search', maxLength: 40, placeholder: tr('Nombre, @usuario o ID'), enterKeyHint: 'search',
    'aria-label': tr('Buscar perfiles'), autocomplete: 'off', spellcheck: false });
  const filters = segmented(tr('Mostrar'), [['online', tr('En línea')], ['recent', tr('Recientes')], ['new', tr('Nuevos')], ['suspended', tr('Suspendidos')], ['devices', tr('Dispositivos')]], view, next => {
    view = next;
    input.value = '';
    void load();
  });
  const list = h('div.adm-stack');
  const search = h('form.adm-search', { role: 'search', onsubmit: event => { event.preventDefault(); clearTimeout(typing); void load(); } }, icon('search'), input);
  input.addEventListener('input', () => {
    clearTimeout(typing);
    typing = setTimeout(load, 320);
  });
  const node = h('div.adm-page', h('div.adm-toolbar', search, filters.node), list);

  const noFound = { online: 'Ahora mismo no hay nadie en línea.', recent: 'Aún no hay perfiles.', new: 'Aún no hay perfiles.', suspended: 'No hay cuentas suspendidas.', devices: 'No hay dispositivos bloqueados.' };
  async function load(quiet = false) {
    const seq = ++request, text = input.value.trim(), shown = text ? 'search' : view;
    clearTimeout(polling);
    filters.node.hidden = !!text;
    if (text.length === 1) return list.replaceChildren(empty(tr('Escribe al menos dos letras.'), 'search'));
    if (!quiet) list.replaceChildren(skeleton(2), skeleton(2), skeleton(2));
    try {
      const found = await api(shown === 'online' ? '/online' : shown === 'devices' ? '/devices' : '/profiles?' + new URLSearchParams({ q: text, view }));
      if (seq !== request) return;
      const nodes = shown === 'online' ? onlineNow(found) : shown === 'devices' ? found.map(deviceCard) : found.length ? [profileList(found, text)] : [];
      list.replaceChildren(...nodes.length ? nodes : [empty(tr(text ? 'No hay perfiles que coincidan.' : noFound[view]), 'people')]);
    } catch (error) {
      if (seq === request && !(quiet && shown === 'online')) list.replaceChildren(failure(error, () => load()));
    }
    // La lista de quién está en línea se mantiene sola al día.
    if (seq === request && shown === 'online') polling = setTimeout(() => load(true), 10_000);
  }

  function row(profile) {
    const seat = profile.online;
    return h('li', h('button.adm-user', { type: 'button', onclick: () => openProfile(context, profile.id, () => load(true)) },
      person(mobile, profile, [seat ? where(seat, title) : profile.lastSeen ? ago(profile.lastSeen) : '', seat?.room, profile.username && '@' + profile.username].filter(Boolean).join(' · ')),
      h('span.adm-tags', seat && h('i.adm-dot', { title: tr('En línea') }), profile.admin && h('span.adm-chip.is-name', tr('Admin')),
        profile.suspended && h('span.adm-chip.is-harassment', tr('Suspendida')), profile.reports > 0 && h('span.adm-chip.is-cheating', icon('reports'), count(profile.reports))),
      icon('arrow')));
  }
  function profileList(found, text) {
    const rows = h('ol.adm-users', found.map(row)), page = 30;
    let offset = found.length;
    const more = action(tr('Ver más'), async () => {
      const seq = request;
      try {
        const next = await api('/profiles?' + new URLSearchParams({ q: text, view, offset }));
        if (seq !== request) return;
        offset += next.length;
        rows.append(...next.map(row));
        more.hidden = next.length < page;
      } catch (error) { toast(error.message, 'error'); }
    });
    more.hidden = !!text || found.length < page;
    return h('div.adm-stack', rows, more);
  }

  function onlineNow({ accounts, guests, visitors }) {
    const head = (label, total) => h('h3.adm-group', label, ' ', h('span', count(total)));
    return [
      accounts.length > 0 && h('section', head(tr('Con cuenta'), accounts.length), h('ol.adm-users', accounts.map(row))),
      guests.length > 0 && h('section', head(tr('Sin cuenta'), guests.length), h('ol.adm-users', guests.map(guest))),
      visitors > 0 && h('p.adm-meta', icon('eye'), visitors === 1 ? tr('Además, 1 persona sin cuenta está mirando el lobby.') : fill('Además, {n} personas sin cuenta están mirando el lobby.', { n: count(visitors) }))
    ].filter(Boolean);
  }
  // Sin cuenta no hay ficha: lo que se puede hacer es dentro de su sala.
  function guest(seat) {
    const act = (choice, label, question, detail, danger) => action(label, async () => {
      if (!await confirm({ title: question, message: seat.name + ' · ' + detail, accept: label, danger })) return;
      try {
        await api('/online', 'POST', { action: choice, game: seat.game, room: seat.room, player: seat.player, name: seat.name });
        toast(tr('Hecho.'));
      } catch (error) { toast(error.message, 'error'); }
      await load(true);
    }, { kind: danger ? 'is-danger' : '' });
    return h('li', h('div.adm-user', person(mobile, { id: seat.player, name: seat.name }, [where(seat, title), seat.room, tr(names.device[seat.device] ?? '')].filter(Boolean).join(' · ')),
      h('div.adm-actions', act('rename', tr('Cambiar apodo'), tr('¿Cambiar su apodo en la sala?'), tr('Pasará a llamarse «Jugador 1» o similar.')),
        act('kick', tr('Sacar'), tr('¿Sacar a esta persona de la sala?'), tr('Sale al momento y no podrá volver a esa sala.'), true))));
  }

  function deviceCard({ device, name, reason, created, until }) {
    return h('div.adm-card.adm-profile.is-suspended',
      h('div.adm-card-head', person(mobile, { name, guest: true }), h('span.adm-id', h('code', device.slice(0, 8)))),
      h('dl.adm-facts',
        h('div', h('dt', tr('Motivo')), h('dd', tr(reasons[reason] || reasons.other))),
        h('div', h('dt', tr('Bloqueado')), h('dd', ago(created))),
        h('div', h('dt', tr('Hasta')), h('dd', until ? stamp(until) : tr('Para siempre')))),
      h('div.adm-actions', action(tr('Desbloquear dispositivo'), async () => {
        if (!await confirm({ title: tr('¿Desbloquear este dispositivo?'), message: tr('Podrá volver a jugar.'), accept: tr('Desbloquear dispositivo') })) return;
        try { await api('/devices/' + device, 'DELETE'); } catch (error) { return toast(error.message, 'error'); }
        toast(tr('Dispositivo desbloqueado.'));
        void overview(true).catch(() => {});
        await load(true);
      })));
  }

  return {
    node, subtitle: tr('Quién está en línea y la ficha completa de cada cuenta.'),
    show: () => load(!!list.children.length),
    hide() {
      clearTimeout(typing);
      clearTimeout(polling);
    },
    refresh: () => load(true)
  };
}
