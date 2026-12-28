import { challengeProgress, challengeTypes, gifts, seasonAt } from './rewards.js';
import { mascot } from './mascots.js';
import { tr } from './mobile-utils.js';

const themes = {
  snow: ['#a8fed5', '#164f49', '❄',
    '<path d="M37 1 11 36h12L5 60h64L51 36h12Z" fill="#63ddb1"/><path d="m22 37 26-9M19 54l33-10" stroke="#fff9cd" stroke-width="4"/><path d="M30 59h14v9H30Z" fill="#fabc75"/><circle cx="37" cy="8" r="6" fill="#ffdd7a"/><circle cx="35" cy="46" r="5" fill="#ff7f84"/>'],
  spooky: ['#ffbc73', '#4b2760', '✦',
    '<path d="M38 21q-5-8 7-16" stroke="#bdfa91" stroke-width="7" fill="none"/><rect x="4" y="16" width="65" height="48" rx="23" fill="#fb893d"/><ellipse cx="36" cy="40" rx="16" ry="24" fill="#ffb041"/><path d="m17 37 9-10 4 10m12 0 4-10 9 10M17 44l13 3v5h7v-5l18-3q-17 27-38 0" fill="#422245"/>'],
  sun: ['#ffe38c', '#15587b', '☀',
    '<circle cx="38" cy="32" r="26" fill="#ffd165"/><path d="M14 25h48M21 25q6 22 13 0m8 0q7 22 13 0" fill="#18354b" stroke="#18354b" stroke-width="4"/><path d="M1 51q16-10 34 0t36 0v9q-18 10-36 0T1 60Z" fill="#57e5e9"/>'],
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

// La tarjeta de la temporada: la misma en el lobby y en la vista previa de la administración.
export function paintSeason(banner, event, challenges, { title, note }) {
  const look = theme(event), make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text ?? '' });
  banner.style.setProperty('--festival', look.ink);
  banner.style.setProperty('--wash', look.wash);
  const drawing = make('span'), body = make('div'), heading = make('strong', tr(look.name)), list = make('ul');
  drawing.className = 'hab-season-art';
  drawing.setAttribute('aria-hidden', 'true');
  drawing.innerHTML = look.drawing.startsWith('<svg') ? look.drawing : `<svg viewBox="0 0 74 70">${look.drawing}</svg>`;
  const day = new Intl.DateTimeFormat(document.documentElement.lang || 'es', { day: 'numeric', month: 'long', timeZone: 'UTC' });
  heading.append(' ', make('small', tr('Hasta el {date}').replace('{date}', day.format(new Date(event.to)))));
  for (const item of challenges) {
    const row = make('li'), bar = make('progress'), done = item.value >= item.target;
    Object.assign(bar, { max: item.target, value: item.value });
    bar.setAttribute('aria-hidden', 'true');
    row.classList.toggle('is-done', done);
    row.append(make('span', challengeText(item, title)), make('b', done ? '✓' : item.value + '/' + item.target), bar);
    list.append(row);
  }
  body.append(heading, list, make('small', note));
  banner.replaceChildren(drawing, body);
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
