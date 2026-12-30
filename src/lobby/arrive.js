// Al abrir la web o la app, la portada se monta sola: cada pieza da un saltito en su sitio, de arriba abajo, en menos de un segundo.
// Solo la primera vez de cada visita: al volver de un juego todo está ya puesto.
const pop = 'cubic-bezier(.22,1.35,.4,1)';

export function arrive({ mobile, hello, show }) {
  let first = true;
  try {
    first = !sessionStorage.getItem('hab:arrived');
    sessionStorage.setItem('hab:arrived', '1');
  } catch { /* Sin memoria de la visita: se monta igual. */ }
  // look.js destapa la página pasado un rato aunque esto no haya cargado: si ya se ha visto, no se esconde para volver a sacarla.
  const seen = !mobile.isNative && !document.documentElement.classList.contains('hab-wait');
  if (!first || seen || document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches || document.querySelector('dialog[open]') || !document.body.animate) return show();
  const start = () => { stage(hello); show(); };
  // En las apps se prepara detrás del logotipo de arranque y sale cuando este se va.
  if (mobile.isNative) { show(); return void mobile.opening?.then(start); }
  // La frase se mide con su letra: si aún no ha llegado se le da un momento, y si no, se empieza sin ella.
  if (document.fonts?.check?.('900 40px Anybody') !== false) return start();
  void Promise.race([document.fonts.load('900 40px Anybody'), new Promise(resolve => setTimeout(resolve, 250))]).catch(() => {}).then(start);
}

function stage(hello) {
  const enter = (node, delay, { from = .9, rise = 14, time = 420 } = {}) => node?.getClientRects().length && node.animate([
    { opacity: 0, transform: `translateY(${rise}px) scale(${from})` },
    { opacity: 1, offset: .4 },
    { opacity: 1, transform: 'none' }
  ], { duration: time, delay, easing: pop, fill: 'backwards' });
  const $ = id => document.getElementById(id);

  enter(document.querySelector('.lobby-tools'), 0, { from: .8, rise: 0 });
  enter($('hello-card'), 0, { from: .94, rise: 10, time: 460 });
  hello.enter(50, true);
  enter($('open-code'), 130, { from: .84, rise: 8 });
  enter($('share-lobby'), 175, { from: .84, rise: 8 });
  // Las partidas a medias, el reto y el aviso pueden llegar con la configuración, un poco después: los anima styles.css al aparecer.
  document.documentElement.classList.add('hab-arriving');
  setTimeout(() => document.documentElement.classList.remove('hab-arriving'), 1600);
  enter($('games-title'), 270);
  enter($('pick'), 300, { from: .84, rise: 0 });
  // Las cartas salen en diagonal, y solo las que se ven: el resto ya espera puesto.
  const cards = [...document.querySelectorAll('.games > .game')].map(node => ({ node, box: node.getBoundingClientRect() })).filter(({ box }) => box.width && box.top < innerHeight && box.bottom > 0);
  const top = Math.min(...cards.map(({ box }) => box.top)), left = Math.min(...cards.map(({ box }) => box.left));
  for (const { node, box } of cards) {
    const delay = 320 + Math.min(200, Math.round((box.top - top) / box.height) * 65 + Math.round((box.left - left) / box.width) * 40);
    enter(node, delay, { from: .88, rise: 20, time: 460 });
    enter(node.querySelector('.art'), delay + 60, { from: .74, rise: 10, time: 480 });
  }
}
