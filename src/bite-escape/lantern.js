import { tr } from '../mobile-utils.js';

const sigils = [
  'M67 12A41 41 0 1 0 88 71 36 36 0 0 1 67 12ZM70 32l3 9 10 3-10 3-3 10-3-10-10-3 10-3Z',
  'M71 50a21 21 0 1 1-42 0 21 21 0 1 1 42 0ZM50 6v14m0 60v14M6 50h14m60 0h14M19 19l10 10m42 42 10 10M19 81l10-10m42-42 10-10',
  'M50 4 61 39 96 50 61 61 50 96 39 61 4 50 39 39ZM24 24l5 5m42 42 5 5M24 76l5-5m42-42 5-5',
  'M6 50Q50-9 94 50 50 109 6 50ZM68 50a18 18 0 1 1-36 0 18 18 0 1 1 36 0ZM50 44v12M50 7v7m0 72v7',
  'M60 19a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM50 30v60M26 40h48M13 57q3 27 37 34 34-7 37-34M9 73l4-16 14 9m46 0 14-9 4 16',
  'M50 92C6 86 13 44 31 33c-1 13 6 15 6 15S54 33 46 5c33 19 23 43 23 43l9-10Q98 85 50 92ZM50 92Q31 82 53 60q16 23-3 32Z',
  'M64 50a22 22 0 1 0-14-14L9 77l14 14 10-10-6-6 7-7 7 6 8-8-7-7 12-12ZM77 24a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z',
  'M20 9h60M20 91h60M27 10c0 26 10 32 23 40-13 8-23 14-23 40M73 10c0 26-10 32-23 40 13 8 23 14 23 40M38 31h24M35 83l15-14 15 14M50 54v4'
];
export const names = ['Luna','Sol','Estrella','Ojo','Ancla','Llama','Llave','Reloj de arena'];
export const riddles = [
  'Cambio de rostro sin dejar el cielo. A veces solo soy una hoz.',
  'Enciendo el día y alargo tu sombra al despedirme.',
  'No soy el sol. Brillo de noche y guío a los navegantes desde el norte.',
  'Tengo una pupila y un párpado. Si me cierro, todo se oscurece.',
  'Para que el barco se quede, yo tengo que caer.',
  'Me alimento de madera. Una gota puede matarme.',
  'Tengo dientes, pero solo muerdo dentro de una cerradura.',
  'Cuanto más vacío estoy arriba, menos tiempo queda abajo.'
];
export const chapters = ['El faro de la bruma','La cripta sumergida','El último eclipse'];
export const story = [
  'El farero desapareció a medianoche. En el muelle dejó un prisma sellado y una advertencia. «No dejéis que se apague la luz».',
  'El haz señala una escalera bajo el agua. Dos símbolos abren el santuario del farero.',
  'La sombra ya cubre la torre. Solo tres sellos separan al farero de la luz.'
];
export const icon = i => '<svg viewBox="0 0 100 100" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" stroke-linecap="round"><path d="'+sigils[i]+'"/></svg>';

const many = (n, fn) => Array.from({length:n},(_,i)=>fn(i)).join('');
// Tres escenarios en capas. El dibujo no contiene datos de la partida.
export function panorama(zone) {
  const dust = many(58,i=>'<circle cx="'+((i*167)%800)+'" cy="'+(22+i*83%345)+'" r="'+(.7+i%4*.38)+'"/>');
  const cliffs = many(3,i=>'<path fill="currentColor" opacity="'+(.34+.2*i)+'" d="M0 500V'+(215+i*46)+many(24,j=>'L'+(j*36)+' '+(210+i*52+Math.round(35*Math.sin(j*1.35+i)+53*Math.sin(j*.42))))+'V500Z"/>');
  const arches = many(7,i=>'<path d="M0 420V180h18v240M-9 180v-12h36v12M8 169Q8 80 70 55q60 28 60 114" transform="translate('+(i*122+18)+' 10)" stroke-width="15" stroke="currentColor" fill="none"/>');
  const waves = many(36,i=>'<path stroke="var(--glow)" opacity=".37" stroke-width="2" d="M'+(i*113%790)+' '+(385+37*i%80)+'h'+(8+23*i%56)+'"/>');
  const layer = [
    cliffs+'<path d="M503 418l67-99 54-19 59 11 76 74 41 14v70Z" fill="#081120"/><path fill="#101426" d="M598 316l16-154h32l17 154h-29v-38h-13v38Zm4-147h57v-11h-7v-33h8l-29-24V82h-3v20l-29 23h7v33h-4Z"/><path fill="#ffdda0" d="M613 132h32v21h-32ZM627 188h6v15h-6ZM627 234h6v15h-6Z"/><path class="beam" d="M632 144-60 245V4Z" fill="#ffdda0" opacity=".22"/><circle cx="630" cy="142" r="8" fill="#fff"/><path d="M0 366l54-42 76-13 94 85 65 57H0Z" fill="#080e19"/>',
    '<g opacity=".17" fill="#c6fff7"><path d="M490 0h119L348 417H110ZM332 0h62L62 370H6ZM680 0h25L610 388H502Z"/></g>'+arches+'<path d="M0 404l156-57 105 53 176 8 80-50 128-11 155-37v133H0Z" fill="currentColor"/><g fill="#071325">'+many(8,i=>'<path transform="translate('+(i*114%530+90)+' '+(i*53%132+42)+') scale('+(1+i%3*.4)+')" d="M0 0q13-9 22-1l6-5v11l-6-5Q11 10 0 0Z"/>')+'</g>',
    '<g transform="translate(400 141)"><circle r="126" fill="var(--glow)" opacity=".28"/><circle r="115" fill="#0c0819" stroke="#ffe0a6" stroke-width="4"/><g fill="none" stroke="var(--glow)" opacity=".62"><circle r="149"/><circle r="156"/><circle r="204" stroke-dasharray="2 7"/>'+many(32,i=>'<path d="M0-144v-15" transform="rotate('+(i*11.25)+')"/>')+'</g></g>'+cliffs
  ];
  return '<svg class="night" viewBox="0 0 800 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><g class="stars" fill="#fff9cd">'+dust+'</g>'+layer[zone]+'<path fill="currentColor" d="M0 382H800V500H0Z"/>'+waves+'</svg>';
}

