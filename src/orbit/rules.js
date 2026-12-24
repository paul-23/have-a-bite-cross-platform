// Reglas de Órbita que comparten el servidor y la pantalla.
export const orbitModes = ['team', 'solo'];
export const roundOptions = [5, 8, 12];
export const clueLimit = 80;
// Cuanto más cerca, más puntos: a dos o menos del centro es diana.
export const bands = [{ within: 2, points: 4 }, { within: 5, points: 3 }, { within: 9, points: 2 }, { within: 13, points: 1 }];
export const maxPoints = bands[0].points;
export const pointsFor = distance => bands.find(band => distance <= band.within)?.points ?? 0;
// Mientras nadie elige, dos personas juegan un duelo y las mesas más grandes van en equipo.
export const modeFor = (mode, players) => mode ?? (players > 2 ? 'team' : 'solo');
// En individual, quien da la pista gana la media de la mesa. En un duelo sería empatar siempre:
// ahí gana un punto si su pista ha llevado al rival hasta el 3 o el 4.
export const clueGain = (points, guessers) => guessers > 1 ? points : points >= 3 ? 1 : 0;
// En individual, las rondas se completan hasta que todos dan pista las mismas veces.
export const roundsFor = (mode, rounds, players) => modeFor(mode, players) === 'solo' ? Math.ceil(rounds / players) * players : rounds;
export const goalFor = rounds => Math.ceil(rounds * 1.8);
