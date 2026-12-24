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

// Letras que aparecen ahora por primera vez en el tablero. «filled» recuerda los huecos ya descubiertos:
// así una jugada nueva, propia o de un rival, no vuelve a mover las letras que ya estaban puestas.
export function newLetters(mask, answer, filled) {
  const shown = [...mask.replaceAll(' ', '')], full = [...(answer ?? '').replaceAll(' ', '')];
  return shown.flatMap((visible, index) => {
    const missed = visible === '_', char = missed ? full[index] : visible;
    if (!char || filled.has(index) || !alphabet.includes(keyFor(char))) return [];
    filled.add(index);
    return [{ index, char, missed }];
  });
}
