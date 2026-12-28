// La portada recibe con una frase distinta cada vez. Sabe qué hora y qué día es, y no repite hasta haberlas dicho todas.
import { season as currentSeason } from '../seasons.js';

const always = [
  'Quien pierda, friega los platos.',
  'Una partida rápida. Sí, claro.',
  'La última y nos vamos. La penúltima, vaya.',
  'Aquí se viene a ganar. O a reírse del que gana.',
  'Alguien va a hacer trampas. Mira a tu derecha.',
  'Las amistades aguantan. Casi todas.',
  'Tu cuñado también puede perder.',
  'Menos grupo de WhatsApp y más partida.',
  'Nadie quiere empezar. Empieza tú.',
  'Prometido: cinco minutos. Realidad: dos horas.',
  'Sin tablero, sin piezas perdidas, sin excusas.',
  'Calienta, que sales.',
  'El wifi ya está. Faltáis vosotros.',
  'No es mala suerte: es que juegas fatal.',
  'Hoy ganas tú. Lo dices siempre.',
  'Venga, que os veo muy callados.'
];
const moments = [
  [t => t.hour >= 6 && t.hour < 12, ['El café en una mano y las cartas en la otra.', '¿Ya despiertos? Pues a jugar.']],
  [t => t.hour >= 14 && t.hour < 17, ['Sobremesa larga, partida corta.', 'La siesta puede esperar.']],
  [t => t.hour >= 20 && t.hour < 23, ['¿Cenar o jugar? Las dos cosas.', 'Quien pierda recoge la mesa.']],
  [t => t.hour >= 23 || t.hour < 5, ['Mañana madrugas. Una más.', 'A estas horas solo se juega en serio.']],
  [t => t.day === 1, ['Es lunes. Hay que compensarlo.']],
  [t => t.day === 5, ['Por fin viernes. ¿Quién reparte?']],
  [t => t.day === 6, ['Sábado. Nadie se acuesta sin ganar una.']],
  [t => t.day === 0, ['Domingo, sofá y revancha.']],
  [t => t.season === 'snow', ['Aparta los polvorones, que saco las cartas.', 'Este año el amigo invisible se decide jugando.']],
  [t => t.season === 'spooky', ['Da más miedo perder contra tu hermano.']]
];
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: true };
// Anchuras de la letra en las que se mide cada palabra; entre medias se calcula.
const widths = [50, 75, 100, 125, 150], leading = .93, tints = 6;

// Un cartel: la frase se parte en líneas y cada una se ensancha o se estrecha hasta llenar el mismo ancho.
export function compose(words, space, width, height, most) {
  const sizes = widths.map((_, at) => (from, to) => {
    let sum = space[at] * (to - from - 1);
    for (let i = from; i < to; i++) sum += words[i][at];
    return sum;
  });
  let best = null;
  function plan(count) {
    const cuts = [];
    (function split(from, left) {
      if (left === 1) return judge([...cuts, words.length]);
      for (let to = from + 1; to <= words.length - left + 1; to++) {
        cuts.push(to);
        split(to, left - 1);
        cuts.pop();
      }
    })(0, count);
  }
  function judge(cuts) {
    const lines = cuts.map((to, i) => [i ? cuts[i - 1] : 0, to]);
    const narrow = Math.max(...lines.map(([from, to]) => sizes[0](from, to)));
    const size = Math.min(width / narrow, height / (lines.length * leading), most);
    // Cuánto le falta a cada línea para llegar al borde aun con la letra más ancha.
    const fill = lines.map(([from, to]) => Math.min(1, sizes[4](from, to) * size / width));
    // Mejor grande, sin líneas cortas y sin tener que apretar mucho la letra.
    const score = size * lines.length ** .35 * (fill.reduce((sum, part) => sum + part ** 2, 0) / lines.length);
    if (!best || score > best.score) best = { score, size, lines };
  }
  for (let count = 1; count <= Math.min(5, words.length); count++) plan(count);
  return { size: best.size, lines: best.lines.map(([from, to]) => {
    const target = width / best.size, at = sizes.map(measure => measure(from, to));
    let stretch = at[4] <= target ? 150 : 50;
    for (let i = 0; i < 4; i++) if (at[i] <= target && at[i + 1] > target) stretch = widths[i] + (target - at[i]) / (at[i + 1] - at[i]) * 25;
    return { from, to, stretch: Math.floor(stretch * 10) / 10 };
  }) };
}

