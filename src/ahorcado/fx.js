// Efectos de la mesa. No capturan toques, se retiran solos y desaparecen con «reducir movimiento».
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const palette = ['#73f3e1', '#ffd383', '#ff91a3', '#ffffff', '#a48bff'];
let layer;

function piece(cls, text) {
  if (!layer?.isConnected) {
    layer = document.createElement('div');
    layer.className = 'ah-fx';
    layer.setAttribute('aria-hidden', 'true');
    document.body.append(layer);
  }
  const item = document.createElement('i');
  item.className = cls;
  if (text) item.textContent = text;
  layer.append(item);
  return item;
}
const middle = node => {
  const { left, top, width, height } = node.getBoundingClientRect();
  return { x: left + width / 2, y: top + height / 2, width, height };
};
const at = (x, y, extra = '') => `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) ${extra}`;

// Estallido de chispas que caen.
export function burst(x, y, { count = 12, reach = 46, fall = 26, colors = palette } = {}) {
  if (calm() || document.hidden) return;
  for (let i = 0; i < count; i++) {
    const spark = piece('ah-spark');
    spark.style.background = colors[i % colors.length];
    if (i % 3 === 0) spark.style.borderRadius = '2px';
    const angle = i / count * Math.PI * 2 + Math.random() * .5, far = reach * (.55 + Math.random() * .6);
    const dx = Math.cos(angle) * far, dy = Math.sin(angle) * far;
    spark.animate([
      { transform: at(x, y, 'scale(.3)'), opacity: 1 },
      { transform: at(x + dx, y + dy, 'scale(1)'), opacity: 1, offset: .45, easing: 'cubic-bezier(.4,0,1,1)' },
      { transform: at(x + dx * 1.25, y + dy + fall, 'scale(.2)'), opacity: 0 }
    ], { duration: 620 + Math.random() * 380, easing: 'cubic-bezier(.1,.8,.3,1)', fill: 'both' }).onfinish = () => spark.remove();
  }
}
export function burstAt(node, options) {
  const { x, y } = middle(node);
  burst(x, y, options);
}

// La letra salta de su tecla al hueco y, justo al llegar, deja paso a la ficha. Devuelve cuánto tarda.
export function fly(letter, from, to, order, land) {
  const a = middle(from), b = middle(to), duration = 320, delay = order * 55, wait = delay + duration;
  const card = piece('ah-flying', letter);
  card.style.fontSize = b.width * .68 + 'px';
  card.animate([
    { transform: at(a.x, a.y, 'translate(-50%,-50%) scale(.7)'), opacity: 0 },
    { transform: at((a.x + b.x) / 2, Math.min(a.y, b.y) - 34, 'translate(-50%,-50%) scale(1.25) rotate(-9deg)'), opacity: 1, offset: .5 },
    { transform: at(b.x, b.y, 'translate(-50%,-50%) scale(1)'), opacity: 1 }
  ], { duration, delay, easing: 'cubic-bezier(.3,.1,.3,1)', fill: 'both' });
  setTimeout(() => {
    card.remove();
    land();
  }, wait);
  return wait;
}

// Fuegos artificiales sobre una zona mientras siga en pantalla.
export function fireworks(node, bursts) {
  if (calm()) return;
  let left = bursts;
  const next = () => {
    if (!left-- || !node.isConnected) return;
    const { x, y, width, height } = middle(node);
    burst(x + (Math.random() - .5) * width * .86, y + (Math.random() - .5) * height * .66, { count: 18, reach: Math.min(90, width * .28), fall: 40 });
    setTimeout(next, 190 + Math.random() * 190);
  };
  next();
}
