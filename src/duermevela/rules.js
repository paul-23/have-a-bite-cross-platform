// Ajustes que comparten el servidor y la pantalla.
export const dreamModes = ['online', 'live'];
export const lapOptions = [1, 2, 3];
export const handSize = 6;
export const clueLimit = 80;
// Con tres personas cada una pone dos cartas: si no, la mesa se queda corta.
export const offersFor = players => players === 3 ? 2 : 1;
export const points = { dreamer: 3, round: 1, guess: 3, moon: 2, moonMiss: 1, faded: 2, trickCap: 3 };
