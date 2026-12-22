// Clave Cero: rondas que se pueden elegir. Si hay más jugadores que rondas, se juega una por persona.
export const clueRounds = [3, 5, 8, 10, 12];
export const defaultClueRounds = 5;
export const clueRoundsFor = (chosen, players) => Math.max(chosen, players);
