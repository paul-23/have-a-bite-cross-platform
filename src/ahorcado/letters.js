export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑÇ';
export const maxMisses = 6;

// Accents stay on the board. Ñ and Ç have keys of their own.
export function keyFor(char) {
  const upper = char.toUpperCase();
  if (upper === 'Ñ' || upper === 'Ç') return upper;
  return upper.normalize('NFD').replace(/\p{M}/gu, '');
}

// Qué pasa con una palabra al azar entre amigos: carrera, cada uno en su pantalla, o un tablero para todos.
export const randomModes = ['race', 'team'];
// Cuenta atrás de la carrera, para que todos empiecen a la vez.
export const raceCountdown = 3000;
// Sin letras nuevas en este tiempo, quien mira puede cerrar la ronda.
export const idleLimit = 25_000;
