import { tr } from '../mobile-utils.js';
import { guide } from './pieces.js';
import { createTable } from './table.js';

const { mobile } = window;
const $ = id => document.getElementById(id);
const socket = mobile.connect();
const rules = document.querySelector('details.rules'), shelf = document.createComment('reglas');
rules.before(shelf);
let state, table, pending = false, session = mobile.savedRoom();

const invite = new URL(location.href).searchParams.get('room');
if (invite) {
  $('code').value = invite.toUpperCase();
  $('create-form').hidden = true;
  $('virus-forms').classList.add('is-invited');
  $('code').readOnly = true;
}
$('specials').append(guide());

function toast(text) {
  $('toast').textContent = text;
  $('toast').style.display = 'block';
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => { $('toast').style.display = 'none'; }, 3500);
}
function request(event, data = {}, done) {
  if (pending) return done?.(null);
  if (!socket.connected) { toast(tr('Reconectando…')); return done?.(null); }
  pending = true;
  socket.timeout(7000).emit(event, data, (error, result) => {
    pending = false;
    if (error || !result?.ok) { toast(result?.error || tr('Sin respuesta del servidor.')); return done?.(null); }
    done?.(result);
  });
}
function enter(result) {
  session = { code: result.code, token: result.token };
  mobile.saveRoom(session);
  $('room').textContent = session.code;
  $('home').hidden = true;
  $('game').hidden = false;
  $('leave').hidden = false;
}
// Las reglas vuelven a su sitio: durante la partida viven dentro de la mesa.
function closeTable() {
  table?.stop();
  table = null;
  rules.hidden = false;
  shelf.after(rules);
  $('table').replaceChildren();
}
function reset() {
  session = state = null;
  closeTable();
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  $('create-form').hidden = false;
  $('virus-forms').classList.remove('is-invited');
  $('code').readOnly = false;
  $('game').hidden = true;
  $('home').hidden = false;
  $('leave').hidden = true;
}
mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('disconnect', reason => {
  pending = false;
  if (state && reason !== 'io client disconnect') mobile.whenDown(socket, () => toast(tr('Reconectando…')));
});
socket.on('closed', message => { reset(); toast(message); });
$('join-form').onsubmit = event => {
  event.preventDefault();
  mobile.enterRoom(socket, 'join', { name: $('join-name').value, code: mobile.parseInvite($('code').value) || $('code').value }, enter, toast);
};
$('create-form').onsubmit = event => {
  event.preventDefault();
  mobile.enterRoom(socket, 'create', { name: $('name').value }, enter, toast);
};
$('leave').onclick = async () => { if (await mobile.confirmExit(false)) request('leave', {}, result => result && reset()); };
$('start').onclick = () => request('start');
$('share').onclick = () => mobile.shareRoom(state?.code);

socket.on('state', next => {
  state = next;
  const lobby = next.phase === 'lobby', ended = next.phase === 'finished';
  $('room').textContent = next.code;
  $('status').hidden = !lobby;
  $('status').textContent = tr('Esperando jugadores · ') + next.players.length + '/6';
  $('start').hidden = next.host !== next.me || next.phase === 'play';
  $('start').classList.toggle('hab-own-again', ended);
  $('start').disabled = next.players.length < 2;
  $('start').textContent = ended ? tr('Volver a jugar') : tr('Empezar partida');
  if (lobby) { if (table) closeTable(); return; }
  if (!table) {
    table = createTable(request, mobile, rules);
    $('table').replaceChildren(table.root);
  }
  table.render(next);
});

window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
