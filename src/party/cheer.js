// Celebración a pantalla completa cuando alguien acierta. No captura toques: la partida sigue debajo.
import { icon } from '../icons.js';
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
let current;

export function cheer({ emoji, picture, title, name, detail, color, second = '#8af0ff' }) {
  if (document.hidden) return;
  current?.remove();
  const layer = document.createElement('div');
  current = layer;
  layer.className = 'cheer';
  layer.setAttribute('aria-hidden', 'true');
  layer.style.setProperty('--cheer', color);
  const part = (cls, text) => {
    const item = document.createElement('span');
    item.className = cls;
    if (text) item.textContent = text;
    return item;
  };
  const card = part('cheer-card'), medal = part('cheer-medal', emoji);
  if (picture) medal.append(icon(picture));
  card.append(medal, part('cheer-title', title), part('cheer-name', name), part('cheer-detail', detail));
  layer.append(part('cheer-rays'), card);
  document.body.append(layer);
  const still = reduced();
  if (!still) {
    const pieces = innerWidth < 600 ? 28 : 46;
    for (let i = 0; i < pieces; i++) {
      const piece = part('cheer-bit');
      piece.style.background = [color, second, '#ffffff', '#ffd36e'][i % 4];
      if (i % 3 === 0) piece.style.borderRadius = '50%';
      layer.append(piece);
      const angle = i / pieces * Math.PI * 2 + Math.random() * .4, reach = 26 + Math.random() * 30;
      const x = Math.cos(angle) * reach, y = Math.sin(angle) * reach;
      piece.animate([
        { transform: 'translate(-50%,-50%) scale(.2)', opacity: 0 },
        { transform: `translate(${x}vmin,${y - 10}vmin) rotate(${i * 47}deg) scale(1)`, opacity: 1, offset: .35, easing: 'cubic-bezier(.4,0,1,1)' },
        { transform: `translate(${x * 1.25}vmin,${y + 55}vmin) rotate(${i * 90}deg) scale(.8)`, opacity: 0 }
      ], { duration: 1700 + Math.random() * 600, delay: 90, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' });
    }
  }
  setTimeout(() => layer.classList.add('cheer--out'), 2100);
  setTimeout(() => { layer.remove(); if (current === layer) current = null; }, 2500);
}
