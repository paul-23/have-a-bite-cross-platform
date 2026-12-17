import { gameIds, legacyGameIds } from '../platform/games.js';

// Rutas exactas: no interceptar los recursos, la API ni los callbacks OAuth.
const games = [...gameIds, ...Object.keys(legacyGameIds)];
export const linkPaths = [
  '/', '/index.html', '/invite.html', '/link-device.html', '/add-friend.html',
  ...games.flatMap(id => [`/invite-${id}.html`, `/${id}`, `/${id}/`, `/${id}/index.html`])
];
