const lines = value => value.trim().split('\n').map(line => line.trim());
const table = value => lines(value).map(line => line.split(' | '));

export const seconds = lines(`
  Tres cosas que harían sospechoso a un pingüino en un aeropuerto.
  Tres objetos que sirven de micrófono en un concierto en casa.
  Tres motivos absurdos para llamar a un portero automático.
  Tres cosas que no te gustaría encontrar debajo de tu almohada.
  Tres nombres de perro que sonarían raros en una clínica veterinaria.
  Tres formas de llamar a una croqueta sin decir croqueta.
  Tres cosas que pueden estropear una foto de grupo.
  Tres sitios donde no pondrías una bola de discoteca.
  Tres excusas para llegar tarde a tu propia boda.
  Tres cosas que nunca llevarías a una mudanza en bici.
  Tres animales que serían malísimos camareros.
  Tres objetos que podría coleccionar un fantasma.
  Tres cosas por las que una tostadora se enfadaría contigo.
  Tres inventos ridículos que sí comprarías.
  Tres cosas que alguien puede hacer en una cola sin móvil.
  Tres profesiones apropiadas para un pulpo.
  Tres alimentos que no tienen sentido en una fuente de chocolate.
  Tres personajes que odiarían trabajar en soporte técnico.
  Tres cosas que un gato pediría para su cumpleaños.
  Tres nombres para un meteorito que aterriza en tu calle.
  Tres objetos que un músico podría usar de instrumento.
  Tres lugares ideales para instalar un sofá gigante.
  Tres objetos que llevarías a una isla con wifi.
  Tres palabras que quedarían fatal en una pancarta romántica.
  Tres productos que vendería una tienda solo para zombis.
  Tres cosas que te pones sin mirar si vas con prisa.
  Tres comidas que serían horribles en versión helado.
  Tres nombres para una banda cuyos miembros son capibaras.
  Tres cosas que parecen gratis y nunca lo son.
  Tres formas de saber que alguien ha visto demasiadas pelis de detectives.
  Tres cosas que serían raras si las encontrases en el buzón.
  Tres mascotas imposibles para un piso sin ascensor.
  Tres cosas que no dirías a alguien que está cortando tu pelo.
  Tres señales de que tu nevera cobra vida de noche.
  Tres objetos que no tienen ningún sentido en una caja fuerte.
  Tres titulares para una discusión entre dos gansos.
  Tres cosas que no puedes hacer discretamente.
  Tres ingredientes que harían polémica una tortilla.
  Tres sombreros malos para un día de viento.
  Tres cosas que sería raro que te ofreciera un Uber.
  Tres deportes en los que una jirafa tendría ventaja.
  Tres motivos por los que un robot pediría vacaciones.
  Tres cosas que prefieres que no digan en mitad de un vuelo.
  Tres nombres de bares inspirados en la palabra «siesta».
  Tres formas de pedir la cuenta sin decir que quieres la cuenta.
  Tres cosas que debería vender una máquina expendedora en Marte.
  Tres partes del cuerpo en las que no pondrías una pegatina de precio.
  Tres objetos que comprarías si el dinero fuera de mentira.
`);

