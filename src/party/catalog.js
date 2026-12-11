export const partyCatalog = {
  spark: {
    title: 'Tripulación Chispa', mark: '↯', players: '2–6 jugadores',
    genre: 'Riesgo',
    description: 'Explora módulos, guarda energía y protege tus fusibles de las sobrecargas.',
    rules: 'Explora de uno a tres módulos por turno. Las celdas y núcleos cargan tu depósito, y puedes guardar la energía después de la primera carta. Una sobrecarga sin escudo vacía el depósito y quita un fusible. Una vez por turno puedes gastar una herramienta para blindarte o ver la próxima carta. Gana quien acumule siete de energía o conserve los últimos fusibles.'
  },
  clue: {
    title: 'Clave Cero', mark: '◈', players: '3–8 jugadores',
    genre: 'Palabras',
    description: 'Da pistas al equipo sin escribir la clave ni las palabras que podrían delatarla.',
    rules: 'En cada una de las cinco rondas, una persona conoce la clave y puede dar las pistas en voz alta o enviar hasta tres por escrito. Cada compañero tiene cinco intentos privados. La primera persona que acierte da al equipo 3, 2 o 1 puntos según las pistas escritas. Si la clave se resiste, quien da las pistas puede pasar. El objetivo del equipo son ocho puntos.'
  },
  orbit: {
    title: 'Órbita', mark: '◉', players: '2–8 jugadores',
    genre: 'Intuición',
    description: 'Una pista para todo el equipo. Cada persona gira el dial y el grupo intenta acercarse al punto secreto.',
    rules: 'En cada una de las cinco rondas, una persona ve el punto objetivo en un eje y da una pista sin cifras, en voz alta o por escrito. Cada compañero mueve el dial y confirma su propia posición. Se revela la mediana del grupo y se ganan hasta tres puntos según la distancia al objetivo. El equipo gana con ocho puntos.'
  },
  'bite-chaos': {
    title: 'Bite Chaos', mark: '↯', players: '1–8 jugadores', genre: '20 microjuegos',
    description: 'Esquiva, memoriza y reacciona. Cada pocos segundos cambia el reto y la mesa vuelve a ponerse a prueba.',
    rules: 'Jugad de 3 a 5 minutos. Los retos se barajan y cambian automáticamente. Cada reto superado da 100 puntos y gana quien acumule más. Puedes practicar en solitario o jugar con hasta ocho personas. Los retos de dirección admiten deslizar, flechas en pantalla y teclado.'
  },
  codicia: {
    title: 'Codicia', mark: '⬢', players: '3–8 jugadores', genre: 'Faroleo',
    description: 'Un botín y muchas manos. Elegid en secreto cuánto os lleváis. Si entre todos pedís demasiado, nadie cobra.',
    rules: 'Jugad seis rondas. En cada una, elige en secreto cuántas monedas quieres, incluso cero. Cuando toda la mesa confirme, se revelan las cantidades. Si la suma supera el botín, nadie cobra. Si alcanza o queda por debajo del límite, cada persona cobra lo que pidió. Gana quien acumule más monedas; si hay empate en cabeza, se comparte la victoria.'
  },
  'bite-party': {
    title: 'Bite Party', mark: '✦', players: '2–12 jugadores', genre: '14 minijuegos',
    description: 'Una sala para leer la mesa, improvisar, reírse y descubrir quién conoce mejor al grupo.',
    rules: 'Crea una sala y comparte el código. Elegid un minijuego o Mezcla Party para ir cambiando entre rondas. Hay partidas desde dos personas y algunos juegos necesitan al menos tres. El contenido picante es opcional; puedes pasar cualquier verdad o reto.'
  }
};

export const partyIds = Object.keys(partyCatalog);
