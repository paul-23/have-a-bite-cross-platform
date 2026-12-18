// Only room entry can wait for the first handshake. A turn, vote or guess
// must never be replayed after the game has moved on.
export function createRoomEntry(socket, { available, busy, timeout, offline, checking = () => false }) {
  let pending;
  function cancel() {
    if (!pending) return;
    clearTimeout(pending.timer);
    socket.off('connect', pending.send);
    pending = null;
    busy(null);
  }

  function submit(event, data, enter, problem) {
    if (pending || !available()) return;
    if (offline()) return problem(timeout());
    const request = pending = {};
    busy(event);
    const finish = (error, reply) => {
      if (pending !== request) return;
      cancel();
      if (error || !reply?.ok) return problem(reply?.error || timeout());
      enter(reply);
    };
    request.send = () => {
      if (pending !== request || request.sent || !socket.connected || checking()) return;
      request.sent = true;
      socket.off('connect', request.send);
      clearTimeout(request.timer);
      if (!available()) return cancel();
      // Once sent, the server may have committed the room even if the
      // acknowledgement is lost. Never automatically send it again.
      socket.timeout(12000).emit(event, data, finish);
    };
    if (socket.connected && !checking()) return request.send();
    request.timer = setTimeout(() => finish(true), 15000);
    socket.once('connect', request.send);
    if (!socket.connected && !socket.active) socket.connect();
  }
  return { submit, cancel, ready: () => pending?.send() };
}
