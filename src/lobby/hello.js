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
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function greet({ mobile, client, tr }) {
  const title = document.getElementById('welcome-title'), again = document.getElementById('hello-next');
  const season = client?.get('events', true) === false ? null : currentSeason(client)?.id;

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
  // La frase nueva empuja a la anterior; el botón solo gira.
  async function change() {
    mobile.feedback?.('ah-hit');
    if (still.matches) return next();
    again.querySelector('svg').animate([{ rotate: '0deg' }, { rotate: '360deg' }], { duration: 520, easing: 'cubic-bezier(.3,.7,.2,1)' });
    for (const motion of title.getAnimations()) motion.cancel();
    try { await title.animate([{ opacity: 1, transform: 'none' }, { opacity: 0, transform: 'translateY(-10px)' }], { duration: 120, easing: 'ease-in' }).finished; } catch { return; }
    next();
    title.animate([{ opacity: 0, transform: 'translateY(12px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
  again.addEventListener('click', change);
}
