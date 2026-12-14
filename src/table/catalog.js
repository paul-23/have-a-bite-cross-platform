import { tr } from '../mobile-utils.js';
export const tableCatalog = {
  motitas: {
    title: 'Motitas', mark: '✸', players: '2–6 jugadores', genre: '5–10 minutos',
    description: 'Reúne motitas y guárdalas a tiempo. Si vuelve a salir un número, se te escapan las de ese turno.',
    rules: 'Jugad cuatro rondas. En tu turno, roba del mazo o guárdate la suma de tus cartas. Si repites un número pierdes lo reunido en ese turno. Las motitas de las tres familias distintas juntas suman cinco puntos extra. Si se agota tu tiempo se guarda lo que hayas recogido. Gana quien acumule más puntos.',
    min: 2, max: 6
  },
  'totem-relampago': {
    title: 'Tótem Relámpago', mark: '⚡', players: '2–8 jugadores', genre: '≈5 minutos',
    description: 'Baja tu carta y espera la revelación. Si tu símbolo tiene un gemelo, corre a por el tótem.',
    rules: 'Hay 28 duelos. Cada persona baja su carta boca abajo. Cuando todos la hayan bajado o se agote la cuenta atrás, se revelan a la vez. Si tu símbolo tiene un gemelo, el primero de los dos en tocar el tótem suma tres puntos. Una llegada casi simultánea da dos puntos a cada uno. Pulsar sin pareja resta un punto y agota tu intento del duelo.',
    min: 2, max: 8
  },
  'espectro-7': {
    title: 'Espectro 7', mark: '✦', players: '2–6 jugadores', genre: 'Riesgo y estrategia',
    description: 'Pide otra carta o asegura tus puntos. Siete números distintos cierran la ronda. Uno repetido puede costártelo todo.',
    rules: [
      ['Pide todas las que quieras', 'Cada ronda empieza con una carta por persona. Sigue pidiendo hasta plantarte, repetir un número sin protección o completar el espectro. Tienes 24 segundos por decisión. Si se agotan, te plantas y guardas los puntos de tu fila.'],
      ['Tus comodines', 'Se guardan en privado, incluso entre rondas. Mientras sigas en juego puedes usarlos aunque otra persona tenga el turno. Toca una carta, elige a quién entregarla y confirma. También puedes elegirte a ti.'],
      ['Vida extra', 'Si repites, tienes 12 segundos para gastar una vida de tu mano o perder esa ronda y conservarla. También puedes colocarla antes sobre una fila para anular automáticamente el próximo repetido. Una vida colocada caduca al acabar la ronda.'],
      ['Bloqueo y Roba tres', 'Bloqueo planta al jugador elegido con sus puntos actuales. Roba tres le reparte tres cartas, salvo que pierda la ronda o complete el espectro. Si usa una vida, continúa el robo. Los comodines que reciba se guardan en su mano.'],
      ['Cómo puntúas', 'Suma los números, aplica el ×2 y después añade las sumas. Cada Eco añade el número más alto de tu fila. Por ejemplo, 3 y 10 con ×2, +6 y Eco dan 42 puntos. Solo los números cuentan para completar el espectro.'],
      ['Fin de la ronda', 'Siete números distintos cierran la ronda de inmediato y dan 15 extra. También se puntúa cuando todos se han plantado o han repetido. Cuando alguien llega a 200, gana la puntuación más alta al cerrar esa ronda.'],
      ['Las 96 cartas', 'Hay un cero y tantas copias de cada número del 1 al 12 como indica su valor. Hay tres cartas de cada acción, cinco sumas (+2, +4, +6, +8 y +10), un ×2 y dos Ecos. El primer turno va rotando y solo se barajan los descartes al agotarse el mazo.'],
      ['Modo Prisma', 'En nueve rondas elige en secreto un color que te falte. Puedes arriesgarte a robar. Si repites un color de tu mano pierdes la ronda. Un choque anula las elecciones salvo un bloqueo único. El destacado suma tres extra y completar la colección suma 16.']
    ],
    min: 2, max: 6
  }
};

export const tableIds = Object.keys(tableCatalog);
export const families = [tr('Nube'), tr('Brizna'), tr('Chispa')];
export const runes = [tr('Faro'), tr('Cometa'), tr('Marea'), tr('Hoja'), 'Órbita', tr('Corona'), tr('Trébol'), tr('Cristal'), tr('Rayo'), 'Portal'];
export const spectrum = [
  tr('Granate'), tr('Ámbar'), tr('Oro'), 'Jade', tr('Cian'), tr('Añil'), tr('Orquídea')
];

export function prismBonus(color, highlight, power) {
  if (color === highlight) return 3;
  return power === 'echo' && Math.abs(color - highlight) === 1 ? 2 : 0;
}
