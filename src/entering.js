// «Entrando en la sala…»: sale en cuanto se acepta una invitación y sigue, ya en el juego, hasta que se ve la sala.
// Así nunca queda la pantalla quieta mientras responde el servidor y carga la página.
import { tr } from './mobile-utils.js';
import { gameIcon } from './game-icons.js';

let card = null, limit;

export function hideEntering() {
  clearTimeout(limit);
  const old = card;
  card = null;
  if (!old) return;
  old.classList.add('is-done');
  setTimeout(() => old.remove(), 220);
}

export function showEntering(game, title, maxMs = 20_000) {
  clearTimeout(limit);
  limit = setTimeout(hideEntering, maxMs);
  if (card) return;
  card = document.createElement('div');
  card.className = 'hab-entering';
  card.setAttribute('role', 'status');
  const text = document.createElement('p'), name = document.createElement('strong'), bar = document.createElement('i');
  if (title) {
    card.append(gameIcon(game));
    name.textContent = title;
  }
  text.textContent = tr('Entrando en la sala…');
  bar.setAttribute('aria-hidden', 'true');
  card.append(name, text, bar);
  document.body.append(card);
  // Por encima también de un diálogo abierto, como la bandeja de avisos.
  try {
    card.popover = 'manual';
    card.showPopover();
  } catch { card.removeAttribute('popover'); }
}
