import { tr } from '../mobile-utils.js';

const make = (tag, cls, text) => {
  const item = document.createElement(tag);
  if (cls) item.className = cls;
  if (text) item.textContent = text;
  return item;
};

export function closeButton(dialog) {
  const close = make('button', 'ae-close');
  close.type = 'button';
  close.setAttribute('aria-label', tr('Cerrar'));
  close.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 7l10 10M17 7 7 17"/></svg>';
  close.onclick = () => dialog.close();
  return close;
}

export function openDialog(dialog) {
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => dialog.remove());
  document.body.append(dialog);
  dialog.showModal();
}

// Wikipedia dentro de la app. El marco va aislado: no puede sacar al jugador de la partida.
export function openWiki({ name, wiki }) {
  const dialog = make('dialog', 'ae-wiki');
  dialog.setAttribute('aria-label', 'Wikipedia · ' + name);
  const bar = make('header', 'ae-wiki-bar');
  const title = make('div', 'ae-wiki-title');
  title.append(make('strong', '', name), make('small', '', 'Wikipedia'));
  const out = make('a', 'ae-wiki-out', tr('Abrir fuera') + ' ↗');
  out.href = wiki;
  out.target = '_blank';
  out.rel = 'noopener noreferrer';
  bar.append(title, out, closeButton(dialog));
  const body = make('div', 'ae-wiki-body');
  const wait = make('div', 'ae-wiki-wait');
  wait.setAttribute('role', 'status');
  wait.append(make('i'), make('span', '', tr('Abriendo Wikipedia…')));
  const frame = make('iframe');
  frame.title = 'Wikipedia · ' + name;
  frame.referrerPolicy = 'no-referrer';
  frame.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox');
  // Piel compacta de Wikipedia, en oscuro, que se adapta al ancho del marco.
  frame.src = wiki + '?useskin=minerva&minervanightmode=1';
  const slow = setTimeout(() => { wait.lastChild.textContent = tr('Está tardando. Si no carga, usa «Abrir fuera».'); }, 9000);
  frame.addEventListener('load', () => {
    clearTimeout(slow);
    dialog.classList.add('is-ready');
  });
  dialog.addEventListener('close', () => clearTimeout(slow));
  body.append(wait, frame);
  dialog.append(bar, body);
  openDialog(dialog);
}
