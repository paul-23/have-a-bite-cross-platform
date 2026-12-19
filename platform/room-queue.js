// Each room is its own ordering boundary. A ranked solo attempt must also
// serialize with a second "play" from another device on the same account.
export function roomKey(room) {
  return room.solo?.ranked ? 'solo:' + room.players[0].profile : room;
}

// A failed task is reported by whoever queued it. It never blocks the next
// one in the same room, and never affects any other room.
export function createRoomQueue() {
  const tails = new Map();
  function enqueue(key, action) {
    const keys = [key];
    // Room creation publishes a new object in the game's map synchronously.
    // Bind that object to the admission before yielding to the first write.
    function reserve(room) {
      if (key === roomKey(room)) return;
      keys.push(room);
      tails.set(room, tail);
    }
    const next = (tails.get(key) ?? Promise.resolve()).then(() => action(reserve));
    const tail = next.catch(() => {}).finally(() => {
      for (const resource of keys) if (tails.get(resource) === tail) tails.delete(resource);
    });
    tails.set(key, tail);
    return next;
  }
  async function drain() {
    while (tails.size) await Promise.all(tails.values());
  }
  return { enqueue, drain };
}
