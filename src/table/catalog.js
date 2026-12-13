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
    title: 'Espectro 7', mark: '✦', players: '2–6 jugadores', genre: 'Colección y faroleo',
    description: 'Recibe una mano de colores, decide si arriesgarte a robar y elige una carta en secreto para completar tu prisma.',
    rules: 'Jugad nueve rondas. Se reparten tres cartas en secreto a cada persona. Puedes robar una cuarta, pero si repite un color de tu mano quedas fuera de esa ronda. Elige un color que aún no tenga tu prisma o reserva tu turno. Si dos personas eligen el mismo color, sus cartas se anulan. El color destacado vale tres puntos extra. Completar los siete colores da 16 puntos y deja el prisma listo para otra colección.',
    min: 2, max: 6
  }
};

export const tableIds = Object.keys(tableCatalog);
export const families = ['Nube', 'Brizna', 'Chispa'];
export const runes = ['Faro', 'Cometa', 'Marea', 'Hoja', 'Órbita', 'Corona', 'Trébol', 'Cristal', 'Rayo', 'Portal'];
export const spectrum = [
  'Granate', 'Ámbar', 'Oro', 'Jade', 'Cian', 'Añil', 'Orquídea'
];
