// La lista de juegos: uno distinto cada día sale destacado y, si nadie se decide, se elige al azar.
import { todaysGame } from './today.js';

const still = matchMedia('(prefers-reduced-motion: reduce)');
// Cartas del tambor.
const slots = 9;

export function createMenu({ mobile, tr, open }) {
  const $ = id => document.getElementById(id);
  const dialog = $('pick-dialog'), reel = $('pick-reel'), play = $('pick-play');
  let games = [], picked = null, frame, cheer;

  function faceOf(game) {
    const face = game.node.querySelector('.game-face').cloneNode(true), item = document.createElement('div');
    for (const node of face.querySelectorAll('[id]')) if (!node.closest('.art')) node.removeAttribute('id');
    face.querySelector('.play').remove();
    item.className = 'game ' + game.id + (game.node.classList.contains('party-preview') ? ' party-preview' : '');
    item.append(face);
    return item;
  }
  // Las cartas forman un tambor visto de frente. La posición de cada una se calcula aquí, sin depender de las capas 3D del
  // navegador: las que dan la espalda se quitan, las de los lados se van de canto y la elegida acaba dando un paso adelante.
  function pose(cards, angle, front) {
    const radius = cards[0].offsetWidth * 1.46;
    cards.forEach((card, i) => {
      const turn = i * 360 / slots + angle, facing = Math.cos(turn * Math.PI / 180), chosen = i === 0;
      card.style.visibility = facing > .06 ? 'visible' : 'hidden';
      if (facing <= .06) return;
      card.style.zIndex = Math.round(facing * 100);
      card.style.opacity = chosen ? Math.max(front, .3 + .7 * facing) : (.3 + .7 * facing) * (1 - .6 * front);
      card.style.transform = `perspective(760px) translateZ(${-radius}px) rotateY(${turn}deg) translateZ(${radius}px) scale(${chosen ? 1 + .18 * front : 1})`;
    });
  }
  function halt() {
    cancelAnimationFrame(frame);
    reel.replaceChildren();
  }
  function spin() {
    const pool = games.filter(game => game !== picked);
    picked = pool[Math.floor(Math.random() * pool.length)];
    halt();
    const first = games.indexOf(picked);
    // Con pocos juegos la elegida podría repetirse: solo sale en su sitio.
    const cards = Array.from({ length: still.matches ? 1 : slots }, (_, i) => {
      const game = games[(first + i * 5) % games.length];
      return faceOf(i && game === picked ? games[(first + i) % games.length] : game);
    });
    cards[0].classList.add('is-picked');
    reel.append(...cards);
    if (still.matches) { play.disabled = false; return; }
    play.disabled = true;
    mobile.feedback?.('deal');
    // Dos vueltas y media que se van frenando; se pasa un pelo y vuelve, como una ruleta de verdad.
    const start = performance.now(), brake = 1950, back = 330, step = 420;
    const smooth = value => value * value * (3 - 2 * value);
    const move = now => {
      const time = Math.max(0, now - start), left = Math.max(0, time - brake - back);
      const angle = time < brake ? 907 * (1 - time / brake) ** 3 - 7 : -7 * (1 - smooth(Math.min(1, (time - brake) / back)));
      const forward = Math.min(1, left / step);
      pose(cards, angle, 1 - (1 - forward) ** 3);
      if (forward < 1) { frame = requestAnimationFrame(move); return; }
      play.disabled = false;
      play.focus({ preventScroll: true });
    };
    pose(cards, 900, 0);
    frame = requestAnimationFrame(move);
    clearTimeout(cheer);
    cheer = setTimeout(() => { if (dialog.open) mobile.feedback?.('unlock'); }, brake + back);
  }
  $('pick').addEventListener('click', () => { dialog.showModal(); spin(); });
  $('pick-again').addEventListener('click', spin);
  play.addEventListener('click', () => { dialog.close(); open(picked.node); });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { clearTimeout(cheer); halt(); });

  return {
    // Las tarjetas visibles, en el orden que haya puesto la administración.
    show(cards, chosen) {
      games = cards.map(node => ({ node, id: node.querySelector('[data-game]').dataset.game }));
      $('pick').hidden = games.length < 2;
      const id = todaysGame(games.map(game => game.id), chosen), today = games.find(game => game.id === id);
      for (const game of games) game.node.classList.toggle('is-today', game === today);
      if (today) today.node.querySelector('.content').dataset.today = tr('El de hoy');
    }
  };
}
