// Lo último que ha hecho cada persona en su sala. Vive solo en memoria y se descarta con la sala:
// únicamente se guarda si alguien reporta, para que la moderación vea qué pasó y no solo cómo quedó la mesa.
const size = 80, textLimit = 200;
const skipped = new Set(['code', 'token', 'match', 'round', 'rev', 'epoch', 'name', 'byProfile']);
const free = new Set(['text', 'value', 'answer', 'answers', 'clue', 'caption', 'question', 'lie']);

// Cambia los identificadores por algo legible: el nombre de otra persona o el texto de la carta que tenía en la mano.
function readable(value, names, cards) {
  const card = cards.get(value);
  return names.get(value) ?? (card ? card.text ?? card.name ?? ([card.color, card.type ?? card.kind, card.value ?? card.number].filter(part => part !== undefined && part !== null).join(' ') || value) : value);
}
function brief(value, look, depth = 0) {
  if (typeof value === 'string') return String(look(value)).slice(0, textLimit);
  if (typeof value === 'number' || typeof value === 'boolean') return look(value);
  if (!value || depth > 2) return undefined;
  if (Array.isArray(value)) return value.slice(0, 12).map(item => brief(item, look, depth + 1) ?? null);
  return Object.fromEntries(Object.entries(value).filter(([key]) => !skipped.has(key)).slice(0, 10)
    .map(([key, item]) => [key, brief(item, look, depth + 1)]).filter(([, item]) => item !== undefined));
}
const fixedPart = data => JSON.stringify(Object.entries(data).filter(([key]) => !free.has(key)));

export function createTrail() {
  const rooms = new WeakMap();
  return {
    // Hay que leer la jugada antes de aplicarla: después la carta ya no está en la mano.
    read(room, player, data) {
      const names = new Map(room.players.map(item => [item.id, item.name]));
      const cards = new Map((Array.isArray(player.hand) ? player.hand : []).filter(card => card && typeof card === 'object').map(card => [card.id, card]));
      return brief(data, value => readable(value, names, cards));
    },
    add(room, player, event, data = {}, at = Date.now()) {
      if (!rooms.has(room)) rooms.set(room, []);
      const list = rooms.get(room), last = list.at(-1);
      // Escribir una respuesta letra a letra es una sola acción: cuenta la última versión.
      if (last?.id === player.id && last.event === event && fixedPart(last.data) === fixedPart(data)) {
        Object.assign(last, { at, data, times: (last.times ?? 1) + 1 });
        return;
      }
      list.push({ at, id: player.id, who: player.name, event, data });
      if (list.length > size) list.shift();
    },
    of: room => rooms.get(room) ?? []
  };
}