const truth = table(`
  truth | group | chill | ¿Qué frase de la mesa te haría reconocer al grupo en otra dimensión?
  truth | group | chill | ¿Con quién de la mesa organizarías un atraco ficticio a una máquina de snacks?
  truth | group | chill | ¿Qué tradición absurda inventarías para este grupo?
  truth | group | chill | ¿Qué habilidad oculta le envidias a alguien de aquí?
  truth | group | chill | ¿Cuál sería el nombre del grupo si todos viviéramos juntos?
  truth | group | chill | ¿Qué recuerdo de esta mesa meterías en una cápsula del tiempo?
  truth | group | bold | Si la mesa pudiera ponerte una reseña de una estrella, ¿qué motivo escribiría?
  truth | group | bold | ¿Qué impresión equivocada tuviste de alguien de aquí al conocerle?
  truth | group | bold | ¿Qué persona te elegiría de último para un concurso y con qué razón?
  truth | group | bold | ¿Qué regla no escrita te saltas en este grupo?
  truth | group | bold | ¿Qué tipo de plan dices que odias, pero te alegra que te propongan?
  truth | group | bold | ¿Quién de la mesa sería mejor dando consejos y qué consejo le pedirías?
  truth | stories | chill | ¿Qué te ha hecho soltar una carcajada en el peor momento?
  truth | stories | chill | ¿Qué inventaste de pequeño y te sorprendió que no existiera?
  truth | stories | chill | ¿Qué plato fingiste que sabías preparar?
  truth | stories | chill | ¿Qué excusa de peque te parecía brillantísima?
  truth | stories | chill | ¿Cuál es la compra menos útil que te ha hecho más feliz?
  truth | stories | chill | ¿Qué canción has buscado escribiendo solo los sonidos que recordabas?
  truth | stories | bold | ¿Cuál es el malentendido más raro que dejaste durar demasiado?
  truth | stories | bold | ¿Qué opinión absurda has defendido solo para no dar el brazo a torcer?
  truth | stories | bold | ¿Qué mentira piadosa ha crecido hasta convertirse en leyenda?
  truth | stories | bold | ¿Qué te gustaría borrar de tu primer perfil en internet?
  truth | stories | bold | ¿Qué cosa no sabes hacer y has fingido dominar?
  truth | stories | bold | ¿Qué desastre tuyo se convirtió en la mejor parte de un plan?
  truth | improv | chill | ¿Qué emoción te gustaría tener disponible en forma de interruptor?
  truth | improv | chill | ¿Qué título tendría una película sobre tu último lunes?
  truth | improv | chill | Si tu nevera pudiera hacer una crítica tuya, ¿qué diría?
  truth | improv | chill | ¿Qué habilidad inútil incluirías en un currículum honesto?
  truth | improv | chill | ¿Qué parte del día te gustaría tener en repetición?
  truth | improv | chill | ¿Qué objeto tuyo escribiría las mejores memorias?
  truth | improv | bold | Si alguien pudiera ver una sola recomendación de tu algoritmo, ¿cuál esconderías?
  truth | improv | bold | ¿Qué escena de tu vida necesitaría un narrador para justificarte?
  truth | improv | bold | Si fueras un jefe final de videojuego, ¿qué tiene que hacer alguien para derrotarte?
  truth | improv | bold | ¿Qué frase de tu yo de hace cinco años te daría más vergüenza oír en una radio?
  truth | improv | bold | ¿Qué costumbre tuya no dejarías que un documental siguiera durante un día?
  truth | improv | bold | Si tu vida tuviera un tráiler engañoso, ¿qué escena tendría que enseñar?
  dare | group | chill | Haz de presentador y anuncia a la persona de tu derecha como si saliera al ring.
  dare | group | chill | Inventad una celebración de equipo que se pueda hacer sentados.
  dare | group | chill | Dedica un cumplido específico a quien te precede en la lista de jugadores.
  dare | group | chill | Haz de guía turístico y presenta a la mesa como un monumento histórico.
  dare | group | chill | Dale a la mesa treinta segundos para inventar un lema. Proclámalo como un emperador.
  dare | group | chill | Crea una colaboración musical de tres sonidos con quien quiera sumarse.
  dare | group | bold | Convence a la mesa de que debería inaugurar una hermandad de especialistas en bocatas.
  dare | group | bold | Defiende tu nominación al premio «Mejor persona que dice ya voy y sigue en casa».
  dare | group | bold | Pide disculpas a la mesa por un delito ficticio relacionado con verduras.
  dare | group | bold | Haz de representante de la mesa en una rueda de prensa tras perder al parchís.
  dare | group | bold | Pídele a la mesa una palabra y empieza una arenga deportiva con ella.
  dare | group | bold | Presenta a quien quiera participar como el ingrediente secreto de un plato de lujo.
  dare | stories | chill | Vende una anécdota de tu semana como si fuera el tráiler de un thriller.
  dare | stories | chill | Cuenta la historia triste de un calcetín que se perdió en la lavadora.
  dare | stories | chill | Explica tu último desayuno con la solemnidad de una epopeya.
  dare | stories | chill | Cuenta una historia en tres frases donde la última sea «y por eso ya no tenemos timbre».
  dare | stories | chill | Describe lo que hiciste hoy como si fuera un tutorial sin imágenes.
  dare | stories | chill | Cuenta el origen secreto de un objeto que tengas cerca.
  dare | stories | bold | Cuenta una metedura de pata propia como si fuera un logro profesional.
  dare | stories | bold | Inventa una leyenda urbana sobre tu casa sin usar las palabras «fantasma» ni «miedo».
  dare | stories | bold | Inventa una secuela mejor para la última película que viste.
  dare | stories | bold | Cuenta una historia que parezca falsa y deja a la mesa adivinar si pasó.
  dare | stories | bold | Improvisa un cuento con un malvado electrodoméstico que en realidad tenía razón.
  dare | stories | bold | Escribe verbalmente tu epitafio como si tu mayor hazaña hubiera sido en un supermercado.
  dare | improv | chill | Haz un anuncio de perfume inspirado en el olor de la tostada.
  dare | improv | chill | Narra cómo se abre un sobre como si estuvieras comentando una final.
  dare | improv | chill | Durante diez segundos, actúa como un ascensor indignado.
  dare | improv | chill | Recrea una llamada de atención al cliente atendida por un gato.
  dare | improv | chill | Dibuja en el aire un objeto y consigue que alguien lo adivine.
  dare | improv | chill | Lee el menú de tu cena ideal con voz de villano amable.
  dare | improv | bold | Improvisa una disculpa oficial al sol por levantarte tan tarde.
  dare | improv | bold | Haz una entrevista de trabajo para ser DJ de ascensores.
  dare | improv | bold | Véndele un paraguas agujereado a un tiburón imaginario.
  dare | improv | bold | Imita a un microondas intentando no despertar a toda la casa.
  dare | improv | bold | Recita una lista de compra con el dramatismo de una ruptura de telenovela.
  dare | improv | bold | Improvisa un monólogo de veinte segundos como último aguacate del súper.
`).map(([type, group, level, prompt]) => ({ type, group, level, prompt }));

