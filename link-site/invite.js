// Respaldo para navegadores que no envían Sec-Fetch-Mode y sitios estáticos.
const params = new URLSearchParams(location.search);
const route = document.body.dataset.game;
const game = route || params.get('game');
const room = (params.get('room') || '').toUpperCase();
const games = window.GAME_URLS || {};
try {
  if (!Object.hasOwn(games, game) || !games[game] ||
      !/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(room) ||
      params.getAll('room').length !== 1 || params.getAll('game').length !== (route ? 0 : 1)) {
    throw Error();
  }
  const url = window.HAB_SERVER_ORIGIN ? new URL('/' + game + '/', location.origin) : new URL(games[game]);
  if (!['http:', 'https:'].includes(url.protocol)) throw Error();
  url.searchParams.set('room', room);
  location.replace(url.href);
} catch {
  document.getElementById('invalid').hidden = false;
}
