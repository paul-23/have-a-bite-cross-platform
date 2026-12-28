// El nacho recibe con una frase distinta cada vez. Sabe qué hora y qué día es, y no repite hasta haberlas dicho todas.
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
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function greet({ mobile, client, tr }) {
  const title = document.getElementById('welcome-title'), nacho = document.getElementById('nacho'), pupils = nacho.querySelector('.nacho-look');
  const season = client?.get('events', true) === false ? null : currentSeason(client)?.id;
  nacho.dataset.season = season || '';

  function next() {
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
    const line = from[Math.floor(Math.random() * from.length)];
    client?.set('said', [...said, line].slice(-60));
    title.textContent = line;
  }
  next();
  nacho.addEventListener('click', () => {
    next();
    mobile.feedback?.('ah-hit');
    if (still.matches) return;
    title.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
    nacho.classList.remove('is-hopping');
    void nacho.offsetWidth;
    nacho.classList.add('is-hopping');
  });
  nacho.addEventListener('animationend', event => { if (event.animationName === 'nacho-hop') nacho.classList.remove('is-hopping'); });

  // Mira hacia donde se mueve el ratón o se acaba de tocar.
  let frame, at;
  const look = event => {
    at = event;
    frame ??= requestAnimationFrame(() => {
      frame = null;
      const box = nacho.getBoundingClientRect();
      if (box.bottom < 0) return;
      const dx = at.clientX - box.left - box.width / 2, dy = at.clientY - box.top - box.height / 2, far = Math.hypot(dx, dy) || 1, reach = Math.min(1, far / 160);
      pupils.style.transform = `translate(${(dx / far * 6 * reach).toFixed(1)}px, ${(dy / far * 6 * reach).toFixed(1)}px)`;
    });
  };
  if (!still.matches) for (const name of ['pointermove', 'pointerdown']) addEventListener(name, look, { passive: true });
}