const spicyTruth = table(`
  truth | group | chill | ¿Qué consejo de citas le darías a la versión que tu grupo conoce de ti?
  truth | group | chill | ¿Qué rasgo de tu forma de coquetear cree el grupo que es evidente y tú no?
  truth | group | bold | ¿Qué titular escribiría tu grupo sobre tu vida amorosa estos últimos meses?
  truth | group | bold | ¿Qué conversación de la mesa podría convertirse en una escena de comedia romántica?
  truth | stories | chill | ¿Qué detalle pequeño te ha parecido más romántico que un gran gesto?
  truth | stories | chill | ¿Qué canción te recuerda una historia que nunca llegó a empezar?
  truth | stories | bold | ¿Qué piropo intentaste improvisar y cómo acabó?
  truth | stories | bold | ¿Cuál es la peor excusa que has dado para volver a ver a alguien?
  truth | improv | chill | ¿Qué diría un crítico de cine de tu forma de dar el primer paso?
  truth | improv | chill | ¿Cuál sería la primera línea de tu perfil de citas si solo pudieras hablar de postres?
  truth | improv | bold | ¿Qué frase real que te dijeron merece escena a cámara lenta?
  truth | improv | bold | ¿Cómo sonaría tu indirecta más descarada si solo pudieras usar nombres de películas?
  dare | group | chill | Deja que la mesa elija una palabra y conviértela en un cumplido elegante.
  dare | group | chill | Pide ayuda a la mesa para inventar una cita diminuta con un presupuesto de dos euros.
  dare | group | bold | Presenta el programa de citas en el que solo puedes ligar hablando de tus peores manías.
  dare | group | bold | Improvisa un mensaje coqueto para un personaje ficticio que elija la mesa.
  dare | stories | chill | Cuenta cómo sería tu cita ideal si solo pudieras planear quince minutos.
  dare | stories | chill | Cuenta una cita ficticia que empezó en una cola del súper y acabó con un gran gesto.
  dare | stories | bold | Cuenta la historia de un flechazo entre dos personas que creen haber ido a eventos distintos.
  dare | stories | bold | Narra una primera cita ficticia como si fuera una final con prórroga.
  dare | improv | chill | Hazle un cumplido a la luna como si estuvierais en una cita.
  dare | improv | chill | Declárale tu amor a tu postre favorito con la voz del GPS.
  dare | improv | bold | Haz una nota de voz para ligar con el reino de la pizza en diez segundos.
  dare | improv | bold | Recita un poema de reconciliación dirigido a un ficus que te dejó en visto.
`).map(([type, group, level, prompt]) => ({ type, group, level, prompt }));

export const truthCards = { chill: truth, spicy: spicyTruth };

