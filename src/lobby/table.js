// La mesa del lobby: pregunta cuántos sois y qué os apetece, reparte una mano con lo que encaja y recuerda qué juegos
// habéis probado. Las cartas de la mano son copias de las de la carta completa, así que solo hay una fuente de datos.
import { gameMoods, moods } from './moods.js';

const handSize = 5, seats = 12;
const still = matchMedia('(prefers-reduced-motion: reduce)');
const spring = CSS.supports('animation-timing-function', 'linear(0, 1)')
  ? 'linear(0, .009, .035 2.1%, .141, .281 6.7%, .723 12.9%, .938 16.7%, 1.017, 1.077, 1.121, 1.149 24.3%, 1.159, 1.163, 1.161, 1.154 29.9%, 1.129 32.8%, 1.051 39.6%, 1.017 43.1%, .991, .977 51%, .974 53.8%, .975 57.1%, .997 69.8%, 1.003 76.9%, 1)'
  : 'cubic-bezier(.2, 1.3, .4, 1)';

export function createTable({ mobile, client, tr, open }) {
  const $ = id => document.getElementById(id);
  const hand = $('hand'), tray = $('ask-tray'), count = $('ask-count'), mood = $('ask-mood');
  const saved = client?.get('plan') || {};
  const plan = { people: Number.isInteger(saved.people) && saved.people >= 1 && saved.people <= seats ? saved.people : 4, mood: Object.hasOwn(moods, saved.mood ?? '') ? saved.mood : 'any' };
  const faces = new Map();
  let games = [], dealt = [], offset = 0, tasted = new Set(client?.get('tasted') || []);

  const alone = () => Number(plan.people === 1);
  const fits = game => plan.people >= game.min && plan.people <= game.max;
  const suits = game => plan.mood === 'any' || gameMoods[game.id]?.includes(plan.mood);

  // Pregunta
  function paintQuestion() {
    $('ask-lead').textContent = tr(alone() ? 'Soy' : 'Somos');
    $('ask-link').textContent = tr(alone() ? 'y me apetece' : 'y nos apetece');
    count.textContent = plan.people;
    count.setAttribute('aria-label', tr('Cuántos sois: {n}').replace('{n}', plan.people));
    mood.textContent = tr(moods[plan.mood][alone()]);
    mood.setAttribute('aria-label', tr('Qué os apetece: {plan}').replace('{plan}', mood.textContent));
  }
  function closeTray(focus) {
    if (tray.hidden) return;
    const from = tray.dataset.for === 'people' ? count : mood;
    tray.hidden = true;
    from.setAttribute('aria-expanded', 'false');
    if (focus) from.focus({ preventScroll: true });
  }
  function openTray(key) {
    const slot = key === 'people' ? count : mood, again = !tray.hidden && tray.dataset.for === key;
    closeTray();
    if (again) return;
    tray.dataset.for = key;
    tray.setAttribute('aria-label', tr(key === 'people' ? '¿Cuántos sois?' : '¿Qué os apetece?'));
    const options = key === 'people' ? Array.from({ length: seats }, (_, i) => [i + 1, i + 1]) : Object.entries(moods).map(([id, forms]) => [id, tr(forms[alone()])]);
    tray.replaceChildren(...options.map(([value, label], i) => {
      const option = document.createElement('button');
      option.type = 'button';
      option.textContent = label;
      option.style.setProperty('--i', i);
      option.setAttribute('role', 'radio');
      option.setAttribute('aria-checked', String(plan[key] === value));
      option.tabIndex = plan[key] === value ? 0 : -1;
      option.addEventListener('click', () => {
        const changed = plan[key] !== value;
        plan[key] = value;
        client?.set('plan', plan);
        closeTray(true);
        if (!changed) return;
        offset = 0;
        paintQuestion();
        bounce(slot);
        refresh(true);
      });
      return option;
    }));
    tray.hidden = false;
    slot.setAttribute('aria-expanded', 'true');
    tray.querySelector('[aria-checked=true]').focus({ preventScroll: true });
  }
  tray.addEventListener('keydown', event => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
    if (event.key === 'Escape') return closeTray(true);
    if (!step) return;
    event.preventDefault();
    const options = [...tray.children];
    options.at((options.indexOf(document.activeElement) + step) % options.length).focus();
  });
  document.addEventListener('pointerdown', event => { if (!event.target.closest('#ask-tray, #ask-count, #ask-mood')) closeTray(); });
  count.addEventListener('click', () => openTray('people'));
  mood.addEventListener('click', () => openTray('mood'));

  const animate = (node, frames, options) => still.matches ? undefined : node.animate(frames, { easing: spring, fill: 'backwards', ...options });
  const bounce = node => animate(node, [{ scale: .8 }, { scale: 1 }], { duration: 620 });

  // Mano
  function card(game) {
    let item = faces.get(game.id);
    if (item) return item;
    item = document.createElement('li');
    item.className = 'card ' + game.node.className;
    const face = game.node.querySelector('.game-face').cloneNode(true);
    for (const node of face.querySelectorAll('[id]')) if (!node.closest('.art')) node.removeAttribute('id');
    const link = face.querySelector('.play');
    link.removeAttribute('aria-labelledby');
    link.setAttribute('aria-label', tr('Jugar') + ' · ' + game.title);
    open(link);
    item.append(face);
    faces.set(game.id, item);
    return item;
  }
  function deal(animated) {
    const chosen = games.filter(game => fits(game) && suits(game));
    const pool = chosen.length ? chosen : games.filter(fits);
    const size = Math.min(handSize, pool.length);
    const next = Array.from({ length: size }, (_, i) => pool[(offset + i) % pool.length]);
    $('hand-shuffle').hidden = pool.length <= handSize;
    $('hand-title').textContent = !pool.length ? tr('No hay juegos para tanta gente.') : !chosen.length
      ? tr('Con ese plan no hay ninguno, pero estos también valen.')
      : chosen.length === 1 ? tr('Hay 1 juego que encaja') : tr('Hay {n} juegos que encajan').replace('{n}', chosen.length);
    const key = next.map(game => game.id).join();
    if (key === dealt.join()) return;
    dealt = next.map(game => game.id);
    const nodes = next.map(card);
    hand.style.setProperty('--n', size);
    nodes.forEach((node, i) => node.style.setProperty('--i', i));
    hand.replaceChildren(...nodes);
    // En el móvil la mano se desliza: se empieza por la primera carta, con la siguiente asomando.
    // Con más sitio, por la segunda, para que haya cartas a los dos lados.
    hand.scrollLeft = innerWidth >= 600 && size > 2 ? nodes[1].offsetLeft - nodes[0].offsetLeft : 0;
    if (!animated) return;
    nodes.forEach((node, i) => animate(node.firstElementChild, [{ transform: 'translateY(70%) rotate(' + (i - size / 2) * -9 + 'deg) scale(.7)', opacity: 0 }, { opacity: 1, offset: .25 }, { transform: 'none', opacity: 1 }], { duration: 760, delay: i * 55 }));
  }
  $('hand-shuffle').addEventListener('click', event => {
    offset += handSize;
    mobile.feedback?.('deal');
    animate(event.currentTarget.querySelector('svg'), [{ rotate: '0deg' }, { rotate: '180deg' }], { duration: 700 });
    // Primero se recogen las cartas; luego llegan las nuevas.
    const old = [...hand.children].map((node, i, all) => animate(node.firstElementChild, [{ transform: 'none', opacity: 1 }, { transform: 'translateY(40%) rotate(' + (i - all.length / 2) * 6 + 'deg) scale(.75)', opacity: 0 }], { duration: 190, delay: i * 18, easing: 'ease-in', fill: 'both' }));
    void Promise.all(old.map(motion => motion?.finished)).catch(() => {}).then(() => {
      deal(true);
      for (const motion of old) motion?.cancel();
    });
  });

  // Carta completa
  function paintMenu() {
    for (const game of games) {
      game.node.classList.toggle('is-off', !fits(game));
      for (const node of [game.node, faces.get(game.id)]) node?.classList.toggle('is-tasted', tasted.has(game.id));
    }
    const done = games.filter(game => tasted.has(game.id)).length;
    $('tasting-text').textContent = !done ? tr('{n} juegos por probar').replace('{n}', games.length)
      : done === games.length ? tr('Los has probado todos') : tr('Has probado {m} de {n}').replace('{m}', done).replace('{n}', games.length);
    $('tasting-bites').replaceChildren(...games.map(game => {
      const bite = document.createElement('i');
      if (tasted.has(game.id)) bite.className = 'is-tasted';
      return bite;
    }));
  }
  function refresh(animated = false) {
    deal(animated);
    paintMenu();
  }
  return {
    // Las tarjetas visibles, en el orden que haya puesto la administración.
    show(cards) {
      const first = !games.length;
      games = cards.map(node => ({ node, id: node.querySelector('[data-game]').dataset.game, title: node.querySelector('h3').textContent, min: Number(node.dataset.min), max: Number(node.dataset.max) }));
      paintQuestion();
      refresh(first);
    },
    taste(ids) {
      const next = new Set([...tasted, ...ids]);
      if (next.size === tasted.size) return;
      tasted = next;
      client?.set('tasted', [...tasted]);
      paintMenu();
    }
  };
}
