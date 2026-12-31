// Una carta se toca o se arrastra. Quien escucha decide qué significa cada cosa.
export function handle(item, { allowed, scroller, ghost, start, move, drop }) {
  let drag = null, frame = 0;
  // Soltar sobre la carta capturada también genera un clic: no debe contar como otro toque.
  function swallow() {
    const block = click => { click.stopImmediatePropagation(); click.preventDefault(); };
    item.addEventListener('click', block, { capture: true, once: true });
    setTimeout(() => item.removeEventListener('click', block, true), 0);
  }
  function finish(point) {
    if (!drag) return;
    const { copy } = drag, rect = copy?.getBoundingClientRect();
    cancelAnimationFrame(frame);
    copy?.remove();
    drag = null;
    if (!copy) return;
    item.classList.remove('dragging');
    drop(point, rect);
  }
  // Cerca de un borde la lista avanza sola, para llegar a quien no se ve.
  function step() {
    if (!drag?.copy) return;
    const { x, y } = drag.point, { top, bottom } = scroller.getBoundingClientRect(), edge = 34;
    const speed = y < top + edge ? -Math.min(9, (top + edge - y) / 5) : y > bottom - edge && y < bottom + 6 ? (y - bottom + edge) / 5 : 0;
    if (speed) scroller.scrollBy(0, speed);
    drag.copy.style.transform = `translate(${x - drag.offset.x}px,${y - drag.offset.y}px)`;
    drag.copy.classList.toggle('near', move(drag.point));
    frame = requestAnimationFrame(step);
  }

  item.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !allowed()) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, point: null, copy: null };
    item.setPointerCapture(event.pointerId);
  });
  item.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    const point = { x: event.clientX, y: event.clientY };
    if (!drag.copy) {
      if (Math.hypot(point.x - drag.x, point.y - drag.y) < 9) return;
      const box = item.getBoundingClientRect();
      drag.copy = ghost();
      drag.copy.style.width = item.offsetWidth + 'px';
      // Con el dedo la carta asoma por encima, para verla.
      drag.offset = { x: drag.x - box.x, y: drag.y - box.y + (event.pointerType === 'touch' ? 26 : 0) };
      drag.copy.style.transformOrigin = `${drag.offset.x}px ${drag.offset.y}px`;
      drag.point = point;
      item.classList.add('dragging');
      start();
      frame = requestAnimationFrame(step);
    }
    drag.point = point;
  });
  item.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    if (drag.copy) swallow();
    finish({ x: event.clientX, y: event.clientY });
  });
  for (const type of ['pointercancel', 'lostpointercapture']) item.addEventListener(type, () => finish(null));
  item.addEventListener('contextmenu', event => event.preventDefault());
}
