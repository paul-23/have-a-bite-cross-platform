import { challengeProgress, challengeTypes, gifts, seasonAt } from './rewards.js';
import { festivals } from './lobby/letter-art.js';
import { tr } from './mobile-utils.js';

// Color de la temporada, fondo de su tarjeta y lo que cae al ganar.
const themes = {
  snow: ['#a8fed5', '#164f49', '❄'],
  spooky: ['#ffbc73', '#4b2760', '✦'],
  sun: ['#ffe38c', '#15587b', '☀'],
  love: ['#ffb3cd', '#6b2148', '♥'],
  bloom: ['#c9f0a8', '#3f4f7a', '✿'],
  party: ['#ffd78a', '#4a2f7d', '★']
};

// «id» es siempre el premio: de él dependen los colores.
function theme(event) {
  if (!event || !Object.hasOwn(themes, event.id)) return null;
  const [ink, wash, mark] = themes[event.id];
  return { ...event, name: event.name || gifts[event.id].name, ink, wash, mark };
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
  drawing.innerHTML = `<svg viewBox="0 0 200 200">${festivals[look.id]()}</svg>`;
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
