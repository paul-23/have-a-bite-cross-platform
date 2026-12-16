import { node, figure } from '../table/elements.js';

const paw = '<g fill="currentColor"><circle cx="25" cy="45" r="10"/><circle cx="44" cy="27" r="10"/><circle cx="73" cy="27" r="10"/><circle cx="94" cy="45" r="10"/><path d="M37 62Q60 28 82 62C106 92 81 99 68 93Q60 90 50 93C31 101 15 85 37 62"/></g>';

const glint = '<path fill="currentColor" d="M60 0Q67 51 115 60Q67 68 60 120Q52 68 5 60Q52 51 60 0"/>';
const crown = `<g stroke="#ffda76" stroke-linejoin="round" stroke-width="7">
  <path fill="#ffb430" d="m22 85-11-55 28 22 21-35 22 35 27-22-12 55Z"/>
  <path d="M27 100h66" stroke-linecap="round"/>
  <circle cx="10" cy="27" r="6"/><circle cx="60" cy="14" r="7"/><circle cx="110" cy="27" r="6"/>
</g><g transform="translate(35 39) scale(.42)" color="#722e4a">${paw}</g>`;

// Only decorate the mark. The button and its pointer capture never move.
function playOnce(el, frames, options) {
  const animation = el.animate?.(frames, options);
  if (!animation) return el.remove();
  animation.onfinish = animation.oncancel = () => el.remove();
}

export function stampPaw(cell) {
  const stamp = figure(paw);
  stamp.classList.add('mc-stamp');
  cell.prepend(stamp);
  playOnce(stamp, [
    { transform: 'rotate(-18deg) scale(1.35)', opacity: 0 },
    { transform: 'rotate(-8deg) scale(.8)', opacity: 1, offset: .24 },
    { transform: 'rotate(5deg) scale(1.05)', opacity: .9, offset: .54 },
    { transform: 'scale(.32)', opacity: 0 }
  ], 320);
}

export function eraseCross(cell, ink) {
  ink.classList.add('mc-erase');
  cell.prepend(ink);
  playOnce(ink, [
    { transform: 'scale(1)', opacity: .65 },
    { transform: 'rotate(30deg) scale(.1)', opacity: 0 }
  ], { duration: 160, easing: 'ease-in' });
}

export function sparkle(cell) {
  const burst = node('i', undefined, 'mc-burst');
  burst.setAttribute('aria-hidden', 'true');
  for (const [x, y, angle] of [[-45, -32, 12], [39, -43, 35], [45, 28, -10], [-38, 41, 22]]) {
    const star = figure(glint);
    star.style.left = 50 + x + '%';
    star.style.top = 50 + y + '%';
    star.style.transform = 'rotate(' + angle + 'deg)';
    burst.append(star);
  }
  cell.prepend(burst);
  playOnce(burst, [
    { opacity: 0, transform: 'scale(.28) rotate(-32deg)' },
    { opacity: 1, transform: 'scale(.98) rotate(-6deg)', offset: .36 },
    { opacity: 1, transform: 'scale(1.12) rotate(4deg)', offset: .59 },
    { opacity: 0, transform: 'scale(1.24) rotate(14deg)' }
  ], { duration: 620, delay: 85, fill: 'backwards' });
}

// A short trail links the discovered cat to its silhouette. Animate
// decoration only, keeping every board hit target and the tray in place.
export function collectCat(arena, cell, card) {
  if (!arena.animate || !arena.isConnected) return;
  const from = cell.getBoundingClientRect(), to = card.getBoundingClientRect();
  if (!from.width || !to.width || to.top >= innerHeight || to.bottom <= 0) return;
  // In landscape the room itself positions both sides of the board.
  const bounds = arena.getBoundingClientRect();
  const origin = bounds.width ? bounds : arena.closest('#room').getBoundingClientRect();
  const x = from.left + from.width / 2, y = from.top + from.height / 2;
  const dx = to.left + to.width / 2 - x, dy = to.top + to.height / 2 - y;
  const lift = Math.min(80, Math.hypot(dx, dy) * .22);
  for (let i = 0; i < 4; i++) {
    const light = figure(i ? glint : paw);
    light.classList.add('mc-flight');
    light.style.left = x - origin.left + 'px';
    light.style.top = y - origin.top + 'px';
    const frames = Array.from({ length: 15 }, (_, j) => {
      const t = j / 14;
      const arc = 4 * lift * t * (1 - t);
      const scale = (i ? .52 - i * .09 : 1) * (.4 + .6 * Math.sin(Math.PI * t));
      return {
        opacity: Math.min(1, t * 5, (1 - t) * 5),
        transform: `translate(-50%, -50%) translate(${dx*t}px, ${dy*t-arc}px) rotate(${-24+t*54}deg) scale(${scale})`
      };
    });
    arena.append(light);
    playOnce(light, frames, { duration: 390, delay: 75 + i * 36, fill: 'both', easing: 'ease-in-out' });
  }
}

// A fast swipe can deliver an entire row as one event. The marks commit
// immediately. Only the decorative bounce travels from square to square.
export function sweepDelay(step, steps) {
  return Math.round(step * Math.min(9, 45 / steps));
}

// A single wavefront for rows, columns, diagonals and irregular regions.
// Compress the steps on larger boards so even the last hint arrives promptly.
export function waveDelay(origins, index, size) {
  let nearest = Infinity;
  for (const cell of origins) {
    const distance = Math.hypot(index % size - cell % size,
      Math.floor(index / size) - Math.floor(cell / size));
    nearest = Math.min(nearest, distance);
  }
  return Math.round(115 + nearest * 470 / size);
}

export function crownHeading(heading) {
  heading.prepend(figure(crown));
}

// Launch two short showers above the board. The particles use the board's
// colours and precomputed parabolic paths, with no per-frame JS or timers.
export function celebrate(viewport, palette) {
  if (!viewport.animate) return;
  const layer = node('div', undefined, 'mc-confetti');
  layer.setAttribute('aria-hidden', 'true');
  viewport.append(layer);
  // Use local dimensions, independent of the dialog's entrance scale.
  const width = layer.clientWidth, height = layer.clientHeight;
  const gravity = height * 3.65;
  for (let i = 0; i < 42; i++) {
    const direction = i % 2 ? 1 : -1;
    const piece = i % 9 === 0 ? figure(paw) : i % 3 === 0 ? figure(glint) : node('i');
    piece.style.color = i % 3 ? palette[i % palette.length] : i % 2 ? '#fff' : '#ffe487';
    piece.style.left = direction === 1 ? '3%' : '97%';
    layer.append(piece);
    const vx = width * (.12 + Math.random() * .85) * direction;
    const vy = height * (2.35 + Math.random() * 1.03);
    const spin = (180 + Math.random() * 540) * direction;
    const tumble = i % 3 ? Math.random() * 540 : 0;
    const frames = Array.from({ length: 19 }, (_, j) => {
      const t = j / 18;
      const x = t * vx, y = t * (gravity * t - vy);
      return {
        opacity: Math.min(1, t * 18, (1 - t) * 4),
        transform: `translate(${x}px,${y}px) rotate(${t * spin}deg) rotateY(${t * tumble}deg)`
      };
    });
    piece.animate(frames, { duration: 1420 + Math.random() * 340, delay: 270 + Math.random() * 240, fill: 'both' });
  }
  playOnce(layer, [{ opacity: 1 }, { opacity: 1, offset: .82 }, { opacity: 0 }],
    { duration: 2000, delay: 270, fill: 'backwards' });
}
