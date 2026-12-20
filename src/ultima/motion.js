import { node } from '../table/elements.js';
import { picture } from './pieces.js';

const flight = 380, stagger = 75;
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rectOf = item => item?.getBoundingClientRect();
const visible = rect => rect?.width > 0 && rect.right > 0 && rect.left < innerWidth;

// Cada carta cae siempre igual de torcida, sin recordar nada más.
export const tilt = card => card.id * 37 % 15 - 7;

// Solo se conoce el asiento de los rivales, nunca sus cartas.
function seat(id) {
  const rect = rectOf([...document.querySelectorAll('#players [data-key]')].find(item => item.dataset.key === id));
  if (!visible(rect)) return null;
  const width = 26, height = 36;
  const left = rect.left + rect.width / 2 - width / 2, top = rect.top + rect.height / 2 - height / 2;
  return { left, top, width, height, right: left + width };
}

export function createMotion({ root, mat, stock, slot, hand, held }) {
  const flights = new Set();

  // `hide` es la pieza real: espera invisible a que llegue la que vuela.
  function fly({ from, to, card, hide, delay = 0, flip = false, spin = 0, fade = false }) {
    if (!visible(from) || !visible(to)) return;
    const size = from.width > to.width ? from : to;
    const at = (rect, turn, flat, lift = 0) => `translate(${rect.left + rect.width / 2 - size.width / 2}px,${
      rect.top + rect.height / 2 - size.height / 2 + lift}px) rotate(${turn}deg) scale(${rect.width / size.width}) rotateY(${flat}deg)`;
    const middle = {
      left: (from.left + to.left) / 2, top: (from.top + to.top) / 2,
      width: (from.width + to.width) / 2, height: (from.height + to.height) / 2
    };
    const item = node('div', undefined, 'ultima-flight');
    item.style.width = size.width + 'px';
    if (card) item.append(picture(card));
    if (!card || flip) {
      item.append(picture());
      if (card) item.lastChild.classList.add('rear');
    }
    root.append(item);
    if (hide) hide.style.visibility = 'hidden';
    const animation = item.animate([
      { transform: at(from, flip ? -14 : 0, flip ? 180 : 0) },
      { transform: at(middle, spin / 2, flip ? 70 : 0, -26), offset: .5 },
      { transform: at(to, spin, 0), opacity: fade ? 0 : 1 }
    ], { duration: flight, delay, easing: 'cubic-bezier(.25,.7,.3,1)', fill: 'both' });
    const land = () => {
      if (!flights.delete(land)) return;
      item.remove();
      if (hide) hide.style.visibility = '';
      animation.cancel();
    };
    flights.add(land);
    animation.onfinish = land;
  }

  // Un estado nuevo termina los vuelos anteriores: la mesa nunca va por detrás.
  function capture() {
    for (const land of [...flights]) land();
    return new Map([...held].map(([id, item]) => [id, rectOf(item)]));
  }

  function reveal(fresh, deal) {
    if (deal) hand.scrollLeft = 0;
    else if (fresh.length) {
      const row = rectOf(hand), box = rectOf(fresh.at(-1));
      if (box.right > row.right || box.left < row.left) hand.scrollLeft += box.left - row.left - (row.width - box.width) / 2;
    }
  }

  function animate(s, before, known = new Map()) {
    const { type, by, target, count = 0 } = s.last;
    const deal = type === 'deal';
    const fresh = [...held].filter(([id]) => !before.has(id)).map(([, item]) => item);
    reveal(fresh, deal);
    if (!root.animate || still()) return;
    const source = rectOf(stock);

    if (type === 'play') {
      const card = slot.lastChild;
      // Sin la inclinación: un rectángulo girado mide más de lo que es.
      const rect = rectOf(slot);
      const own = before.get(s.top.id);
      fly({ from: own || seat(by), to: rect, card: s.top, hide: card, flip: !own, spin: tilt(s.top) });
      // Las que van debajo caen antes y se funden con el montón.
      (s.last.cards || []).filter(id => id !== s.top.id).forEach((id, i) => {
        const mine = before.get(id);
        fly({ from: mine || seat(by), to: rect, card: known.get(id), flip: !mine, spin: tilt({ id }), fade: true, delay: i * 40 });
      });
    }
    const delay = type === 'play' ? 260 : 0;
    const faces = new Map(s.hand.map(card => [held.get(card.id), card]));
    fresh.forEach((item, i) => fly({
      from: source, to: rectOf(item), card: faces.get(item), hide: item, flip: true, delay: delay + i * stagger
    }));
    const toSeat = (id, cards, start) => {
      for (let i = 0; i < cards; i++) fly({ from: source, to: seat(id), delay: start + i * stagger, spin: 20, fade: true });
    };
    if (deal) s.players.filter(player => player.id !== s.me).forEach((player, i) => toSeat(player.id, 2, i * 55));
    else {
      const receiver = type === 'draw' ? by : target;
      if (receiver && receiver !== s.me) toSeat(receiver, count, delay);
    }
    for (const [id, item] of held) {
      const old = before.get(id);
      const shift = old ? old.left - rectOf(item).left : 0;
      if (Math.abs(shift) > 1 && Math.abs(shift) < innerWidth) {
        item.animate([{ translate: shift + 'px 0' }, { translate: '0 0' }], { duration: 240, easing: 'ease-out' });
      }
    }
  }

  function flash(title, detail, tone = 'good') {
    mat.querySelector('.ultima-flash')?.remove();
    const item = node('div', undefined, 'ultima-flash ' + tone);
    item.setAttribute('aria-hidden', 'true');
    item.append(node('strong', title), node('span', detail));
    mat.append(item);
    setTimeout(() => item.remove(), 1100);
  }

  return { capture, animate, flash };
}
