import { definition as ultima } from '../ultima/catalog.js';
import { tableCatalog } from '../table/catalog.js';

export const partyCatalog = {
  ultima,
  ...tableCatalog,
  spark: {
    title: 'Tripulación Chispa', mark: '↯', players: '2–6 jugadores',
    genre: 'Riesgo',
    description: 'Explora módulos, guarda energía y protege tus fusibles de las sobrecargas.',
    rules: [
      ['La misión', 'Gana al guardar siete de energía o ser el último piloto en vuelo. Empiezas con tres fusibles, dos herramientas y dos maniobras privadas.'],
      ['Explorar o guardar', 'Descubre de uno a tres módulos. Cada celda da una energía y cada núcleo da dos. Guarda la carga para pasar el turno. Una sobrecarga sin escudo quema un fusible, vacía la carga pendiente y termina tu turno. Al perder el último fusible quedas fuera.'],
      ['Herramientas', 'Una vez por turno, gasta una herramienta para protegerte de una sobrecarga o ver hasta tres cartas en orden. Solo tú ves el radar. Si el escudo absorbe una sobrecarga, al guardar puedes devolverla en secreto a una de las tres primeras posiciones para recuperar una herramienta.'],
      ['Maniobras', 'Juega una por turno. Con Desvío mandas la próxima carta al fondo. Remolino baraja el mazo. Reserva guarda la carga y te permite seguir explorando. Prueba a combinar el radar con Desvío.'],
      ['Suministros y reparación', 'Los suministros reponen una herramienta y una maniobra si tienes espacio. Reparación recupera un fusible, hasta un máximo de tres.']
    ]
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
    title: 'Bite Chaos', mark: '↯', players: '1–8 jugadores', genre: '24 microjuegos',
    description: 'Esquiva, memoriza y reacciona. Cada pocos segundos cambia el reto y la mesa vuelve a ponerse a prueba.',
    rules: 'Jugad de 3 a 5 minutos. Los retos se barajan y cambian automáticamente. En los retos de velocidad, quien termine primero con acierto gana 100 puntos. Cada puesto posterior da 10 menos y las llegadas casi simultáneas empatan. En ¡Quieto! y en los retos de aguantar hasta el final, cada acierto da 100 puntos. Gana quien acumule más. Puedes practicar en solitario o jugar con hasta ocho personas. Los retos de dirección admiten deslizar, flechas en pantalla y teclado.'
  },
  codicia: {
    title: 'Codicia', mark: '⬢', players: '3–8 jugadores', genre: 'Faroleo',
    description: 'Un botín y muchas manos. Pide en secreto, decide cuánto arriesgas y evita que la avaricia te cueste monedas.',
    rules: 'Jugad seis rondas. Puedes pedir hasta la cuota segura sin coste. Al superarla pagas una moneda por cada dos de exceso, redondeando hacia arriba, y tres más por cada moneda por encima del doble de la cuota. Si la suma supera el botín, quienes se pasaron pierden el cobro y pagan una moneda adicional por cada moneda de exceso. La cuota segura siempre se respeta. Gana quien acabe con más monedas en positivo.'
  },
  'bite-party': {
    title: 'Bite Party', mark: '✦', players: '2–12 jugadores', genre: '14 minijuegos',
    description: 'Una sala para leer la mesa, improvisar, reírse y descubrir quién conoce mejor al grupo.',
    rules: 'Crea una sala y comparte el código. Elegid un minijuego o Mezcla Party para ir cambiando entre rondas. Hay partidas desde dos personas y algunos juegos necesitan al menos tres. El contenido picante es opcional; puedes pasar cualquier verdad o reto.'
  },
  'fake-news': {
    title: 'Fake News', mark: '▤', players: '3–8 jugadores', genre: 'Engaño y humor',
    description: 'Una noticia real, un hueco y muchas mentiras creíbles. Inventa la tuya y descubre qué pasó de verdad.',
    rules: 'Jugad cinco rondas. Completad el titular por separado con una respuesta falsa. Luego votad cuál creéis que es la auténtica. Ganáis dos puntos por acertar y uno por cada persona que pique con vuestra mentira. Al revelar podéis consultar la fuente. Las respuestas duplicadas o iguales a la verdadera se retiran. Gana quien sume más puntos.'
  },
  'michi-club': {
    title: 'Michi Club', mark: '✿', players: '1–8 jugadores', genre: 'Lógica',
    description: 'Un gato por color. Sigue las pistas a tu ritmo o reta a tus amigos a encontrarlos antes que tú.',
    rules: [
      ['Un escondite por color', 'Hay un gato en cada zona, en cada fila y en cada columna. Dos gatos nunca se tocan, ni siquiera por las esquinas. Cada color corresponde a un gatito. Toca su silueta para resaltar la zona.'],
      ['Marca tus descartes', 'Toca una casilla para poner o borrar una cruz. Arrastra para marcar varias. Activa «Cruces automáticas» para ver una cruz tenue donde ya no puede haber un gato.'],
      ['Busca con dos toques', 'Da dos toques rápidos en la misma casilla para buscar. También puedes pulsar Intro con el teclado. Cada fallo cuesta una vida y tienes tres por tablero. Una pista descubre un gato sin darte sus 10 puntos.'],
      ['A tu ritmo', 'Avanza sin reloj. Cada tres niveles el tablero crece hasta 10×10. Cada gato que encuentras vale 10 puntos y completar el tablero da 20 más. Empezar de nuevo cuenta como otro intento, reanudar no. En Libre puedes practicar sin afectar a tu clasificación.'],
      ['Reto diario', 'Todos recibís el mismo tablero de 11×11 a 14×14. Cambia a las 00:00 UTC. Con una cuenta, la primera victoria del día suma en el ranking mundial y entra en la clasificación de hoy. En los tableros grandes, pulsa + para ampliar y desliza para moverte.'],
      ['Carrera entre amigos', 'Jugad tres rondas. En cada una, todos resolvéis el mismo tablero a la vez. Cada gato vale 10 puntos y completar el tablero da 20 más. Los dos primeros ganan 10 y 5 extra. Cuando alguien termina, quedan como máximo 15 segundos. Gana quien acumule más puntos.']
    ]
  },
  ahorcado: {
    title: 'El Ahorcado', mark: 'A', players: '1–8 jugadores', genre: 'Palabras',
    description: 'Esconde una palabra o deja que la elija el azar. ¿Podréis descubrirla antes de que se monte el robot?',
    rules: [
      ['Una palabra secreta', 'En solitario juegas cinco rondas al azar. Con amigos, os turnáis para escribir una palabra o frase con una pista opcional. Si eliges al azar, tú también puedes adivinar.'],
      ['Seis piezas, seis fallos', 'Toca una letra para descubrir todas sus apariciones. Cada fallo añade una pieza al robot. Si se completa, se acaba la ronda. Las vocales valen con o sin tilde. Ñ y Ç tienen su propia tecla.'],
      ['Una misión en equipo', 'Todos compartís teclado y fallos. Quien escribe la palabra observa la ronda. Para ganar hay que resolver al menos la mitad de las palabras.']
    ]
  },
  'bite-escape': {
    title: 'Bite Escape', mark: '◇', players: '1–6 jugadores', genre: 'Escape · 10–20 min',
    description: 'El farero ha desaparecido. Gira los prismas, descifra sus mensajes y devuelve la luz a la torre.',
    rules: [
      ['El secreto de los prismas', 'Desliza el dedo o usa las flechas para girar. Marca el símbolo de cada adivinanza en orden y abre el sello. Un fallo cuesta 10 segundos.'],
      ['Una fuga en 15 minutos', 'Superad tres zonas con tres mecanismos cada una. El control cambia en cada prueba. En solitario tienes todas las pistas.'],
      ['Hablad entre vosotros', 'Leed las pistas en voz alta o enviadlas al panel. Solo quien tiene el control puede probar la solución.'],
      ['Mapa, señales y turbinas', 'Dibuja el camino sin repetir estrellas, toca las campanas en orden y desliza los diales para ajustarlos. Las reglas cambian en cada capítulo.'],
      ['El tiempo es compartido', 'Un fallo cuesta 15 segundos. Una ayuda revela otro paso de la solución a cambio de 20 segundos.']
    ]
  }
};

export const partyIds = Object.keys(partyCatalog);
