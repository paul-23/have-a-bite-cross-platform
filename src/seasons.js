import { challengeProgress, challengeTypes, gifts, seasonAt } from './rewards.js';
import { mascot } from './mascots.js';
import { tr } from './mobile-utils.js';

// Los tres dibujos propios llevan el mismo trazo que los personajes de la portada.
const ink = '#1b1430';
const face = (x, y, gap = 19) => [x - gap, x + gap].map(at => `<ellipse cx="${at}" cy="${y}" rx="11" ry="13" fill="#fff" stroke-width="5"/><circle cx="${at + 3}" cy="${y + 1}" r="6" fill="${ink}" stroke="none"/>`).join('');
const drawn = shapes => `<svg viewBox="0 0 200 200" stroke="${ink}" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">${shapes}</svg>`;
const themes = {
  snow: ['#a8fed5', '#164f49', '❄', drawn(`<path d="M84 162h32v28H84Z" fill="#b5713a"/><path d="M100 88 172 164q-36 14-72 14t-72-14Z" fill="#2fb873"/><path d="M100 54 156 118q-28 13-56 13t-56-13Z" fill="#3fce86"/><path d="M100 26 140 76q-20 9-40 9T60 76Z" fill="#5fe3a1"/><path d="M50 143q28 18 98-8" fill="none" stroke="#ffd23e" stroke-width="7"/><path d="m100 4 7 14 15 2-11 11 3 15-14-7-14 7 3-15-11-11 15-2Z" fill="#ffd23e" stroke-width="6"/>${face(100, 106)}<path d="M91 126q9 8 18 0" fill="none" stroke-width="6"/><g stroke-width="5"><circle cx="62" cy="150" r="9" fill="#ff5f7d"/><circle cx="104" cy="156" r="9" fill="#6fd6ff"/><circle cx="142" cy="142" r="9" fill="#ff5f7d"/></g>`)],
  spooky: ['#ffbc73', '#4b2760', '✦', drawn(`<path d="M94 48q-4-26 22-36l8 14q-14 6-10 22Z" fill="#6fcf62"/><ellipse cx="46" cy="114" rx="34" ry="54" fill="#e8690f"/><ellipse cx="154" cy="114" rx="34" ry="54" fill="#d1530a"/><ellipse cx="100" cy="114" rx="50" ry="66" fill="#ff9d3c"/><path d="m52 106 18-32 24 30Zm96 0-18-32-24 30Z" fill="#ffe27a"/><path d="M44 126q12 6 20 4l8 12 12-10 16 14 16-14 12 10 8-12q8 2 20-4-6 44-56 44t-56-44Z" fill="#ffe27a"/>`)],
  sun: ['#ffe38c', '#15587b', '☀', drawn(`<path d="m100 8 15 21 25-9 3 26 26 4-10 25 21 15-21 15 10 25-26 4-3 26-25-9-15 21-15-21-25 9-3-26-26-4 10-25-21-15 21-15-10-25 26-4 3-26 25 9Z" fill="#ff9d3c"/><circle cx="100" cy="92" r="52" fill="#ffd23e"/><path d="M50 78h100l-4 18q-5 14-22 14-15 0-19-18h-10q-4 18-19 18-17 0-22-14Z" fill="${ink}"/><path d="m64 86 12 0-9 12Zm50 0h12l-9 12Z" fill="#6fd6ff" stroke="none"/><path d="M84 122q18 12 34-4" fill="none"/><path d="M8 172q23-18 46 0t46 0 46 0 46 0" fill="none" stroke="#1b1430" stroke-width="22"/><path d="M8 172q23-18 46 0t46 0 46 0 46 0" fill="none" stroke="#57e5e9" stroke-width="9"/>`)],
  love: ['#ffb3cd', '#6b2148', '♥', mascot(gifts.love.avatar)],
  bloom: ['#c9f0a8', '#3f4f7a', '✿', mascot(gifts.bloom.avatar)],
  party: ['#ffd78a', '#4a2f7d', '★', mascot(gifts.party.avatar)]
};

// La temporada con su dibujo. «id» es siempre el premio: de él dependen los colores.
function theme(event) {
  if (!event || !Object.hasOwn(themes, event.id)) return null;
  const [ink, wash, mark, drawing] = themes[event.id];
  return { ...event, name: event.name || gifts[event.id].name, ink, wash, mark, drawing };
}

