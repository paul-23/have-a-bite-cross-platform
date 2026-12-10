export const modeGroups = [
  { title: 'Rompe el hielo', ids: ['likely', 'never', 'truth', 'would', 'ranking'] },
  { title: 'Ponte a prueba', ids: ['seconds', 'quiz', 'price'] },
  { title: 'Lee la mesa', ids: ['majority', 'minority', 'confessions', 'identity', 'lies', 'memes'] }
];

export const modes = {
  mix: { title: 'Mezcla Party', icon: '✦', color: 'lime', min: 2, description: 'Un minijuego distinto en cada ronda, según el tamaño de la mesa.' },
  likely: { title: 'Quién es más probable', icon: '↳', color: 'pink', min: 3, spicy: true, description: 'Votad a quien más encaja con la pregunta. Se revela el recuento.' },
  never: { title: 'Yo nunca', icon: '◔', color: 'violet', min: 3, spicy: true, description: 'Responde en secreto. Solo se muestra cuántas personas lo han hecho.' },
  truth: { title: 'Verdad o reto', icon: '♢', color: 'orange', min: 2, spicy: true, description: 'Por turnos, elige una verdad, un reto o pasar la carta.' },
  seconds: { title: '5 segundos', icon: '5″', color: 'lime', min: 2, description: 'Nombra tres cosas en voz alta. El resto decide si vale.' },
  would: { title: 'Qué prefieres', icon: '⇄', color: 'blue', min: 2, spicy: true, description: 'Elige entre dos situaciones imposibles. Después se abre el debate.' },
  majority: { title: 'Mayoría', icon: '▲', color: 'pink', min: 3, spicy: true, description: 'Punto para quienes elijan la opción más popular.' },
  minority: { title: 'Minoría', icon: '▼', color: 'violet', min: 3, spicy: true, description: 'Punto para la opción elegida por menos personas. Las opciones sin votos no cuentan.' },
  confessions: { title: 'Confesiones', icon: '❝', color: 'blue', min: 3, spicy: true, description: 'Escribid en secreto y adivinad quién firma cada confesión.' },
  ranking: { title: 'Ranking', icon: '≡', color: 'orange', min: 3, spicy: true, description: 'Ordena a tus amigos según la pregunta. Revelamos el ranking de la mesa.' },
  quiz: { title: 'Quiz Battle', icon: 'ϟ', color: 'lime', min: 2, description: 'Cultura general en directo. Cada acierto suma un punto.' },
  price: { title: 'Precio justo', icon: '€', color: 'orange', min: 2, description: 'Ponle precio a objetos cotidianos. Gana quien más se acerque.' },
  identity: { title: '¿Quién soy?', icon: '?', color: 'blue', min: 2, description: 'La mesa ve tu personaje. Tú puedes hacer preguntas hasta descubrirlo.' },
  lies: { title: 'Dos verdades y una mentira', icon: '½', color: 'violet', min: 2, description: 'Esconde una mentira entre dos verdades. El resto intentará detectarla.' },
  memes: { title: 'Batalla de memes', icon: '☺', color: 'pink', min: 3, description: 'Escribe un pie para la imagen y vota el meme más divertido.' }
};

export const modeIds = Object.keys(modes).filter(id => id !== 'mix');
export const truthCategories = { any: 'Todas', group: 'En grupo', stories: 'Historias', improv: 'Improvisación' };
export const truthLevels = { chill: 'Suave', bold: 'Atrevida' };
export const roundCounts = [3, 5, 8, 12];
export const playerLimit = 12;
