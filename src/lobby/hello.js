// La portada recibe con una carta: una frase, un dibujo que viene a cuento y un color. Sabe qué hora y qué día es, y no repite
// hasta haberlas dicho todas. Cambia al tocarla y cada vez que se entra.
import { season as currentSeason } from '../seasons.js';
import { scenes } from './hello-art.js';

const always = [
  ['dish', 'Quien pierda, friega los platos.'],
  ['clock', 'Una partida rápida. Sí, claro.'],
  ['cards', 'La última y nos vamos. La penúltima, vaya.'],
  ['trophy', 'Aquí se viene a ganar. O a reírse del que gana.'],
  ['cards', 'Alguien va a hacer trampas. Mira a tu derecha.'],
  ['heart', 'Las amistades aguantan. Casi todas.'],
  ['dice', 'Tu cuñado también puede perder.'],
  ['bubble', 'Menos grupo de WhatsApp y más partida.'],
  ['dice', 'Nadie quiere empezar. Empieza tú.'],
  ['clock', 'Prometido: cinco minutos. Realidad: dos horas.'],
  ['phone', 'Sin tablero, sin piezas perdidas, sin excusas.'],
  ['flame', 'Calienta, que sales.'],
  ['phone', 'El wifi ya está. Faltáis vosotros.'],
  ['clover', 'No es mala suerte: es que juegas fatal.'],
  ['trophy', 'Hoy ganas tú. Lo dices siempre.'],
  ['bubble', 'Venga, que os veo muy callados.']
];
const moments = [
  [t => t.hour >= 6 && t.hour < 12, [['coffee', 'El café en una mano y las cartas en la otra.'], ['coffee', '¿Ya despiertos? Pues a jugar.']]],
  [t => t.hour >= 14 && t.hour < 17, [['coffee', 'Sobremesa larga, partida corta.'], ['sofa', 'La siesta puede esperar.']]],
  [t => t.hour >= 20 && t.hour < 23, [['pizza', '¿Cenar o jugar? Las dos cosas.'], ['dish', 'Quien pierda recoge la mesa.']]],
  [t => t.hour >= 23 || t.hour < 5, [['moon', 'Mañana madrugas. Una más.'], ['moon', 'A estas horas solo se juega en serio.']]],
  [t => t.day === 1, [['dice', 'Es lunes. Hay que compensarlo.']]],
  [t => t.day === 5, [['party', 'Por fin viernes. ¿Quién reparte?']]],
  [t => t.day === 6, [['party', 'Sábado. Nadie se acuesta sin ganar una.']]],
  [t => t.day === 0, [['sofa', 'Domingo, sofá y revancha.']]],
  [t => t.season === 'snow', [['gift', 'Aparta los polvorones, que saco las cartas.'], ['gift', 'Este año el amigo invisible se decide jugando.']]],
  [t => t.season === 'spooky', [['pumpkin', 'Da más miedo perder contra tu hermano.']]]
];
const still = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)') ?? { matches: true };
// La letra va ancha y cada línea se estira un poco más, hasta donde llega la más larga.
const leading = 1.02, narrow = 102, broad = 136, smallest = 16;

