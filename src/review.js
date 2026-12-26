// Revisión de un reporte: el panel de administración abre la página del juego dentro de un marco y le da la mesa
// guardada. El juego la pinta con su propio código, tal como la vio cada persona, sin conectarse ni guardar nada.
export function reviewData() {
  try { return window.frameElement?.habReview ?? null; } catch { return null; }
}

const block = event => {
  event.preventDefault();
  event.stopImmediatePropagation();
};

export function prepareReview({ at }) {
  document.documentElement.classList.add('hab-review');
  // El reloj se queda en el momento del reporte: las cuentas atrás marcan lo que marcaban.
  Date.now = () => at;
  for (const type of ['click', 'dblclick', 'submit', 'keydown', 'contextmenu', 'dragstart']) window.addEventListener(type, block, true);
  // Una mesa guardada con otra versión del juego puede no tener lo que este espera.
  window.addEventListener('error', ({ error }) => { if (error) tell('hab-review-failed'); });
  for (const type of ['pointerdown', 'mousedown', 'touchstart']) window.addEventListener(type, event => event.stopImmediatePropagation(), { capture: true, passive: true });
}

const tell = type => globalThis.frameElement?.dispatchEvent(new Event(type));

// Lo justo de un socket de Socket.IO para que el juego recupere la sala y reciba una única mesa.
export function reviewSocket({ state }) {
  const listeners = new Map();
  const dispatch = (event, ...args) => { for (const listener of listeners.get(event) ?? []) listener(...args); };
  const socket = {
    id: 'review', connected: true, active: true, auth: {},
    on(event, listener) { listeners.set(event, [...listeners.get(event) ?? [], listener]); return socket; },
    once: (event, listener) => socket.on(event, listener),
    off() { return socket; },
    timeout: () => socket,
    emit(event, _data, done) {
      if (/^resume/.test(event) && typeof done === 'function') done(null, { ok: true, code: state.code, token: 'review' });
      return socket;
    },
    connect: () => socket, disconnect: () => socket, removeAllListeners: () => socket,
    // Como en una partida real, la mesa llega cuando el juego ya ha terminado de cargar.
    start() {
      setTimeout(() => {
        dispatch('connect');
        // Los primeros reportes no guardaban el identificador de la partida, y varios juegos lo usan para montar la mesa.
        dispatch('state', { match: 'review', ...structuredClone(state) });
        tell('hab-review-ready');
      });
    }
  };
  return socket;
}
