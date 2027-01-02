import { node } from '../table/elements.js';
import { picture } from './pieces.js';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const visible = rect => rect?.width > 0 && rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight;
export const rectOf = item => item?.getBoundingClientRect();

// La madriguera de cada persona es su cara en la fila de arriba.
export function seatRect(id) {
  const rect = rectOf([...document.querySelectorAll('#players [data-key]')].find(item => item.dataset.key === id)?.firstElementChild);
  if (!visible(rect)) return null;
  const width = 26, height = 36;
  return { left: rect.left + rect.width / 2 - width / 2, right: rect.left + rect.width / 2 + width / 2, top: rect.top + rect.height / 2 - height / 2, bottom: rect.top + rect.height / 2 + height / 2, width, height };
}

export function createMotion(root, mat) {
  const flights = new Set();

  // De un sitio a otro. `hide` es la carta real: espera invisible a que llegue la que vuela.
  function fly({ from, to, card, hide, delay = 0, flip = false, vanish = false, arc = 0, duration = 340, done }) {
    if (still() || !root.animate || !visible(from) || !visible(to)) return done?.();
    const size = from.width > to.width ? from : to, item = node('div', undefined, 'mg-flight');
    item.style.width = size.width + 'px';
    if (card) item.append(picture(card));
    if (!card || flip) {
      item.append(picture());
      if (card) item.lastChild.classList.add('rear');
    }
    if (hide) hide.style.visibility = 'hidden';
    root.append(item);
    const spot = (rect, turn, half, lift = 0) => `translate(${rect.left + rect.width / 2 - size.width / 2}px,${rect.top + rect.height / 2 - size.height / 2 - lift}px) rotate(${turn}deg) scale(${rect.width / size.width}) rotateY(${half}deg)`;
    const middle = { left: (from.left + to.left) / 2, top: (from.top + to.top) / 2, width: (from.width + to.width) / 2, height: (from.height + to.height) / 2 };
    const animation = item.animate([
      { transform: spot(from, flip ? -10 : 0, flip ? 180 : 0), opacity: 1 },
      ...arc ? [{ transform: spot(middle, vanish ? 14 : 4, flip ? 90 : 0, arc), opacity: 1, offset: .5 }] : [],
      { transform: spot(to, vanish ? 26 : 0, 0), opacity: vanish ? .25 : 1 }
    ], { duration, delay, easing: 'cubic-bezier(.3,.7,.3,1)', fill: 'both' });
    const land = () => {
      if (!flights.delete(land)) return;
      item.remove();
      if (hide) hide.style.visibility = '';
      done?.();
      animation.cancel();
    };
    flights.add(land);
    animation.onfinish = land;
  }

  // Un estado nuevo termina los vuelos anteriores: la mesa nunca va por detrás.
  const settle = () => { for (const land of [...flights]) land(); };

  let fading;
  function flash(title, detail, tone = '') {
    mat.querySelector('.mg-flash')?.remove();
    clearTimeout(fading);
    const item = node('div', undefined, 'mg-flash ' + tone);
    item.setAttribute('aria-hidden', 'true');
    item.append(node('strong', title));
    if (detail) item.append(node('span', detail));
    mat.append(item);
    fading = setTimeout(() => item.remove(), 2000);
  }
  function clear() {
    settle();
    clearTimeout(fading);
    mat.querySelector('.mg-flash')?.remove();
  }
  return { fly, settle, flash, clear };
}
