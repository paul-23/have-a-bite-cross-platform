import { tr } from './mobile-utils.js';
import { noticeText } from './i18n/notice.js';

const visibleMs = 15_000, freshMs = 30_000;

// Enseña una invitación sin tapar la mesa ni robar el foco. Si hay un diálogo
// abierto espera a que se cierre; la bandeja la conserva en cualquier caso.
export function createInvitationBanner({ accept, defer = true }) {
  let current = null, waiting = null;

  function hide() {
    if (!current) return;
    clearTimeout(current.timer);
    current.node.remove();
    current = null;
  }
  function dismiss(id) {
    if (waiting?.notice.id === id) waiting = null;
    if (current?.id === id) hide();
  }
  function button(text, className, run) {
    const node = document.createElement('button');
    node.type = 'button';
    node.className = className;
    node.textContent = text;
    node.addEventListener('click', run);
    return node;
  }

  function show(notice) {
    if (notice.type !== 'invite') return;
    if (document.querySelector('dialog[open]')) {
      waiting = defer ? { notice, at: Date.now() } : null;
      return;
    }
    waiting = null;
    hide();
    const node = document.createElement('aside');
    node.className = 'hab-invitation';
    node.setAttribute('role', 'status');
    const text = document.createElement('p');
    text.textContent = noticeText(notice.text, tr);
    const later = button(tr('Ahora no'), 'hab-invitation-later', hide);
    const join = button(tr('Unirme'), 'hab-invitation-join', async () => {
      clearTimeout(entry.timer);
      join.disabled = later.disabled = true;
      try {
        await accept(notice);
        if (current === entry) hide();
      } catch (error) {
        text.textContent = error.message || tr('No se pudo abrir la invitación.');
        join.disabled = later.disabled = false;
        entry.timer = setTimeout(() => dismiss(notice.id), visibleMs);
      }
    });
    node.append(text, later, join);
    const entry = current = { id: notice.id, node, timer: setTimeout(() => dismiss(notice.id), visibleMs) };
    document.body.append(node);
  }

  document.addEventListener('close', () => {
    const next = waiting;
    if (next) queueMicrotask(() => { if (waiting === next && Date.now() - next.at < freshMs) show(next.notice); });
  }, true);
  return { show, dismiss };
}
