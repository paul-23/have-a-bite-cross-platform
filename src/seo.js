// Datos de buscadores de cada página: título, descripción, género y jugadores. Se escriben en castellano; los
// textos de otros idiomas salen de ui.json, igual que el resto de la interfaz (scripts/build.mjs y platform/seo.js).
export const seoLanguages = Object.freeze(['es', 'ca', 'en']);
export const seoLocales = Object.freeze({ es: 'es_ES', ca: 'ca_ES', en: 'en_GB' });

export const lobbySeo = Object.freeze({
  title: 'Have a Bite · Juegos de mesa online gratis con amigos',
  description: 'Juegos de mesa, cartas y fiesta para jugar gratis con amigos desde el móvil o el ordenador. Sin descargas: crea una sala, comparte el código y a jugar.',
  keywords: 'Have a Bite, juegos de mesa online, juegos con amigos, juegos de cartas online, juegos de fiesta, juegos multijugador gratis, juegos para móvil, juegos sin descargar'
});

// [título, descripción, género, mínimo, máximo]
const games = {
  frases: ['Lengua Suelta: juego de cartas para adultos online | Have a Bite',
    'Completa frases con las respuestas más descaradas y vota la mejor. Juego de cartas +18 para fiestas, gratis y desde el móvil.', 'Cartas para adultos', 3, 12],
  organos: ['Anticuerpos: juego de cartas de órganos y virus online | Have a Bite',
    'Protege tus órganos, contagia a tus rivales y cúrate a tiempo. Juego de cartas de estrategia para 2 a 6 personas, gratis y online.', 'Cartas y estrategia', 2, 6],
  simbolos: ['Ojo Avizor: encuentra el símbolo igual, juego online | Have a Bite',
    'Encuentra antes que nadie el símbolo que comparten dos cartas. Juego de rapidez visual para 2 a 8 personas, gratis y online.', 'Rapidez visual', 2, 8],
  secuencia: ['Sintonía: juego cooperativo de cartas sin hablar | Have a Bite',
    'Jugad las cartas de menor a mayor sin hablar ni turnos, solo con intuición. Juego cooperativo online para 2 a 4 personas.', 'Cooperativo', 2, 4],
  stop: ['Alto el Lápiz: el juego de Stop o Tutti Frutti online | Have a Bite',
    'Una letra, varias categorías y una carrera para rellenarlas antes que nadie. El clásico Stop o Tutti Frutti online, gratis.', 'Palabras', 2, 12],
  guindilla: ['Guindilla: juego de cartas picante para jugar online | Have a Bite',
    'Echa picante a la olla sin pasar de 21, lanza bombas y conserva tus vasos de leche. Juego de cartas online y gratis para 2 a 8 personas.', 'Cartas y farol', 2, 8],
  madriguera: ['Madriguera: juego de bazas y apuestas online gratis | Have a Bite',
    'Apuesta cuántas bazas vas a ganar y clávalo entre zorros, erizos y víboras. Juego de cartas de bazas online y gratis para 2 a 8 personas.', 'Bazas y apuestas', 2, 8],
  ultima: ['Última: juego de cartas de colores online gratis | Have a Bite',
    'Vacía tu mano, cambia el color, fastidia al siguiente y canta «¡Última!» a tiempo. Juego de cartas online para 2 a 8 personas.', 'Cartas y reflejos', 2, 8],
  'espectro-7': ['Espectro 7: juego de cartas de arriesgar o plantarse | Have a Bite',
    'Roba otra carta o plántate con tus puntos: siete números distintos cierran la ronda y un repetido te deja a cero. Gratis y online.', 'Arriesgar', 2, 6],
  'bite-chaos': ['Bite Chaos: 30 microjuegos de reflejos multijugador | Have a Bite',
    'Esquiva, recuerda y reacciona en 30 microjuegos de pocos segundos para toda la mesa. Juego de reflejos online para 1 a 8 personas.', 'Microjuegos', 1, 8],
  duermevela: ['Duermevela: juego de cartas ilustradas y pistas | Have a Bite',
    'Elige una carta de sueños, da una pista ambigua y descubre quién te entiende. 84 ilustraciones originales, online o en persona, de 3 a 8 jugadores.', 'Cartas ilustradas', 3, 8],
  'alter-ego': ['Alter Ego: adivina el personaje famoso con amigos | Have a Bite',
    'Todos ven tu personaje menos tú: cantantes, actores, personajes de pelis, dibujos, videojuegos, deportistas y streamers. Pregunta y adivina quién eres.', 'Adivina el personaje', 2, 10],
  ahorcado: ['El Ahorcado online: adivina la palabra con amigos | Have a Bite',
    'Elige una palabra secreta o juega con una al azar y adivínala antes de que el robot esté completo. El Ahorcado online y gratis.', 'Palabras', 1, 8],
  orbit: ['Órbita: juego de pistas y dial con amigos online | Have a Bite',
    'Una pista y un dial entre dos extremos: gira y acércate a la zona secreta. Juego de intuición online, en equipo o individual, de 2 a 8 personas.', 'Intuición', 2, 8],
  clue: ['Clave Cero: adivina la palabra sin decir las prohibidas | Have a Bite',
    'Haz que tu equipo adivine la palabra secreta sin decirla ni usar las palabras prohibidas. Juego de palabras por equipos online.', 'Palabras por equipos', 3, 8],
  motitas: ['Motitas: juego de cartas de arriesgar y guardar | Have a Bite',
    'Recoge motitas y guárdalas mientras puedas: si sale una repetida pierdes lo de ese turno. Juego de cartas online para 2 a 6 personas.', 'Arriesgar', 2, 6],
  'totem-relampago': ['Tótem Relámpago: juego de reflejos y cartas online | Have a Bite',
    'Juega tu carta boca abajo y, si ves una pareja al girarlas, lánzate a por el tótem. Juego de reflejos online para 2 a 8 personas.', 'Reflejos', 2, 8],
  spark: ['Tripulación Chispa: juego de cartas explosivo online | Have a Bite',
    'Roba del mazo sin sacar una sobrecarga, para, roba y esquiva hasta quedarte a bordo. Juego de cartas online para 2 a 6 personas.', 'Cartas y riesgo', 2, 6],
  codicia: ['Codicia: juego de faroles y botín con amigos | Have a Bite',
    'Un botín y demasiadas manos: elige en secreto cuánto pides y decide hasta dónde arriesgas. Juego de faroles online para 3 a 8 personas.', 'Faroles', 3, 8],
  'bite-party': ['Bite Party: 16 minijuegos para fiestas con amigos | Have a Bite',
    'Dieciséis minijuegos para reírse, improvisar y descubrir quién conoce mejor al grupo. Juego de fiesta online para 2 a 12 personas.', 'Fiesta', 2, 12],
  'fake-news': ['Fake News: juego de faroles con titulares reales | Have a Bite',
    'Un titular real, un dato escondido y muchas mentiras convincentes: inventa la tuya y encuentra la verdad. Juego de faroles online.', 'Faroles', 3, 8],
  'michi-club': ['Michi Club: puzle de lógica de gatos online | Have a Bite',
    'Un gato por fila, columna y color: resuelve el tablero con calma o compite con tus amigos. Puzle de lógica online y gratis.', 'Lógica', 1, 8],
  'bite-escape': ['Bite Escape: escape room online cooperativo | Have a Bite',
    'Seis salas, pistas distintas en cada pantalla y dos llaves para abrir: hablad, poneos de acuerdo y escapad a tiempo. Escape room online para 1 a 6 personas.', 'Escape room', 1, 6]
};

export const gameSeo = Object.freeze(Object.fromEntries(Object.entries(games).map(([id, [title, description, genre, min, max]]) =>
  [id, Object.freeze({ title, description, genre, min, max })])));

// Preguntas frecuentes del lobby: se muestran en la página y se describen igual en los datos estructurados.
export const lobbyFaq = Object.freeze([
  ['¿Los juegos de Have a Bite son gratis?', 'Sí. Todos los juegos son gratuitos y puedes jugar como invitado, sin crear una cuenta.'],
  ['¿Hay que descargar algo para jugar?', 'No. Funciona en el navegador del móvil, de la tablet o del ordenador. Cada persona entra desde su propio dispositivo.'],
  ['¿Cuántas personas pueden jugar?', 'Depende del juego: hay retos para jugar en solitario y partidas de hasta 12 personas.'],
  ['¿Se puede jugar a distancia?', 'Sí. Comparte el enlace o el QR de la sala y jugad juntos, estéis en la misma mesa o en casas distintas.']
]);
