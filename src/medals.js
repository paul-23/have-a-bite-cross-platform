import { avatarNode } from './profile-avatar.js';
import { milestones, gifts } from './rewards.js';
import { tr } from './mobile-utils.js';

const marks = {
  star:'m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1Z',
  bite:'M20 15a9 9 0 1 1-9-12q0 6 5 6-1 5 4 6ZM7 10h.2M12 16h.2M7 14h.2',
  prism:'M3 9 8 3h8l5 6-9 12Zm0 0h18M8 3l4 18 4-18',
  key:'M13 11a5 5 0 1 1 4 2L8 22l-5-5Zm-5 1 4 4m4-9h.1',
  cat:'M3 13V4l6 4h6l6-4v9q0 8-9 8t-9-8Zm5-1v1m8-1v1m-6 3 2 1 2-1',
  crown:'M5 18 2 6l6 5 4-8 4 8 6-5-3 12ZM6 21h12',
  coins:'M10 3a7 7 0 1 0 .1 0Zm1 16Q23 24 21 10M8 10h4m-2-2v4',
  bolt:'M14 2 3 14h8l-1 8 11-13h-8Z',
  mask:'m2 6 10 2 10-2q0 18-10 9Q2 24 2 6Zm5 5 2 1m6 0 2-1',
  heart:'M12 21 3 12C-1 3 8 1 12 7c4-6 13-4 9 5ZM8 12h8m-4-4v8',
  moon:'M18 18A10 10 0 0 1 8 3 10 10 0 1 0 18 18ZM17 3v8m-4-4h8',
  gear:'M4 8h16v12H4Zm8-5v5m-4 5v1m8-1v1m-6 3h4',
  cards:'M6 4h13v17H6ZM9 8h7l-4 9',
  eye:'M2 12Q12-4 22 12 12 28 2 12Zm7 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  map:'M3 5 9 3l6 3 6-2v15l-6 2-6-3-6 2Zm6-2v15m6-12v15',
  flag:'M5 21V4q4-3 8 0t7 0v10q-3 3-7 0t-8 0'
};

export function badge(m) {
  const box = document.createElement('span');
  box.className = 'hab-medal' + (m.earned ? ' earned' : '');
  box.setAttribute('aria-hidden', 'true');
  box.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85"
    stroke-linejoin="round" stroke-linecap="round"><path d="${marks[m.id]}"/></svg>`;
  return box;
}

// Las estadísticas se sincronizan con la cuenta. El aviso se recuerda por dispositivo.
export function celebrate(client, profile, afterMatch = false) {
  if (!profile?.stats || profile.id !== client.get('profile')?.id) return;
  const key = 'medals:' + profile.id;
  const seen = client.get(key, afterMatch ? [] : null);
  const earned = milestones(profile.stats).filter(item => item.earned);
  for (const id of profile.festival?.unlocked || []) {
    if (Object.hasOwn(gifts,id)) earned.unshift({id:'festival-'+id, title:gifts[id].name, gift:gifts[id]});
  }
  const fresh = seen ? earned.filter(m => !seen.includes(m.id) && (!m.gift || client.get('events', true))) : [];
  client.set(key, [...new Set([...(seen || []), ...earned.map(m => m.id)])]);
  if (!fresh.length) return;
  const note = document.createElement('div');
  note.className = 'hab-reward';
  note.setAttribute('role','status');
  const message = document.createElement('div');
  const heading = document.createElement('strong');
  heading.textContent = tr('Logro desbloqueado') + (fresh.length > 1 ? '  +' + (fresh.length - 1) : '');
  message.append(heading, document.createTextNode(fresh.map(m => tr(m.title)).join(' · ')));
  const gift = fresh[0].gift;
  if (gift) {
    heading.textContent = tr('¡Premio de temporada conseguido!');
    message.append(document.createElement('br'), document.createTextNode(tr('Tus premios están en Perfil → Cuenta.')));
    note.append(avatarNode({ avatar:gift.avatar, frame:gift.style, backdrop:gift.style }), message);
  } else {
    note.append(badge(fresh[0]), message);
  }
  (document.querySelector('dialog[open]') || document.body).append(note);
  setTimeout(() => note.remove(), 4800);
}