// Reparte las palabras en líneas con la letra más grande que quepa. El texto va abajo a la izquierda y el dibujo arriba a la
// derecha: las líneas que quedan a la altura del dibujo tienen menos sitio.
export function compose(words, space, { width, height, art, most, pauses = [] }) {
  const wide = (from, to) => words.slice(from, to).reduce((sum, word) => sum + word, space * (to - from - 1));
  const splits = count => {
    const found = [];
    (function split(cuts, from, left) {
      if (left === 1) return found.push([...cuts, words.length]);
      for (let to = from + 1; to <= words.length - left + 1; to++) split([...cuts, to], to, left - 1);
    })([], 0, count);
    return found.map(cuts => cuts.map((to, i) => [i ? cuts[i - 1] : 0, to]));
  };
  const options = Array.from({ length: Math.min(5, words.length) }, (_, i) => splits(i + 1)).flat();
  const fits = (lines, size) => {
    if (lines.length * leading * size > height) return null;
    const rows = lines.map(([from, to], i) => {
      const top = height - (lines.length - i) * leading * size;
      return { from, to, long: wide(from, to) * size, room: top < art.bottom ? width - art.width : width };
    });
    return rows.every(({ long, room }) => long <= room) ? rows : null;
  };
  // Cortar tras un punto o una coma suena bien; dejar la primera palabra de la frase siguiente colgando, no.
  const rhythm = lines => lines.slice(0, -1).reduce((sum, [from, to]) => sum + (pauses[to - 1] ? -.12 : pauses[to - 2] && to - 2 >= from ? .5 : 0), 0);
  // Mejor un poco más pequeña que dejar una palabra suelta en su línea.
  let best = null, largest = 0;
  for (let size = most; size >= Math.max(smallest, largest * .84); size--) for (const lines of options) {
    const rows = fits(lines, size);
    if (!rows) continue;
    largest ||= size;
    const longest = Math.max(...rows.map(row => row.long)), ragged = rows.reduce((sum, { long }) => sum + (1 - long / longest) ** 2, 0);
    const cost = ragged + rhythm(lines) + 3 * (1 - size / largest);
    if (!best || cost < best.cost) best = { cost, size, lines: rows, longest };
  }
  if (!best) return { size: smallest, lines: options.at(-1).map(([from, to]) => ({ from, to, grow: 1 })) };
  return { size: best.size, lines: best.lines.map(({ from, to, long, room }) => ({ from, to, grow: Math.min(best.longest, room) / long })) };
}