export const quiz = table(`
  ¿Qué planeta gira más rápido sobre su eje? | Júpiter | Marte | Venus | Neptuno
  ¿Qué instrumento mide la presión atmosférica? | Barómetro | Higrómetro | Pluviómetro | Anemómetro
  ¿En qué país está la ciudad de Valparaíso? | Chile | Perú | Argentina | Colombia
  ¿Cuántos dientes suele tener un adulto contando las muelas del juicio? | 32 | 28 | 30 | 34
  ¿Qué animal tiene tres corazones? | Pulpo | Delfín | Caballito de mar | Mantarraya
  ¿Cómo se llama el pigmento que da el verde a las hojas? | Clorofila | Melanina | Hemoglobina | Caroteno
  ¿En qué deporte se usa un volante? | Bádminton | Squash | Tenis de mesa | Pelota vasca
  ¿Qué elemento tiene el símbolo Sn? | Estaño | Sodio | Silicio | Escandio
  ¿Quién pintó Las meninas? | Diego Velázquez | Francisco de Goya | El Greco | Joaquín Sorolla
  ¿Qué país tiene más lagos naturales, según el recuento habitual? | Canadá | Finlandia | Brasil | Australia
  ¿Qué parte de la canela usamos habitualmente? | Corteza | Raíz | Semilla | Flor
  ¿En qué lengua se escribió originalmente La metamorfosis de Kafka? | Alemán | Checo | Ruso | Francés
  ¿De qué color es el sol en una imagen que reúne todas las longitudes de onda visibles? | Blanco | Amarillo | Verde | Rojo
  ¿En qué año llegó el Apolo 11 a la Luna? | 1969 | 1967 | 1971 | 1974
  ¿Qué significa la H de HTTP? | Hypertext | Hosted | Header | Hybrid
  ¿Qué ciudad es famosa por la cúpula de Brunelleschi? | Florencia | Roma | Milán | Bolonia
  ¿Cuál es el océano de menor superficie? | Ártico | Índico | Atlántico | Pacífico
  ¿Qué isla es la mayor del Mediterráneo? | Sicilia | Cerdeña | Creta | Chipre
  ¿Qué fruta se fermenta para hacer la sidra tradicional? | Manzana | Pera | Uva | Ciruela
  ¿Cuántos lados tiene un dodecágono? | 12 | 10 | 14 | 16
  ¿Qué estado de EE. UU. tiene como capital Juneau? | Alaska | Hawái | Washington | Maine
  ¿Qué novela empieza con «En un lugar de la Mancha»? | Don Quijote de la Mancha | El Lazarillo de Tormes | La Celestina | El Buscón
  ¿Qué gas es el más abundante en la atmósfera terrestre? | Nitrógeno | Oxígeno | Argón | Dióxido de carbono
  ¿Cuántos puntos vale un tiro libre en baloncesto? | 1 | 2 | 3 | 4
  ¿Cuál es el ingrediente principal del hummus clásico? | Garbanzos | Lentejas | Alubias blancas | Pimientos
  ¿Qué mamífero pone huevos? | Ornitorrinco | Capibara | Manatí | Perezoso
  ¿Qué ciudad queda a orillas del Sena? | París | Ámsterdam | Viena | Oporto
  ¿Qué material es la mina de un lápiz corriente? | Grafito | Plomo | Estaño | Mica
  ¿Qué órgano humano produce insulina? | Páncreas | Hígado | Riñón | Estómago
  ¿En qué país nació el origami como tradición conocida con ese nombre? | Japón | China | Corea del Sur | Vietnam
  ¿Qué indica el número de la escala Scoville? | Picor | Acidez | Dulzor | Temperatura
  ¿De qué árbol salen las bellotas? | Roble | Olivo | Pino | Aliso
  ¿Qué luna de Saturno tiene una atmósfera densa rica en nitrógeno? | Titán | Rea | Mimas | Dione
  ¿Cuántos jugadores de un equipo hay en la cancha en voleibol de pista? | 6 | 5 | 7 | 8
  ¿Qué ciudad fue conocida como Bizancio y Constantinopla? | Estambul | Atenas | Alejandría | Salónica
  ¿Qué letra representa 50 en números romanos? | L | C | D | X
  ¿Qué instrumento tocaba habitualmente Louis Armstrong? | Trompeta | Clarinete | Saxofón | Violonchelo
  ¿En qué unidad se mide la resistencia eléctrica? | Ohmio | Vatio | Voltio | Amperio
  ¿Cuál es el hueso más largo del cuerpo humano? | Fémur | Tibia | Húmero | Radio
  ¿Qué símbolo se usa para la multiplicación en muchas hojas de cálculo? | * | & | @ | #
  ¿Qué país ganó la primera Copa Mundial masculina de fútbol en 1930? | Uruguay | Brasil | Argentina | Italia
  ¿En qué mes se celebra el Día de la Tierra? | Abril | Marzo | Mayo | Junio
  ¿Qué pintora mexicana hizo el autorretrato Las dos Fridas? | Frida Kahlo | Remedios Varo | María Izquierdo | Leonora Carrington
  ¿Qué científico da nombre a la unidad de frecuencia? | Heinrich Hertz | James Watt | Anders Celsius | Blaise Pascal
  ¿Qué son las Perseidas? | Una lluvia de meteoros | Un archipiélago | Un grupo de nebulosas | Una fase lunar
  ¿Qué palabra japonesa se asocia a cantar sobre pistas instrumentales? | Karaoke | Kabuki | Kintsugi | Haiku
  ¿Cuál es el idioma oficial principal de Brasil? | Portugués | Español | Francés | Italiano
  ¿Qué película de animación presenta a un robot solitario limpiando la Tierra? | WALL·E | Robots | Big Hero 6 | El gigante de hierro
  ¿Qué ciudad española tiene un acueducto romano junto a la plaza del Azoguejo? | Segovia | Mérida | Tarragona | Córdoba
  ¿Qué nombre recibe la unidad de información que vale ocho bits? | Byte | Píxel | Hertz | Bit
  ¿Cómo se llama la capa externa de la atmósfera solar visible en un eclipse total? | Corona | Ionosfera | Fotosfera | Núcleo
  ¿Qué pieza de ajedrez puede saltar sobre las demás? | Caballo | Torre | Alfil | Reina
  ¿Qué cereal se usa tradicionalmente en la paella? | Arroz | Maíz | Trigo | Cebada
  ¿Qué planeta del sistema solar tarda menos en dar la vuelta al Sol? | Mercurio | Venus | Tierra | Marte
  ¿En qué país se originó el género musical reggae? | Jamaica | Cuba | Panamá | Trinidad y Tobago
  ¿Qué fenómeno mide un sismógrafo? | Vibraciones del suelo | Corrientes oceánicas | Intensidad del viento | Campo magnético
  ¿Cuál es el continente situado en el polo sur? | Antártida | Asia | Oceanía | Europa
  ¿Cuántas notas hay en una escala diatónica antes de repetir la primera? | 7 | 5 | 8 | 12
  ¿Qué animal es el logo de la organización WWF? | Panda gigante | Tigre | Koala | Elefante
  ¿Cuál es el valor de nueve al cuadrado? | 81 | 72 | 90 | 99
  ¿De qué país es originario el queso feta con denominación de origen? | Grecia | Turquía | Bulgaria | Chipre
  ¿Qué país tiene un arce en su bandera? | Canadá | Suiza | Noruega | Nueva Zelanda
  ¿Qué nota musical se representa con la letra A en el sistema anglosajón? | La | Sol | Si | Re
  ¿Qué color produce sobre papel la mezcla de pintura azul y amarilla? | Verde | Violeta | Naranja | Gris
`).map(([prompt, ...options]) => ({ prompt, options }));

