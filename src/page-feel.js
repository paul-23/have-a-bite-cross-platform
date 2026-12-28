// Lo que comparten todas las páginas: desplegables que se abren de verdad, el teclado que no tapa lo que se escribe y el
// marco de foco, que solo aparece para quien se mueve con el tabulador.
const still = matchMedia('(prefers-reduced-motion: reduce)');

export function markKeyboardUse(root = document.documentElement) {
  addEventListener('keydown', event => { if (event.key === 'Tab') root.classList.add('hab-keys'); }, true);
  addEventListener('pointerdown', () => root.classList.remove('hab-keys'), true);
}

// Cada <details> crece y encoge hasta su altura. Al cerrar, el contenido se queda hasta que termina de recogerse.
const running = new WeakMap();
function unfold(details) {
  const summary = details.querySelector(':scope > summary'), opening = !details.open || 'closing' in details.dataset;
  const from = details.getBoundingClientRect().height;
  running.get(details)?.cancel();
  delete details.dataset.closing;
  if (opening) details.open = true;
  const style = getComputedStyle(details), edges = ['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth'].reduce((sum, key) => sum + parseFloat(style[key]), 0);
  const to = opening ? details.getBoundingClientRect().height : summary.getBoundingClientRect().height + edges;
  if (!opening) details.dataset.closing = '';
  const time = Math.round(Math.min(420, 200 + Math.abs(to - from) * .35)), easing = 'cubic-bezier(.25,.85,.25,1)';
  details.style.overflow = 'clip';
  const motion = details.animate([{ height: from + 'px' }, { height: to + 'px' }], { duration: time, easing });
  for (const node of details.children) if (node !== summary) node.animate(opening
    ? [{ opacity: 0, transform: 'translateY(-10px)' }, { opacity: 1, transform: 'none' }]
    : [{ opacity: 1 }, { opacity: 0 }], { duration: opening ? time : time * .7, easing, fill: opening ? 'none' : 'forwards' });
  running.set(details, motion);
  motion.finished.then(() => {
    if (!opening) details.open = false;
    delete details.dataset.closing;
    details.style.overflow = '';
    for (const node of details.children) for (const run of node.getAnimations()) if (run.playState === 'finished') run.cancel();
  }).catch(() => {});
}
export function animateDetails() {
  document.addEventListener('click', event => {
    const summary = event.target.closest?.('summary'), details = summary?.parentElement;
    if (!details || details.tagName !== 'DETAILS' || event.defaultPrevented || still.matches || !details.animate) return;
    if (event.target.closest('a, button, input, select') || details.closest('.recovery-grid')) return;
    event.preventDefault();
    unfold(details);
  });
}

// El teclado del móvil tapa la página sin avisar: se mide cuánto y los diálogos y las portadas de los juegos se apartan.
export function followKeyboard(view = window.visualViewport) {
  if (!view) return;
  const root = document.documentElement, field = 'input:not([type=checkbox], [type=radio], [type=range], [type=file]), textarea, [contenteditable=true]';
  let shown = false;
  function reveal(input) {
    const block = input.closest('.hab-door form');
    if (!block) {
      if (input.closest('dialog')) input.scrollIntoView({ block: 'center', behavior: 'instant' });
      return;
    }
    const top = view.offsetTop + 66, bottom = view.offsetTop + view.height - 14, box = block.getBoundingClientRect(), at = input.getBoundingClientRect();
    // El botón de entrar también, siempre que el campo no se salga por arriba.
    const move = Math.min(Math.max(box.bottom - bottom, 0), Math.max(at.top - top, 0));
    if (move < 2) return;
    const pane = document.querySelector('html.hab-ios .hab-screen > main') || document.scrollingElement;
    pane.scrollBy({ top: move, behavior: still.matches ? 'instant' : 'smooth' });
  }
  function update() {
    const input = document.activeElement, below = innerHeight - view.height - view.offsetTop;
    const typing = !!input?.matches?.(field) && view.scale < 1.05 && innerHeight - view.height > 120;
    if (typing || shown) {
      root.classList.toggle('hab-typing', typing);
      root.style.setProperty('--hab-view-top', typing ? Math.max(0, Math.round(view.offsetTop)) + 'px' : '0px');
      root.style.setProperty('--hab-view-bottom', typing ? Math.max(0, Math.round(below)) + 'px' : '0px');
    }
    shown = typing;
    if (typing) reveal(input);
  }
  view.addEventListener('resize', update);
  view.addEventListener('scroll', update);
  // Con el teclado ya abierto, pasar a otro campo no cambia el tamaño.
  addEventListener('focusin', () => setTimeout(update, 60));
  addEventListener('focusout', () => setTimeout(update, 60));
}
