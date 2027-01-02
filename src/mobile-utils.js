import { sameService } from './origins.js';
import { classicTitles } from './game-titles.js';
// Ids anteriores al renombrado: las invitaciones ya enviadas siguen funcionando.
const legacyIds = { hdp: 'frases', virus: 'organos', dobble: 'simbolos', mind: 'secuencia', pulso: 'ultima', frentazo: 'alter-ego' };
export function tr(text) { return globalThis.habLocale?.t(text) ?? text; }
const pattern = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
export function invitationUrl(base, code) {
  const url = new URL(base);
  if (url.protocol !== 'https:' || !pattern.test(code)) throw Error(tr('Invitación inválida'));
  url.search = ''; url.hash = ''; url.searchParams.set('room', code);
  return url.href;
}
export function roomCodeFromUrl(value, base) {
  const text = String(value).trim();
  if (pattern.test(text.toUpperCase())) return text.toUpperCase();
  try {
    const url = new URL(text), target = new URL(base);
    const code = (url.searchParams.get('room') || '').toUpperCase();
    if (url.username || url.password || !sameService(url.origin, target.origin)
      || url.searchParams.getAll('room').length !== 1 || url.searchParams.has('game')) return null;
    return url.pathname === target.pathname && pattern.test(code) ? code : null;
  } catch { return null; }
}

// Los esquemas personalizados no acreditan al propietario de la app. Solo
// transportan rutas públicas y códigos de sala, nunca credenciales o QR.
export function parseAppLink(value, origin, games) {
  try {
    let url = new URL(value);
    if (url.username || url.password) return null;
    if (url.protocol === 'haveabite:') {
      if (url.host !== 'open' || url.hash || !/^\/(?:[a-z0-9-]+\/)?$/.test(url.pathname)
        || [...url.searchParams.keys()].some(key => key !== 'room')) return null;
      url = new URL(url.pathname + url.search, origin);
    }
    if (url.searchParams.has('room')) return parseDeepLink(url.href, origin, games);
    if (!isInvitationProtocol(url) || !sameService(url.origin, new URL(origin).origin)
      || url.searchParams.has('game') || url.hash) return null;
    if (url.pathname === '/' || url.pathname === '/index.html') return { game: null, code: null };
    const id = /^\/([a-z0-9-]+)(?:\/(?:index\.html)?)?$/.exec(url.pathname)?.[1];
    const game = legacyIds[id] ?? id;
    if (id && Object.hasOwn(games, game) && games[game]) return { game, code: null };
  } catch {}
  return null;
}

export function parseDeepLink(value, origin, games) {
  try {
    const url = new URL(value), home = new URL(origin);
    if (!isInvitationProtocol(url) || url.username || url.password) return null;
    const code = (url.searchParams.get('room') || '').toUpperCase();
    if (!pattern.test(code) || url.searchParams.getAll('room').length !== 1) return null;
    if (sameService(url.origin, home.origin)) {
      const direct = url.pathname.match(/^\/([a-z0-9-]+)(?:\/(?:index\.html)?)?$/);
      if (direct && !url.searchParams.has('game')) {
        const game = legacyIds[direct[1]] ?? direct[1];
        if (Object.hasOwn(games, game) && games[game] && sameService(new URL(games[game]).origin, home.origin)) {
          return { game, code };
        }
      }
      const match = url.pathname.match(/^\/invite-(frases|organos|simbolos|secuencia|hdp|virus|dobble|mind|stop|spark|clue|orbit|bite-chaos|codicia|bite-party|fake-news|motitas|totem-relampago|espectro-7|michi-club|pulso|ultima|guindilla|madriguera|ahorcado|frentazo|alter-ego|duermevela|bite-escape)\.html$/);
      const requested = match?.[1] || (url.pathname === '/invite.html' ? url.searchParams.get('game') : null);
      const game = legacyIds[requested] ?? requested;
      const fields = url.searchParams.getAll('game');
      if (game && Object.hasOwn(games, game) && games[game] && (match ? fields.length === 0 : fields.length === 1)) return {game, code};
      return null;
    }
    for (const [game, base] of Object.entries(games)) {
      if (!base) continue;
      const target = new URL(base);
      if (sameService(target.origin, url.origin) && target.pathname === url.pathname && !url.searchParams.has('game')) return {game, code};
    }
  } catch {}
  return null;
}
export function appInvitationUrl(origin, game, code, games) {
  if (!Object.hasOwn(games, game) || !games[game] || !pattern.test(code)) throw Error(tr('Invitación inválida'));
  const url = new URL(`/invite-${game}.html`, origin);
  if (url.protocol !== 'https:') throw Error(tr('Invitación inválida'));
  url.searchParams.set('room',code);
  return url.href;
}

