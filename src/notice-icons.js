import { gameIcon } from './game-icons.js';

// Iconos de los avisos del lobby: los usan el panel que los publica, el servidor que los valida y el lobby.
export const noticeIcons = {
  info: ['Información', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 8.5v5m0-8.8h.01'],
  alert: ['Atención', 'M12 8.5v5m0 3.3h.01M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0'],
  sparkles: ['Novedad', 'M10.5 4.5c.8 4.7 2.3 6.2 7 7-4.7.8-6.2 2.3-7 7-.8-4.7-2.3-6.2-7-7 4.7-.8 6.2-2.3 7-7M18.5 3v5M21 5.5h-5M19 16.5v4m2-2h-4'],
  megaphone: ['Megáfono', 'M4 10v4a1 1 0 0 0 1 1h2l5 4V5L7 9H5a1 1 0 0 0-1 1m12-2a5 5 0 0 1 0 8m2.5-10.5a9 9 0 0 1 0 13'],
  bell: ['Campana', 'M6 9.5a6 6 0 0 1 12 0c0 5.5 2.5 7 2.5 7h-17s2.5-1.5 2.5-7M9.8 20a2.3 2.3 0 0 0 4.4 0'],
  party: ['Fiesta', 'm4 20 4.5-12 7.5 7.5zM14 6.5c0-2.2 1-3.2 3-3.2m0 7.2c1-1 2.2-1 3.5 0M12.5 3.5h.01M20.5 6.5h.01M19.5 15h.01'],
  gift: ['Regalo', 'M4.5 11.5v8.5h15v-8.5M3 7.5h18v4H3zM12 7.5V20M12 7.5S10.5 3.3 8 3.3a2.1 2.1 0 0 0 0 4.2zm0 0s1.5-4.2 4-4.2a2.1 2.1 0 0 1 0 4.2z'],
  trophy: ['Trofeo', 'M8 4h8v6a4 4 0 0 1-8 0zM8 5.5H4.5c0 3.2 1.5 4.7 3.7 4.7M16 5.5h3.5c0 3.2-1.5 4.7-3.7 4.7M12 14v3.5M8.3 20.5h7.4c0-2-1.5-3-3.7-3s-3.7 1-3.7 3'],
  crown: ['Corona', 'M4 17.5 3 7.5l5 3.8L12 5l4 6.3 5-3.8-1 10zM4.5 20.5h15'],
  rocket: ['Cohete', 'M12 3c3.3 2 5 5.3 5 9l-1.8 4H8.8L7 12c0-3.7 1.7-7 5-9M12 8.2a1.7 1.7 0 1 0 0 3.4 1.7 1.7 0 0 0 0-3.4M7 12.5 4 16v3.5l4.5-2m8.5-5 3 3.5v3.5l-4.5-2M10 19l2 3 2-3'],
  bolt: ['Rayo', 'M13 3 5 13.5h6L10 21l8.5-11h-6z'],
  heart: ['Corazón', 'M12 20.5S3.5 15.5 3.5 9.3A4.4 4.4 0 0 1 12 7.5a4.4 4.4 0 0 1 8.5 1.8c0 6.2-8.5 11.2-8.5 11.2'],
  star: ['Estrella', 'm12 3.5 2.6 5.4 5.9.8-4.3 4.1 1.1 5.9-5.3-2.9-5.3 2.9 1.1-5.9-4.3-4.1 5.9-.8z'],
  clock: ['Reloj', 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18m0 4.5V12l3.2 2'],
  calendar: ['Calendario', 'M4 6h16v14H4zM4 10.5h16M8 3.5V8m8-4.5V8'],
  tools: ['Mantenimiento', 'M20.3 7.7a5 5 0 0 1-6.5 5.5L7.2 19.8a2.1 2.1 0 0 1-3-3l6.6-6.6a5 5 0 0 1 5.5-6.5l-2.8 2.8.6 3.4 3.4.6z'],
  shield: ['Seguridad', 'M12 3 4.5 6v6c0 4.7 3.2 7.8 7.5 9 4.3-1.2 7.5-4.3 7.5-9V6zm-3.2 9 2.3 2.3 4.2-4.3'],
  tree: ['Navidad', 'M12 3 7 9h2.3L5.5 13.5h2.8L4.5 18h15l-3.8-4.5h2.8L14.7 9H17zM12 18v3']
};
export const toneIcons = { info: 'info', warning: 'alert', party: 'sparkles' };
export const toneLabels = { info: 'Información', warning: 'Importante', party: 'Novedad' };

// Valor guardado: el nombre de un icono o «game:<juego>». Cualquier otra cosa se queda con el de su tipo.
export function noticeIcon(value, tone, games) {
  if (Object.hasOwn(noticeIcons, value ?? '')) return value;
  if (typeof value === 'string' && value.startsWith('game:') && games.includes(value.slice(5))) return value;
  return toneIcons[tone] ?? 'info';
}

// Juego que se abre al pulsar el aviso, o null si no lleva a ninguna parte.
export const noticeLink = (value, games) => games.includes(value) ? value : null;

export function noticeGlyph(icon) {
  if (icon.startsWith('game:')) return gameIcon(icon.slice(5), 'notice-glyph');
  const box = document.createElement('span');
  box.setAttribute('aria-hidden', 'true');
  box.className = 'notice-glyph';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  path.setAttribute('d', noticeIcons[icon][1]);
  svg.append(path);
  box.append(svg);
  return box;
}

// Cuerpo del aviso, idéntico en el lobby y en la vista previa del panel.
// open: qué hacer al pulsarlo si enlaza con un juego. Sin él (vista previa), el botón es solo un dibujo.
export function noticeBody(notice, { games, title, tr, open, locale }) {
  const tone = Object.hasOwn(toneLabels, notice.tone) ? notice.tone : 'info';
  const text = document.createElement('div');
  const label = document.createElement('small');
  const message = document.createElement('p');
  label.textContent = tr(toneLabels[tone]);
  message.textContent = notice.texts?.[locale] || tr(notice.text);
  text.append(label, message);
  const link = noticeLink(notice.link, games);
  if (link) {
    const go = document.createElement(open ? 'a' : 'span');
    go.className = 'notice-go';
    go.append(tr('Ir a') + ' ' + title(link), noticeArrow());
    if (open) {
      go.href = './' + link + '/index.html';
      go.addEventListener('click', event => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
        event.preventDefault();
        open(go.href);
      });
    }
    text.append(go);
  }
  return [noticeGlyph(noticeIcon(notice.icon, tone, games)), text];
}
function noticeArrow() {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const path = document.createElementNS(svg.namespaceURI, 'path');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('aria-hidden', 'true');
  path.setAttribute('d', 'M5 12h14m-6-6 6 6-6 6');
  svg.append(path);
  return svg;
}
