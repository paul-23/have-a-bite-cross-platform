// La portada recibe con una carta: una frase, un dibujo que viene a cuento y un color. Sabe qué hora y qué día es, y no repite
// hasta haberlas dicho todas. Cambia al tocarla y cada vez que se entra.
import { season as currentSeason } from '../seasons.js';
import { scene as stage } from './hello-art.js';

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
  ['weight', 'Calienta, que sales.'],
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
// Anchuras a las que se miden las palabras. Entre dos medidas, la letra crece en línea recta.
const widths = [50, 75, 100, 125, 150], leading = .9;

// El cartel: la frase ocupa todo el hueco. Cada línea se estira o se aprieta hasta el borde, y el dibujo se queda con una esquina
// de la derecha, la de arriba o la de abajo, tan ancho como haga falta para que las líneas de su izquierda cuadren.
export function compose(words, space, { width, height, most, gap = 12, pauses = [] }) {
  const long = (from, to, at) => words.slice(from, to).reduce((sum, word) => sum + word[at], space[at] * (to - from - 1));
  const stretchTo = (at, target) => {
    if (at[0] >= target) return 50 * target / at[0];
    for (let i = 0; i < 4; i++) if (at[i + 1] >= target) return widths[i] + (target - at[i]) / (at[i + 1] - at[i]) * 25;
    return 150 * target / at[4];
  };
  const memo = new Map(), sizes = (from, to) => {
    const key = from * 32 + to;
    if (!memo.has(key)) memo.set(key, widths.map((_, at) => long(from, to, at)));
    return memo.get(key);
  };
  let best = null;
  function judge(cuts) {
    const count = cuts.length, lines = cuts.map((to, i) => sizes(i ? cuts[i - 1] : 0, to));
    // Una pausa al final de la línea suena bien; la primera palabra de la frase siguiente colgando, no.
    const rhythm = cuts.slice(0, -1).reduce((sum, to, i) => sum + (pauses[to - 1] ? -.05 : pauses[to - 2] && to - 2 >= (i ? cuts[i - 1] : 0) ? .25 : 0), 0);
    for (const full of [1, .94, .88, .82, .75, .68]) {
      // Aunque lo demás saliera perfecto, ya no ganaría: a otro reparto.
      if (best && (1 - full) * 2.6 + rhythm >= best.cost) return;
      // Si la letra no llega a llenar el alto, las líneas se separan un poco y lo llenan igual.
      const size = Math.min(most, height / (count * leading)) * full, pitch = count > 1 ? (height - leading * size) / (count - 1) : 0;
      for (let beside = 1; beside <= count; beside++) {
        const tall = beside === count ? height : height - (count - beside) * pitch;
        if (tall < height * .4) continue;
        for (let share = .78; share <= 1.3; share += .13) {
          const art = Math.min(tall * share, width * .5), drawn = Math.min(art, tall);
          for (const low of beside < count ? [false, true] : [false]) {
            const stretches = lines.map((at, i) => stretchTo(at, ((low ? i >= count - beside : i < beside) ? width - art - gap : width) / size));
            if (stretches.some(value => value < 58)) continue;
            // El precio: lo que sobra por no poder estirar más, lo desigual que queda el conjunto y lo que se aleja de la letra ancha de la casa.
            const short = stretches.reduce((sum, value) => sum + Math.max(0, value / 150 - 1), 0) / count;
            const kept = stretches.map(value => Math.min(150, value)), mean = kept.reduce((sum, value) => sum + value, 0) / count;
            const uneven = kept.reduce((sum, value) => sum + ((value - mean) / 100) ** 2, 0) / count;
            const cost = short * 3 + uneven * 2.2 + ((mean - 108) / 100) ** 2 + (1 - full) * 2.6 + (.62 - Math.min(.62, drawn / height)) * .9 + rhythm + Math.max(0, pitch / size / leading - 1.06) * 2;
            if (!best || cost < best.cost) best = { cost, size, art: { width: art, height: tall, low }, lines: cuts.map((to, i) => ({ from: i ? cuts[i - 1] : 0, to, stretch: Math.floor(kept[i] * 10) / 10 })) };
          }
        }
      }
    }
  }
  (function split(cuts, from) {
    if (from === words.length) return judge(cuts);
    if (cuts.length === 5) return;
    for (let to = from + 1; to <= words.length; to++) if (cuts.length < 4 || to === words.length) split([...cuts, to], to);
  })([], 0);
  // Una palabra larguísima en un hueco mínimo: se aprieta lo que haga falta.
  return best ?? { size: Math.min(most, height / leading, width / long(0, words.length, 0)), art: { width: 0, height: 0 }, lines: [{ from: 0, to: words.length, stretch: 50 }] };
}