export function greet({ mobile, client, tr }) {
  const title = document.getElementById('welcome-title'), face = document.getElementById('hello-text');
  const season = client?.get('events', true) === false ? null : currentSeason(client)?.id;
  let line = '', tint = Math.floor(Math.random() * tints), turning = false;

  function pick() {
    const now = new Date(), moment = { hour: now.getHours(), day: now.getDay(), season };
    const fitting = moments.filter(([when]) => when(moment)).flatMap(([, lines]) => lines);
    const wins = client?.get('wins') || 0;
    const personal = wins >= 3 ? [tr('{n} victorias ya. Que alguien te pare.').replace('{n}', wins)] : [];
    const pool = [...personal, ...fitting.map(line => tr(line)), ...always.map(line => tr(line))];
    let said = client?.get('said') || [];
    let fresh = pool.filter(line => !said.includes(line));
    if (!fresh.length) { said = said.slice(-1); fresh = pool.filter(line => !said.includes(line)); }
    // Lo que viene a cuento sale antes: una de cada dos veces.
    const timely = fresh.filter(line => pool.indexOf(line) < personal.length + fitting.length);
    const from = timely.length && Math.random() < .5 ? timely : fresh;
    line = from[Math.floor(Math.random() * from.length)];
    client?.set('said', [...said, line].slice(-60));
    tint = (tint + 1 + Math.floor(Math.random() * (tints - 1))) % tints;
  }
  function measure(words) {
    const ruler = document.createElement('span');
    ruler.className = 'hello-ruler';
    ruler.append(...[...words, 'n n', 'nn'].map(word => {
      const part = document.createElement('span');
      part.textContent = word;
      return part;
    }));
    face.append(ruler);
    const table = widths.map(stretch => {
      ruler.style.fontStretch = stretch + '%';
      return [...ruler.children].map(part => part.getBoundingClientRect().width / 100);
    });
    ruler.remove();
    return { words: words.map((_, i) => table.map(row => row[i])), space: table.map(row => row[words.length] - row[words.length + 1]) };
  }
  function draw() {
    const words = line.split(/\s+/), box = getComputedStyle(title);
    const { words: sizes, space } = measure(words), plan = compose(sizes, space, title.clientWidth, title.clientHeight, parseFloat(box.getPropertyValue('--most')) || 999);
    face.style.fontSize = plan.size + 'px';
    title.dataset.tint = tint;
    face.replaceChildren(...plan.lines.flatMap(({ from, to, stretch }, i) => {
      const row = document.createElement('span');
      row.className = 'hello-line';
      row.style.fontStretch = stretch + '%';
      row.textContent = words.slice(from, to).join(' ');
      return i ? [' ', row] : [row];
    }));
  }
  const rows = () => [...face.querySelectorAll('.hello-line')];
  // Las líneas entran estrechas y se estiran hasta su sitio, pasándose un poco.
  function enter() {
    if (still.matches) return;
    rows().forEach((row, i) => {
      const { fontStretch } = row.style;
      row.animate([
        { fontStretch: '50%', opacity: 0, transform: 'translateY(.35em)' },
        { opacity: 1, offset: .4 },
        { fontStretch, opacity: 1, transform: 'none' }
      ], { duration: 620, delay: i * 70, easing: 'cubic-bezier(.2,1.25,.35,1)', fill: 'backwards' });
    });
  }
  function next() {
    pick();
    draw();
    enter();
  }
  face.addEventListener('click', async () => {
    if (turning) return;
    mobile.feedback?.('ah-hit');
    if (still.matches) return next();
    turning = true;
    try {
      await Promise.all(rows().map((row, i) => row.animate([{ opacity: 1, transform: 'none' }, { fontStretch: '50%', opacity: 0, transform: 'translateY(-.3em)' }],
        { duration: 170, delay: i * 25, easing: 'ease-in', fill: 'forwards' }).finished));
    } catch { /* Se ha ido a otra página a medias. */ }
    turning = false;
    next();
  });
  pick();
  draw();
  // La letra puede llegar después de la primera medida, y la ventana cambiar de tamaño.
  let width = title.clientWidth;
  void document.fonts?.load('900 40px Anybody').then(draw).catch(() => {});
  new ResizeObserver(() => {
    if (title.clientWidth === width) return;
    width = title.clientWidth;
    requestAnimationFrame(draw);
  }).observe(title);
  return { next };
}
