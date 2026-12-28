// La lista de juegos: uno distinto cada día sale destacado y, si nadie se decide, se elige al azar.
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function createMenu({ mobile, tr, open }) {
  const $ = id => document.getElementById(id);
  const dialog = $('pick-dialog'), reel = $('pick-reel'), play = $('pick-play');
  let games = [], picked = null;

  function spin() {
    const pool = games.filter(game => game !== picked);
    picked = pool[Math.floor(Math.random() * pool.length)];
    const passing = still.matches ? [] : Array.from({ length: 11 }, (_, i) => games[(i * 5 + games.indexOf(picked) + 1) % games.length]);
    reel.replaceChildren(...[...passing, picked].map(game => {
      const face = game.node.querySelector('.game-face').cloneNode(true), item = document.createElement('div');
      for (const node of face.querySelectorAll('[id]')) if (!node.closest('.art')) node.removeAttribute('id');
      face.querySelector('.play').remove();
      item.className = 'game ' + game.id + (game.node.classList.contains('party-preview') ? ' party-preview' : '');
      item.append(face);
      return item;
    }));
    play.disabled = !!passing.length;
    if (!passing.length) return;
    mobile.feedback?.('deal');
    const run = reel.animate([{ transform: 'none' }, { transform: `translateY(${-100 * passing.length / (passing.length + 1)}%)` }], { duration: 1500, easing: 'cubic-bezier(.12,.75,.15,1)', fill: 'both' });
    run.finished.then(() => {
      reel.replaceChildren(reel.lastElementChild);
      run.cancel();
      play.disabled = false;
      play.focus({ preventScroll: true });
      mobile.feedback?.('unlock');
    }).catch(() => {});
  }
  $('pick').addEventListener('click', () => { dialog.showModal(); spin(); });
  $('pick-again').addEventListener('click', spin);
  play.addEventListener('click', () => { dialog.close(); open(picked.node); });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { for (const run of reel.getAnimations()) run.cancel(); reel.replaceChildren(); });

  return {
    // Las tarjetas visibles, en el orden que haya puesto la administración.
    show(cards) {
      games = cards.map(node => ({ node, id: node.querySelector('[data-game]').dataset.game }));
      $('pick').hidden = games.length < 2;
      const days = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
      const candidates = games.filter(game => game.id !== 'frases').sort((a, b) => a.id < b.id ? -1 : 1);
      const today = candidates[days * 7 % candidates.length];
      for (const game of games) game.node.classList.toggle('is-today', game === today);
      if (today) today.node.querySelector('.content').dataset.today = tr('El de hoy');
    }
  };
}