export function greet({ mobile, client, tr }) {
  const card = document.getElementById('hello-card'), text = document.getElementById('hello-text'), art = card.querySelector('.hello-art');
  const actions = document.querySelector('.hello-actions'), shines = [...actions.children];
  const season = client?.get('events', true) === false ? null : currentSeason(client)?.id;
  let scene, line = '', turning = false, paper = '', tint = '';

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
  function measure(words) {
    const ruler = document.createElement('span');
    ruler.className = 'hello-ruler';
    ruler.append(...[...words, 'n n', 'nn'].map(word => {
      const part = document.createElement('span');
      part.textContent = word;
      return part;
    }));
    text.append(ruler);
    const table = widths.map(stretch => {
      ruler.style.fontStretch = stretch + '%';
      return [...ruler.children].map(part => part.offsetWidth / 100);
    });
    ruler.remove();
    return { words: words.map((_, i) => table.map(row => row[i])), space: table.map(row => row[words.length] - row[words.length + 1]) };
  }
  function fit() {
    const words = line.split(/\s+/), { words: sizes, space } = measure(words), style = getComputedStyle(text);
    const [top, right, bottom, left] = ['Top', 'Right', 'Bottom', 'Left'].map(side => parseFloat(style['padding' + side]));
    const plan = compose(sizes, space, {
      width: text.clientWidth - left - right, height: text.clientHeight - top - bottom, most: parseFloat(style.getPropertyValue('--most')) || 999,
      gap: parseFloat(style.getPropertyValue('--gap')) || 12, pauses: words.map(word => /[.,:?!]$/.test(word))
    });
    text.style.fontSize = plan.size + 'px';
    Object.assign(art.style, { width: plan.art.width + 'px', height: plan.art.height + 'px' });
    art.classList.toggle('is-low', !!plan.art.low);
    text.replaceChildren(...plan.lines.flatMap(({ from, to, stretch }, i) => {
      const row = document.createElement('span');
      row.className = 'hello-line';
      row.style.fontStretch = stretch + '%';
      row.textContent = words.slice(from, to).join(' ');
      return i ? [' ', row] : [row];
    }));
    reflect();
  }
  // Los botones de debajo son de cristal: el cartel que tienen encima se dobla en su canto, del revés y apretado. Cada uno enseña
  // su trozo; el centro queda limpio para que se lea.
  function reflect() {
    actions.style.setProperty('--card', card.offsetHeight + 'px');
    actions.style.setProperty('--tint', tint);
    for (const button of shines) {
      const old = button.querySelectorAll('.hello-mirror'), mirror = document.createElement('span'), copy = document.createElement('span'), letters = text.cloneNode(true);
      mirror.className = 'hello-mirror';
      mirror.setAttribute('aria-hidden', 'true');
      copy.style.background = paper;
      copy.style.color = card.style.color;
      letters.removeAttribute('id');
      copy.append(letters, art.cloneNode(true));
      mirror.append(copy);
      if (!old.length || still.matches) {
        old.forEach(layer => layer.remove());
        button.prepend(mirror);
        continue;
      }
      old[old.length - 1].after(mirror);
      mirror.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 420, easing: 'ease' }).finished.then(() => old.forEach(layer => layer.remove())).catch(() => {});
    }
  }
  function draw() {
    const { pen, drawing, ...look } = stage(scene);
    ({ paper, tint } = look);
    card.style.color = pen;
    art.innerHTML = drawing;
    fit();
    return paper;
  }
  const rows = () => [...text.querySelectorAll('.hello-line')];
  // Las líneas entran estrechas y se estiran hasta su sitio, pasándose un poco; el dibujo llega girando. Al abrir la app, con todo lo
  // demás cargando, se estira el dibujo de la letra y no la letra (`light`): se ve igual y no hay que recomponerla en cada cuadro.
  function enter(wait = 0, light = false) {
    if (still.matches) return;
    rows().forEach((row, i) => row.animate([
      light ? { opacity: 0, transform: `translateY(.45em) scaleX(${50 / parseFloat(row.style.fontStretch)})` } : { fontStretch: '50%', opacity: 0, transform: 'translateY(.45em)' },
      { opacity: 1, offset: .4 },
      light ? { opacity: 1, transform: 'translateY(0) scaleX(1)' } : { fontStretch: row.style.fontStretch, opacity: 1, transform: 'none' }
    ], { duration: 620, delay: wait + 60 + i * 70, easing: 'cubic-bezier(.2,1.25,.35,1)', fill: 'backwards' }));
    art.animate([{ opacity: 0, transform: 'scale(.3) rotate(-50deg)' }, { opacity: 1, offset: .35 }, { opacity: 1, transform: 'none' }],
      { duration: 720, delay: wait, easing: 'cubic-bezier(.2,1.35,.35,1)', fill: 'backwards' });
  }
  // El color nuevo se extiende desde donde se ha tocado.
  function paint(paper, at) {
    const old = [...card.querySelectorAll('.hello-paint')], next = document.createElement('span');
    next.className = 'hello-paint';
    next.style.background = paper;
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
  return { next: () => next(), enter };
}
