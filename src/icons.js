// Los iconos de la casa: los mismos en todos los móviles, con el trazo fino y los colores claros de las ilustraciones.
// El relleno se escribe con una letra: cada una es un degradado de arriba abajo.
const inks = { y: ['#fff0b0', '#ffc04f'], p: ['#ffd3e6', '#ff86b8'], b: ['#d3f0ff', '#74b9ff'], m: ['#d5ffea', '#62dcae'],
  o: ['#ffe0c2', '#ff9a5c'], v: ['#eadfff', '#a98bff'], w: ['#ffffff', '#dcd8ee'], r: ['#ffc4c0', '#f2565f'], k: ['#6b6290', '#3b3359'] };
const star = 'm16 4 3.6 7.6 8.3 1.1-6.1 5.8 1.6 8.2L16 22.7l-7.4 4 1.6-8.2-6.1-5.8 8.3-1.1Z';
const shapes = {
  sofa: '<path d="M8 25v3m16-3v3" stroke="#b6abe0" stroke-width="2.2"/><rect x="6" y="7" width="20" height="13" rx="4.5" fill="v"/><path d="M16 7v9"/><rect x="7" y="16" width="18" height="8" rx="2" fill="p"/><path d="M3 16a3 3 0 0 1 6 0v5h14v-5a3 3 0 0 1 6 0v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z" fill="v"/>',
  globe: '<circle cx="16" cy="16" r="12.5" fill="b"/><path d="M4.5 11.5h23m-23 9h23M16 3.5c-7 7-7 18 0 25m0-25c7 7 7 18 0 25"/>',
  dice: '<g transform="rotate(-10 16 16)"><rect x="5" y="5" width="22" height="22" rx="6" fill="w"/><g fill="#1f1a33" stroke="none"><circle cx="11" cy="11" r="2.2"/><circle cx="21" cy="11" r="2.2"/><circle cx="16" cy="16" r="2.2"/><circle cx="11" cy="21" r="2.2"/><circle cx="21" cy="21" r="2.2"/></g></g>',
  key: '<path d="m15 14 13 13-3.5 1.5-2-2-2.5.5-.5-3-2.5 0-5-5Z" fill="y"/><circle cx="11" cy="11" r="7.5" fill="y"/><circle cx="9.5" cy="9.5" r="2.6" fill="k"/>',
  team: '<circle cx="8.5" cy="12" r="3.8" fill="b"/><circle cx="23.5" cy="12" r="3.8" fill="p"/><path d="M2.5 25c0-10 12-10 12 0Zm15 0c0-10 12-10 12 0Z" fill="w"/><circle cx="16" cy="9.5" r="4.8" fill="y"/><path d="M8 27c0-14 16-14 16 0Z" fill="m"/>',
  trophy: '<path d="M9 7H4c0 6 2 9 6.5 9.5M23 7h5c0 6-2 9-6.5 9.5" stroke="#b6abe0" stroke-width="2.2"/><path d="M13.5 19h5l1.5 6h-8Z" fill="o"/><rect x="9" y="24.5" width="14" height="4" rx="1.5" fill="k"/><path d="M8.5 4h15v7c0 5-3 9-7.5 9s-7.5-4-7.5-9Z" fill="y"/><path d="M12.5 7.5v4" stroke="#fff"/>',
  swords: '<path d="M27.5 4.5 26 11 12 24l-4-4L21 6Z" fill="b"/><path d="M4.5 4.5 6 11l14 13 4-4L11 6Z" fill="w"/><path d="m6 17 9 9M3.5 28.5 9 23m17-6-9 9m11.5 2.5L23 23" stroke="#b6abe0" stroke-width="2.6"/>',
  pair: '<circle cx="11.5" cy="13" r="8.5" fill="p"/><circle cx="20.5" cy="19" r="8.5" fill="b"/><path d="M12 18.5c0-4.2 4-7.8 8-8" stroke="#fff"/>',
  antenna: '<path d="m12 20-5 9h12Z" fill="k"/><path d="M5 8c-3 9 7 19 16 16Z" fill="w"/><path d="m13 16 7-7" stroke="#b6abe0" stroke-width="2"/><circle cx="20.5" cy="8.5" r="2.5" fill="o"/><path d="M21 3.5c4 0 7.5 3.5 7.5 7.5" stroke="#b6abe0" stroke-width="2"/>',
  rocket: '<path d="m9 18-5 3 1 5 6-2m3-15H7l-3 7 6 1m13-1v7l-6 4-2-6" fill="o"/><path d="M8 24c-1 3-3 4-5 4.5C3.5 26 5 24 7 23Z" fill="y"/><path d="M28.5 3.5C18 3 11 9 8.5 19l4.5 4.5C23 21 29 14 28.5 3.5Z" fill="w"/><circle cx="20" cy="12" r="3.2" fill="b"/>',
  shuffle: '<g stroke="currentColor" stroke-width="2.6"><path d="M4 10h5c7 0 7 12 14 12h5M4 22h5c2.5 0 4-1.5 5.3-3.5M18 13.5c1.3-2 2.7-3.5 5-3.5h5"/><path d="m24.5 6 4 4-4 4m0 4 4 4-4 4"/></g>',
  target: '<circle cx="15" cy="17" r="12" fill="r"/><circle cx="15" cy="17" r="8" fill="w"/><circle cx="15" cy="17" r="4" fill="r"/><path d="M15 17 25 7" stroke-width="2"/><path d="m23 9 .5-4L27 2l.5 3 3 .5-3 3.5Z" fill="y"/>',
  bulb: '<path d="M11.5 21.5C8 19 6.5 16 6.5 12.5a9.5 9.5 0 0 1 19 0c0 3.5-1.5 6.5-5 9Z" fill="y"/><path d="M12.5 13.5 16 17l3.5-3.5M16 17v4.5"/><rect x="11.5" y="21.5" width="9" height="6" rx="2" fill="k"/>',
  lock: '<path d="M10 15v-4a6 6 0 0 1 12 0v4" stroke="#b6abe0" stroke-width="3.2"/><rect x="6" y="14" width="20" height="14" rx="4" fill="y"/><circle cx="16" cy="20" r="2" fill="k"/><path d="M16 22v2.5"/>',
  mic: '<path d="m13 16 4 4L8 29l-4-4Z" fill="k"/><circle cx="20" cy="11.5" r="8" fill="p"/><path d="m14.5 6 11 11M12.5 11l8 8M20 3.8l7.5 7.5"/>',
  guitar: '<path d="m17 13 9-9 2.5 2.5-9 9" fill="k"/><path d="M12 12c2.5-2.5 5-1.5 6 .5l1.5 1.5c2 1 3 3.5.5 6-1.5 1.5-2 2-2.5 4.5-.5 3.5-5.5 5-9.5 1s-2.5-9 1-9.5c2.5-.5 1.5-2.5 3-4Z" fill="o"/><circle cx="14.5" cy="18" r="2.4" fill="k"/>',
  headphones: '<path d="M6 20v-4a10 10 0 0 1 20 0v4" stroke="#b6abe0" stroke-width="3.2"/><rect x="3.5" y="17" width="7" height="11" rx="3.2" fill="v"/><rect x="21.5" y="17" width="7" height="11" rx="3.2" fill="v"/>',
  star: `<path d="${star}" fill="y"/><path d="m16 9.5 1.7 3.7" stroke="#fff"/>`,
  tv: '<path d="m10 3 6 6 6-6M10 26l-2 3m14-3 2 3" stroke="#b6abe0" stroke-width="2"/><rect x="3.5" y="9" width="25" height="17" rx="4" fill="b"/><rect x="7" y="12.5" width="13" height="10" rx="2.5" fill="w"/><path d="M24 14.5v.1m0 5v.1" stroke-width="2.6"/>',
  clapper: '<rect x="4" y="13" width="24" height="15" rx="3" fill="k"/><path d="m3.5 11 22.5-6 1 4.5L4.6 15.5Z" fill="w"/><path d="m9 9.7 3 3.6m3-5.2 3 3.6m3-5.2 3 3.6"/><path d="m14 17.5 5 3-5 3Z" fill="o"/>',
  brush: '<path d="M28.5 3.5c-7 3-12 8-15 13l3 3c5-3 10-8 12-16Z" fill="m"/><path d="M13 16c-5-.5-5 5-9.5 7 3 5 14 5 13.5-3Z" fill="p"/>',
  gamepad: '<path d="M10 9h12c6 0 7.5 6 7.5 11 0 6-4.5 6-6.5 2l-1-2H10l-1 2c-2 4-6.5 4-6.5-2C2.5 15 4 9 10 9Z" fill="m"/><path d="M10 12v5m-2.5-2.5h5" stroke-width="2.2"/><circle cx="20" cy="15.5" r="1.7" fill="r"/><circle cx="23.5" cy="13" r="1.7" fill="y"/>',
  ball: '<circle cx="16" cy="16" r="12.5" fill="w"/><path d="m16 10 5.7 4.1-2.2 6.7h-7l-2.2-6.7Z" fill="k"/><path d="M16 3.5V10m12 2.5-6.3 1.6m2 12-4.2-5.3M8.3 26l4.2-5.2M4 12.5l6.3 1.6"/>',
  phone: '<rect x="8" y="2.5" width="16" height="27" rx="4" fill="k"/><rect x="10.5" y="6" width="11" height="17.5" rx="1.5" fill="b"/><path d="m14.5 12 4.5 2.8-4.5 2.8Z" fill="w"/><path d="M15 26.5h2" stroke="#fff"/>',
  temple: '<path d="M16 3 28.5 10.5h-25Z" fill="y"/><path d="M6.5 12.5h4v11h-4Zm7.5 0h4v11h-4Zm7.5 0h4v11h-4Z" fill="w"/><rect x="3.5" y="23.5" width="25" height="5" rx="1.5" fill="o"/>',
  party: '<path d="M4 28 11 11l10 10Z" fill="y"/><path d="m9 16 7 7m-9-2 4 4"/><path d="M15 10c0-3 2-3 2-6m5 13c3 0 3-2 6-2" stroke="#b6abe0" stroke-width="2"/><circle cx="24" cy="8" r="2.2" fill="p"/><circle cx="10" cy="5.5" r="1.7" fill="b"/><circle cx="26.5" cy="21.5" r="1.7" fill="m"/>',
  boom: '<path d="m16 2.5 3 6.5 6-3.5-1.5 7 6 2.5-6 3.5 3 6.5-7-1.5-3.5 6-3-6-7 2 2-7-6-3.5 6-2.5L6.5 5.5l6.5 3Z" fill="o"/><path d="m16 11 1.5 3.5 3.5 1.5-3.5 1.5L16 21l-1.5-3.5L11 16l3.5-1.5Z" fill="y"/>',
  no: '<circle cx="16" cy="16" r="12.5" fill="r"/><path d="m11.5 11.5 9 9m0-9-9 9" stroke="#fff" stroke-width="3"/>',
  flag: '<path d="M7 3.5V29" stroke="#b6abe0" stroke-width="2.6"/><path d="M7.5 5c5-3 9 3 17.5 0v13c-8.5 3-12.5-3-17.5 0Z" fill="w"/>',
  crown: '<path d="m4 9 6.5 5.5L16 5l5.5 9.5L28 9l-2.5 14h-19Z" fill="y"/><rect x="6.5" y="23" width="19" height="4.5" rx="1.5" fill="o"/><circle cx="16" cy="18" r="2" fill="p"/>',
  bell: '<path d="M13 25.5a3 3 0 0 0 6 0" fill="k"/><path d="M16 4c-6 0-8.5 5-8.5 10 0 5-1.5 6-3 9.5h23c-1.5-3.5-3-4.5-3-9.5 0-5-2.5-10-8.5-10Z" fill="y"/><path d="M12 10.5c.5-1.3 1.3-2 2.3-2.5" stroke="#fff"/>',
  bolt: '<path d="M18.5 2.5 6 18h8l-2 11.5L26 13h-8.5Z" fill="y"/>',
  race: '<path d="M7 3.5V29" stroke="#b6abe0" stroke-width="2.6"/><path d="M7.5 5h18v13h-18Z" fill="w"/><path d="M7.5 5h6v4.3h-6Zm12 0h6v4.3h-6Zm-6 4.3h6v4.4h-6Zm-6 4.4h6V18h-6Zm12 0h6V18h-6Z" fill="k" stroke-width=".8"/>',
  pencil: '<path d="M21 4.5 27.5 11 12 26.5l-8 1.5 1.5-8Z" fill="y"/><path d="m18 7.5 6.5 6.5"/><path d="m21 4.5 2-1.5c2-1 6.5 3.5 5.5 5.5L27.5 11Z" fill="p"/><path d="m4 28 1-5 4 4Z" fill="k"/>',
  eye: '<path d="M2.5 16C8 7 24 7 29.5 16 24 25 8 25 2.5 16Z" fill="w"/><circle cx="16" cy="16" r="5.5" fill="b"/><circle cx="16" cy="16" r="2.2" fill="k"/>',
  robot: '<path d="M16 9V4.5" stroke="#b6abe0" stroke-width="2.2"/><circle cx="16" cy="4" r="2" fill="o"/><rect x="4.5" y="9" width="23" height="18" rx="6" fill="b"/><rect x="8" y="13" width="16" height="9" rx="4" fill="k"/><path d="M12.5 17.5v.1m7 0v.1" stroke="#8ff0e0" stroke-width="3"/>',
  clock: '<path d="M6 6 9 9m17-3-3 3M16 4V7" stroke="#b6abe0" stroke-width="2.4"/><circle cx="16" cy="17.5" r="11" fill="w"/><path d="M16 11v6.5l4.5 3" stroke-width="2.2"/><circle cx="16" cy="17.5" r="1.5" fill="r"/>',
  single: '<circle cx="16" cy="10" r="6" fill="y"/><path d="M5 28c0-15 22-15 22 0Z" fill="v"/>',
  coin: '<circle cx="18" cy="18" r="10.5" fill="o"/><circle cx="14" cy="14" r="10.5" fill="y"/><circle cx="14" cy="14" r="7"/><path d="M17.5 10.8c-4-3-8 1-6.5 4.5 1 3 4.5 3.5 6.5 1.7M9.5 13h5m-5 2.5h4.5" stroke-width="1.7"/>',
  mask: '<path d="M4 7c8 3 16 3 24 0 1.5 9-2 19-12 21C6 26 2.5 16 4 7Z" fill="w"/><path d="M8.5 14c1.5-2 4-2 5.5 0m4 0c1.5-2 4-2 5.5 0" stroke-width="2"/><path d="M10 19c3 1 9 1 12 0-1 5-11 5-12 0Z" fill="r"/>',
  smile: '<circle cx="16" cy="16" r="12.5" fill="y"/><path d="M10.5 11.5v2.5m11-2.5v2.5" stroke-width="2.6"/><path d="M9 18.5c4.5 1.5 9.5 1.5 14 0-1 8-13 8-14 0Z" fill="r"/>',
  loupe: '<path d="m20 20 8 8" stroke-width="5"/><path d="m21 21 6.5 6.5" stroke="#b6abe0" stroke-width="2.4"/><circle cx="13.5" cy="13.5" r="9.5" fill="b"/><path d="M8.5 12.5c.5-2.2 2-3.5 4-3.8" stroke="#fff" stroke-width="2"/>',
  hand: '<path d="M9 17V8c0-2.5 3.5-2.5 3.5 0V5.5c0-2.5 3.5-2.5 3.5 0V5c0-2.5 3.5-2.5 3.5 0v3c0-2.5 3.5-2.5 3.5 0v12c0 5-3 9-8 9-4 0-6-2-8-5l-3.5-6c-1-2.5 1.5-3.5 3-2Z" fill="o"/><path d="M12.5 8v7M16 6v9m3.5-7v7"/>',
  photo: '<rect x="3.5" y="6" width="25" height="20" rx="4" fill="w"/><rect x="6.5" y="9" width="19" height="14" rx="2" fill="b"/><circle cx="20.5" cy="13" r="2" fill="y"/><path d="m6.5 21 6-7 5 6 3-3 5 4v2h-19Z" fill="m"/>',
  city: '<path d="M4 28V14h8v14m8 0V11h8v17" fill="b"/><path d="M10 28V5.5L18 3v25Z" fill="v"/><path d="M13.5 9v.1m0 4.9v.1m0 4.9v.1m-6 .1v.1m0 4.9v.1m16.5-10v.1m0 4.9v.1" stroke-width="2.6"/><path d="M2.5 28.5h27" stroke="#b6abe0" stroke-width="2"/>',
  wand: '<path d="M4.5 28 18 14.5" stroke-width="5"/><path d="M4.5 28 18 14.5" stroke="#b6abe0" stroke-width="2.2"/><path d="m21 3 2.2 5.3L29 9.5l-4.3 3.8 1.2 5.7-5-3-5 2.5 1.4-5.5-4-4 5.7-.4Z" fill="y"/><path d="M7 7.5v4M5 9.5h4m16.5 13v4m-2-2h4" stroke="#ffd36e" stroke-width="2"/>',
  apple: '<path d="M16 10c0-4 1-6 4-7" stroke="#b6abe0" stroke-width="2.4"/><path d="M17 8c3-4 7-4 8-4 0 4-4 6-8 4Z" fill="m"/><path d="M16 11c-3-2-11-2-11 6 0 6 4 12 8 12 1.5 0 2-.7 3-.7s1.5.7 3 .7c4 0 8-6 8-12 0-8-8-8-11-6Z" fill="r"/><path d="M8.5 16c.3-1.7 1.3-2.7 3-3" stroke="#fff"/>',
  feet: '<path d="M11 4c4 0 5 5 4 9l-1 4H8c-1.5-4-2-13 3-13Zm-3 15h6c1 6-5.5 6-6 0Z" fill="y"/><path d="M21 10c5 0 4.5 9 3 13h-6l-1-4c-1-4 0-9 4-9Zm-3 15h6c-.5 6-7 6-6 0Z" fill="y"/>',
  door: '<path d="M7 28V6c0-2 1-3 3-3h12c2 0 3 1 3 3v22Z" fill="o"/><path d="M11 7h10v7H11Zm0 10.5h5v7h-5Z" fill="y"/><circle cx="20.5" cy="18.5" r="1.4" fill="k"/><path d="M4 28.5h24" stroke="#b6abe0"/>',
  swirl: '<circle cx="16" cy="16" r="12.5" fill="b"/><path d="M16 16c1-2 4-1 4 1.5 0 3.5-6 4.5-8 .5-2-4.5 2-9 7-8 5 1 7 7 4 11.5" stroke-width="2.2"/>',
  heart: '<path d="M16 27.5C7 21.5 3.5 16 4.5 11c1-5.5 8.5-7 11.5-1.5C19 4 26.5 5.5 27.5 11c1 5-2.5 10.5-11.5 16.5Z" fill="k"/><path d="M9 11c.5-1.5 1.7-2.3 3-2.3" stroke="#fff"/>',
  beer: '<path d="M22 13h3c5 0 5 11 0 11h-3" stroke="#b6abe0" stroke-width="2.6"/><path d="M6.5 11H22v15c0 2-1 3-3 3H9.5c-2 0-3-1-3-3Z" fill="y"/><path d="M11.5 16v8m5.5-8v8"/><path d="M7 13c-4 0-4-6 0-6 1-4 6-4.5 8-2 4-1.5 8 1 7.5 5 0 2-1.5 3-3.5 3Z" fill="w"/>',
  chili: '<path d="M23 9c3 8-4 18-19 18 10-3 10-9 11-14 .5-4 7-7 8-4Z" fill="r"/><path d="M14 13c1-4 3-5.5 6-5.5 3 0 4.5 1.5 4.5 4.5-3-2-7-2-10.5 1ZM20.5 7.5C21 5 22.5 3.5 25 3.5" fill="m"/>',
  coffee: '<path d="M11 9c-2-2 2-3 0-5.5M17 9c-2-2 2-3 0-5.5" stroke="#b6abe0" stroke-width="2"/><path d="M22 14h2c5 0 5 8 0 8h-2.5" stroke="#b6abe0" stroke-width="2.4"/><path d="M5 12h17.5v8c0 4-2.5 6.5-6.5 6.5h-4.5C7.5 26.5 5 24 5 20Z" fill="w"/><path d="M3.5 29h21" stroke="#b6abe0" stroke-width="2"/>'
};

export const addIcons = more => { Object.assign(shapes, more); };

let count = 0;
export function icon(name, className = '') {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'), id = 'hi' + ++count, used = new Set();
  const body = shapes[name].replace(/fill="([a-z])"/g, (_, ink) => { used.add(ink); return `fill="url(#${id}${ink})"`; });
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('class', ('hab-icon ' + className).trim());
  svg.innerHTML = `<defs>${[...used].map(ink => `<linearGradient id="${id}${ink}" x1="0" y1="0" x2=".3" y2="1"><stop stop-color="${inks[ink][0]}"/><stop offset="1" stop-color="${inks[ink][1]}"/></linearGradient>`).join('')}</defs>`
    + `<g fill="none" stroke="#1f1a33" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
  return svg;
}
export const iconNames = () => Object.keys(shapes);
