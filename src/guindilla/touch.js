// Tocar una carta la echa, arrastrarla hasta la olla también, y dejarla pulsada explica qué hace.
const holdMs = 380;

export function handle(item, { root, target, drop, explain }) {
  let drag = null, timer;
  function stop() {
    clearTimeout(timer);
    if (!drag) return;
    if (drag.held) explain(false);
    drag.ghost?.remove();
    target.classList.remove('receiving');
    drag = null;
  }
  const reached = y => y < item.parentElement.getBoundingClientRect().top - 12;
  // Soltar sobre el botón capturado también genera un clic: no debe contar como otra jugada.
  function swallow() {
    const block = click => { click.stopImmediatePropagation(); click.preventDefault(); };
    item.addEventListener('click', block, { capture: true, once: true });
    setTimeout(() => item.removeEventListener('click', block, true), 0);
  }

  item.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null, held: false };
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!drag || drag.ghost) return;
      drag.held = true;
      explain(true);
    }, holdMs);
    if (item.getAttribute('aria-disabled') !== 'true') item.setPointerCapture(event.pointerId);
  });
  item.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.ghost) {
      if (Math.hypot(event.clientX - drag.x, event.clientY - drag.y) > 9) clearTimeout(timer);
      if (item.getAttribute('aria-disabled') === 'true' || Math.abs(event.clientY - drag.y) < 9) return;
      if (drag.held) explain(drag.held = false);
      const box = item.getBoundingClientRect();
      drag.ghost = item.firstElementChild.cloneNode(true);
      drag.ghost.classList.add('gd-ghost');
      drag.ghost.style.width = item.offsetWidth + 'px';
      drag.offset = { x: drag.x - box.x, y: drag.y - box.y };
      root.append(drag.ghost);
    }
    drag.ghost.style.transform = `translate(${event.clientX - drag.offset.x}px,${event.clientY - drag.offset.y}px) rotate(4deg)`;
    target.classList.toggle('receiving', reached(event.clientY));
  });
  item.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const { ghost, held } = drag, at = ghost?.getBoundingClientRect();
    stop();
    if (!ghost && !held) return;
    swallow();
    if (ghost && reached(event.clientY)) drop(at);
  });
  item.addEventListener('pointercancel', stop);
  item.addEventListener('lostpointercapture', stop);
  item.addEventListener('contextmenu', event => event.preventDefault());
}
