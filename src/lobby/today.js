// «El de hoy»: con «false» está apagado. Si la administración ha elegido uno, ese (y solo hasta cuando dijo). Si no, rota solo: cada día le toca a uno
// distinto, el mismo para todo el mundo, y no se repite hasta que han pasado todos. Lengua Suelta (+18) no entra en la rueda.
const localDay = now => Math.floor((now - new Date(now).getTimezoneOffset() * 60_000) / 86_400_000);

const divisor = (a, b) => b ? divisor(b, a % b) : a;

export function rotatingGame(ids, now = Date.now()) {
  const wheel = ids.filter(id => id !== 'frases').sort();
  if (!wheel.length) return null;
  // Se avanza a saltos, para no ir por orden alfabético; el salto no puede compartir divisor con cuántos hay o se dejaría alguno.
  let step = 7;
  while (divisor(step, wheel.length) > 1) step++;
  return wheel[localDay(now) * step % wheel.length];
}
export const isPicked = (today, ids, now = Date.now()) => !!today && ids.includes(today.game) && (!today.until || today.until > now);
export function todaysGame(ids, today, now = Date.now()) {
  if (today === false) return null;
  return isPicked(today, ids, now) ? today.game : rotatingGame(ids, now);
}