export function season(client, date = new Date()) {
  const found = seasonAt(date, client?.get('appConfig')?.seasons);
  return found && theme({ ...found, id: found.gift, season: found.id });
}

export const challengeText = ({ type, target, game }, title = id => id) => {
  const text = target === 1 ? { variety: 'Termina una partida', play: 'Termina una partida', win: 'Gana una partida' }[type] : challengeTypes[type][1];
  return tr(text).replace('{n}', target) + (game ? ' ' + tr('de {game}').replace('{game}', title(game)) : '');
};

// Sin cuenta, el avance se guarda en el dispositivo: se ve, pero no da premios.
const guestKey = event => 'festival:guest:' + event.season;
const guestGames = (client, event) => {
  const saved = client.get(guestKey(event));
  return saved?.year === event.year && Array.isArray(saved.rows) ? saved.rows : [];
};
export function trackFestival(client, game, event, won = false) {
  if (!event || client.get('profile')?.id) return;
  const rows = guestGames(client, event), row = rows.find(item => item.game === game) || { game, played: 0, won: 0 };
  row.played++;
  row.won += Number(won);
  client.set(guestKey(event), { year: event.year, rows: [...rows.filter(item => item !== row), row] });
}

// El reto de la temporada: el mismo en el lobby y en la vista previa de la administración.
export function paintSeason(banner, event, challenges, { title, note }) {
  const look = theme(event), make = (tag, text, className) => Object.assign(document.createElement(tag), { textContent: text ?? '', className: className ?? '' });
  banner.style.setProperty('--festival', look.ink);
  banner.style.setProperty('--wash', look.wash);
  const drawing = make('span', '', 'hab-season-art'), card = make('div', '', 'hab-season-card'), body = make('div'), list = make('ul');
  drawing.setAttribute('aria-hidden', 'true');
  drawing.innerHTML = look.drawing;
  const day = new Intl.DateTimeFormat(document.documentElement.lang || 'es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  for (const item of challenges) {
    const row = make('li'), done = item.value >= item.target;
    row.classList.toggle('is-done', done);
    row.append(make('span', challengeText(item, title)));
    // Pocas partidas se cuentan con sellos; muchas, con una barra.
    if (item.target <= 5) {
      const stamps = make('span', '', 'hab-stamps');
      stamps.setAttribute('role', 'img');
      stamps.setAttribute('aria-label', Math.min(item.value, item.target) + '/' + item.target);
      stamps.innerHTML = Array.from({ length: item.target }, (_, i) => `<i${i < item.value ? ' class="is-won"' : ''}><svg viewBox="0 0 24 24"><path d="m6.5 12.5 4 4 7.5-9"/></svg></i>`).join('');
      row.append(stamps);
    } else {
      const bar = make('progress');
      Object.assign(bar, { max: item.target, value: item.value });
      bar.setAttribute('aria-hidden', 'true');
      row.append(make('b', done ? '✓' : item.value + '/' + item.target), bar);
    }
    list.append(row);
  }
  const until = make('small', tr('Hasta el {date}').replace('{date}', day.format(new Date(event.to))));
  until.append(make('span', ' · ' + note));
  body.append(list, until);
  body.classList.toggle('is-single', challenges.length === 1 && challenges[0].target <= 5);
  card.append(drawing, body);
  banner.replaceChildren(make('h2', tr(look.name)), card);
}

export function seasonalLobby(client, title) {
  const banner = document.createElement('aside');
  banner.className = 'hab-season';
  banner.hidden = true;
  document.getElementById('recovery').after(banner);
  function paint() {
    const profile = client.get('profile'), data = profile?.festival;
    const event = data ? theme(data.current) : season(client);
    // Las cuentas guardadas por una versión anterior aún no traen los retos: llegan al volver a consultar el perfil.
    const challenges = profile ? data?.current?.challenges : event && challengeProgress(event.challenges, guestGames(client, event));
    banner.hidden = !challenges?.length || !client.get('events', true) || challenges.every(item => item.value >= item.target);
    if (!banner.hidden) paintSeason(banner, event, challenges, { title,
      note: profile ? tr('Premio: avatar, marco y fondo.') : tr('Inicia sesión antes de jugar para guardar los premios.') });
  }
  for (const name of ['hab-resume','pageshow','storage']) window.addEventListener(name, paint);
  paint();
  return paint;
}
