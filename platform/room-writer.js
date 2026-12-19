import { setTimeout as sleep } from 'node:timers/promises';
import { deserialize, serialize } from 'node:v8';
import { transient } from './storage-resilience.js';

const effects = ['deleted', 'finish', 'expireInvitations', 'joinedProfile', 'invitation'];
const hasEffects = options => options.notices?.length > 0 || effects.some(key => options[key]);

// Reintentar no arregla un dato que la base de datos rechaza.
function permanent(error) {
  for (let e = error; e; e = e.cause) {
    if (/^SQLITE_(CONSTRAINT|MISMATCH|ERROR)/.test(e.code) || e.name === 'DataCloneError') return true;
  }
  return false;
}

// La partida vive en memoria y se guarda en segundo plano, en orden y sala a sala.
// Un corte de la base de datos retrasa el guardado de esa sala: no bloquea
// la jugada, ni a las demás salas, ni reinicia el servidor.
export function createRoomWriter({ commit, onLost = () => {}, report = () => {}, wait = sleep, idleMs = 250 }) {
  const queues = new Map(), sleeping = new Set();
  let stopped = null, deadline = Infinity;

  const keyOf = (game, room) => game + ':' + room.code;

  function schedule(key, queue) {
    if (queue.running || !queue.ops.length) return;
    clearTimeout(queue.timer);
    const delay = deadline !== Infinity ? 0 : queue.ops[0].due - Date.now();
    if (delay <= 0) void run(key, queue);
    else queue.timer = setTimeout(() => void run(key, queue), delay);
  }

  function save(game, room, options = {}, delay = idleMs) {
    if (stopped) return rejected(stopped);
    const key = keyOf(game, room);
    let queue = queues.get(key);
    if (!queue) queues.set(key, queue = { ops: [], running: false, timer: null, failing: false });
    const urgent = hasEffects(options);
    const due = urgent ? 0 : Date.now() + delay;
    let op = queue.ops.at(-1);
    // Las jugadas seguidas comparten escritura: la instantánea se toma al guardar.
    if (!op || op.urgent) {
      op = { game, room, options, urgent, due, ...Promise.withResolvers() };
      op.promise.catch(() => {});
      queue.ops.push(op);
    }
    op.due = Math.min(op.due, due);
    if (urgent) {
      // Un resultado o un aviso corresponde a este instante, no a lo que ocurra después.
      op.options = options;
      op.urgent = true;
      op.room = deserialize(serialize(room));
    }
    schedule(key, queue);
    return op.promise;
  }

  async function run(key, queue) {
    clearTimeout(queue.timer);
    queue.running = true;
    while (queue.ops.length && !stopped && (queue.ops[0].due <= Date.now() || deadline !== Infinity)) {
      await write(queue, queue.ops.shift());
    }
    queue.running = false;
    if (queue.ops.length && !stopped) schedule(key, queue);
    else if (queues.get(key) === queue) queues.delete(key);
  }

  async function write(queue, op) {
    for (let attempt = 0; ; attempt++) {
      try {
        const result = await commit(op.game, op.room, { ...op.options, repeated: attempt > 0 });
        if (queue.failing) report('recovered', op);
        queue.failing = false;
        op.resolve(result);
        return;
      } catch (error) {
        if (stopped) return op.reject(stopped);
        if (error.code === 'ROOM_WRITER_LOST') {
          op.reject(error);
          halt(error);
          onLost(error);
          return;
        }
        // Un añadido con un fallo desconocido tampoco puede retener la sala para siempre.
        if (permanent(error) || op.urgent && attempt >= 4 && !transient(error)) {
          report('rejected', op, error);
          op.reject(error);
          // Si falla un añadido (un resultado, un aviso), la sala se guarda igualmente.
          if (op.urgent) {
            const { deleted, expireInvitations } = op.options;
            op = { ...op, urgent: false, options: { deleted, expireInvitations }, ...Promise.withResolvers() };
            op.promise.catch(() => {});
            continue;
          }
          return;
        }
        if (Date.now() >= deadline) {
          report('abandoned', op, error);
          op.reject(error);
          return;
        }
        if (!queue.failing) report('delayed', op, error);
        queue.failing = true;
        await pause(Math.min(10_000, 500 * 2 ** Math.min(attempt, 5)));
      }
    }
  }

  async function pause(ms) {
    const wake = new AbortController();
    sleeping.add(wake);
    await wait(deadline === Infinity ? ms : 250, undefined, { signal: wake.signal, ref: false }).catch(() => {});
    sleeping.delete(wake);
  }

  function rejected(error) {
    const promise = Promise.reject(error);
    promise.catch(() => {});
    return promise;
  }

  // Otro proceso es ahora el dueño de las salas: no volver a escribir nada.
  function halt(error) {
    stopped = error;
    for (const queue of queues.values()) {
      clearTimeout(queue.timer);
      for (const op of queue.ops.splice(0)) op.reject(error);
    }
    for (const wake of sleeping) wake.abort();
  }

  // Apagado ordenado: guardar todo lo pendiente, sin esperar para siempre.
  async function drain(limit = 8000) {
    deadline = Date.now() + limit;
    for (const wake of sleeping) wake.abort();
    const pending = [];
    for (const [key, queue] of queues) {
      pending.push(...queue.ops.map(op => op.promise));
      schedule(key, queue);
    }
    const outcomes = await Promise.allSettled(pending);
    while ([...queues.values()].some(queue => queue.running)) await sleep(5);
    const failure = outcomes.find(item => item.status === 'rejected');
    if (failure && !stopped) throw failure.reason;
  }

  return {
    save, drain,
    get delayed() { return [...queues.values()].filter(queue => queue.failing).length; }
  };
}
