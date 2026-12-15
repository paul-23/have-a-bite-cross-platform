import { check } from '../party/rules.js';

const dayMs = 86400000;
export const levelSize = level => Math.min(10, 5 + Math.floor((level - 1) / 3));

export function today(now) {
  return { day: new Date(now).toISOString().slice(0, 10), size: 11 + Math.floor(now / dayMs) % 4 };
}

export async function progress(store, profile, now) {
  const daily = today(now);
  const rows = profile ? await store.michiHistory(profile.id, daily.day) : [];
  const levels = rows.filter(r => r.level > 0);
  const level = levels.filter(r => r.points !== null).length + 1;
  return { registered: !!profile, serverNow: now, daily, levels, level, size: levelSize(level),
    special: rows.find(r => r.day === daily.day) ?? null };
}

export async function prepareSolo(store, profile, data, now) {
  const mode = data.solo;
  if (mode === 'free') {
    check(Number.isInteger(data.size) && data.size >= 5 && data.size <= 10, 'Tamaño de tablero no válido.');
    return { mode, size: data.size, ranked: false };
  }
  check(mode === 'level' || mode === 'daily');
  const current = await progress(store, profile, now);
  const daily = mode === 'daily';
  const record = daily ? current.special : current.levels.find(r => r.level === current.level);
  if (daily) {
    check(!record?.points, 'Ya has completado el reto de hoy.');
    check(data.day === current.daily.day, 'El reto diario ha cambiado.');
  } else {
    check(Number.isSafeInteger(data.level) && data.level >= 1 && data.level <= 1000000);
    if (profile) check(data.level === current.level, 'Vuelve a consultar tu progreso.');
  }
  const attempt = profile ? (record?.attempts ?? 0) + 1
    : Number.isSafeInteger(data.attempt) && data.attempt > 0 ? data.attempt : 1;
  return { mode, level: daily ? 0 : data.level, day: daily ? current.daily.day : '',
    size: daily ? current.daily.size : levelSize(data.level), ranked: !!profile, attempt };
}

// An account opening the same challenge on another device continues
// its unfinished attempt. Free play always starts a new random board.
export function activeChallenge(rooms, profile, data, now, retentionMs) {
  if (!profile || !['level', 'daily'].includes(data.solo)) return;
  if (data.solo === 'daily' && data.day !== today(now).day) return;
  for (const room of rooms.values()) {
    if (!room.solo?.ranked || room.solo.mode !== data.solo || room.phase !== 'play') continue;
    if (room.players[0].profile !== profile.id || now - room.activity >= retentionMs) continue;
    if (data.solo === 'daily' ? room.solo.day === data.day : room.solo.level === data.level) return room;
  }
}
