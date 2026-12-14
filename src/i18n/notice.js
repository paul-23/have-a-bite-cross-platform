// The server stores Spanish event text, but a profile can have devices in different languages.
export function noticeText(text, t) {
  if (!text) return text;
  const friend = ' quiere añadirte como amigo.';
  if (text.endsWith(friend)) return text.slice(0, -friend.length) + t(friend);
  const invitation = ' te invita a ';
  const index = text.lastIndexOf(invitation);
  if (index > 0) return text.slice(0, index) + t(invitation) + text.slice(index + invitation.length);
  for (const prefix of ['Ha empezado tu partida de ', 'Se ha cerrado tu partida de ', 'Has ganado en ',
    'Ha terminado tu partida de ', 'Es tu turno en ']) {
    if (text.startsWith(prefix)) return t(prefix) + text.slice(prefix.length);
  }
  return t(text);
}
