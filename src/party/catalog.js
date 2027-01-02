import { definition as ultima } from '../ultima/catalog.js';
import { definition as guindilla } from '../guindilla/catalog.js';
import { definition as madriguera } from '../madriguera/catalog.js';
import { definition as spark } from '../spark/catalog.js';
import { tableCatalog } from '../table/catalog.js';

export const partyCatalog = {
  ultima,
  guindilla,
  madriguera,
  ...tableCatalog,
  spark,
  clue: {
    title: 'Clave Cero', mark: '◈', players: '3–8 jugadores',
    genre: 'Palabras',
    description: 'Da pistas al equipo sin escribir la clave ni las palabras que podrían delatarla.',
    rules: 'Elegid cuántas rondas queréis en la sala; como mínimo hay una por persona, para que todo el mundo dé pistas. Quien conoce la clave puede darlas en voz alta o enviar hasta tres por escrito. Cada compañero tiene cinco intentos privados. La primera persona que acierte da al equipo 3, 2 o 1 puntos según las pistas escritas. Si la clave se resiste, quien da las pistas puede pasar. El objetivo crece con las rondas: 5 puntos en tres rondas, 8 en cinco y 13 en ocho.'
  },
  orbit: {
    title: 'Órbita', mark: '◉', players: '2–8 jugadores',
    genre: 'Intuición',
    description: 'Una pista, un dial y un punto secreto entre dos extremos. Gira, afina y descubre si pensáis en la misma órbita.',
    rules: [
      ['Una señal', 'Cada ronda, una persona ve dónde está la zona secreta entre dos extremos, como «Frío» y «Caliente». Da una pista sin cifras que lleve hasta ese punto, escrita o en voz alta. Si el tema no le convence, puede cambiarlo una vez.'],
      ['Gira el dial', 'Los demás mueven la aguja hasta donde creen que está y la fijan. Con los botones − y + se afina de uno en uno, y se puede cambiar de idea hasta que hayan elegido todos.'],
      ['Puntos', 'Cuanto más cerca del centro, más puntos: 4 si te quedas a dos o menos, 3 hasta cinco, 2 hasta nueve y 1 hasta trece.'],
      ['Entre dos', 'Es un duelo: os turnáis para dar la pista y suma puntos quien adivina. Quien la da gana 1 si el otro consigue 3 o 4, así que conviene darlas buenas. Si preferís no competir, elegid «En pareja» y sumad juntos hasta la meta.'],
      ['Tres o más', 'Quien crea la sala elige. En equipo, los puntos de quienes adivinan hacen media y suman para llegar juntos a la meta. En individual, cada persona suma los suyos y quien da la pista gana la media de la mesa.'],
      ['Rondas', 'Jugad cinco, ocho o doce rondas. En duelo y en individual se añaden las necesarias para que todos deis pista las mismas veces.']
    ]
  },
  'bite-chaos': {
    title: 'Bite Chaos', mark: '↯', players: '1–8 jugadores', genre: '30 microjuegos',
    description: 'Esquiva, memoriza y reacciona. Cada pocos segundos cambia el reto y la mesa vuelve a ponerse a prueba.',
    rules: 'Jugad de 3 a 5 minutos. Treinta retos se barajan sin repetirse: reflejos, ritmo, memoria, puntería, cálculo y nervios. Muchos tienen varias rondas seguidas y un fallo los termina. En los retos de velocidad, quien termine primero con acierto gana 100 puntos. Cada puesto posterior da 10 menos y las llegadas casi simultáneas empatan. En ¡Quieto!, Lluvia de chatarra, Tiro al blanco y los demás retos de aguantar hasta el final, cada acierto da 100 puntos. Gana quien acumule más. Puedes practicar en solitario o jugar con hasta ocho personas. Los retos de dirección admiten deslizar, flechas en pantalla y teclado.'
  },
  codicia: {
    title: 'Codicia', mark: '⬢', players: '3–8 jugadores', genre: 'Faroleo',
    description: 'Un botín y muchas manos. Pide en secreto, decide cuánto arriesgas y evita que la avaricia te cueste monedas.',
    rules: 'Jugad seis rondas. Puedes pedir hasta la cuota segura sin coste. Al superarla pagas una moneda por cada dos de exceso, redondeando hacia arriba, y tres más por cada moneda por encima del doble de la cuota. Si la suma supera el botín, quienes se pasaron pierden el cobro y pagan una moneda adicional por cada moneda de exceso. La cuota segura siempre se respeta. Gana quien acabe con más monedas en positivo.'
  },
  duermevela: {
    title: 'Duermevela', mark: '☾', players: '3–8 jugadores', genre: 'Cartas ilustradas',
    description: 'Cartas de sueños imposibles y pistas a medio camino. Que alguien te entienda, pero no todo el mundo.',
    rules: [
      ['Alguien sueña', 'Por turnos, una persona elige en secreto una carta de su mano y da una pista: una palabra, una frase, una canción, un recuerdo… Ni muy clara ni imposible.'],
      ['Todos ponen una carta', 'Los demás eligen de su mano la carta que mejor encaje con esa pista. Si sois tres, cada uno pone dos. Se mezclan todas y se descubren a la vez.'],
      ['¿Cuál era el sueño?', 'Vota la carta que crees que era la de quien sueña. No puedes votar la tuya. Una vez por partida puedes votar con tu luna llena: si aciertas ganas 2 puntos más y si fallas pierdes 1.'],
      ['Puntos', 'Si acierta parte de la mesa, quien sueña gana 3 puntos y cada persona que acierta, otros 3. Si sois cinco o más y acierta la mitad, la pista redonda da 1 más. Si aciertan todos o no acierta nadie, el sueño se desvanece: quien soñaba no gana nada y los demás ganan 2. Además, cada voto que engañe tu carta te da 1 punto, hasta 3.'],
      ['Online o en persona', 'Online la pista se escribe. En persona se dice en voz alta, se tararea o se hace con gestos, y cada cual juega sus cartas desde el móvil. Al final, el álbum guarda todos los sueños de la partida.']
    ]
  },
  'alter-ego': {
    title: 'Alter Ego', mark: '?', players: '2–10 jugadores', genre: 'Adivina el personaje',
    description: 'Todos ven tu personaje menos tú. Pregunta a la mesa, atrapa las pistas y descubre quién eres antes que nadie.',
    rules: [
      ['No sabes quién eres', 'Cada persona recibe un personaje secreto: cantantes, actores, personajes de pelis y series, dibujos, videojuegos, deportistas o streamers. Ves los de todos menos el tuyo. Toca una carta para leer su ficha o abrir Wikipedia sin salir del juego.'],
      ['Online', 'La app lleva los turnos. Haz una pregunta de sí o no, escrita o en voz alta, y la mesa responde con los botones. Si gana el sí, puedes seguir preguntando. Cuando quieras, escribe quién crees que eres. Si fallas, pasa el turno.'],
      ['En persona', 'Hablad con naturalidad. La mesa decide a quién le toca tocando su nombre y, cuando esa persona dice su respuesta, cualquiera de los demás apunta si ha acertado o ha fallado.'],
      ['Puntos y pistas', 'Quien acierta antes gana más: tantos puntos como personas quedaban por adivinar. Las pistas las da la mesa: hace falta que la mayoría vote que sí, y cada una cuesta un punto. Rendirse no da ninguno.']
    ]
  },
  'bite-party': {
    title: 'Bite Party', mark: '✦', players: '2–12 jugadores', genre: '16 minijuegos',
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
      ['Una palabra secreta', 'En solitario juegas cinco rondas al azar. Con amigos, os turnáis: escribe una palabra o frase con una pista opcional, o deja que la elija el azar.'],
      ['Carrera con palabra al azar', 'Si en tu turno eliges al azar, los demás juegan la misma palabra cada uno en su pantalla y gana quien la descubra antes. Tú miras cómo va la carrera. En la sala podéis cambiarlo a «Todos juntos» para compartir el tablero.'],
      ['Seis piezas, seis fallos', 'Toca una letra para descubrir todas sus apariciones. Cada fallo añade una pieza al robot. Si se completa, se acaba la ronda. Las vocales valen con o sin tilde. Ñ y Ç tienen su propia tecla.'],
      ['Puntos', 'Ganar una carrera vale un punto. Si la palabra la escribe alguien, los demás compartís teclado y fallos: si acertáis, un punto para cada uno; si no, el punto es de quien la escribió. En «Todos juntos» jugáis en equipo y hay que resolver al menos la mitad de las palabras.']
    ]
  },
  'bite-escape': {
    title: 'Bite Escape', mark: '◇', players: '1–6 jugadores', genre: 'Escape room',
    description: 'Seis salas, un solo reloj y pistas distintas en cada pantalla. Contadlo todo, poneos de acuerdo y escapad juntos.',
    rules: [
      ['Cada pantalla, sus pistas', 'Todos veis el mismo cierre, pero cada persona recibe pistas que nadie más ve. Leedlas en voz alta o escribidlas en el chat: solo juntándolas hay una única solución.'],
      ['El cierre es de todos', 'Cualquiera puede mover las piezas y los demás lo ven al momento. Ordenad la estantería, descifrad la caja fuerte, resolved el mural, colocad las palancas y encontrad el medallón auténtico.'],
      ['Dos llaves para abrir', 'Cuando estéis de acuerdo, dos personas giran su llave. Si alguien cambia algo, las llaves se sueltan. Un error cuesta 20 segundos.'],
      ['Suelo trampa y última puerta', 'En el suelo trampa cada persona mueve en unas direcciones y ve unas baldosas rotas. En la última puerta cada una tiene sus campanas y ve una parte de la melodía. Ahí un fallo cuesta 10 segundos.'],
      ['Tiempo, ayudas y soledad', 'Elegid entre 25, 20 o 15 minutos. En cada sala hay tres ayudas y cada una resta 30 segundos. A solas tienes todas las pistas y una sola llave.']
    ]
  }
};

export const partyIds = Object.keys(partyCatalog);
