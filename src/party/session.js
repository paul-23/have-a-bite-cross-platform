// Sala, conexión y avisos de los juegos con mesa propia. `audible` son las acciones que suenan al tocar.
import { tr } from '../mobile-utils.js';
import { enableArtworkHover } from './art-motion.js';

export function startSession(createBoard, audible) {
  enableArtworkHover();

  const mobile = window.mobile;
  const socket = mobile.connect();
  const $ = id => document.getElementById(id);
  let pending = false;
  let session = mobile.savedRoom(), state, toastTimer;

  function toast(message) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 3500);
  }

  function send(event, data = {}, complete) {
    if (pending) return;
    if (!socket.connected) return toast(tr('Reconectando…'));
    pending = true;
    socket.timeout(6000).emit(event, { ...data, rev: state?.rev, match: state?.match, round: state?.round }, (error, response) => {
      pending = false;
      if (error || !response?.ok) return toast(response?.error || tr('No se pudo completar la acción.'));
      if (audible.includes(event)) mobile.feedback('select');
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
    pending = false;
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
    pending = false;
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
}