export const price = table(`
  Una barra de pan de 250 g en el súper | 0.89
  Una docena de huevos camperos medianos | 3.79
  Un paquete de 500 g de espaguetis de marca blanca | 0.95
  Una cafetera italiana de seis tazas | 23.90
  Un paraguas plegable de bolsillo | 8.99
  Una vela aromática de 150 g | 5.95
  Un paquete de ocho pilas AA alcalinas | 5.49
  Un casco de bici urbano para adulto | 29.99
  Una caja de doce lápices de colores | 3.25
  Una pizza margarita congelada individual | 2.45
  Un juego de cartas francesas de 54 naipes | 4.50
  Un ventilador de sobremesa de 30 cm | 22.95
  Una taza grande de cerámica sin decoración | 3.20
  Un saco de arena para gatos de 5 kg | 4.75
  Un cepillo de dientes de bambú | 2.49
  Una sartén antiadherente de 24 cm | 15.99
  Un bote de miel de flores de 500 g | 6.40
  Un cable USB-C trenzado de dos metros | 9.99
  Un balón de fútbol de entrenamiento | 13.99
  Una regleta de seis enchufes con interruptor | 11.95
  Una caja de diez sobres de manzanilla | 1.35
  Un kilo de arroz redondo | 1.65
  Un molde de silicona para seis magdalenas | 6.25
  Una botella térmica de acero de 750 ml | 16.95
  Una toalla de baño de algodón de 70 × 140 cm | 10.99
  Un set de tres bolsas grandes al vacío | 7.99
  Un litro de aceite de oliva virgen extra de marca blanca | 6.95
  Un destornillador multipuntas de carraca | 12.50
  Una entrada de cine en un día laborable | 8.70
  Una bombilla LED cálida de 806 lúmenes | 2.75
  Un saco de arroz para sushi de 500 g | 2.85
  Una bolsa de pistachos tostados de 200 g | 3.75
  Un pack de cuatro recipientes de cristal con tapa | 17.50
  Una bolsa de veinte globos de látex | 2.30
  Una silla plegable de camping | 18.99
  Un timbre clásico para bicicleta | 4.95
  Una caja de veinte cápsulas de café compatibles | 5.65
  Una mochila escolar básica de 20 litros | 24.90
  Una planta de albahaca en maceta pequeña | 2.60
  Un libro de bolsillo de 250 páginas | 9.95
`).map(([prompt, value]) => ({ prompt, cents: Math.round(Number(value) * 100) }));

