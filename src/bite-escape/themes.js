import { tr } from '../mobile-utils.js';
import './icons.js';

// Cada aventura cambia la historia, los objetos y el decorado. Los acertijos se sortean aparte.
export const themes = {
  faro: {
    icon: 'waves', name: tr('El faro apagado'),
    story: tr('El farero ha desaparecido y se acerca la tormenta. Subid a la torre y encended la luz antes de que llegue el barco.'),
    ending: tr('La luz barre el mar y el barco vira a tiempo. ¡Lo habéis conseguido!'),
    failure: tr('La tormenta ha llegado antes que la luz.'),
    items: [['anchor', tr('Ancla')], ['shell', tr('Concha')], ['compass', tr('Brújula')], ['crab', tr('Cangrejo')], ['boat', tr('Velero')], ['octopus', tr('Pulpo')]],
    scenes: {
      order: tr('El farero guardaba sus tesoros en un orden muy suyo.'),
      code: tr('Detrás del cuadro del capitán hay una caja fuerte.'),
      sums: tr('Alguien ha pintado cuentas en la pared con agua de mar.'),
      levers: tr('Sin corriente no hay luz: toca arreglar el generador.'),
      medals: tr('Solo una medalla es la del farero. Las demás son copias.'),
      floor: tr('La escalera de madera está podrida. Cuidado con cada paso.'),
      ritual: tr('Las campanas de niebla abren la sala de la lámpara.')
    }
  },
  mansion: {
    icon: 'timepiece', name: tr('La mansión del relojero'),
    story: tr('A medianoche la casa se cerrará para siempre. Encontrad la salida antes de la última campanada.'),
    ending: tr('Suena la última campanada y ya estáis en el jardín. ¡Lo habéis conseguido!'),
    failure: tr('Ha sonado la última campanada y la casa se ha cerrado.'),
    items: [['candle', tr('Vela')], ['clock', tr('Reloj')], ['violin', tr('Violín')], ['book', tr('Libro')], ['bell', tr('Campana')], ['hat', tr('Sombrero')]],
    scenes: {
      order: tr('El mayordomo no soporta que le cambien nada de sitio.'),
      code: tr('El reloj de pared esconde una caja fuerte.'),
      sums: tr('El papel pintado del pasillo está lleno de cuentas.'),
      levers: tr('Las luces del salón parpadean: alguien ha tocado los plomos.'),
      medals: tr('El relojero escondió su medallón entre imitaciones.'),
      floor: tr('El pasillo de los retratos tiene trampillas.'),
      ritual: tr('El gran reloj solo se abre con su melodía.')
    }
  },
  templo: {
    icon: 'idol', name: tr('El templo perdido'),
    story: tr('Habéis cogido la reliquia y el templo se viene abajo. Salid antes de que caiga la última piedra.'),
    ending: tr('Saltáis fuera justo cuando se hunde la entrada. ¡Lo habéis conseguido!'),
    failure: tr('La última piedra ha tapado la salida.'),
    items: [['idol', tr('Ídolo')], ['cobra', tr('Cobra')], ['parrot', tr('Loro')], ['diamond', tr('Diamante')], ['flower', tr('Flor')], ['fire', tr('Fuego')]],
    scenes: {
      order: tr('El altar espera sus ofrendas en el orden correcto.'),
      code: tr('Una losa con números corta el paso.'),
      sums: tr('Los antiguos dejaron sus cuentas talladas en el muro.'),
      levers: tr('Las palancas de piedra mueven el puente.'),
      medals: tr('El guardián solo acepta el medallón verdadero.'),
      floor: tr('Algunas losas se hunden al pisarlas.'),
      ritual: tr('Los gongs sagrados abren la última puerta.')
    }
  }
};

export const levels = {
  calm: [tr('Tranquila'), tr('Acertijos más cortos y pistas directas.')],
  normal: [tr('Normal'), tr('El reto justo para una buena noche.')],
  expert: [tr('Experta'), tr('Más piezas, pistas retorcidas y poco tiempo.')]
};

// Nombre de cada sala y lo que hay que conseguir, en una frase.
export const rooms = {
  order: ['basket', tr('La estantería'), tr('Poned los objetos en orden, de izquierda a derecha.'), tr('Toca dos objetos para cambiarlos de sitio.')],
  code: ['safe', tr('La caja fuerte'), tr('Encontrad la combinación. Ninguna cifra se repite.'), tr('Girad los números y, cuando estéis de acuerdo, abrid.')],
  sums: ['plus', tr('El mural'), tr('Averiguad cuánto vale cada símbolo: del 1 al 9 y sin repetir.'), tr('Poned su valor debajo de cada símbolo.')],
  levers: ['plug', tr('El cuadro de palancas'), tr('Dejad cada palanca como toca: arriba o abajo.'), tr('Toca una palanca para moverla.')],
  medals: ['medal', tr('La vitrina'), tr('Solo un medallón es auténtico: el que cumple todas las pistas.'), tr('Tachad los falsos hasta que quede uno.')],
  floor: ['feet', tr('El suelo trampa'), tr('Llevad la ficha hasta la salida sin pisar baldosas rotas.'), tr('Cada persona mueve en unas direcciones y ve unas baldosas.')],
  ritual: ['bell', tr('La última puerta'), tr('Tocad la melodía entera sin equivocaros.'), tr('Cada persona tiene sus campanas y ve una parte de la melodía.')]
};

const line = 'fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"';
// Símbolos del mural: distintos en forma y color, y fáciles de nombrar en voz alta.
export const symbols = [
  [tr('Sol'), '#ffd15c', `<circle cx="16" cy="16" r="6" fill="currentColor"/><path ${line} d="M16 3v4M16 25v4M3 16h4M25 16h4M7 7l3 3M22 22l3 3M25 7l-3 3M10 22l-3 3"/>`],
  [tr('Luna'), '#a9c4ff', '<path fill="currentColor" d="M20 4a12.5 12.5 0 1 0 8 17A10.5 10.5 0 0 1 20 4"/>'],
  [tr('Rayo'), '#ff9d6b', '<path fill="currentColor" d="M18 2 6 18h8l-2 12 14-17h-9z"/>'],
  [tr('Gota'), '#5fe3ee', '<path fill="currentColor" d="M16 2.500C21 9.5 25.5 14 25.5 19.500a9.5 9.5 0 0 1-19 0C6.5 14 11 9.5 16 2.5"/>'],
  [tr('Hoja'), '#8fe388', `<path fill="currentColor" d="M27 4C12 4 5 10 5 19c0 5 3 8 7 8C22 27 27 18 27 4"/><path fill="none" stroke="#0005" stroke-width="2.2" stroke-linecap="round" d="M6 28C9 20 14 14 21 10"/>`]
];

export const bells = [[tr('Roja'), '#ff7272'], [tr('Amarilla'), '#ffd25e'], [tr('Verde'), '#74e08a'], [tr('Azul'), '#6cb6ff'], [tr('Morada'), '#c08bff'], [tr('Blanca'), '#f3f1ff']];

export const shapes = [tr('forma redonda'), tr('forma de estrella'), tr('forma de escudo'), tr('forma de rombo')];
export const metals = [[tr('color oro'), '#ffd66b', '#b77a1c'], [tr('color plata'), '#e8eef7', '#8492a8'], [tr('color cobre'), '#f2a06e', '#9a4a26']];
export const arrows = ['↑', '→', '↓', '←'];
export const directions = [tr('arriba'), tr('derecha'), tr('abajo'), tr('izquierda')];