export function greet({ mobile, client, tr }) {
  const card = document.getElementById('hello-card'), text = document.getElementById('hello-text'), art = card.querySelector('.hello-art');
  const season = client?.get('events', true) === false ? null : currentSeason(client)?.id;
  let scene, line = '', turning = false;

  function pick() {
    const now = new Date(), moment = { hour: now.getHours(), day: now.getDay(), season };
    const timely = moments.filter(([when]) => when(moment)).flatMap(([, lines]) => lines);
    const wins = client?.get('wins') || 0;
    if (wins >= 3) timely.unshift(['trophy', '{n} victorias ya. Que alguien te pare.']);
    const say = ([scene, line]) => ({ scene, line: tr(line).replace('{n}', wins) });
    const near = timely.map(say), pool = [...near, ...always.map(say)];
    let said = client?.get('said') || [];
    let fresh = pool.filter(item => !said.includes(item.line));
    if (!fresh.length) { said = said.slice(-1); fresh = pool.filter(item => !said.includes(item.line)); }
    // Otro dibujo que el de antes, si puede ser; y lo que viene a cuento sale una de cada dos veces.
    const other = fresh.filter(item => item.scene !== scene), from = other.length ? other : fresh, now2 = from.filter(item => near.includes(item));
    const list = now2.length && Math.random() < .5 ? now2 : from;
    ({ scene, line } = list[Math.floor(Math.random() * list.length)]);
    client?.set('said', [...said, line].slice(-60));
  }
  function measure(words, width) {
    const ruler = document.createElement('span');
    ruler.className = 'hello-ruler';
    ruler.style.fontStretch = width + '%';
    ruler.append(...[...words, 'n n', 'nn'].map(word => {
      const part = document.createElement('span');
      part.textContent = word;
      return part;
    }));
    text.append(ruler);
    const sizes = [...ruler.children].map(part => part.offsetWidth / 100);
    ruler.remove();
    return { words: sizes.slice(0, -2), space: sizes.at(-2) - sizes.at(-1) };
  }
  function fit() {
    const words = line.split(/\s+/), { words: sizes, space } = measure(words, narrow), broadest = measure(words, broad), style = getComputedStyle(text);
    const [top, right, bottom, left] = ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(style['padding' + side]));
    const plan = compose(sizes, space, {
      width: text.clientWidth - left - right, height: text.clientHeight - top - bottom, most: parseFloat(style.getPropertyValue('--most')) || 48,
      pauses: words.map(word => /[.,:?!]$/.test(word)),
      art: { width: Math.max(0, text.clientWidth - right - art.offsetLeft), bottom: art.offsetTop + art.offsetHeight * .96 - top }
    });
    text.style.fontSize = plan.size + 'px';
    text.replaceChildren(...plan.lines.flatMap(({ from, to, grow }, i) => {
      const row = document.createElement('span'), long = (all, gap) => all.slice(from, to).reduce((sum, word) => sum + word, gap * (to - from - 1));
      // Cuánto crece esta línea de la letra estrecha a la ancha; entre medias, casi en línea recta.
      const reach = long(broadest.words, broadest.space) / long(sizes, space);
      row.className = 'hello-line';
      row.style.fontStretch = (narrow + (broad - narrow) * Math.max(0, Math.min(1, (grow * .985 - 1) / (reach - 1)))).toFixed(1) + '%';
      row.textContent = words.slice(from, to).join(' ');
      return i ? [' ', row] : [row];
    }));
  }
  function draw() {
    const [tone, drawing] = scenes[scene];
    art.innerHTML = '<svg viewBox="0 0 240 240">' + drawing + '</svg>';
    fit();
    return tone;
  }
  const rows = () => [...text.querySelectorAll('.hello-line')];
  // Las líneas entran estrechas y se estiran hasta su sitio, pasándose un poco; el dibujo llega girando.
  function enter() {
    if (still.matches) return;
    rows().forEach((row, i) => row.animate([
      { fontStretch: '50%', opacity: 0, transform: 'translateY(.45em)' },
      { opacity: 1, offset: .4 },
      { fontStretch: row.style.fontStretch, opacity: 1, transform: 'none' }
    ], { duration: 620, delay: 60 + i * 70, easing: 'cubic-bezier(.2,1.25,.35,1)', fill: 'backwards' }));
    art.animate([{ opacity: 0, transform: 'scale(.3) rotate(-50deg)' }, { opacity: 1, offset: .35 }, { opacity: 1, transform: 'none' }],
      { duration: 720, easing: 'cubic-bezier(.2,1.35,.35,1)', fill: 'backwards' });
  }
  // El color nuevo se extiende desde donde se ha tocado.
  function paint(tone, at) {
    const old = [...card.querySelectorAll('.hello-paint')], next = document.createElement('span');
    next.className = 'hello-paint';
    next.dataset.tone = tone;
    if (!old.length || still.matches) {
      old.forEach(layer => layer.remove());
      return card.prepend(next);
    }
    old.at(-1).after(next);
    const reach = Math.hypot(Math.max(at.x, card.offsetWidth - at.x), Math.max(at.y, card.offsetHeight - at.y));
    next.animate([{ clipPath: `circle(0 at ${at.x}px ${at.y}px)` }, { clipPath: `circle(${reach}px at ${at.x}px ${at.y}px)` }], { duration: 520, easing: 'cubic-bezier(.3,.1,.2,1)' })
      .finished.then(() => old.forEach(layer => layer.remove())).catch(() => {});
  }
  function next(at = { x: card.offsetWidth, y: 0 }) {
    pick();
    paint(draw(), at);
    enter();
  }
  card.addEventListener('click', async event => {
    if (turning) return;
    mobile.feedback?.('ah-hit');
    // Con el teclado no hay punto: sale del centro.
    const box = card.getBoundingClientRect(), at = event.detail ? { x: event.clientX - box.left, y: event.clientY - box.top } : { x: box.width / 2, y: box.height / 2 };
    if (still.matches) return next(at);
    turning = true;
    try {
      await Promise.all([
        ...rows().map((row, i) => row.animate([{ opacity: 1, transform: 'none' }, { fontStretch: '50%', opacity: 0, transform: 'translateY(-.35em)' }],
          { duration: 170, delay: i * 25, easing: 'ease-in', fill: 'forwards' }).finished),
        art.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'scale(.5) rotate(40deg)' }], { duration: 190, easing: 'ease-in', fill: 'forwards' }).finished
      ]);
    } catch { /* Se ha ido a otra página a medias. */ }
    for (const run of art.getAnimations()) run.cancel();
    turning = false;
    next(at);
  });
  pick();
  paint(draw());
  // La letra puede llegar después de la primera medida, y la ventana cambiar de tamaño.
  let width = card.clientWidth;
  if (!document.fonts?.check?.('900 40px Anybody')) void document.fonts?.load('900 40px Anybody').then(fit).catch(() => {});
  new ResizeObserver(() => {
    if (card.clientWidth === width) return;
    width = card.clientWidth;
    requestAnimationFrame(fit);
  }).observe(card);
  return { next: () => next() };
}
