// La misma lista gobierna el progreso visible y los marcos que acepta el servidor.
export const backgrounds = {
  classic: ['Clásico','#34394e','#252733'], tide: ['Marea','#076e73','#132747'],
  plum: ['Nebulosa','#85366b','#362b75'], ember: ['Atardecer','#9a442c','#4b2140'],
  mint: ['Bosque','#376549','#172d37'], polar: ['Aurora','#43469c','#10636d']
};

export function milestones(stats = []) {
  const wins = id => stats.filter(s => !id || s.game === id).reduce((n,s) => n + s.wins, 0);
  // Las partidas en solitario se guardan terminadas, sin victoria ni derrota.
  const alone = id => stats.filter(s => s.game === id).reduce((n,s) => n + s.played - s.closed - s.wins - (s.losses ?? 0), 0);
  const completed = stats.reduce((n,s) => n + s.played - s.closed, 0);
  const variety = stats.filter(s => s.played > s.closed).length;
  return [
    ['bite','Primer bocado','Termina una partida',completed,1,'mint'],
    ['star','Por fin, mamá','Gana tu primera partida',wins(),1,'sun'],
    ['prism','De todo un poco','Termina partidas en cinco juegos',variety,5,'prism'],
    ['key','¡Era por ahí!','Escapa en Bite Escape',wins('bite-escape'),1,'vault'],
    ['cat','El sofá es mío','Suma diez en Michi Club: victorias o partidas en solitario',wins('michi-club') + alone('michi-club'),10,'cat'],
    ['crown','La mesa es mía','Consigue 25 victorias',wins(),25,'crown'],
    ['coins','Hucha sin fondo','Gana tres veces en Codicia',wins('codicia'),3],
    ['bolt','Caos bajo control','Gana en Bite Chaos',wins('bite-chaos'),1],
    ['mask','Fuente de confianza','Gana en Fake News',wins('fake-news'),1],
    ['heart','Ni un estornudo','Gana en Anticuerpos',wins('organos'),1],
    ['moon','Telepatía de grupo','Gana en Sintonía',wins('secuencia'),1],
    ['gear','Servicio técnico','Gana en El Ahorcado',wins('ahorcado'),1,'robot'],
    ['cards','Siete vidas','Gana siete veces en Espectro 7',wins('espectro-7'),7],
    ['eye','Ojo de lince','Gana en Ojo Avizor',wins('simbolos'),1],
    ['map','Pasaporte lleno','Completa doce juegos distintos',variety,12],
    ['flag','Solo una más','Termina cien partidas',completed,100,'nova']
  ].map(([id,title,goal,value,target,frame]) => ({id,title,goal,value,target,frame,earned:value >= target}));
}

// Conjuntos que se pueden ganar en una temporada: avatar, marco y fondo.
export const gifts = {
  snow: { name: 'Noche de regalos', avatar: '⛄', style: 'winter', colors: ['#24457b','#156b66'] },
  spooky: { name: 'Noche de sustos', avatar: '🎃', style: 'halloween', colors: ['#362257','#783755'] },
  sun: { name: 'Bajo el sol', avatar: '🌞', style: 'summer', colors: ['#0c5974','#3d4288'] },
  love: { name: 'Corazones en juego', avatar: '💝', style: 'love', colors: ['#7d2149','#b0486b'] },
  bloom: { name: 'Primavera en flor', avatar: '🌷', style: 'bloom', colors: ['#2f6b46','#8a4a86'] },
  party: { name: 'Gran fiesta', avatar: '🎂', style: 'party', colors: ['#473099','#a3425f'] }
};
for (const gift of Object.values(gifts)) backgrounds[gift.style] = [gift.name, ...gift.colors];

// Temporadas. La administración las cambia desde el panel; estas valen hasta que lo haga. Las fechas, incluidas las dos,
// siguen el mismo calendario (UTC) en todos los dispositivos. Con «yearly», se repite cada año desde la primera.
export const challengeTypes = {
  variety: ['Juegos distintos', 'Termina {n} juegos distintos'],
  play: ['Partidas', 'Termina {n} partidas'],
  win: ['Victorias', 'Gana {n} partidas']
};
const threeGames = () => [{ type: 'variety', target: 3 }];
export const defaultSeasons = [
  { id: 'snow', name: gifts.snow.name, gift: 'snow', from: '2025-12-01', to: '2026-01-06', yearly: true, active: true, challenges: threeGames() },
  { id: 'spooky', name: gifts.spooky.name, gift: 'spooky', from: '2025-10-20', to: '2025-11-02', yearly: true, active: true, challenges: threeGames() },
  { id: 'sun', name: gifts.sun.name, gift: 'sun', from: '2025-06-21', to: '2025-09-22', yearly: true, active: true, challenges: threeGames() }
];

// La edición de una temporada que empieza en ese año, o null si no la hay.
function edition(season, year) {
  const first = Number(season.from.slice(0, 4)), span = Number(season.to.slice(0, 4)) - first;
  if (year !== first && !(season.yearly && year > first)) return null;
  return { ...season, year, from: year + season.from.slice(4), to: year + span + season.to.slice(4) };
}
// La edición en marcha en una fecha o, con «next», la que está por empezar.
export function editionAt(season, date = new Date(), next = false) {
  const day = date.toISOString().slice(0, 10), year = Number(day.slice(0, 4));
  for (let start = year - 1; start <= year + 1; start++) {
    const found = edition(season, start);
    if (found && day <= found.to && (next || day >= found.from)) return found;
  }
  return next ? [edition(season, Number(season.from.slice(0, 4)))].find(found => found.from > day) ?? null : null;
}
export function seasonAt(date = new Date(), seasons = defaultSeasons) {
  for (const season of seasons || defaultSeasons) {
    const found = season.active && Object.hasOwn(gifts, season.gift) && editionAt(season, date);
    if (found) return found;
  }
  return null;
}
// ¿Coinciden algún día? Basta con mirar las ediciones de los años en los que ambas existen.
export function overlap(a, b) {
  const first = Math.max(...[a, b].map(season => Number(season.from.slice(0, 4))));
  for (let year = first - 1; year <= first + 2; year++) {
    for (const other of [year - 1, year, year + 1]) {
      const one = edition(a, year), two = edition(b, other);
      if (one && two && one.from <= two.to && two.from <= one.to) return true;
    }
  }
  return false;
}
// Avance de cada reto con lo jugado durante la temporada: una fila por juego, con partidas terminadas y ganadas.
export function challengeProgress(challenges, rows = []) {
  return challenges.map(challenge => {
    const { type, target, game } = challenge;
    const value = type === 'variety' ? rows.length
      : rows.reduce((sum, row) => sum + (!game || row.game === game ? Number(type === 'win' ? row.won : row.played) || 0 : 0), 0);
    return { ...challenge, value: Math.min(target, value) };
  });
}
