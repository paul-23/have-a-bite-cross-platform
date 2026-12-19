// SVG units shared by the table, lobby and link preview. No document-wide IDs.
export const palette = [
  ['#ff836e','#ff4167','#90244b','#411731'],
  ['#5ef2dc','#09d5c6','#057888','#083752'],
  ['#ffe873','#ffbf3e','#d96136','#65223c'],
  ['#d4afff','#ac7bff','#7141ca','#371d6e']
];
const signs = [
  '<path d="M0 -8 8 6H-8Z"/>','<circle r="7"/>',
  '<path d="M0-9 8 0 0 9-8 0Z"/>','<path d="M-7-7H7V7H-7Z"/>'
];
const ranks = {
  flip:'<path d="M-21 2a21 21 0 0 1 36-16l3 3m0-14v14H4M21-2a21 21 0 0 1-36 16l-3-3m0 14V11h14"/>',
  skip:'<circle r="21"/><path d="M-15 15 15-15"/>',
  dawn:'<path d="M-26 10h52M-15 10a15 15 0 0 1 30 0M0-25v9M-21-17l6 7m36-7-6 7M-14 21h28"/>',
  wave:'<path d="M-25 0h14m-7-7V7M-2-9q1-9 10-9c13 0 14 12 6 18L-1 14h22"/>'
};
const sparkle = '<path d="M0-6 1.4-1.4 6 0 1.4 1.4 0 6-1.4 1.4-6 0-1.4-1.4Z"/>';
const sky = '<g fill="#fffadc"><circle cx="87" cy="16" r="1.3"/><circle cx="23" cy="44" r="1.2"/><circle cx="42" cy="21" r="1"/><circle cx="99" cy="102" r="1.3"/><g transform="translate(101 31)">'+sparkle+'</g><g transform="translate(33 114) scale(.8)">'+sparkle+'</g></g>';
function value(rank, ink) {
  return ranks[rank] ? '<g stroke="'+ink+'" fill="none" stroke-width="6" stroke-linecap="round" stroke-linejoin="round">'+ranks[rank]+'</g>' :
    '<text text-anchor="middle" y="23" fill="'+ink+'" font-size="66" font-family="DejaVu Sans,system-ui,sans-serif" font-weight="900">'+Number(rank)+'</text>';
}

export function face(card) {
  const wild = card.rank === 'dawn';
  const [a,b,c,d] = palette[card.suit] || ['#fff0c1','#ffb67f','#6142a6','#25154e'];
  const corner = '<g transform="translate(16 19) scale(.36)">'+value(card.rank,'#fffff8')+'</g>'+
    '<g transform="translate(16 36) scale(.63)" fill="'+a+'">'+(signs[card.suit] || sparkle)+'</g>';
  return `<rect x="1" y="1" width="118" height="166" rx="13" fill="${d}" stroke="${a}" stroke-width="2"/>
    <path d="M4 115V60Q60-3 116 48v73Z" fill="${c}"/>
    <path d="M4 112Q45 57 116 72v58H4Z" fill="${b}"/>
    <g fill="none" stroke="${a}" opacity=".72"><circle cx="60" cy="79" r="47"/>
    <path d="M10 78a50 50 0 0 1 92-26M112 79a52 52 0 0 1-84 41"/></g>
    <circle cx="60" cy="80" r="39" fill="${a}"/>
${wild ? palette.map(([color],i)=>'<path d="M60 80V41a39 39 0 0 1 39 39Z" fill="'+color+'" transform="rotate('+i*90+' 60 80)"/>').join('') : ''}
    <path fill="${c}" d="M4 133V99l13 8 14-9 30 21 26-18 10 5 19-17v43Z"/>
    <path fill="${d}" d="M4 136v-26l9-8 25 25 14-9 11 5 27-16 7 3 19-12v38Z"/>
    <path d="M14 139h62m-45 5h35m-24 5h16" fill="none" stroke="${b}" stroke-width="2" opacity=".8"/>
    ${sky}<g transform="translate(60 78)">${value(card.rank,d)}</g>${corner}
    <g transform="rotate(180 60 84)">${corner}</g>`;
}

export function back() {
  const rings = Array.from({length:7},(_,i)=>'<ellipse rx="'+(20+4*i)+'" ry="'+(51+3*i)+'" transform="rotate('+(i*10-30)+')" stroke="'+(i<3?'#7ceadf':'#a794ff')+'" opacity="'+(.82-.08*i)+'"/>').join('');
  return `<rect x="1" y="1" width="118" height="166" rx="13" fill="#141333" stroke="#baacff" stroke-width="2"/>
    <rect x="6" y="6" width="108" height="156" rx="9" stroke="#4a487b" fill="none"/>${sky}
    <g transform="translate(60 84)"><g fill="none">${rings}</g>
    <circle r="25" fill="#ffb25d"/><circle r="21" cx="7" cy="-5" fill="#181535"/>
    <path d="M-13 9 2-17 17 9Z" fill="none" stroke="#8ffaea" stroke-width="4" stroke-linejoin="round"/>
    <g fill="#fff" transform="translate(6 -36)">${sparkle}</g></g>`;
}