export const identity = table(`
  Albert Einstein | einstein
  Cleopatra | cleopatra vii
  Sherlock Holmes | sherlock | holmes
  Frida Kahlo | frida | kahlo
  Marie Curie | madame curie | curie
  Don Quijote | quijote | don quijote de la mancha
  Mafalda
  Freddie Mercury | mercury | freddy mercury
  Rosa Parks | parks
  Mozart | wolfgang amadeus mozart
  Ada Lovelace | ada | lovelace
  Julio César | cesar | julius caesar
  Shakira
  Amelia Earhart | amelia | earhart
  Monstruo de Frankenstein | frankenstein | criatura de frankenstein
  Carmen Sandiego | sandiego
  Lionel Messi | messi | leo messi
  Da Vinci | leonardo | leonardo da vinci
  Peter Pan | peter
  El Principito | principito
  Manolito Gafotas | manolito
  Pippi Calzaslargas | pippi | pippi langstrump
  Charles Chaplin | chaplin | charlot
  Mary Poppins | poppins
  Rapunzel
  Bob Esponja | spongebob | bob
  Darth Vader | vader | anakin skywalker
  Hermione Granger | hermione | granger
  Asterix | astérix
  Jackie Chan | jackie
  Rosalía | la rosalia
  Serena Williams | serena
  El Zorro | zorro
  Dorothy Gale | dorothy | dorothy de oz
  Alicia en el País de las Maravillas | alicia | alice
  Moana | vaiana
  Galileo Galilei | galileo
  Jane Goodall | goodall
  Indiana Jones | indiana
  Mario Bros | mario | super mario
  Harry Potter | harry | potter
  David Bowie | bowie
  Pinocho | pinocchio
  Tutankamón | tutankhamon
  Charlie Bucket | charlie | charlie y la fabrica de chocolate
  Mortadelo | mortadelo de mortadelo y filemon
  Marge Simpson | marge
  Wanda Maximoff | wanda | bruja escarlata
  Doctor Who | el doctor | doctor
  Merlín | mago merlin
  Donatello | donatello de las tortugas ninja
  Effie Trinket | effie
  Beatrix Potter | beatrix
  Olivia Newton-John | olivia newton john
  Sancho Panza | sancho
  Santiago Ramón y Cajal | ramon y cajal | cajal
`);

