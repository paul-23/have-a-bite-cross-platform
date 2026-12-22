import { tr } from '../mobile-utils.js';
export const modeGroups = [
  { title: tr('Rompe el hielo'), ids: ['likely', 'never', 'truth', 'would', 'ranking'] },
  { title: tr('Ponte a prueba'), ids: ['seconds', 'quiz', 'emoji', 'fact', 'price'] },
  { title: tr('Lee la mesa'), ids: ['majority', 'minority', 'count', 'confessions', 'identity', 'lies', 'memes'] }
];

export const modes = {
  mix: { title: tr('Mezcla Party'), icon: '✦', color: 'lime', min: 2, description: tr('Un minijuego distinto en cada ronda, según el tamaño de la mesa.') },
  likely: { title: tr('Quién es más probable'), icon: '↳', color: 'pink', min: 3, spicy: true, description: tr('Votad a quien más encaja con la pregunta. Se revela el recuento.') },
  never: { title: tr('Yo nunca'), icon: '◔', color: 'violet', min: 3, spicy: true, description: tr('Responde en secreto. Solo se muestra cuántas personas lo han hecho.') },
  truth: { title: tr('Verdad o reto'), icon: '♢', color: 'orange', min: 2, spicy: true, description: tr('Por turnos, elige una verdad, un reto o pasar la carta.') },
  seconds: { title: tr('5 segundos'), icon: '5″', color: 'lime', min: 2, description: tr('Nombra tres cosas en voz alta. El resto decide si vale.') },
  would: { title: tr('Qué prefieres'), icon: '⇄', color: 'blue', min: 2, spicy: true, description: tr('Elige entre dos situaciones imposibles. Después se abre el debate.') },
  majority: { title: tr('Mayoría'), icon: '▲', color: 'pink', min: 3, spicy: true, description: tr('Punto para quienes elijan la opción más popular.') },
  minority: { title: tr('Minoría'), icon: '▼', color: 'violet', min: 3, spicy: true, description: tr('Punto para la opción elegida por menos personas. Las opciones sin votos no cuentan.') },
  confessions: { title: tr('Confesiones'), icon: '❝', color: 'blue', min: 3, spicy: true, description: tr('Escribid en secreto y adivinad quién firma cada confesión.') },
  ranking: { title: tr('Ranking'), icon: '≡', color: 'orange', min: 3, spicy: true, description: tr('Ordena a tus amigos según la pregunta. Revelamos el ranking de la mesa.') },
  quiz: { title: 'Quiz Battle', icon: 'ϟ', color: 'lime', min: 2, description: tr('Cultura general en directo. Cada acierto suma un punto.') },
  price: { title: tr('¿Cuánto cuesta?'), icon: '€', color: 'orange', min: 2, description: tr('Ponle precio a objetos cotidianos. Gana quien más se acerque.') },
  identity: { title: tr('¿Quién soy?'), icon: '?', color: 'blue', min: 2, description: tr('La mesa ve tu personaje. Tú puedes hacer preguntas hasta descubrirlo.') },
  lies: { title: tr('Dos verdades y una mentira'), icon: '½', color: 'violet', min: 2, description: tr('Esconde una mentira entre dos verdades. El resto intentará detectarla.') },
  emoji: { title: tr('Adivina el emoji'), icon: '☻', color: 'orange', min: 2, description: tr('Pelis, series, canciones y refranes contados con emojis. El primero en descifrarlos no se lo calla.') },
  fact: { title: tr('¿Real o bulo?'), icon: '✓', color: 'blue', min: 2, description: tr('Curiosidades increíbles y mitos que todo el mundo se cree. ¿Sabrás distinguirlos?') },
  count: { title: tr('¿Cuántos de la mesa…?'), icon: '#', color: 'lime', min: 3, spicy: true, description: tr('Responde en secreto y apuesta cuántos dirán que sí. Gana quien más se acerque.') },
  memes: { title: tr('Batalla de memes'), icon: '☺', color: 'pink', min: 3, description: tr('Escribe un pie para la imagen y vota el meme más divertido.') }
};

export const modeIds = Object.keys(modes).filter(id => id !== 'mix');
export const truthCategories = { any: tr('Todas'), group: tr('En grupo'), stories: tr('Historias'), improv: tr('Improvisación') };
export const truthLevels = { chill: tr('Suave'), bold: tr('Atrevida') };
export const roundCounts = [3, 5, 8, 12];
export const playerLimit = 12;
