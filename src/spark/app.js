import { tr } from '../mobile-utils.js';
import { enableArtworkHover } from '../party/art-motion.js';
import { createBoard } from './board.js';

enableArtworkHover();

const mobile = window.mobile;
const socket = mobile.connect();
const $ = id => document.getElementById(id);
// Frenar, entregar o esconder no esperan a que termine la jugada que esté en camino.
const reflexes = new Set(['nope', 'give', 'hide']);
const pending = new Set();
let session = mobile.savedRoom(), state, toastTimer;

function toast(message) {
  $('toast').textContent = message;
  $('toast').hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
}

function send(event, data = {}, complete) {
  const lane = reflexes.has(event) ? event : 'turn';
  if (pending.has(lane)) return;
  if (!socket.connected) return toast(tr('Reconectando…'));
  pending.add(lane);
  socket.timeout(6000).emit(event, { ...data, rev: state?.rev, match: state?.match, round: state?.round }, (error, response) => {
    pending.delete(lane);
    if (error || !response?.ok) return toast(response?.error || tr('No se pudo completar la acción.'));
    if (['draw', 'play'].includes(event)) mobile.feedback('select');
    complete?.(response);
  });
}

function invitation(code) {
  $('create').hidden = !!code;
  $('join').elements.code.value = code || '';
  $('join').elements.code.readOnly = !!code;
}

function enter(result) {
  session = { code: result.code, token: result.token };
  mobile.saveRoom(session);
}

function reset() {
  board.clear();
  pending.clear();
  state = session = null;
  mobile.saveRoom(null);
  mobile.clearRoomQuery();
  invitation(null);
  $('home').hidden = false;
  $('room').hidden = true;
}

invitation(new URL(location.href).searchParams.get('room')?.toUpperCase());
for (const event of ['create', 'join']) $(event).onsubmit = submission => {
  submission.preventDefault();
  mobile.enterRoom(socket, event, Object.fromEntries(new FormData(submission.target)), enter, toast);
};
$('share').onclick = () => mobile.shareRoom(state?.code);
$('leave').onclick = async () => {
  if (await mobile.confirmExit(false)) send('leave', {}, reset);
};

mobile.bindResume(socket, 'resume', enter, reset, toast);
socket.on('closed', error => { reset(); toast(error?.message || error); });
socket.on('disconnect', reason => {
  pending.clear();
  if (state && reason !== 'io client disconnect') mobile.whenDown(socket, () => toast(tr('Conexión perdida. Reconectando…')));
});

const board = createBoard(send, mobile);
socket.on('state', s => {
  state = s;
  $('home').hidden = true;
  $('room').hidden = false;
  document.querySelector('[data-room-code]').textContent = s.code;
  board.render(s);
});
window.returnToLobby = () => mobile.leaveToLobby(socket, session, 'leave', () => mobile.saveRoom(null));
mobile.bindGame(socket, window.returnToLobby);
