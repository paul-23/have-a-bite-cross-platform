// Reglas de Órbita que comparten el servidor y la pantalla.
export const orbitModes = ['team', 'solo'];
export const roundOptions = [5, 8, 12];
export const clueLimit = 80;
// Cuanto más cerca, más puntos: a dos o menos del centro es diana.
export const bands = [{ within: 2, points: 4 }, { within: 7, points: 3 }, { within: 13, points: 2 }, { within: 20, points: 1 }];
export const maxPoints = bands[0].points;
export const pointsFor = distance => bands.find(band => distance <= band.within)?.points ?? 0;
// Con dos personas solo adivina una: siempre se juega en equipo.
export const modeFor = (mode, players) => players > 2 ? mode : 'team';
// En individual, las rondas se completan hasta que todos dan pista las mismas veces.
export const roundsFor = (mode, rounds, players) => modeFor(mode, players) === 'solo' ? Math.ceil(rounds / players) * players : rounds;
export const goalFor = rounds => Math.ceil(rounds * 2.2);
