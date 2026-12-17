// La misma lista gobierna el progreso visible y los marcos que acepta el servidor.
export const backgrounds = {
  classic: ['Clásico','#34394e','#252733'], tide: ['Marea','#076e73','#132747'],
  plum: ['Nebulosa','#85366b','#362b75'], ember: ['Atardecer','#9a442c','#4b2140'],
  mint: ['Bosque','#376549','#172d37'], polar: ['Aurora','#43469c','#10636d']
};

export function milestones(stats = []) {
  const wins = id => stats.filter(s => !id || s.game === id).reduce((n,s) => n + s.wins, 0);
  const completed = stats.reduce((n,s) => n + s.played - s.closed, 0);
  const variety = stats.filter(s => s.played > s.closed).length;
  return [
    ['bite','Primer bocado','Termina una partida',completed,1,'mint'],
    ['star','Por fin, mamá','Gana tu primera partida',wins(),1,'sun'],
    ['prism','De todo un poco','Termina partidas en cinco juegos',variety,5,'prism'],
    ['key','¡Era por ahí!','Escapa en Bite Escape',wins('bite-escape'),1,'vault'],
    ['cat','El sofá es mío','Gana diez veces en Michi Club',wins('michi-club'),10,'cat'],
    ['crown','La mesa es mía','Consigue 25 victorias',wins(),25,'crown'],
    ['coins','Hucha sin fondo','Gana tres veces en Codicia',wins('codicia'),3],
    ['bolt','Caos bajo control','Gana en Bite Chaos',wins('bite-chaos'),1],
    ['mask','Fuente de confianza','Gana en Fake News',wins('fake-news'),1],
    ['heart','Ni un estornudo','Gana en Anticuerpos',wins('organos'),1],
    ['moon','Telepatía de grupo','Gana en Sintonía',wins('secuencia'),1],
    ['gear','Servicio técnico','Gana en El Ahorcado',wins('ahorcado'),1],
    ['cards','Siete vidas','Gana siete veces en Espectro 7',wins('espectro-7'),7],
    ['eye','Ojo de lince','Gana en Ojo Avizor',wins('simbolos'),1],
    ['map','Pasaporte lleno','Completa doce juegos distintos',variety,12],
    ['flag','Solo una más','Termina cien partidas',completed,100,'nova']
  ].map(([id,title,goal,value,target,frame]) => ({id,title,goal,value,target,frame,earned:value >= target}));
}
