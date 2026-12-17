import { tr } from './mobile-utils.js';

const themes = {
  snow: ['Noche de regalos', '#a8fed5', '#164f49', '❄',
    '<path d="M37 1 11 36h12L5 60h64L51 36h12Z" fill="#63ddb1"/><path d="m22 37 26-9M19 54l33-10" stroke="#fff9cd" stroke-width="4"/><path d="M30 59h14v9H30Z" fill="#fabc75"/><circle cx="37" cy="8" r="6" fill="#ffdd7a"/><circle cx="35" cy="46" r="5" fill="#ff7f84"/>'],
  spooky: ['Noche de sustos', '#ffbc73', '#4b2760', '✦',
    '<path d="M38 21q-5-8 7-16" stroke="#bdfa91" stroke-width="7" fill="none"/><rect x="4" y="16" width="65" height="48" rx="23" fill="#fb893d"/><ellipse cx="36" cy="40" rx="16" ry="24" fill="#ffb041"/><path d="m17 37 9-10 4 10m12 0 4-10 9 10M17 44l13 3v5h7v-5l18-3q-17 27-38 0" fill="#422245"/>'],
  sun: ['Bajo el sol', '#ffe38c', '#15587b', '☀',
    '<circle cx="38" cy="32" r="26" fill="#ffd165"/><path d="M14 25h48M21 25q6 22 13 0m8 0q7 22 13 0" fill="#18354b" stroke="#18354b" stroke-width="4"/><path d="M1 51q16-10 34 0t36 0v9q-18 10-36 0T1 60Z" fill="#57e5e9"/>']
};

export function season(date = new Date()) {
  const day = (date.getMonth()+1)*100 + date.getDate();
  const id = day >= 1201 || day <= 106 ? 'snow'
    : day >= 1020 && day <= 1102 ? 'spooky' : day >= 621 && day <= 922 ? 'sun' : null;
  if (!id) return null;
  const [name, ink, wash, mark, drawing] = themes[id];
  return { id, name, ink, wash, mark, drawing, year: date.getFullYear() - Number(day <= 106) };
}
const key = (client, event) => 'festival:' + (client.get('profile')?.id || 'guest') + ':' + event.id;
export function trackFestival(client, game, event) {
  if (!event) return;
  const slot = key(client,event);
  const old = client.get(slot);
  const games = old?.year === event.year ? old.games : [];
  if (!games.includes(game) && games.length < 3) client.set(slot, {year:event.year, games:[...games,game]});
}

export function seasonalLobby(client) {
  const event = season();
  if (!event) return;
  const banner = document.createElement('aside');
  banner.className = 'hab-season';
  banner.style.setProperty('--festival',event.ink);
  banner.style.setProperty('--wash',event.wash);
  banner.innerHTML = `<svg viewBox="0 0 74 70" aria-hidden="true">${event.drawing}</svg><div><strong></strong><small></small></div><b></b>`;
  document.querySelector('.hero').after(banner);
  function paint() {
    banner.hidden = !client.get('events', true);
    const data = client.get(key(client,event));
    const total = data?.year === event.year ? data.games.length : 0;
    banner.querySelector('strong').textContent = tr(event.name);
    banner.querySelector('small').textContent = tr(total === 3 ? '¡Reto de temporada completado!' : 'Termina tres juegos distintos en este dispositivo.');
    banner.querySelector('b').textContent = total === 3 ? '★' : total + '/3';
    banner.classList.toggle('complete', total === 3);
  }
  for (const name of ['hab-resume','pageshow','storage']) window.addEventListener(name, paint);
  paint();
  return paint;
}