export function shouldCommitSwipe(start,end,width){
 const dx=end.x-start.x,dy=Math.abs(end.y-start.y);
 return start.x>=0&&start.x<=28&&dx>0&&dy<=dx*.8&&(dx>=Math.max(80,width*.3)||(dx>=45&&end.velocity>=.45));
}
const shareInfo=Object.freeze({
 frases:['🃏',classicTitles.frases,tr('¡Únete a mi partida de Lengua Suelta!'),tr('Completa las frases más absurdas y vota la mejor respuesta.')],
 organos:['🦠',classicTitles.organos,tr('¡Hay un brote! Únete a mi partida de Anticuerpos!'),tr('Protege tus órganos, contagia a tus rivales y sobrevive a la partida.')],
 simbolos:['🟣',classicTitles.simbolos,tr('¡Te reto a una partida de Ojo Avizor!'),tr('Encuentra el símbolo en común antes que nadie.')],
 secuencia:['✨',classicTitles.secuencia,tr('¡Conectemos nuestras mentes! Juega conmigo a Sintonía.'),tr('Conecta con el equipo y jugad las cartas sin hablar.')],
 stop:['✏️','Alto el Lápiz!',tr('¡Ponte a prueba en Alto el Lápiz!'),tr('Piensa rápido y completa las categorías antes que nadie.')],
 spark:['⚡','Tripulación Chispa',tr('¡Embarca en mi expedición!'),tr('Roba sin sacar una sobrecarga y quédate a bordo.')],
 clue:['◈','Clave Cero',tr('¡Ayúdame a encontrar la clave!'),tr('Encuentra la palabra a partir de las pistas del equipo.')],
 orbit:['◉','Órbita',tr('¡Sintoniza conmigo!'),tr('Una pista y un dial para encontrar la órbita escondida.')],
 'bite-chaos':['⚡','Bite Chaos',tr('¡A ver cuánto aguantas en Bite Chaos!'),tr('Veinticuatro microjuegos de reflejos, memoria y supervivencia.')],
 codicia:['🪙','Codicia',tr('¡Tenemos un botín que repartir!'),tr('Elige cuánto pedir en secreto. Aquí la avaricia cuesta monedas.')],
 'bite-party':['✦','Bite Party',tr('¡Tenemos sitio en la mesa!'),tr('Dieciséis minijuegos para reírse, improvisar y conocer mejor a tus amigos.')],
 'fake-news':['🗞️','Fake News',tr('¿Te crees este titular?'),tr('Inventa una respuesta falsa y encuentra la noticia verdadera.')],
 motitas:['✸','Motitas',tr('¡Ven a recoger motitas!'),tr('Roba cartas y guárdalas antes de que salga un número repetido.')],
 'totem-relampago':['⚡','Tótem Relámpago',tr('¡Te reto al tótem!'),tr('Busca el símbolo gemelo y gana el duelo.')],
 'bite-escape':['🔐','Bite Escape',tr('¿Escapamos juntos?'),tr('Seis salas y pistas distintas en cada pantalla. Hay que hablar para salir.')],
 ultima:['◒','Última',tr('¿Quién se queda antes sin cartas?'),tr('Corta turnos, cambia el color y canta «¡Última!» a tiempo.')],
 guindilla:['🌶️','Guindilla',tr('¿Cuánto picante aguantas?'),tr('Una olla que no puede rebosar, cartas traicioneras y cinco vasos de leche.')],
 madriguera:['🦊','Madriguera',tr('¿Clavarás tu apuesta?'),tr('Di cuántas bazas vas a ganar: ni una más, ni una menos.')],
 duermevela:['🌙','Duermevela',tr('¿Me entiendes con una sola pista?'),tr('Cartas de sueños imposibles, pistas ambiguas y una mesa dividida.')],
 'alter-ego':['🤔','Alter Ego',tr('¿Adivinas quién eres?'),tr('Todos ven tu personaje menos tú. Pregunta y descúbrelo antes que nadie.')],
 ahorcado:['🤖','El Ahorcado',tr('¿Adivinas la palabra secreta?'),tr('Seis fallos y el robot estará completo.')],
 'michi-club':['🐾','Michi Club',tr('¿Quién encuentra primero a los gatos?'),tr('Un gato por fila, columna y color. Tres tableros y una carrera entre amigos.')],
 'espectro-7':['✦','Espectro 7',tr('¿Pides otra o te plantas?'),tr('Siete números distintos cierran la ronda. Repetir uno te deja a cero.')]
});
export function gameShareDetails(game){
 const [,title,,description]=shareInfo[game];
 return {title,description};
}
function isInvitationProtocol(url) {
 return url.protocol==='https:' || url.protocol==='http:'&&['127.0.0.1','localhost','[::1]'].includes(url.hostname);
}
export function sharePayload(game,code,url,allowLocal=false){
 if(!Object.hasOwn(shareInfo,game)||!pattern.test(code)||(allowLocal?!isInvitationProtocol(new URL(url)):new URL(url).protocol!=='https:'))throw Error(tr('Invitación inválida'));
 const [icon,title,intro,description]=shareInfo[game];
 return {title:`${icon} ${title} · Have a Bite`,text:`${icon} ${intro}\n${description}\n${tr("Sala:")} ${code}`,url,dialogTitle:`${tr("Invitar a ")}${title}`};
}
export function connectionLabel(status){switch(status){case 'online':return tr('En línea');case 'connecting':return tr('Conectando…');case 'waking':return tr('Despertando el servidor…');case 'reconnecting':return tr('Reconectando…');default:return tr('Sin conexión');}}

