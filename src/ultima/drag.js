// Arrastrar una carta hacia arriba la juega. Moverla en horizontal desplaza la mano.
export function draggable(item, pile, drop) {
  let drag = null;
  function stop() {
    if (!drag) return;
    drag.ghost?.remove();
    pile.classList.remove('receiving');
    drag = null;
  }
  // La mano empieza unos píxeles más arriba de lo que parece (--rise en style.css): se descuentan.
  const reached = y => y < item.parentElement.getBoundingClientRect().top - parseFloat(getComputedStyle(item.parentElement).marginTop) - 12;

  item.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || item.disabled) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, ghost: null };
    item.setPointerCapture(event.pointerId);
  });
  item.addEventListener('pointermove', event => {
    if (drag?.id !== event.pointerId) return;
    if (!drag.ghost) {
      if (Math.abs(event.clientY - drag.y) < 9) return;
      const box = item.getBoundingClientRect();
      drag.ghost = item.firstElementChild.cloneNode(true);
      drag.ghost.classList.add('ultima-ghost');
      drag.ghost.style.width = box.width + 'px';
      drag.offset = { x: drag.x - box.x, y: drag.y - box.y };
      item.closest('.ultima-table').append(drag.ghost);
    }
    drag.ghost.style.transform = `translate(${event.clientX - drag.offset.x}px,${event.clientY - drag.offset.y}px) rotate(4deg)`;
    pile.classList.toggle('receiving', reached(event.clientY));
  });
  item.addEventListener('pointerup', event => {
    if (drag?.id !== event.pointerId) return;
    const moved = !!drag.ghost;
    stop();
    if (!moved) return;
    // Soltar sobre el botón capturado también genera un clic: no debe contar como otra jugada.
    const swallow = click => click.stopImmediatePropagation();
    item.addEventListener('click', swallow, { capture: true, once: true });
    setTimeout(() => item.removeEventListener('click', swallow, true), 0);
    if (reached(event.clientY) && !item.disabled) drop();
  });
  item.addEventListener('pointercancel', stop);
  item.addEventListener('lostpointercapture', stop);
}