export function prism(faces, label, onTurn) {
  const space = document.createElement('div');
  space.className = 'observatory';
  const step = 360/faces.length;
  const radius = 1/(2*Math.tan(Math.PI/faces.length));
  const size = [1,.73,.56][(faces.length-4)/2];
  space.style.setProperty('--facet',size+'em');
  space.style.setProperty('--depth',radius*size+'em');
  const outline = faces.map((_,i)=>{
    const a = (i+.5)*2*Math.PI/faces.length;
    return (50+50*Math.sin(a)/Math.cos(Math.PI/faces.length))+'% '+(50+50*Math.cos(a)/Math.cos(Math.PI/faces.length))+'%';
  });
  space.style.setProperty('--cut','polygon('+outline.join(',')+')');
  const ticks = many(36,i=>'<path d="M0 -43v'+(i%3?3:6)+'" transform="rotate('+(10*i)+')"/>');
  const facet = (rune,i) => '<div class="facet" style="--spin:'+step*i+'deg;--delay:-'+22*i/faces.length+'s"><div class="enamel"><i></i><div class="engraving"><svg class="brass" viewBox="-50 -50 100 100" fill="none" stroke="currentColor"><circle r="48"/><circle r="45"/><circle r="34"/>'+ticks+'</svg>'+icon(rune)+'</div><i></i></div></div>';
  space.innerHTML = '<div class="aura"></div><div class="relic-shadow"></div><div class="hover-relic"><div class="relic">'+faces.map(facet).join('')+
    '<div class="lid"></div><div class="lid floor"></div></div></div>';
  const relic = space.querySelector('.relic');
  // Proyecta cada cara desde el mismo centro. WebKit sin composición de
  // capas aplana preserve-3d y puede dibujar el reverso delante del sello.
  const sides = [...relic.querySelectorAll('.facet')];
  let position = 0, drag, angle=0, frame;
  const draw = next => {
    angle=next;
    relic.style.setProperty('--turn',angle+'deg');
    // La composición por software de WebKit ignora backface-visibility.
    // Una cara es visible si su normal apunta hacia la cámara.
    sides.forEach((face,i)=>{
      const dot = Math.cos((angle+step*i-13)*Math.PI/180)*Math.cos(Math.PI/12);
      face.style.visibility = dot > radius*size/7 ? 'visible' : 'hidden';
    });
  };
  function update(target, smooth=false) {
    cancelAnimationFrame(frame);
    if (!smooth || target===angle || matchMedia('(prefers-reduced-motion: reduce)').matches) {
      draw(target);
      return;
    }
    const start = performance.now(), origin=angle;
    function advance(now) {
      const t = Math.min(1,Math.max(0,(now-start)/395));
      draw(origin+(target-origin)*(1-(1-t)**3));
      if (t<1 && space.isConnected) frame=requestAnimationFrame(advance);
    }
    frame=requestAnimationFrame(advance);
  }
  const current = () => (position%faces.length+faces.length)%faces.length;
  function turn(delta) {
    position += delta;
    update(-step*position,true);
    for(const [i,el] of sides.entries()) el.classList.toggle('lit',i===current());
    if(label) label.textContent = tr(names[faces[current()]]);
    if (delta && onTurn) onTurn();
  }
  turn(0);
  space.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0) return;
    drag = { start:e.clientX, id:e.pointerId };
    space.setPointerCapture(e.pointerId);
    cancelAnimationFrame(frame);
  };
  const distance = e => (drag.start-e.clientX)/Math.max(58,space.clientWidth*.19);
  space.onpointermove = e => {
    if (drag?.id === e.pointerId) update(-step*(position+distance(e)));
  };
  space.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    const d = distance(e);
    drag = null;
    turn(Math.abs(d)<.32 ? 0 : Math.sign(d)*Math.max(1,Math.round(Math.abs(d))));
  };
  space.onlostpointercapture = e => {
    if (e.pointerId === drag?.id) { drag=null; turn(0); }
  };
  return {space,turn,selected:()=>faces[current()]};
}