// Classify locally. Neither raw referrers nor campaign values leave the page.
export function trafficSource({url, referrer, native, embedded}) {
  const {searchParams,origin} = url;
  if (searchParams.has('room') || searchParams.has('friend')) return 'invite';
  const campaign = searchParams.get('utm_source')?.trim().toLowerCase();
  if (campaign) {
    if (['google','bing','duckduckgo'].includes(campaign)) return 'search';
    if (['instagram','facebook','whatsapp','tiktok','youtube','x'].includes(campaign)) return campaign;
    return 'campaign';
  }
  if (embedded) return 'internal';
  if (native) return 'app';
  if (!referrer) return 'direct';
  try {
    const source = new URL(referrer);
    if (source.origin === origin) return 'internal';
    const name = source.hostname;
    if (/(^|\.)(google\.[a-z.]{2,6}|bing\.com|duckduckgo\.com|search\.yahoo\.com)$/.test(name)) return 'search';
    if (/(^|\.)(twitter\.com|x\.com|t\.co)$/.test(name)) return 'x';
    if (/(^|\.)youtu\.be$/.test(name)) return 'youtube';
    if (/(^|\.)wa\.me$/.test(name)) return 'whatsapp';
    for (const site of ['instagram','facebook','whatsapp','tiktok','youtube']) {
      if (name === site+'.com' || name.endsWith('.'+site+'.com')) return site;
    }
  } catch {}
  return 'other';
}
