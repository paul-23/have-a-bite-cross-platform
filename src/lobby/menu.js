// La lista de juegos: se filtra por cuántos sois y qué apetece, uno distinto cada día sale destacado y, si nadie se
// decide, se elige al azar entre los que encajan.
import { gameMoods, moods } from './moods.js';

const most = 8, still = matchMedia('(prefers-reduced-motion: reduce)');
const pawn = '<svg viewBox="0 0 20 24" aria-hidden="true"><path d="M10 .5a5 5 0 0 1 3.3 8.7c0 3.9 1.6 7 4.6 9.4a2.5 2.5 0 0 1-1.6 4.4H3.7a2.5 2.5 0 0 1-1.6-4.4c3-2.4 4.6-5.5 4.6-9.4A5 5 0 0 1 10 .5Z"/></svg>';

export function createMenu({ mobile, tr, open }) {
  const $ = id => document.getElementById(id);
  const people = $('people'), moodList = $('moods'), status = $('menu-status'), dialog = $('pick-dialog'), reel = $('pick-reel');
  let games = [], today = null, picked = null;
  // El filtro dura lo que dure la visita: al volver de un juego sigue puesto, al abrir otro día no esconde nada.
  let plan = { people: 0, mood: 'any' };
  try {
    const saved = JSON.parse(sessionStorage.getItem('hab:plan'));
    if (Number.isInteger(saved?.people) && saved.people >= 0 && saved.people <= most && Object.hasOwn(moods, saved.mood)) plan = saved;
  } catch { /* Sin filtro guardado. */ }

  const fits = game => !plan.people || (plan.people === most ? game.max >= most : plan.people >= game.min && plan.people <= game.max);
  const suits = game => plan.mood === 'any' || !!gameMoods[game.id]?.includes(plan.mood);
  const matching = () => games.filter(game => fits(game) && suits(game));

  function radios(group, options, key) {
    group.replaceChildren(...options.map(([value, content, label]) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.dataset.value = value;
      option.setAttribute('role', 'radio');
      if (label) { option.innerHTML = content; option.setAttribute('aria-label', label); } else option.textContent = content;
      option.addEventListener('click', () => choose(key, value));
      return option;
    }));
    group.addEventListener('keydown', event => {
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (!step) return;
      event.preventDefault();
      const all = [...group.children], next = all.at((all.indexOf(document.activeElement) + step) % all.length);
      next.focus();
      if (String(plan[key]) !== next.dataset.value) next.click();
    });
  }
  function choose(key, value) {
    // Volver a tocar el mismo número lo quita.
    plan = { ...plan, [key]: key === 'people' && plan.people === value ? 0 : value };
    try { sessionStorage.setItem('hab:plan', JSON.stringify(plan)); } catch { /* No se recuerda. */ }
    paint(true);
  }
  radios(people, Array.from({ length: most }, (_, i) => [i + 1, pawn, i + 1 === most ? tr('{n} o más').replace('{n}', most) : String(i + 1)]), 'people');
  radios(moodList, Object.entries(moods).map(([id, label]) => [id, tr(label)]), 'mood');

  function paintControls() {
    [...people.children].forEach((option, i) => {
      const on = plan.people === i + 1;
      option.setAttribute('aria-checked', String(on));
      option.classList.toggle('is-in', i < plan.people);
      option.tabIndex = on || (!plan.people && !i) ? 0 : -1;
    });
    $('people-count').textContent = !plan.people ? tr('Los que sean') : plan.people === most ? most + '+' : plan.people;
    for (const option of moodList.children) {
      const on = option.dataset.value === plan.mood;
      option.setAttribute('aria-checked', String(on));
      option.tabIndex = on ? 0 : -1;
    }
  }
  function paint(animated = false) {
    paintControls();
    const chosen = matching(), filtering = !!plan.people || plan.mood !== 'any';
    const before = animated && !still.matches ? new Map(games.filter(game => !game.node.classList.contains('is-out')).map(game => [game, game.node.getBoundingClientRect()])) : null;
    for (const game of games) {
      game.node.classList.toggle('is-out', !chosen.includes(game));
      game.node.classList.toggle('is-today', game === today && !filtering);
    }
    status.hidden = !filtering;
    status.textContent = !chosen.length ? tr('Con eso no hay ninguno. Prueba otro plan u otro número.') : chosen.length === 1 ? tr('1 juego encaja') : tr('{n} juegos encajan').replace('{n}', chosen.length);
    $('pick').disabled = chosen.length < 2;
    if (!before) return;
    // Cada ficha se desliza a su sitio nuevo; las que llegan aparecen.
    const moves = chosen.map(game => [game, before.get(game), game.node.getBoundingClientRect()]);
    for (const [game, from, to] of moves) {
      if (to.top > innerHeight + 200) continue;
      const frames = from ? [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px)` }, { transform: 'none' }] : [{ opacity: 0, transform: 'scale(.92)' }, { opacity: 1, transform: 'none' }];
      game.node.animate(frames, { duration: 340, easing: 'cubic-bezier(.2,.9,.25,1)' });
    }
  }

  // Elige por mí
  function spin() {
    const chosen = matching(), pool = chosen.filter(game => game !== picked);
    picked = pool[Math.floor(Math.random() * pool.length)];
    const passing = still.matches ? [] : Array.from({ length: 11 }, (_, i) => chosen[(i * 5 + chosen.indexOf(picked) + 1) % chosen.length]);
    reel.replaceChildren(...[...passing, picked].map(game => {
      const face = game.node.querySelector('.game-face').cloneNode(true), item = document.createElement('div');
      for (const node of face.querySelectorAll('[id]')) if (!node.closest('.art')) node.removeAttribute('id');
      face.querySelector('.play').remove();
      item.className = 'game ' + game.id + (game.node.classList.contains('party-preview') ? ' party-preview' : '');
      item.append(face);
      return item;
    }));
    const play = $('pick-play');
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
  $('pick-play').addEventListener('click', () => { dialog.close(); open(picked.node); });
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => { for (const run of reel.getAnimations()) run.cancel(); reel.replaceChildren(); });

  return {
    // Las tarjetas visibles, en el orden que haya puesto la administración.
    show(cards) {
      games = cards.map(node => ({ node, id: node.querySelector('[data-game]').dataset.game, min: Number(node.dataset.min), max: Number(node.dataset.max) }));
      const days = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60_000) / 86_400_000);
      const candidates = [...games].filter(game => game.id !== 'frases').sort((a, b) => a.id < b.id ? -1 : 1);
      today = candidates.length ? candidates[days * 7 % candidates.length] : null;
      if (today) today.node.querySelector('.content').dataset.today = tr('El de hoy');
      paint();
    }
  };
}
