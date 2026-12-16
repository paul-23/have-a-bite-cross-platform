export const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÑÇ';
export const maxMisses = 6;

// Accents stay on the board. Ñ and Ç have keys of their own.
export function keyFor(char) {
  const upper = char.toUpperCase();
  if (upper === 'Ñ' || upper === 'Ç') return upper;
  return upper.normalize('NFD').replace(/\p{M}/gu, '');
}
