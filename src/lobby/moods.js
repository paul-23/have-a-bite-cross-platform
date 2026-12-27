// Qué apetece. La portada pregunta cuántos sois y el plan, y reparte los juegos que encajan.
// Cada plan tiene su forma en grupo y a solas: «nos apetece reírnos», «me apetece reírme».
export const moods = {
  any: ['lo que sea', 'lo que sea'],
  laugh: ['reírnos', 'reírme'],
  think: ['pensar', 'pensar'],
  rush: ['un pique', 'un pique'],
  cards: ['jugar a cartas', 'jugar a cartas'],
  bluff: ['mentir', 'mentir'],
  team: ['ir en equipo', 'ir en equipo']
};

export const gameMoods = {
  frases: ['laugh', 'cards'], organos: ['cards', 'rush'], simbolos: ['rush'], secuencia: ['team', 'cards'], stop: ['think', 'rush'],
  ultima: ['cards', 'rush'], motitas: ['cards'], 'totem-relampago': ['rush', 'cards'], 'espectro-7': ['cards'], spark: ['cards', 'laugh'],
  clue: ['team', 'think'], orbit: ['team', 'think'], 'bite-chaos': ['rush', 'laugh'], codicia: ['bluff'], duermevela: ['think', 'cards', 'bluff'],
  'alter-ego': ['laugh', 'think'], 'bite-party': ['laugh'], 'fake-news': ['bluff', 'laugh'], 'michi-club': ['think'],
  'bite-escape': ['team', 'think'], ahorcado: ['think']
};
