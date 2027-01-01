import { tr } from '../mobile-utils.js';

// Tipos de personaje que la mesa puede elegir. El color tiñe la carta y el emoji hace de sello.
export const categories = {
  espanol: { label: tr('Cantantes en español'), short: tr('Música'), icon: 'guitar', color: '#ff8f6b', real: true },
  urbano: { label: tr('Música urbana'), short: tr('Urbana'), icon: 'mic', color: '#ff6fb1', real: true },
  pop: { label: tr('Música internacional'), short: tr('Internacional'), icon: 'headphones', color: '#b88cff', real: true },
  famosos: { label: tr('Actores y directores'), short: tr('Cine'), icon: 'star', color: '#ffc455', real: true },
  tele: { label: tr('Tele y humor'), short: tr('Tele y humor'), icon: 'tv', color: '#7fb4ff', real: true },
  pantalla: { label: tr('Pelis y series'), short: tr('Pelis y series'), icon: 'clapper', color: '#ff8a5c', real: false },
  animacion: { label: tr('Dibujos y anime'), short: tr('Dibujos'), icon: 'brush', color: '#5ee3ff', real: false },
  gaming: { label: tr('Videojuegos'), short: tr('Videojuegos'), icon: 'gamepad', color: '#8cff8a', real: false },
  deporte: { label: tr('Deporte'), short: tr('Deporte'), icon: 'ball', color: '#5cf0bd', real: true },
  internet: { label: tr('Streamers e internet'), short: tr('Internet'), icon: 'phone', color: '#ff9bf5', real: true },
  historia: { label: tr('Historia y arte'), short: tr('Historia'), icon: 'temple', color: '#e8cf8a', real: true }
};
export const categoryIds = Object.keys(categories);
export const roundOptions = [1, 2, 3];
export const maxHints = 2;
// online: la app lleva los turnos y las preguntas. live: se habla en la mesa y solo se apunta el resultado.
export const playModes = ['live', 'online'];
