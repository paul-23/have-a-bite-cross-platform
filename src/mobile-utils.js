const pattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
export function invitationUrl(base, code) {
  const url = new URL(base);
  if (url.protocol !== 'https:' || !pattern.test(code)) throw Error('Invitación inválida');
  url.search = ''; url.hash = ''; url.searchParams.set('room', code);
  return url.href;
}
export function roomCodeFromUrl(value, base) {
  const text = String(value).trim();
  if (pattern.test(text.toUpperCase())) return text.toUpperCase();
  try { const url = new URL(text), code = (url.searchParams.get('room') || '').toUpperCase(); return url.origin === new URL(base).origin && pattern.test(code) ? code : null; } catch { return null; }
}

export function parseDeepLink(value, origin, games) {
  try {
    const url = new URL(value), home = new URL(origin);
    if (!isInvitationProtocol(url) || url.username || url.password) return null;
    const code = (url.searchParams.get('room') || '').toUpperCase();
    if (!pattern.test(code) || url.searchParams.getAll('room').length !== 1) return null;
    if (url.origin === home.origin) {
      const match = url.pathname.match(/^\/invite-(hdp|virus|dobble|mind|stop|spark|clue|orbit|bite-chaos|codicia|bite-party|fake-news|motitas|totem-relampago|espectro-7)\.html$/);
      const game = match?.[1] || (url.pathname === '/invite.html' ? url.searchParams.get('game') : null);
      const fields = url.searchParams.getAll('game');
      if (game && Object.hasOwn(games, game) && games[game] && (match ? fields.length === 0 : fields.length === 1)) return {game, code};
      return null;
    }
    for (const [game, base] of Object.entries(games)) {
      if (!base) continue;
      const target = new URL(base);
      if (target.origin === url.origin && target.pathname === url.pathname) return {game, code};
    }
  } catch {}
  return null;
}
export function appInvitationUrl(origin, game, code, games) {
  if (!Object.hasOwn(games, game) || !games[game] || !pattern.test(code)) throw Error('Invitación inválida');
  const url = new URL(`/invite-${game}.html`, origin);
  if (url.protocol !== 'https:') throw Error('Invitación inválida');
  url.searchParams.set('room',code);
  return url.href;
}

export function shouldCommitSwipe(start,end,width){
 const dx=end.x-start.x,dy=Math.abs(end.y-start.y);
 return start.x>=0&&start.x<=28&&dx>0&&dy<=dx*.6&&(dx>=Math.max(80,width*.32)||(dx>=45&&end.velocity>=.55));
}
const shareInfo=Object.freeze({
 hdp:['🃏','HDP','¡Únete a mi partida de HDP!','Completa las frases más absurdas y vota la mejor respuesta.'],
 virus:['🦠','Virus!','¡Hay un brote! Únete a mi partida de Virus!','Protege tus órganos, contagia a tus rivales y sobrevive a la partida.'],
 dobble:['🟣','Dobble','¡Te reto a una partida de Dobble!','Encuentra el símbolo en común antes que nadie.'],
 mind:['✨','The Mind','¡Conectemos nuestras mentes! Juega conmigo a The Mind.','Conecta con el equipo y jugad las cartas sin hablar.'],
 stop:['✏️','Alto el Lápiz!','¡Ponte a prueba en Alto el Lápiz!','Piensa rápido y completa las categorías antes que nadie.'],
 spark:['⚡','Tripulación Chispa','¡Embarca en mi expedición!','Explora módulos y protege tus fusibles.'],
 clue:['◈','Clave Cero','¡Ayúdame a encontrar la clave!','Encuentra la palabra a partir de las pistas del equipo.'],
 orbit:['◉','Órbita','¡Sintoniza con mi equipo!','Una pista y un dial para encontrar la órbita escondida.'],
 'bite-chaos':['⚡','Bite Chaos','¡A ver cuánto aguantas en Bite Chaos!','Veinticuatro microjuegos de reflejos, memoria y supervivencia.'],
 codicia:['🪙','Codicia','¡Tenemos un botín que repartir!','Elige cuánto pedir en secreto. Aquí la avaricia cuesta monedas.'],
 'bite-party':['✦','Bite Party','¡Tenemos sitio en la mesa!','Catorce minijuegos para reírse, improvisar y conocer mejor a tus amigos.'],
 'fake-news':['🗞️','Fake News','¿Te crees este titular?','Inventa una respuesta falsa y encuentra la noticia verdadera.'],
 motitas:['✸','Motitas','¡Ven a recoger motitas!','Roba cartas y guárdalas antes de que salga un número repetido.'],
 'totem-relampago':['⚡','Tótem Relámpago','¡Te reto al tótem!','Busca el símbolo gemelo y gana el duelo.'],
 'espectro-7':['✦','Espectro 7','¿Pides otra o te plantas?','Siete números distintos cierran la ronda. Repetir uno te deja a cero.']
});
export function gameShareDetails(game){
 const [,title,,description]=shareInfo[game];
 return {title,description};
}
function isInvitationProtocol(url) {
 return url.protocol==='https:' || url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname);
}
export function sharePayload(game,code,url,allowLocal=false){
 if(!Object.hasOwn(shareInfo,game)||!pattern.test(code)||(allowLocal?!isInvitationProtocol(new URL(url)):new URL(url).protocol!=='https:'))throw Error('Invitación inválida');
 const [icon,title,intro,description]=shareInfo[game];
 return {title:`${icon} ${title} · Have a Bite`,text:`${icon} ${intro}\n${description}\nSala: ${code}`,url,dialogTitle:`Invitar a ${title}`};
}
export function connectionLabel(status){switch(status){case 'online':return 'En línea';case 'connecting':return 'Conectando…';case 'reconnecting':return 'Reconectando…';default:return 'Sin conexión';}}
