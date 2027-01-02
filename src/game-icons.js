// Icono ilustrado de cada juego: perfil, salas, panel de administración y avisos. Cada uno lleva sus dos
// colores de fondo y un dibujo de 48×48 con el mismo trazo oscuro que las portadas.
const o = 'stroke="#1b1530" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"';
const line = (d, color = '#1b1530', width = 2) => `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
const shape = (d, fill) => `<path d="${d}" fill="${fill}" ${o}/>`;
const dot = (x, y, r, fill = '#1b1530') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const ring = (x, y, r, fill) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${o}/>`;
const card = (x, y, turn, fill, content = '') => `<g transform="translate(${x} ${y}) rotate(${turn})"><rect x="-8.5" y="-12" width="17" height="24" rx="3.5" fill="${fill}" ${o}/>${content}</g>`;

const icons = {
  // Bocadillo que saca la lengua
  frases: ['#8d7bff', '#4a35b8', shape('M9 7h30a5 5 0 0 1 5 5v18a5 5 0 0 1-5 5H22l-8 7v-7H9a5 5 0 0 1-5-5V12a5 5 0 0 1 5-5z', '#fff')
    + dot(16, 16, 2.2) + dot(32, 16, 2.2) + shape('M14 21h20c0 5-4 8-10 8s-10-3-10-8z', '#5c1636') + shape('M20 25h9v7a4.5 4.5 0 0 1-9 0z', '#ff6b93') + line('M24.5 26v5', '#c93763', 1.6)],
  // Riñón contra virus
  organos: ['#5fd6a4', '#14705c', line('M14 21H4M14 26q-8 2-9 9', '#1b1530', 6.5) + line('M14 21H4', '#5cb4fa', 3) + line('M14 26q-8 2-9 9', '#ffd35c', 3)
    + shape('M21 5C32 3 39 12 38 23 37 34 28 42 19 40 11 38 10 31 14 27.5 17 25 17 21 14 18 9 13 13 6.5 21 5z', '#ff5d6c') + line('M18 11q3-2 7-1', '#ffc4c9', 2.4)
    + line('M34 21v-4M34 41v4M22 31h-4M46 31h1.5M26.3 23.3l-2.6-2.6M41.7 38.7l2.6 2.6M41.7 23.3l2.6-2.6M26.3 38.7l-2.6 2.6', '#1b1530', 3) + ring(34, 31, 9, '#9cf25c') + dot(31, 28.5, 2, '#4ba83c') + dot(37.5, 30, 1.6, '#4ba83c') + dot(33, 35, 2.3, '#4ba83c')],
  // Ojo dentro de una lupa
  simbolos: ['#d58cff', '#6b2fa8', line('m32 32 9 9', '#1b1530', 9) + line('m32.5 32.5 8.5 8.5', '#ffc247', 5) + ring(20, 20, 15, '#fff') + shape('M8 20q12-12 24 0-12 12-24 0z', '#dff6ff') + ring(20, 20, 5.8, '#36b8e8') + dot(20, 20, 2.6) + dot(22, 18, 1.2, '#fff')],
  // Mentes conectadas que ordenan cartas
  secuencia: ['#ffd27a', '#b8641b', card(12, 29, -14, '#fff', '<text y="5" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="900" fill="#e2553d">1</text>')
    + card(24, 26, 0, '#fff', '<text y="5" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="900" fill="#d98a12">2</text>')
    + card(36, 29, 14, '#fff', '<text y="5" text-anchor="middle" font-family="Arial,sans-serif" font-size="13" font-weight="900" fill="#2b8d6c">3</text>') + line('M9 9q7.5-6 15 0t15 0', '#fff', 2.6)],
  // Señal de stop y lápiz
  stop: ['#ffc08a', '#c9502f', shape('M15 5h18l10 10v18L33 43H15L5 33V15z', '#ef4a4a') + '<path d="M16.5 8.5h15l8 8v15l-8 8h-15l-8-8v-15z" fill="none" stroke="#fff" stroke-width="1.8" stroke-linejoin="round"/>'
    + '<g transform="rotate(45 24 24)">' + shape('M19.5 8h9v24l-4.5 8-4.5-8z', '#ffd24a') + shape('M19.5 8h9v5h-9z', '#ff9dbb') + shape('M19.5 32h9l-4.5 8z', '#ffe8c7') + line('M24 14v17', '#e09b1c', 1.8) + '</g>'],
  // Última carta
  ultima: ['#7df0d6', '#4a3fae', card(15, 26, -20, '#ff6b7d') + card(33, 26, 20, '#5fc8ff')
    + '<g transform="translate(24 23)"><rect x="-10" y="-16" width="20" height="32" rx="4" fill="#ffd24a" stroke="#1b1530" stroke-width="2"/><path d="M-5.5-11.5h.01M5.5 11.5h.01" stroke="#fff" stroke-width="3.6" stroke-linecap="round"/><path d="M-3.5-4 1-8v15" fill="none" stroke="#1b1530" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/></g>'],
  // Olla al fuego con una guindilla
  guindilla: ['#ffb35c', '#a3203f', shape('M13 47.5c-3.5 0-5-2.2-4.5-4.8.4-2 2.6-3.2 2.8-6.2 3 1.5 5.8 3.8 6 6.7.2 2.6-1.5 4.3-4.3 4.3z', '#ffe06a') + shape('M24 47.5c-3.5 0-5-2.2-4.5-4.8.4-2 2.6-3.2 2.8-6.2 3 1.5 5.8 3.8 6 6.7.2 2.6-1.5 4.3-4.3 4.3z', '#ffe06a') + shape('M35 47.5c-3.5 0-5-2.2-4.5-4.8.4-2 2.6-3.2 2.8-6.2 3 1.5 5.8 3.8 6 6.7.2 2.6-1.5 4.3-4.3 4.3z', '#ffe06a') + line('M8 22H4.5M40 22h3.5', '#1b1530', 6.5) + shape('M8 17h32v11a6 6 0 0 1-6 6H14a6 6 0 0 1-6-6z', '#8c76ab') + line('M13.5 22.5v5.5', '#cbbbe4', 2.8)
    + `<ellipse cx="24" cy="17" rx="16" ry="4.6" fill="#ff6b3a" ${o}/>` + shape('M20 4c-3 6 0 11 6 13 4 1.5 8 1 11-1.5-6-.5-9-4-10-11z', '#f2383a') + shape('M18.5 5.5C19 2.5 22 1.5 24 2.5c2-1 4 0 4.5 2.5-3 0-7 0-10 .5z', '#58ad4c')],
  // Zorro asomado a su madriguera
  madriguera: ['#ffbe78', '#1f5c4b', shape('M3 44C2 20 11 6 24 6s22 14 21 38z', '#8a6240') + shape('M9 44C9 24 15 13 24 13s15 11 15 31z', '#1b1530')
    + shape('M12 18c-.5 7 1 12 3 15l8-7c-2-4-6-7-11-8zM36 18c.5 7-1 12-3 15l-8-7c2-4 6-7 11-8z', '#f2762e') + shape('M12 32c3-7 7-8.5 12-8.5s9 1.5 12 8.5c-4 3-8 6-10 10.5q-2 2-4 0C20 38 16 35 12 32z', '#ff8a38')
    + '<path d="M13.5 32c4-.5 7 2 8.5 9-2-4-5-6.5-8.5-9zM34.5 32c-4-.5-7 2-8.5 9 2-4 5-6.5 8.5-9z" fill="#fff"/>' + dot(19, 30.5, 1.7) + dot(29, 30.5, 1.7) + dot(24, 42, 2.2)],
  // Bichito peludo
  motitas: ['#ffc6d9', '#b4527c', shape('m24 5 3.5 5 5.5-3 1 6.2 6.3-.2-1.6 6 6 2.2-4 4.8 4 4.8-6 2.2 1.6 6-6.3-.2-1 6.2-5.5-3L24 47l-3.5-5-5.5 3-1-6.2-6.3.2 1.6-6-6-2.2 4-4.8-4-4.8 6-2.2-1.6-6 6.3.2 1-6.2 5.5 3z', '#ff8fbd')
    + ring(18, 24, 5.4, '#fff') + ring(30, 24, 5.4, '#fff') + dot(19, 25, 2.4) + dot(29, 25, 2.4) + shape('M19.5 32h9a4.5 4.5 0 0 1-9 0z', '#7a1f48')],
  // Tótem con rayo
  'totem-relampago': ['#79ecc0', '#26606e', shape('M4 17l9 3v9L4 26zM44 17l-9 3v9l9-3z', '#ffb84d') + shape('M12 5h24v17H12z', '#ff7a59') + shape('M12 22h24v21H12z', '#48b9c9') + ring(18.5, 13, 3, '#fff') + ring(29.5, 13, 3, '#fff') + dot(18.5, 13, 1.2) + dot(29.5, 13, 1.2)
    + line('M18 18.5h12', '#1b1530', 2) + shape('M26 23.5 17.5 34H23l-2 8 9.5-11.5H25z', '#ffe45c')],
  // Prisma con arcoíris y un 7
  'espectro-7': ['#8a7bdc', '#2a1a4a', line('M3 27l14-3', '#fff', 3) + line('M31 20l14-6', '#ff6b7d', 3.4) + line('M32 24l13-2', '#ffd24a', 3.4) + line('M33.5 28l12 2', '#6fe88f', 3.4) + line('M35 32l10 6', '#5fc8ff', 3.4)
    + shape('M22 6 40 39H4z', '#e9dcff') + '<path d="M22 6v33H4z" fill="#fff" opacity=".55"/>' + line('M17 20.5h10L20.5 34', '#5a35b0', 4)],
  // Casco de tripulante con chispa
  spark: ['#58d8e0', '#123a5c', shape('M10 36h28l3 9H7z', '#ff8a4d') + ring(24, 22, 17, '#fff') + shape('M12 21c0-7 5-10 12-10s12 3 12 10-5 10-12 10-12-3-12-10z', '#1d3f73') + shape('M26 12.5 18.5 22H23l-1.5 7.5 8-9.5H25z', '#ffe45c') + dot(24, 40.5, 2.2, '#fff')],
  // Llave que abre la palabra secreta
  clue: ['#ffb08f', '#8c2f4b', shape('M4 10h27a4 4 0 0 1 4 4v11a4 4 0 0 1-4 4H16l-7 6v-6H8a4 4 0 0 1-4-4z', '#fff') + dot(12, 19.5, 2.2) + dot(19.5, 19.5, 2.2) + dot(27, 19.5, 2.2)
    + '<g transform="rotate(-40 32 32)">' + shape('M31 29.5h14v5h-3v4h-4v-4h-7z', '#ffc93d') + ring(26, 32, 7.5, '#ffc93d') + ring(25, 32, 2.8, '#8c2f4b') + '</g>'],
  // Planeta con anillo y punto secreto
  orbit: ['#8878e8', '#221a52', dot(8, 9, 1.4, '#fff') + dot(40, 40, 1.4, '#fff') + dot(12, 40, 1, '#fff') + ring(24, 24, 12.5, '#ff9f6b') + line('M14 20q9 4 19-1M14 28q8 3 17 1', '#ffd0a8', 2.4)
    + line('M13.5 29C5 34 2 38 4 40c3 3 16-3 27-12S46 9 43 7c-2-1.5-6 .5-11 4', '#1b1530', 6.4) + line('M13.5 29C5 34 2 38 4 40c3 3 16-3 27-12S46 9 43 7c-2-1.5-6 .5-11 4', '#cdbcff', 3.2) + ring(41, 12, 4, '#ffe45c')],
  // Bomba con la mecha encendida
  'bite-chaos': ['#ff9ad0', '#6b2a8c', line('M30 13c2-6 8-7 11-3', '#1b1530', 5) + line('M30 13c2-6 8-7 11-3', '#e9c79a', 2.2) + shape('m41 3 1.5 4 4 .5-3 3 1 4-3.5-2-3.5 2 1-4-3-3 4-.5z', '#ffd24a') + ring(21, 28, 16, '#3b3560') + shape('M25 9h9l1 7-9 1z', '#8f86c9') + line('M10 24a11 11 0 0 1 6-7', '#a99ff0', 3)
    + dot(16, 28, 2.6, '#fff') + dot(27, 28, 2.6, '#fff') + line('m12.5 22.5 5 2.5m13-2.5-5 2.5', '#fff', 2.4) + shape('M15 34h13l-2 4-2.2-2-2.3 3-2.3-3-2.2 2z', '#ff5d6c')],
  // Cofre lleno
  codicia: ['#ffd98a', '#8a5416', ring(16, 16, 5.5, '#ffe06b') + ring(32, 16, 5.5, '#ffe06b') + ring(24, 12.5, 6.5, '#ffe06b') + line('M24 9.5v6', '#c98a10', 2.4) + shape('M5 22h38v18a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z', '#b8652e') + shape('M4 19h40v8H4z', '#d98341') + line('M12 27v16M36 27v16', '#7c3d17', 3) + shape('M19 21h10v11a5 5 0 0 1-10 0z', '#ffd24a') + dot(24, 27, 2.2) + line('M24 27v4', '#1b1530', 2.2)],
  // Luna dormida sobre una carta
  duermevela: ['#a99bff', '#1f1a52', card(14.5, 27, -15, '#ff9dbb') + card(33.5, 27, 15, '#7fe0ff')
    + shape('M15.5 8h17a3.5 3.5 0 0 1 3.5 3.5v25a3.5 3.5 0 0 1-3.5 3.5h-17a3.5 3.5 0 0 1-3.5-3.5v-25A3.5 3.5 0 0 1 15.5 8z', '#3d329c')
    + '<path d="M26 13.5a10.5 10.5 0 1 0 7.5 14.5A9.5 9.5 0 0 1 26 13.5z" fill="#ffe08a"/>' + line('M16.6 25q1.8 1.8 3.6 0', '#1b1530', 1.8) + line('M20 30q2 1.3 4 .2', '#1b1530', 1.6)
    + dot(30, 15, 1.2, '#fff') + dot(17, 14, 1, '#fff') + line('M37 5h6l-6 6h6', '#fff', 2.4)],
  // Quién lleva un papel en la frente
  'alter-ego': ['#ff9de2', '#5c1f78', shape('M7 46c0-8 6-12 17-12s17 4 17 12z', '#7fe0ff') + shape('M12 21a12 12 0 0 1 24 0v6a12 12 0 0 1-24 0z', '#ffd3ac') + shape('M14 2h20v18H14z', '#fff4a8') + line('M20.5 8.5a3.6 3.6 0 1 1 5 3.3c-1.2.6-1.5 1.2-1.5 2', '#e0368f', 2.8) + dot(24, 17, 1.6, '#e0368f') + dot(19, 26, 2) + dot(29, 26, 2) + line('M21 32q3 2 6 0', '#1b1530', 2)],
  // Cañón de confeti
  'bite-party': ['#d8f56b', '#5a4bb0', shape('M5 44 15 17l16 16z', '#ff7eb3') + line('m11 28 9 9M8 36l4.5 4.5', '#fff', 3) + `<ellipse cx="23" cy="25" rx="4.5" ry="11.5" transform="rotate(-45 23 25)" fill="#8a2c5c" ${o}/>`
    + line('M26 20c0-6 3-8 1-14M31 24c4-5 8-3 12-6', '#fff', 3) + shape('m36 6 1.5 3.5 3.7.4-2.8 2.5.8 3.7-3.2-1.9-3.2 1.9.8-3.7-2.8-2.5 3.7-.4z', '#ffe45c') + '<path d="M17 6h5v5h-5z" transform="rotate(20 19 8)" fill="#5fe3ee"/><path d="M39 27h5v5h-5z" transform="rotate(30 41 29)" fill="#ff9f4d"/>' + dot(11, 11, 2.6, '#ffd24a') + dot(38, 38, 2.6, '#6fe88f')],
  // Periódico con sello de falso
  'fake-news': ['#ffb29c', '#7c3450', shape('M5 8h30v33a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3z', '#fff') + shape('M35 17h8v23a4 4 0 0 1-8 0z', '#e3dce8') + '<path d="M10 13h20v6H10z" fill="#1b1530"/><path d="M10 23h9v9h-9z" fill="#8fc9ee"/>' + line('M23 24h7M23 28h7M23 32h7M10 37h20', '#a79fb5', 2.2)
    + '<g transform="rotate(-18 25 30)"><rect x="8" y="22" width="34" height="15" rx="3.5" fill="#ef4a4a" stroke="#fff" stroke-width="2.2"/><text x="25" y="33.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="11.5" font-weight="900" letter-spacing=".4" fill="#fff">FAKE</text></g>'],
  // Gato
  'michi-club': ['#ffc79c', '#7d3f64', shape('M7 6l11 6a22 22 0 0 1 12 0l11-6 1 19c0 11-8 17-18 17S6 36 6 25z', '#ff9f4d') + shape('M10.5 12l5 3-4.5 5zM37.5 12l-5 3 4.5 5z', '#ffc4d4') + line('M20 14v5M24 13v6M28 14v5', '#c9601c', 2.4) + shape('M12.5 25a4.5 4.5 0 0 1 9 0 4.5 4.5 0 0 1-9 0zM26.5 25a4.5 4.5 0 0 1 9 0 4.5 4.5 0 0 1-9 0z', '#d8ff7a')
    + '<path d="M17 21.5v7M31 21.5v7" stroke="#1b1530" stroke-width="2.6" stroke-linecap="round"/>' + shape('M22 31h4l-2 2.5z', '#ff6b93') + line('M24 33.5c0 3-4 3.5-5 1.5M24 33.5c0 3 4 3.5 5 1.5M3 29l8 1M3 35l8-1.5M45 29l-8 1M45 35l-8-1.5', '#1b1530', 1.8)],
  // Robot que se va montando y letras por adivinar
  ahorcado: ['#7ff0e2', '#2c4f78', line('M24 9V4', '#1b1530', 3) + ring(24, 4, 2.8, '#ff6b7d') + shape('M5 16h4v9H5zM39 16h4v9h-4z', '#ffb84d') + shape('M12 9h24a4 4 0 0 1 4 4v15a4 4 0 0 1-4 4H12a4 4 0 0 1-4-4V13a4 4 0 0 1 4-4z', '#dfe9f5') + ring(17.5, 18, 4, '#36d6c8') + ring(30.5, 18, 4, '#36d6c8') + dot(17.5, 18, 1.5) + dot(30.5, 18, 1.5) + line('M17 27h14M21 25v4M27 25v4', '#1b1530', 1.8)
    + shape('M6 35.5h10v9H6zM19 35.5h10v9H19zM32 35.5h10v9H32z', '#fff') + line('m9 42.5 2-5 2 5m-3.3-1.5h2.6M22 42h4M35 42h4', '#1b1530', 1.7)],
  // Puerta que se abre
  'bite-escape': ['#5fe3d2', '#123a5c', shape('M8 4h32v40H8z', '#1c2f4a') + '<path d="M12 8h24v36H12z" fill="#ffe98a"/><path d="M30 44 44 47V20L33 8z" fill="#ffe98a" opacity=".35"/>' + shape('M12 8l15 5v35l-15-4z', '#c8743a') + line('M15.5 14l7.5 2.5v9l-7.5-2zM15.5 28l7.5 2v9l-7.5-2z', '#7c3d17', 2) + dot(24.3, 28, 1.8, '#ffd24a')
    + ring(32.5, 20, 3, '#1b1530') + line('M32.5 24v7m0 0 3 6m-3-6-2.5 6.5M29.5 27.5l3-2 3.5 2.5', '#1b1530', 3)]
};

export const gameColors = id => icons[id].slice(0, 2);
let serial = 0;
export const gameIconIds = Object.keys(icons);
export function gameIconSvg(id) {
  const [light, shade, body] = icons[id], tone = 'game-icon-' + ++serial;
  return `<svg viewBox="0 0 48 48" focusable="false" aria-hidden="true"><defs><radialGradient id="${tone}" cx=".3" cy=".2" r="1"><stop stop-color="${light}"/><stop offset="1" stop-color="${shade}"/></radialGradient></defs>`
    + `<path d="M0 0h48v48H0z" fill="url(#${tone})"/><g transform="translate(4.3 4.3) scale(.82)">${body}</g></svg>`;
}
// Marca de un juego lista para insertar, del tamaño que le dé su hoja de estilos.
export function gameIcon(id, cls = '') {
  const mark = document.createElement('span');
  mark.className = ('profile-game-mark ' + id + ' ' + cls).trim();
  mark.setAttribute('aria-hidden', 'true');
  if (Object.hasOwn(icons, id)) mark.innerHTML = gameIconSvg(id);
  return mark;
}
