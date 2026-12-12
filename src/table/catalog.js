export const tableCatalog = {
  motitas: {
    title: 'Motitas', mark: '✸', players: '2–6 jugadores', genre: '5–10 minutos',
    description: 'Reúne motitas y guárdalas a tiempo. Si vuelve a salir un número, se te escapan las de ese turno.',
    rules: 'Jugad cuatro rondas. En tu turno, roba del mazo o guárdate la suma de tus cartas. Si repites un número pierdes lo reunido en ese turno. Las motitas de las tres familias distintas juntas suman cinco puntos extra. Si se agota tu tiempo se guarda lo que hayas recogido. Gana quien acumule más puntos.',
    min: 2, max: 6
  },
  'totem-relampago': {
    title: 'Tótem Relámpago', mark: '⚡', players: '2–8 jugadores', genre: '≈5 minutos',
    description: 'La mesa revela todos los símbolos a la vez. Si el tuyo tiene un gemelo, toca el tótem antes que tu rival.',
    rules: 'Hay 28 duelos. Cada duelo se revela una carta por persona y puede haber una pareja o ninguna. Si la tuya tiene un gemelo, el primero de los dos en tocar el tótem suma tres puntos. Si pulsas sin pareja, pierdes un punto y agotas tu intento de ese duelo. Gana quien termine con más puntos.',
    min: 2, max: 8
  },
  'espectro-7': {
    title: 'Espectro 7', mark: '✦', players: '2–6 jugadores', genre: 'Colección y faroleo',
    description: 'Elige un color en secreto. Si alguien quiere el mismo, se rompe. Completa los siete colores para encender el prisma.',
    rules: 'Jugad nueve rondas. Cada persona elige en secreto una de las siete cartas de color que aún no tiene o se reserva. Si hay una sola elección de ese color, esa persona se lleva la carta y sus puntos. Dos o más elecciones chocan y se anulan. El color destacado de la ronda vale tres puntos extra. Completar los siete colores da 16 puntos y deja el prisma listo para otra colección.',
    min: 2, max: 6
  }
};

export const tableIds = Object.keys(tableCatalog);
export const families = ['Nube', 'Brizna', 'Chispa'];
export const runes = ['Faro', 'Cometa', 'Marea', 'Hoja', 'Órbita', 'Corona', 'Trébol', 'Cristal', 'Rayo', 'Portal'];
export const spectrum = [
  'Granate', 'Ámbar', 'Oro', 'Jade', 'Cian', 'Añil', 'Orquídea'
];