export const lies = lines(`
  Algo que comiste, algo que cocinaste y un plato que jamás pedirías.
  Cosas que pasaron en un viaje, una excursión o en el trayecto al trabajo.
  Datos sobre tu primera afición.
  Talentos inútiles que podrías demostrar en una fiesta.
  Historias de cosas que perdiste y dónde acabaron.
  Algo que te dio miedo de pequeño y algo que te encanta ahora.
  Regalos extraños que diste o recibiste.
  Anécdotas de un animal que conociste.
  Tus primeras veces cocinando, conduciendo o usando internet.
  Tres cosas sorprendentes que hay en tu casa.
  Trabajos que hiciste o pensaste hacer.
  Una anécdota en una tienda, una cola o una oficina.
  Veces en que conociste antes a una mascota que a su dueño.
  Tres cosas que aprendiste siguiendo un tutorial.
  Situaciones en las que te salvaste por pura suerte.
  Anécdotas sobre un vecino, un compañero o un desconocido amable.
  Tres rectificaciones que harías sobre una historia que cuentas siempre.
  Un objeto que guardas, uno que rompiste y otro que nunca encontraste.
  Lugares donde te quedaste dormido inesperadamente.
  Las excusas que más éxito te han dado.
  Tres formas en las que has ganado, perdido o cambiado un premio.
  Cosas que has probado por recomendación de un amigo.
  Tres manías que supuestamente repites cuando estás a solas.
  Datos sobre tu última foto guardada, sin enseñarla.
  Tres coincidencias que parecen escritas por un guionista.
  Cosas que juraste no volver a hacer.
  Tres ocasiones en que un mensaje llegó a donde no tocaba.
  Ideas que has apuntado y nunca has llevado a cabo.
  Tres formas de sorprender a quien cree conocerte bien.
  Anécdotas que sucedieron mientras esperabas a que empezara otra cosa.
`);

export const memes = table(`
  astronaut | Cuando dices que conoces un atajo | Astronauta flotando con una hoja de instrucciones
  astronaut | Primer día trabajando en Marte | Astronauta flotando con una hoja de instrucciones
  astronaut | Mensaje automático fuera de la oficina | Astronauta flotando con una hoja de instrucciones
  cat | Te toca explicar tus compras del mes | Gato muy serio detrás de un micrófono
  cat | Te han nombrado portavoz sin consultarte | Gato muy serio detrás de un micrófono
  cat | Tu nota de prensa tras una derrota histórica | Gato muy serio detrás de un micrófono
  toast | Cuando te piden que salgas de tu zona de confort | Tostada con cara de susto saliendo de una tostadora
  toast | Tu reacción a una notificación a las siete de la mañana | Tostada con cara de susto saliendo de una tostadora
  toast | La entrevista iba bien hasta que… | Tostada con cara de susto saliendo de una tostadora
  frog | Tu grupo cuando acuerda una hora a la primera | Rana celebrando una victoria con una corona
  frog | El brindis por haber acertado de casualidad | Rana celebrando una victoria con una corona
  frog | Cuando eres el único que ha traído cargador | Rana celebrando una victoria con una corona
  ufo | La fiesta justo cuando dijiste «me voy ya» | Ovni llevándose una pizza con un rayo
  ufo | La explicación que darías por la última porción | Ovni llevándose una pizza con un rayo
  ufo | Qué haría un extraterrestre al llegar a la sobremesa | Ovni llevándose una pizza con un rayo
  pigeon | Tú intentando ir de incógnito | Paloma con gabardina y gafas de sol
  pigeon | Cuando tu colega dice que no le interesa el chisme | Paloma con gabardina y gafas de sol
  pigeon | Visita misteriosa al mejor bar del barrio | Paloma con gabardina y gafas de sol
  cloud | Estado del grupo el lunes después del viaje | Nube de tormenta que abraza una taza de café
  cloud | Hay dos tipos de persona antes del café | Nube de tormenta que abraza una taza de café
  cloud | El único correo que faltaba para este día | Nube de tormenta que abraza una taza de café
  mascot | El emoticono que faltaba en tu chat | Monstruo rosa mirando un móvil con dos manos diminutas
  mascot | Cuando ves que empieza a escribir, pero borra | Monstruo rosa mirando un móvil con dos manos diminutas
  mascot | La reacción al «tenemos que hablar» | Monstruo rosa mirando un móvil con dos manos diminutas
  duck | Me dejáis encargarme de una sola cosa | Pato con flotador frente a un botón rojo
  duck | El plan que se suponía que era tranquilo | Pato con flotador frente a un botón rojo
  duck | La única opción que queda en la encuesta | Pato con flotador frente a un botón rojo
  plant | Tu compañero de piso viendo el drama desde la esquina | Planta con ojos enormes y maceta amarilla
  plant | Cuando alguien al fin se acuerda de regarte | Planta con ojos enormes y maceta amarilla
  plant | La expresión que pones al oír un secreto por accidente | Planta con ojos enormes y maceta amarilla
`).map(([art, prompt, alt]) => ({ art, prompt, alt }));
