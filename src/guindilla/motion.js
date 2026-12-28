import { node } from '../table/elements.js';
import { drawing, picture } from './pieces.js';
import { glass } from './art.js';

export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const rectOf = item => item?.getBoundingClientRect();
const visible = rect => rect?.width > 0 && rect.right > 0 && rect.left < innerWidth && rect.bottom > 0 && rect.top < innerHeight;
const stagger = 55;

// Solo se conoce el asiento de los demás, nunca sus cartas.
function seat(id) {
  const rect = rectOf([...document.querySelectorAll('#players [data-key]')].find(item => item.dataset.key === id));
  if (!visible(rect)) return null;
  const width = 28, height = 39;
  return { left: rect.left + rect.width / 2 - width / 2, top: rect.top + rect.height / 2 - height / 2, width, height, right: rect.left + rect.width / 2 + width / 2, bottom: rect.top + rect.height / 2 + height / 2 };
}

export function createMotion({ root, mat, stock, vessel, slot, hand, held }) {
  const flights = new Set();

  function launch(item, frames, options, done) {
    root.append(item);
    const animation = item.animate(frames, { fill: 'both', ...options });
    const land = () => {
      if (!flights.delete(land)) return;
      item.remove();
      done?.();
      animation.cancel();
    };
    flights.add(land);
    animation.onfinish = land;
  }
  const center = (rect, size, scale, turn, extra = '') => `translate(${rect.left + rect.width / 2 - size.width / 2}px,${rect.top + rect.height / 2 - size.height / 2}px) rotate(${turn}deg) scale(${scale})${extra}`;

  // De un sitio a otro. `hide` es la pieza real: espera invisible a que llegue la que vuela.
  function fly({ from, to, card, hide, delay = 0, flip = false, fade = false, duration = 330 }) {
    if (!visible(from) || !visible(to)) return;
    const size = from.width > to.width ? from : to, item = node('div', undefined, 'gd-flight');
    item.style.width = size.width + 'px';
    if (card) item.append(picture(card));
    if (!card || flip) {
      item.append(picture());
      if (card) item.lastChild.classList.add('rear');
    }
    if (hide) hide.style.visibility = 'hidden';
    launch(item, [
      { transform: center(from, size, from.width / size.width, flip ? -12 : 0, ` rotateY(${flip ? 180 : 0}deg)`) },
      { transform: center(to, size, to.width / size.width, 0, ' rotateY(0deg)'), opacity: fade ? 0 : 1 }
    ], { duration, delay, easing: 'cubic-bezier(.25,.7,.3,1)' }, () => { if (hide) hide.style.visibility = ''; });
  }

  // La carta salta por encima del borde y se hunde en la olla.
  function plunge(from, card, flip, done) {
    const pot = rectOf(vessel), small = rectOf(slot);
    if (!visible(from) || !visible(pot)) return done();
    const size = small, item = node('div', undefined, 'gd-flight');
    item.style.width = size.width + 'px';
    item.append(picture(card));
    if (flip) {
      item.append(picture());
      item.lastChild.classList.add('rear');
    }
    const point = share => ({ left: pot.left + pot.width / 2 - 1, width: 2, top: pot.top + pot.height * share, height: 2 });
    launch(item, [
      { transform: center(from, size, from.width / size.width, 0, ` rotateY(${flip ? 180 : 0}deg)`), easing: 'cubic-bezier(.3,.5,.4,1)' },
      { transform: center(point(.02), size, 1.06, -9, ' rotateY(0deg)'), offset: .56, opacity: 1, easing: 'cubic-bezier(.6,0,.9,.6)' },
      { transform: center(point(.42), size, .34, 16, ' rotateY(0deg)'), opacity: .2 }
    ], { duration: 520 }, done);
  }

  function particles(kind, count, spread) {
    if (still() || !root.animate) return;
    for (let i = 0; i < count; i++) {
      const drop = node('i', undefined, 'gd-drop ' + kind);
      vessel.append(drop);
      const side = (i / (count - 1) - .5) * 2, reach = spread * (.55 + Math.random() * .6);
      drop.animate([
        { transform: 'translate(-50%,-50%) scale(.5)', opacity: 1 },
        { transform: `translate(calc(-50% + ${side * reach * .7}px),${-reach * (.75 + Math.random() * .5)}px) scale(1)`, opacity: 1, offset: .45, easing: 'ease-in' },
        { transform: `translate(calc(-50% + ${side * reach}px),${reach * .35}px) scale(.6)`, opacity: 0 }
      ], { duration: 620 + Math.random() * 260, easing: 'ease-out' }).onfinish = () => drop.remove();
    }
  }

  // El vaso que se pierde sale de su asiento, se vacía y se va.
  function spill(ids) {
    if (still() || !root.animate) return;
    ids.forEach((id, i) => {
      const from = seat(id);
      if (!from) return;
      const item = drawing(glass, '0 0 40 50', 'gd-flight gd-lost');
      const spot = (dy, scale, turn) => `translate(${from.left - 6}px,${from.top + dy}px) scale(${scale}) rotate(${turn}deg)`;
      launch(item, [
        { transform: spot(8, .3, 0), opacity: 0 }, { transform: spot(16, 1.25, 0), opacity: 1, offset: .22 },
        { transform: spot(16, 1.25, -38), opacity: 1, offset: .62 }, { transform: spot(26, .9, -58), opacity: 0 }
      ], { duration: 1050, delay: i * 90, easing: 'ease-out' });
    });
  }

  // Un estado nuevo termina los vuelos anteriores: la mesa nunca va por detrás.
  function capture() {
    for (const land of [...flights]) land();
    return new Map([...held].map(([id, item]) => [id, rectOf(item)]));
  }

  function animate(s, before, landed, dropped) {
    const { type, by, card, count = 0 } = s.last, deal = type === 'deal' || card?.rank === 'redeal';
    const fresh = [...held].filter(([id]) => !before.has(id)).map(([, item]) => item);
    if (deal) hand.scrollLeft = 0;
    else if (fresh.length) {
      const row = rectOf(hand), box = rectOf(fresh.at(-1));
      if (box.right > row.right || box.left < row.left) hand.scrollLeft += box.left - row.left - (row.width - box.width) / 2;
    }
    if (still() || !root.animate) return landed();
    const thrown = type === 'play' || type === 'bread';
    if (thrown) {
      const own = dropped || before.get(card.id);
      plunge(own || seat(by), card, !own, landed);
    } else landed();
    const source = rectOf(stock), wait = thrown ? 420 : 0, faces = new Map(s.hand.map(item => [held.get(item.id), item]));
    fresh.forEach((item, i) => fly({ from: source, to: rectOf(item), card: faces.get(item), hide: item, flip: true, delay: wait + i * stagger }));
    const others = s.players.filter(player => player.id !== s.me && player.id !== (deal ? null : by) && player.glasses > 0);
    if (deal || count) others.forEach((player, i) => {
      for (let n = 0; n < (deal ? 2 : count); n++) fly({ from: source, to: seat(player.id), delay: wait + i * 40 + n * stagger, fade: true });
    });
    for (const [id, item] of held) {
      const old = before.get(id), shift = old ? old.left - rectOf(item).left : 0;
      if (Math.abs(shift) > 1 && Math.abs(shift) < innerWidth) {
        item.animate([{ translate: shift + 'px 0' }, { translate: '0 0' }], { duration: 230, easing: 'ease-out' });
      }
    }
  }

  function flash(title, detail, tone = '') {
    mat.querySelector('.gd-flash')?.remove();
    const item = node('div', undefined, 'gd-flash ' + tone);
    item.setAttribute('aria-hidden', 'true');
    item.append(node('strong', title), node('span', detail));
    mat.append(item);
    setTimeout(() => item.remove(), 1500);
  }

  return { capture, animate, flash, particles, spill };
}
