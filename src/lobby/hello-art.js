// Qué lleva cada tema de la carta de bienvenida: el fondo, con un degradado muy ligero, el color de la frase y el objeto.
import { draw, objects } from './drawings.js';

const cream = '#fff2dc', ink = '#1d1742';
const papers = {
  dish: ['#3b70ff', '#2350e6'],
  clock: ['#ffd345', '#ffb920'],
  cards: ['#ee2f59', '#d0134a'],
  trophy: ['#6b41ff', '#4f22dd'],
  heart: ['#9a3a8c', '#722466'],
  bubble: ['#0d9a5e', '#037a4b'],
  dice: ['#2583fa', '#0f63df'],
  phone: ['#4a55ff', '#2f35e0'],
  weight: ['#f7503b', '#df3326'],
  clover: ['#129457', '#04713f'],
  coffee: ['#f7571f', '#e24212'],
  moon: ['#3a2f8a', '#211a5c'],
  pizza: ['#e83547', '#c81a34'],
  party: ['#8b35ee', '#6917cf'],
  sofa: ['#0f959f', '#057682'],
  gift: ['#ea2b51', '#cb133f'],
  pumpkin: ['#43308a', '#271a5e']
};

export function scene(id) {
  const [light, deep] = papers[id];
  return { paper: `linear-gradient(160deg, ${light}, ${deep})`, colors: [light, deep], pen: id === 'clock' ? ink : cream, drawing: draw(objects[id]) };
}
