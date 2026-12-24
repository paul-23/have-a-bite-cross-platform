// Dial de Órbita. Todo se calcula desde un solo centro, el (0,0): aros, marcas, zona de acierto y aguja encajan siempre.
// Los ángulos van en grados desde las doce; el recorrido es de −120 a 120.
export function orbitDial() {
  const reach = 120, track = 71, aim = 52;
  const at = (angle, radius) => {
    const radians = (angle - 90) * Math.PI / 180;
    return [radius * Math.cos(radians), radius * Math.sin(radians)].map(n => +n.toFixed(2)).join(' ');
  };
  const curve = (from, to, sweep = 1) => `M${at(from, track)}A${track} ${track} 0 ${Math.abs(to - from) > 180 ? 1 : 0} ${sweep} ${at(to, track)}`;
  const arc = (from, to, color, cap = 'butt') => `<path d="${curve(from, to)}" fill="none" stroke="${color}" stroke-width="13" stroke-linecap="${cap}"/>`;
  const ticks = Array.from({ length: 25 }, (_, i) => {
    const angle = i * 10 - reach;
    return `M${at(angle, 60)}L${at(angle, i % 3 ? 57 : 53)}`;
  }).join('');
  return `<g class="showcase-main"><g transform="translate(180 116) rotate(-7) scale(1.1)">
      <circle cy="4" r="93" fill="#180f33"/>
      <circle r="93" fill="#3a2a68" stroke="#dac6fa" stroke-width="2.5"/>
      <circle r="84" fill="#251a49" stroke="#9375c4" stroke-width="1.5"/>
      ${arc(-reach, reach, '#5d478b', 'round')}
      ${arc(aim - 23, aim + 23, '#ff8f9c')}${arc(aim - 14, aim + 14, '#ffb27a')}${arc(aim - 5.5, aim + 5.5, '#ffe9a8')}
      <path d="${ticks}" stroke="#eddbff" stroke-width="1.6" stroke-linecap="round" opacity=".75"/>
      <g class="art-needle" transform="rotate(-37)"><path d="M-7 0L0-63L7 0z" fill="#e1ffb7" stroke="#f7ffeb" stroke-width="1.5" stroke-linejoin="round"/></g>
      <circle r="15" fill="#463365" stroke="#e6cffa" stroke-width="2.5"/><circle r="5.5" fill="#e8d8ff"/>
      <path d="${curve(-152, -168, 0)}${curve(168, 152, 0)}" fill="none" stroke="#a285c6" stroke-width="2.5" stroke-linecap="round"/>
    </g></g>
    <g class="showcase-right"><path d="m316 34 4.5 13.5 13.5 4.5-13.5 4.5-4.5 13.5-4.5-13.5-13.5-4.5 13.5-4.500Z" fill="#e6d8ff"/></g>
    <g class="showcase-left"><path d="m44 178 3 9 9 3-9 3-3 9-3-9-9-3 9-3Z" fill="#cdadff"/></g>
    <g class="showcase-spark"><circle cx="300" cy="30" r="3" fill="#ffe9a8"/><circle cx="58" cy="60" r="2.5" fill="#e1ffb7"/><circle cx="318" cy="186" r="2.5" fill="#ff8f9c"/></g>`;
}
