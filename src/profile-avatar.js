import { backgrounds, gifts } from './rewards.js';
import { mascot } from './mascots.js';

const specialAvatars = new Set(Object.values(gifts).map(gift => gift.avatar));
const palette = [
  ['#353a74', '#dddeff'], ['#1e503f', '#c4f6df'], ['#713c52', '#ffe1ea'],
  ['#623f26', '#ffe9ce'], ['#3b486d', '#d2e8ff'], ['#4c3a69', '#edddff']
];

export function avatarNode(profile, endpoint, mode = profile?.avatar) {
  const box = document.createElement('span');
  box.className = 'hab-avatar';
  box.setAttribute('aria-hidden', 'true');
  if (profile?.id) box.dataset.profile = profile.id;
  const seed = profile?.id || profile?.name || '';
  const slot = [...seed].reduce((sum, char) => (sum * 31 + char.codePointAt(0)) >>> 0, 0) % palette.length;
  box.style.setProperty('--avatar-surface', palette[slot][0]);
  box.style.setProperty('--avatar-ink', palette[slot][1]);
  if (profile?.frame && profile.frame !== 'none') box.dataset.rim = profile.frame;
  const bg = backgrounds[profile?.backdrop];
  if (bg && profile.backdrop !== 'classic') {
    box.style.setProperty('--avatar-surface', `linear-gradient(145deg,${bg[1]},${bg[2]})`);
    box.style.setProperty('--avatar-ink', '#fff');
  }
  const words = profile?.name?.trim().split(/\s+/).filter(Boolean) || [];
  const initials = [words[0], words.length > 1 ? words.at(-1) : ''].map(word => [...(word || '')][0] || '').join('');
  const pet = mascot(mode);
  if (pet) box.innerHTML = pet;
  else if (mode === 'person' || !initials) {
    box.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><circle cx="12" cy="8" r="3.1"/><path d="M5 19c.8-3.1 3.2-5 7-5s6.2 1.9 7 5"/></svg>';
  } else {
    box.textContent = mode && !['initials', 'person'].includes(mode) ? mode : initials.toUpperCase();
  }
  if (endpoint && !specialAvatars.has(mode) && /^[A-F0-9]{12}$/.test(profile?.id || '') && /^[a-f0-9-]{36}$/.test(profile.photo || '')) {
    const image = document.createElement('img');
    image.alt = '';
    image.src = endpoint + '/api/photo/' + profile.id + '/' + profile.photo;
    image.onerror = () => image.remove();
    box.append(image);
  }
  return box;
}
