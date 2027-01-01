// Objetos y herramientas de las aventuras, con el trazo de los iconos de la casa.
import { addIcons } from '../icons.js';

addIcons({
  waves: '<path d="M3 13c4-5 7-5 10 0s6 5 9 0 5-4 7-2v15c-9 4-17 4-26 0Z" fill="b"/><path d="M5 19c3-3 6-3 9 0s6 3 9 0 4-2 5-1" stroke="#fff"/>',
  anchor: '<path d="M16 10v17M10 13.5h12" stroke-width="5.5"/><path d="M16 10v17M10 13.5h12" stroke="#a9c8ef" stroke-width="2.6"/><path d="M5 19c0 7 5 10 11 10s11-3 11-10l-4 2c-1 3-4 4-7 4s-6-1-7-4Z" fill="b"/><circle cx="16" cy="6.5" r="3.6" fill="y"/>',
  shell: '<path d="M16 28c-3 0-5-1-5-3C5 22 2.5 17 4 12.5 6 6 11 4 16 4s10 2 12 8.5C29.5 17 27 22 21 25c0 2-2 3-5 3Z" fill="p"/><path d="M16 25V5M13 25 8 7.5M19 25l5-17.5M11.5 24 4.5 14M20.5 24l7-10"/>',
  compass: '<circle cx="16" cy="16" r="12.5" fill="y"/><circle cx="16" cy="16" r="9" fill="w"/><path d="m21 9-2.5 9.5L11 23l2.5-9.5Z" fill="r"/><path d="M13.5 13.5 11 23l7.5-4.5Z" fill="b"/>',
  crab: '<path d="M8 21 3.5 24M9 24l-3 4m18-7 4.5 3M23 24l3 4M10 15 7 11m15 4 3-4" stroke="#f2767a" stroke-width="2.6"/><path d="M7 12C2 11 2 4 7 4L6 7.5 10 7c0 3-1 5-3 5Zm18 0c5-1 5-8 0-8l1 3.5-4-.5c0 3 1 5 3 5Z" fill="r"/><ellipse cx="16" cy="20" rx="9.5" ry="7" fill="r"/><path d="M13 17.5v1.5m6-1.5v1.5" stroke-width="2.6"/>',
  boat: '<path d="M15 3v18H4C6 13 9 7 15 3Z" fill="w"/><path d="M17.5 7c5 3 8 8 9 14h-9Z" fill="o"/><path d="M3 23h26c-1 4-4 6-7 6H10c-3 0-6-2-7-6Z" fill="b"/>',
  octopus: '<path d="M7 14c0-14 18-14 18 0v5c0 3 4 3 4 6 0 3-5 3-6 0-1 5-5 5-6 1h-2c-1 4-5 4-6-1-1 3-6 3-6 0 0-3 4-3 4-6Z" fill="v"/><path d="M12.5 13v2m7-2v2" stroke-width="2.8"/>',
  timepiece: '<path d="M9 29V11c0-10 14-10 14 0v18Z" fill="o"/><circle cx="16" cy="11" r="5" fill="w"/><path d="M16 8v3l2 1.5M16 18.5v5"/><circle cx="16" cy="25" r="2" fill="y"/>',
  candle: '<path d="M16 3c4 4 4 8 0 8s-4-4 0-8Z" fill="o"/><path d="M16 9v4"/><path d="M11.5 13h9v11h-9Z" fill="w"/><path d="M14.5 13v4.5"/><path d="M5 24h20c0 3-2 4.5-5 4.5H10c-3 0-5-1.5-5-4.5Z" fill="y"/><circle cx="26.5" cy="24" r="3"/>',
  violin: '<path d="m18 13 8-8 2 2-8 8" fill="k"/><path d="M13 12c3-3 5-2 6-1l2 2c1 1 2 3-1 6-1.5 1.5-1 3-2 5-2 4-7 5-10.5 1.5S3.5 17 7.5 15c2-1 4-1.5 5.5-3Z" fill="o"/><path d="m8.5 23.5 10-10M9 18c1.5 0 3 2 2 3.5m3.5 1c0-1.5-2-3-3.5-2" stroke-width="1.3"/>',
  book: '<path d="M7 6c0-2 1-3 3-3h16v22H10c-2 0-3 1-3 2Z" fill="r"/><path d="M7 27c0-1.5 1-2.5 3-2.5h16V29H10c-2 0-3-1-3-2Z" fill="w"/><path d="M12.5 8.5h8v4h-8Z" fill="y"/>',
  hat: '<path d="M9 22 8 6c0-3 16-3 16 0l-1 16Z" fill="k"/><path d="M8.7 17h14.6l-.3 5H9Z" fill="r"/><path d="M2.5 22c7-2 20-2 27 0 0 6-27 6-27 0Z" fill="k"/>',
  idol: '<path d="M8 29V9c0-4 3-6 8-6s8 2 8 6v20Z" fill="w"/><path d="M8 11h6l1 9h2l1-9h6" /><path d="M11 14.5h1.5m7 0H21M12.5 24h7" stroke-width="2.4"/>',
  cobra: '<path d="M12 27c-5 0-7-4-3-5.5 4-1.5 9 2 13-.5 3-2-1-5-2-7" stroke-width="6"/><path d="M12 27c-5 0-7-4-3-5.5 4-1.5 9 2 13-.5 3-2-1-5-2-7" stroke="#62dcae" stroke-width="3.2"/><path d="M18 3c7 0 9 5 7 9-1 3-4 5-7 5s-6-2-7-5c-2-4 0-9 7-9Z" fill="m"/><path d="M15.5 8v1.5m5-1.5v1.5" stroke-width="2.6"/><path d="M18 13v3l-1.5 2M18 16l1.5 2" stroke="#f2565f"/>',
  parrot: '<path d="M14 22 9 30l8-3" fill="b"/><path d="M10 11C10 5 14 3 18 3c6 0 9 5 8 11-1 8-6 12-11 12-4 0-5-5-5-9Z" fill="r"/><path d="M14 14c6-2 9 1 9 4-1 4-4 7-8 7-3-3-3-7-1-11Z" fill="m"/><path d="M10.5 9C6 8 4 11 5 15c3 0 5-1 6-3Z" fill="y"/><path d="M15.5 8v.5" stroke-width="3"/>',
  diamond: '<path d="M9 5h14l6 8-13 15L3 13Z" fill="b"/><path d="M3 13h26M9 5l3 8 4 15 4-15 3-8m-11 8 4-8 4 8"/>',
  flower: '<path d="M16 14c-3-4-3-10 0-11 3 1 3 7 0 11Zm1 1c2-5 7-7 10-5 1 3-4 7-10 5Zm0 2c5 0 9 4 8 8-3 2-8-2-8-8Zm-2 0c0 6-5 10-8 8-1-4 3-8 8-8Zm0-2C9 17 4 13 5 10c3-2 8 0 10 5Z" fill="p"/><circle cx="16" cy="16" r="3.6" fill="y"/>',
  fire: '<path d="M17 2.5c1 6 9 8 9 17 0 6-5 10-10 10S6 25 6 19.5c0-4 2-6 4-8 0 2 1 3 2.5 3C14 10 13 6 17 2.5Z" fill="o"/><path d="M16.5 15c0 3.5 4 4.5 4 8.5 0 3-2 5-4.5 5s-4.5-2-4.5-5c0-3.5 3.5-4.5 5-8.5Z" fill="y"/>',
  basket: '<path d="M8 14C8 1 24 1 24 14" stroke="#b6abe0" stroke-width="2.6"/><path d="M4 14h24l-3 13c-.5 1.5-1.5 2-3 2H10c-1.5 0-2.5-.5-3-2Z" fill="o"/><path d="M3 11.5h26V16H3Zm8.5 8 .5 6m4-6v6m4.5-6-.5 6" fill="y"/>',
  safe: '<path d="M7 27v2.5m18-2.5v2.5" stroke-width="3"/><rect x="3.5" y="4" width="25" height="23" rx="4" fill="b"/><rect x="7" y="7.5" width="18" height="16" rx="2.5" fill="w"/><circle cx="16" cy="15.5" r="4.5" fill="y"/><path d="M16 11v2m0 5v2m-4.5-4.5h2m5 0h2"/>',
  plus: '<path d="M12.5 4h7v8.5H28v7h-8.5V28h-7v-8.5H4v-7h8.5Z" fill="m"/>',
  plug: '<path d="M16 21v3c0 4-4 4-4 7" stroke="#b6abe0" stroke-width="2.6"/><path d="M11.5 3v7m9-7v7" stroke-width="3"/><path d="M6.5 9.5h19V13c0 5-4 8.5-9.5 8.5S6.5 18 6.5 13Z" fill="y"/>',
  medal: '<path d="M9 3h5l4 9-5 2Z" fill="r"/><path d="M23 3h-5l-4 9 5 2Z" fill="b"/><circle cx="16" cy="20.5" r="8.5" fill="y"/><path d="m16 15.5 1.6 3.3 3.6.5-2.6 2.5.6 3.6L16 23.7l-3.2 1.7.6-3.6-2.6-2.5 3.6-.5Z" fill="w"/>',
  scroll: '<path d="M8 5h17c-2 1-2 2-2 4v16c0 2-1 3.5-3 3.5H8c-2 0-3-1.5-3-3.5h13" fill="w"/><path d="M8 5c-2 0-3 1.5-3 3.5S6 12 8 12h1v13h9c0 2 1 3.5 2 3.5 2 0 3-1.5 3-3.5V9c0-2 0-4 2-4Z" fill="w"/><path d="M13 11h6.5M13 15.5h6.5M13 20h4"/>',
  wrench: '<path d="M27.5 8.5c1.5 5-3.5 9.5-8.5 8L9 27c-2.5 2.5-6-1-3.5-3.5L15.5 13c-1.5-5 3-10 8-8.5l-4 4 .5 3.5 3.5.5Z" fill="w"/><circle cx="7.5" cy="25" r=".8"/>',
  whisper: '<path d="M4 6h24v16H16l-6 6v-6H4Z" fill="v"/><path d="M10 14h.1m5.9 0h.1m5.9 0h.1" stroke-width="3.4"/>',
  ribbon: '<path d="m14 16-5 12 4-1.5 3 2.5 1-11m1-2 5 12-4-1.5-3 2.5" fill="p"/><path d="M14 13C9 5 3 6 3 13s6 8 11 2m4-2c5-8 11-7 11 0s-6 8-11 2" fill="p"/><rect x="12.5" y="10.5" width="7" height="7" rx="2.5" fill="r"/>',
  unlocked: '<path d="M10 15v-4a6 6 0 0 1 11.5-2" stroke="#b6abe0" stroke-width="3.2"/><rect x="6" y="14" width="20" height="14" rx="4" fill="m"/><circle cx="16" cy="20" r="2" fill="k"/><path d="M16 22v2.5"/>'
});
