import { createWaitingRoom, dressDoor } from './room-shell.js';
import { icon } from './icons.js';
import { createAgain } from './again.js';
import { dressSelect, openMenu } from './select.js';
import { animateDetails, followKeyboard, markKeyboardUse } from './page-feel.js';
import { createRoomEntry } from './room-entry.js';
import { createInvitationBanner } from './invitation-banner.js';
import { hideEntering, showEntering } from './entering.js';
import { installAppIcons } from './app-icons.js';
import { watchWebVersion } from './web-navigation.js';
import { sameService, canonicalOrigin } from './origins.js';
import { sitePath } from './site-links.js';
import { Capacitor, registerPlugin, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { Share } from '@capacitor/share';
import { SplashScreen } from '@capacitor/splash-screen';
import { Clipboard } from '@capacitor/clipboard';
import { LiveUpdate } from '@capawesome/capacitor-live-update';
import { io, Manager } from 'socket.io-client';
import { isRecent, platformClient } from './platform-client.js';
import { classicTitles } from './game-titles.js';
import { createMobileUpdates } from './mobile-update.js';
import { createAppVersion } from './app-version.js';
import { createFeedback } from './feedback.js';
import { avatarNode } from './profile-avatar.js';
import { enablePush, testPush, refreshPush, listenForPush, disablePush, dismissInvitationNotice, dismissResolvedInvitations } from './notifications.js';
import { qrImage } from './qr.js';
import { watchErrors } from './app-errors.js';
import { prepareReview, reviewData, reviewSocket } from './review.js';
import { trafficSource, tr, invitationUrl, roomCodeFromUrl, parseDeepLink, parseAppLink, appInvitationUrl, sharePayload, shouldCommitSwipe, connectionLabel } from './mobile-utils.js';

const review=reviewData();
if(review)prepareReview(review);
let host=null;
try{if(!review&&window.parent&&window.parent!==window)host=window.parent.habIOSHost||null;}catch{}
const native=!review&&(!!host||Capacitor.isNativePlatform());
const platform=host?.platform||Capacitor.getPlatform();
const ios=native&&platform==='ios';
const android=native&&platform==='android';
const persistent=native&&(platform==='ios'||platform==='android');
const frameFallbackKey=platform==='ios'?'hab-ios-no-frame':'hab-android-no-frame';
const nativeAPI=host?.api||{Share,Clipboard,Browser};
const game=location.pathname.match(/\/(frases|organos|simbolos|secuencia|stop|spark|clue|orbit|bite-chaos|codicia|bite-party|fake-news|motitas|totem-relampago|espectro-7|michi-club|ultima|guindilla|madriguera|ahorcado|alter-ego|duermevela|bite-escape)\/(?:index\.html)?$/)?.[1];
const games=window.GAME_URLS||{},base=games[game];
const params=new URL(location.href).searchParams;
const legacy=params.get('legacy')==='1';
const centralOrigin=window.HAB_SERVER_ORIGIN ? (native ? canonicalOrigin(window.HAB_SERVER_ORIGIN) : review?.origin ?? location.origin) : null;
const central=legacy ? null : centralOrigin;
const inviteOrigin=canonicalOrigin(central||window.HAB_INVITE_ORIGIN);
const client=central&&!review ? platformClient(central, native) : null;
if(client&&window.addEventListener)watchErrors({endpoint:central,game,platform:native?platform:/Mobile|Android|iPad/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1)?'mobile':'desktop'});
const icons = client && !host && document.head ? installAppIcons(client,
  native && !game && Capacitor.isPluginAvailable('LauncherIcon') ? registerPlugin('LauncherIcon') : null
) : null;
const feedback=client ? createFeedback(client,native,host) : null;
// Salas guardadas con los ids anteriores al renombrado (AUDITORIA.md L-03).
(function migrateLegacyRooms(){
 try{
  for(const [old,id] of Object.entries({hdp:'frases',virus:'organos',dobble:'simbolos',mind:'secuencia',pulso:'ultima',frentazo:'alter-ego'})){
   const session=localStorage.getItem(old+'-session');
   if(session!==null){if(localStorage.getItem(id+'-session')===null)localStorage.setItem(id+'-session',session);localStorage.removeItem(old+'-session');}
   const rooms=client?.get('rooms:'+old,null);
   if(rooms){client.set('rooms:'+id,[...client.get('rooms:'+id,[]),...rooms].slice(0,15));client.set('rooms:'+old,null);}
  }
 }catch{}
})();
const mobileBuild = window.HAB_MOBILE_BUILD;
const updater = persistent && !host && central && mobileBuild?.enabled && Capacitor.isPluginAvailable('LiveUpdate')
 ? createMobileUpdates({ plugin: LiveUpdate, origin: central, build: mobileBuild.bundleId, canReload: idleLobby }) : null;
// Solo lo llevan los APK que se descargan de la web: los de una tienda se actualizan en ella.
const appUpdater = android && !host && Capacitor.isPluginAvailable('AppUpdater') ? registerPlugin('AppUpdater') : null;
const version = host || game ? null : createAppVersion({
 native, platform, updater, release: window.HAB_RELEASE, code: mobileBuild?.bundleId, webBuild: document.querySelector('meta[name=hab-build]')?.content,
 reload: () => location.reload(),
 // Fuera del paquete local, Capacitor abre la dirección en el navegador del móvil.
 open: url => { location.href = url; },
 installer: appUpdater && { async install(app, progress) {
  const listener = await appUpdater.addListener('progress', ({ done }) => progress(done));
  try { await appUpdater.install(app); } finally { await listener.remove(); }
 } }
});
let lobbyReady = false, nativeActive = true, launchHandled = !updater, updateOnIdle = false;
let statusScreen=game, statusStyle=null;
const syncStatusBar=screenName=>{
 if(!android||host)return;
 statusScreen=screenName;
 const probe=document.createElement('div');probe.className='hab-safe-probe';document.body.append(probe);
 const top=parseFloat(getComputedStyle(probe).getPropertyValue('padding-top'))||0;probe.remove();
 const style=screenName==='stop'&&top>0?SystemBarsStyle.Light:SystemBarsStyle.Dark;
 if(statusStyle===style)return;
 statusStyle=style;
 try{void SystemBars.setStyle({bar:SystemBarType.StatusBar,style}).catch(()=>{if(statusStyle===style)statusStyle=null;});}catch{statusStyle=null;}
};
if(android&&!host){window.addEventListener('resize',()=>syncStatusBar(statusScreen),{passive:true});window.addEventListener('orientationchange',()=>syncStatusBar(statusScreen),{passive:true});}
let gameSocket, gameInbox, inboxSocket, roomEntry, probe;
const foreground = () => nativeActive && !document.hidden;
function pageInfo() {
 return {
  nonce: window.crypto?.randomUUID?.(),
  visible: foreground(),
  device: native ? platform : /Mobile|Android|iPad/i.test(navigator.userAgent) || (navigator.platform==='MacIntel' && navigator.maxTouchPoints>1) ? 'mobile' : 'desktop',
  source: trafficSource({url:new URL(location.href),referrer:document.referrer,native,embedded:!!host})
 };
}
function screenVisibility(visible) {
 for (const socket of [presence,gameSocket,...Array.from(frameChannels.values(), entry=>entry.socket)]) {
  if (!socket?.auth?.page) continue;
  socket.auth.page.visible = visible;
  if (socket.connected) socket.emit('page:visible',visible);
 }
}
function reportVisibility() {
 screenVisibility(foreground());
 if (!inboxSocket) return;
 inboxSocket.auth.foreground = foreground();
 if (inboxSocket.connected) inboxSocket.emit('foreground', foreground());
}
document.addEventListener('visibilitychange', reportVisibility);
window.addEventListener('pageshow', reportVisibility);
window.addEventListener('pagehide', () => {
 screenVisibility(false);
 if (inboxSocket?.connected) inboxSocket.emit('foreground', false);
});
const motion=()=>!matchMedia('(prefers-reduced-motion: reduce)').matches;
const keys={frases:'frases-session',organos:'organos-session',simbolos:'simbolos-session',secuencia:'secuencia-session',stop:'altoSession',spark:'spark-session',clue:'clue-session',orbit:'orbit-session','bite-chaos':'bite-chaos-session',codicia:'codicia-session','bite-party':'bite-party-session','fake-news':'fake-news-session',motitas:'motitas-session','totem-relampago':'totem-relampago-session','espectro-7':'espectro-7-session','michi-club':'michi-club-session',ultima:'ultima-session',guindilla:'guindilla-session',madriguera:'madriguera-session',ahorcado:'ahorcado-session','alter-ego':'alter-ego-session',duermevela:'duermevela-session','bite-escape':'bite-escape-session'};
const options={transports:['websocket','polling'],tryAllTransports:true,autoConnect:false,reconnection:true,reconnectionDelay:300,reconnectionDelayMax:5000,timeout:15000};
// Un corte que se recupera antes de este margen no se anuncia.
const quietMs=1200;
let manager, presence, stopListening;
const invitations=client&&document.body ? createInvitationBanner({accept:acceptInvitation,defer:!!game}) : null;
const frameChannels=new Map();
function warmConnection(){
 if(!central||manager)return;
 manager=new Manager(central,options);
 presence=manager.socket('/lobby',{auth:{page:pageInfo()}});
 presence.on('hab:config',config=>dispatchEvent(new CustomEvent('hab-config',{detail:config})));
 // Tras un corte se pudo perder algún cambio del lobby: se vuelve a pedir.
 manager.on('reconnect',()=>dispatchEvent(new Event('hab-config-stale')));
 presence.connect();
}
function channel(namespace,auth,owner){
 warmConnection();
 if(frameChannels.has(namespace))return io(central+namespace,{...options,forceNew:true,auth});
 const socket=manager.socket(namespace,{auth});
 socket.auth=auth;
 if(owner)frameChannels.set(namespace,{owner,socket});
 return socket;
}
function releaseChannels(owner){
 for(const [namespace,entry] of frameChannels){
  if(entry.owner!==owner)continue;
  entry.socket.disconnect();
  entry.socket.removeAllListeners();
  frameChannels.delete(namespace);
 }
}
const titles={...classicTitles,stop:'Alto el Lápiz',spark:'Tripulación Chispa',clue:'Clave Cero',orbit:'Órbita','bite-chaos':'Bite Chaos',codicia:'Codicia','bite-party':'Bite Party','fake-news':'Fake News',motitas:'Motitas','totem-relampago':'Tótem Relámpago','espectro-7':'Espectro 7','michi-club':'Michi Club',ultima:'Última',guindilla:'Guindilla',madriguera:'Madriguera',ahorcado:'El Ahorcado','alter-ego':'Alter Ego',duermevela:'Duermevela','bite-escape':'Bite Escape'};
const wordmark=()=>{const el=document.createElement('div');el.className='hab-wordmark';el.setAttribute('aria-label','Have a Bite');el.innerHTML='<span class="hab-mark" aria-hidden="true">△</span><span class="hab-name">have a bite</span><span class="hab-dot" aria-hidden="true">.</span>';return el;};
let shell=null,screen=document.body,edge=null,underlay=null,navigating=false,leaving=false,sharing=false,dialogPromise=null,offset=0,animation=null,gesture=null,frame=0,queuedX=0;
// Identificador al azar de este navegador o app. Solo sirve para que la moderación pueda frenar a quien juega sin cuenta.
function deviceId(){
 let id=client.get('device');
 if(!id&&window.crypto?.randomUUID){id=window.crypto.randomUUID();try{client.set('device',id);}catch{}}
 return id;
}
const readSession=key=>{try{return JSON.parse(localStorage.getItem(key));}catch{return null;}};
const invitedCode=params.get('room')?.toUpperCase();
// Desde la ficha de un juego se entra a empezar otra (?new=1): lo que hay a medias se queda en «Sigue donde lo dejaste».
const startsFresh=!!game&&!invitedCode&&params.get('new')==='1';
let storedRoom=review ? {code:review.state.code,token:'review'} : startsFresh ? null : client&&game ? client.session(game,invitedCode) : readSession(keys[game]);
if(invitedCode&&storedRoom?.code!==invitedCode)storedRoom=null;
let resumeProfile=!!(client?.get('profile')&&game&&invitedCode&&params.get('resume')==='1');
let transferred;
function saveRoom(room){
 if(review)return;
 resumeProfile=false;
 const oldCode=storedRoom?.code;
 storedRoom=room;
 if(room&&startsFresh&&new URL(location.href).searchParams.has('new')){const url=new URL(location.href);url.searchParams.delete('new');history.replaceState(history.state,'',url);}
 const keep=transferred && transferred===oldCode && !room;
 transferred=null;
 if(keep)return;
 if(client){if(room||oldCode)client.saveSession(game,room,oldCode);return;}
 if(room)localStorage.setItem(keys[game],JSON.stringify(room));
 else if(oldCode||!invitedCode)localStorage.removeItem(keys[game]);
}
const writePosition=x=>{offset=x;if(shell?.current)shell.positionActive(x);else if(host)host.position(window,x);else screen.style.transform=x?`translate3d(${x}px,0,0)`:'';};
function stopFrame(){if(frame)cancelAnimationFrame(frame);frame=0;}
function showUnderlay(show){if(underlay)underlay.hidden=!show;}
function clearMotion(){stopFrame();if(animation){animation.cancel();animation=null;}writePosition(0);screen.classList.remove('hab-moving');showUnderlay(false);}
function queuePosition(x){queuedX=x;if(!frame)frame=requestAnimationFrame(()=>{frame=0;writePosition(queuedX);});}
async function animateTo(x,duration){
 stopFrame();if(animation){animation.cancel();animation=null;}
 if(shell?.current){await shell.animateActive(x,motion()?duration:0);offset=x;return;}
 if(host){await host.animate(window,x,motion()?duration:0);offset=x;return;}
 if(!native||!motion()||!screen.animate||offset===x){writePosition(x);return;}
 screen.classList.add('hab-moving');
 const active=screen.animate([{transform:`translate3d(${offset}px,0,0)`},{transform:`translate3d(${x}px,0,0)`}],{duration,easing:'cubic-bezier(.2,.8,.2,1)',fill:'forwards'});
 animation=active;try{await active.finished;}catch{return;}if(animation!==active)return;
 writePosition(x);animation=null;active.cancel();
}
async function settle(){await animateTo(0,170);if(!navigating)clearMotion();}
if(!native&&!review&&document.querySelector('meta[name=hab-build]')?.content){
 watchWebVersion(game,()=>navigating||leaving||sharing||dialogPromise||!!window.mobile?.savedRoom?.());
}
// Los esquemas locales de Capacitor en iOS pueden tener un origen opaco.
const isLocalPage=url=>url.protocol===location.protocol&&url.host===location.host&&!url.username&&!url.password;
function navigate(url,back=false){
 if(navigating)return;
 const target=new URL(url,location.href);
 if(native&&!isLocalPage(target)){
  // Nunca cargar una página remota sobre el paquete local de Capacitor.
  followAppLink(target);
  return;
 }
 navigating=true;stopFrame();
 if(!native){
  if(!back){location.assign(target.href);return;}
  const referrer=document.referrer ? new URL(document.referrer) : null;
  const fromLobby=game&&referrer?.origin===target.origin&&
   (referrer.pathname===target.pathname||referrer.pathname==='/');
  if(fromLobby&&history.length>1)history.back();
  else location.replace(target.href);
  return;
 }
 sessionStorage.setItem('hab-started','1');
 if(host&&back)return host.close(window);
 if(shell&&shell.accepts(target)){shell.open(target);navigating=false;return;}
 location.replace(target.href);
}
markKeyboardUse();animateDetails();
// Dentro de la app cada juego es un marco: el teclado lo ve la ventana de fuera.
followKeyboard((host?window.parent:window).visualViewport);
window.addEventListener('pageshow',e=>{if(e.persisted){navigating=false;leaving=false;hideEntering();clearMotion();}});
// iOS amplía la página al tocar un campo y en la app ya no hay forma de volver. Con este tope no lo hace;
// en Safari se puede seguir ampliando con dos dedos, que no hace caso del límite.
if(/iPhone|iPad|iPod/.test(navigator.userAgent)||navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1){
 const view=document.querySelector('meta[name=viewport]');
 if(view&&!view.content.includes('maximum-scale'))view.content+=', maximum-scale=1';
}
// Las guías y las páginas de información existen en cada idioma. En las apps no se enlazan.
if(!native&&window.habLocale)for(const link of document.querySelectorAll('[data-site]'))link.href=sitePath(link.dataset.site,window.habLocale.locale);
if(native){
 document.documentElement.classList.add('hab-native');
 if(ios)document.documentElement.classList.add('hab-ios');
 if(android)document.documentElement.classList.add('hab-android');
 syncStatusBar(game);
 const layer=document.createElement('div');layer.className='hab-screen';
 for(const el of [...document.body.children])if(!['SCRIPT','STYLE','LINK'].includes(el.tagName))layer.append(el);
 document.body.prepend(layer);screen=layer;
 if(!host){underlay=document.createElement('div');underlay.className='hab-underlay';underlay.hidden=true;underlay.setAttribute('aria-hidden','true');document.body.prepend(underlay);}
 if(!host&&(game||persistent)){edge=document.createElement('div');edge.className='hab-edge';edge.setAttribute('aria-hidden','true');if(!game){edge.hidden=true;edge.classList.add('hab-host-edge');}document.body.append(edge);}
}
if(persistent&&!host&&!game&&!sessionStorage.getItem(frameFallbackKey)){
 const probe=document.createElement('div');probe.className='hab-safe-probe';document.body.append(probe);
 let active=null,opening=null,queuedInvite=null,returnFocus=null;
 const insetNames=['top','right','bottom','left'];
 const copyInsets=child=>{try{const style=getComputedStyle(probe);for(const side of insetNames)child.document.documentElement.style.setProperty('--hab-safe-'+side,style.getPropertyValue('padding-'+side));}catch{}};
 const validTarget=u=>isLocalPage(u)&&/^\/(frases|organos|simbolos|secuencia|stop|spark|clue|orbit|bite-chaos|codicia|bite-party|fake-news|motitas|totem-relampago|espectro-7|michi-club|ultima|guindilla|madriguera|ahorcado|alter-ego|duermevela|bite-escape)\/(?:index\.html)?$/.test(u.pathname);
 const dispose=f=>{if(!f)return;f.motion?.cancel();clearTimeout(f.timer);f.contentWindow?.mobile?.disposeGame?.();releaseChannels(f.contentWindow);f.remove();};
 const move=(f,x)=>{if(!f)return;f.x=x;f.style.transform=x?`translate3d(${x}px,0,0)`:'';};
 const freeze=(f,on)=>{if(!f)return;try{const layer=f.contentWindow.document.querySelector('.hab-screen');if(layer)layer.classList[on?'add':'remove']('hab-moving');}catch{}};
 const tween=async(f,x,duration)=>{
  if(!f)return;if(f.motion){f.motion.cancel();f.motion=null;}
  if(!duration||!motion()||!f.animate||f.x===x){move(f,x);freeze(f,false);return;}
  freeze(f,true);
  const a=f.animate([{transform:`translate3d(${f.x||0}px,0,0)`},{transform:`translate3d(${x}px,0,0)`}],{duration,easing:'cubic-bezier(.22,.75,.22,1)',fill:'forwards'});f.motion=a;
  try{await a.finished;}catch{return;}if(f.motion!==a)return;move(f,x);f.motion=null;a.cancel();freeze(f,false);
 };
 const apiFor=child=>active?.contentWindow===child?active:opening?.contentWindow===child?opening:null;
 const enableLobby=()=>{syncStatusBar(null);screen.inert=false;screen.classList.remove('hab-covered');if(edge)edge.hidden=true;offset=0;if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true});returnFocus=null;};
 const disableLobby=()=>{screen.inert=true;screen.classList.add('hab-covered');if(edge)edge.hidden=false;};
 const flushInvite=()=>{if(!queuedInvite||shell.pending)return;const value=queuedInvite;queuedInvite=null;void routeInvitation(value);};
 const ready=child=>{
  const f=opening;if(!f||f.contentWindow!==child)return;
  try{if(!child.mobile?.embedded||!child.mobile.initialized)return;}catch{return;}
  clearTimeout(f.timer);copyInsets(child);hideEntering();const old=active;active=f;opening=null;disableLobby();syncStatusBar(new URL(f.src,location.href).pathname.split('/')[1]);
  f.style.visibility='visible';if(old)dispose(old);
  flushInvite();
 };
 shell={
  api:nativeAPI,feedback,platform,accepts:validTarget,channel,
  open(target){
   if(!validTarget(target)||opening)return hideEntering();
   if(!active)returnFocus=document.activeElement;
   const f=document.createElement('iframe');f.className='hab-game-frame';f.title=titles[target.pathname.split('/')[1]]||tr('Juego');f.x=0;f.style.visibility='hidden';f.src=target.href;opening=f;
   f.addEventListener('load',()=>{if(opening===f)ready(f.contentWindow);});
   f.timer=setTimeout(()=>{if(opening!==f)return;opening=null;dispose(f);sessionStorage.setItem(frameFallbackKey,'1');if(!active)enableLobby();location.replace(target.href);},4500);
   document.body.append(f);
  },
  ready,
  deferInvite(value){queuedInvite=value;},
  position(child,x){move(apiFor(child),x);},
  positionActive(x){move(active,x);},
  freezeActive(on){freeze(active,on);},
  animateActive(x,duration){return tween(active,x,duration).then(flushInvite);},
  animate(child,x,duration){return tween(apiFor(child),x,duration);},
  async close(child){
   const f=apiFor(child);
   if(!f||f!==active||f.closing)return;
   f.closing=true;
   // Completar solo el gesto que el usuario ya ha iniciado en el borde.
   if(f.x>0)await tween(f,innerWidth,Math.max(100,Math.round(220*(1-f.x/innerWidth))));
   if(active!==f)return;
   active=null;dispose(f);enableLobby();
   window.dispatchEvent(new Event('hab-resume'));flushInvite();checkMobileUpdate();
  },
  insets:copyInsets,
  resume(){window.dispatchEvent(new Event('hab-resume'));try{active?.contentWindow.dispatchEvent(new active.contentWindow.Event('hab-resume'));}catch{}},
  get current(){try{return active?.contentWindow.mobile||null;}catch{return null;}},
  get pending(){return !!opening||!!active?.motion||!!active?.closing;}
 };
 window.habIOSHost=shell;
 document.querySelector('header .logo')?.addEventListener('click',e=>{if(e.metaKey||e.ctrlKey||e.shiftKey||e.altKey||e.button!==0)return;e.preventDefault();document.querySelector('.hab-screen>main')?.scrollTo({top:0,behavior:motion()?'smooth':'auto'});});
 const syncInsets=()=>{if(active)copyInsets(active.contentWindow);if(opening)copyInsets(opening.contentWindow);};
 window.addEventListener('resize',syncInsets,{passive:true});window.addEventListener('orientationchange',syncInsets,{passive:true});
}
if(host)host.insets(window);
function ask({title,message,accept=tr('Salir del juego'),cancel=tr('Seguir jugando'),danger=false,later}){
 if(dialogPromise)return Promise.resolve(false);
 const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='hab-dialog';dialog.setAttribute('aria-labelledby','hab-dialog-title');dialog.setAttribute('aria-describedby','hab-dialog-message');
 const icon=document.createElement('div');icon.className='hab-dialog-icon';icon.textContent=danger?'↗':'↪';icon.setAttribute('aria-hidden','true');
 const h=document.createElement('h2');h.id='hab-dialog-title';h.textContent=title;
 const p=document.createElement('p');p.id='hab-dialog-message';p.textContent=message;
 const actions=document.createElement('div');actions.className='hab-dialog-actions';
 const no=document.createElement('button');no.type='button';no.className='hab-dialog-cancel';no.textContent=cancel;
 const yes=document.createElement('button');yes.type='button';yes.className='hab-dialog-accept';yes.textContent=accept;
 // Con «later» hay tres salidas: seguir, irse guardando el sitio o abandonar.
 if(later){
  const pause=document.createElement('button'),note=document.createElement('small');
  pause.type='button';pause.className='hab-dialog-cancel';pause.textContent=later.text;note.textContent=later.note;pause.append(note);pause.onclick=()=>dialog.close('later');
  no.className='hab-dialog-accept';yes.className='hab-dialog-danger';actions.className='hab-dialog-actions is-list';
  actions.append(no,pause,yes);
 }else actions.append(no,yes);
 dialog.append(icon,h,p,actions);document.body.append(dialog);
 dialogPromise=new Promise(resolve=>{
  let done=false,legacy=false;const finish=()=>{if(done)return;done=true;const accepted=dialog.returnValue==='later'?'later':dialog.returnValue==='accept';if(legacy&&screen!==document.body)screen.inert=false;dialog.remove();dialogPromise=null;if(previous?.isConnected&&!accepted)previous.focus({preventScroll:true});resolve(accepted);};
  no.onclick=()=>dialog.close('cancel');yes.onclick=()=>dialog.close('accept');dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close('cancel');});dialog.addEventListener('close',finish,{once:true});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close('cancel');}});
  try{dialog.showModal();}catch{legacy=true;if(screen!==document.body)screen.inert=true;dialog.setAttribute('open','');dialog.classList.add('hab-dialog-legacy');dialog.setAttribute('aria-modal','true');dialog.close=value=>{dialog.returnValue=value;finish();};}no.focus({preventScroll:true});
 });return dialogPromise;
}
// Compartir: primero el QR para escanear en la misma mesa y, debajo, el menú del sistema (o copiar el enlace
// donde no lo hay). Cancelar el menú deja el QR a la vista; compartir con éxito cierra la hoja.
function shareSheet({title,message,url,code,payload}){
 const previous=document.activeElement,dialog=document.createElement('dialog');dialog.className='hab-dialog hab-share';dialog.setAttribute('aria-labelledby','hab-share-title');
 const close=document.createElement('button');close.type='button';close.className='hab-share-close';close.setAttribute('aria-label',tr('Cerrar'));
 const h=document.createElement('h2');h.id='hab-share-title';h.textContent=title;
 const p=document.createElement('p');p.textContent=message;
 const card=document.createElement('div');card.className='hab-share-qr';
 const image=document.createElement('img');image.alt=tr('Código QR de la invitación');image.width=232;image.height=232;image.src=qrImage(url,image.alt);card.append(image);
 const room=document.createElement('div');room.className='hab-share-code';room.hidden=!code;room.textContent=code||'';room.setAttribute('aria-label',tr('Código de sala')+' '+(code||''));
 const actions=document.createElement('div');actions.className='hab-dialog-actions hab-share-actions';
 const button=document.createElement('button');button.type='button';button.className='hab-dialog-accept';button.textContent=tr('Compartir');
 const copy=document.createElement('button');copy.type='button';copy.className='hab-dialog-cancel';copy.textContent=tr('Copiar enlace');
 // Donde el navegador no tiene menú de compartir, los destinos de siempre.
 const ways=document.createElement('div');ways.className='hab-share-ways';
 const text=[payload.text,payload.url].filter(Boolean).join('\n');
 for(const [name,href] of [['WhatsApp','https://wa.me/?text='+encodeURIComponent(text)],['Telegram','https://t.me/share/url?url='+encodeURIComponent(payload.url)+'&text='+encodeURIComponent(payload.text||payload.title)],[tr('Correo'),'mailto:?subject='+encodeURIComponent(payload.title)+'&body='+encodeURIComponent(text)]]){
  const way=document.createElement('a');way.href=href;way.target='_blank';way.rel='noopener noreferrer';way.textContent=name;ways.append(way);
 }
 const withoutMenu=()=>{button.hidden=true;ways.hidden=false;copy.className='hab-dialog-accept';};
 ways.hidden=true;if(!native&&!navigator.share)withoutMenu();
 actions.append(button,ways,copy);dialog.append(close,h,p,card,room,actions);document.body.append(dialog);
 return new Promise(resolve=>{
  let result,legacy=false;
  const finish=()=>{if(legacy&&screen!==document.body)screen.inert=false;dialog.remove();if(previous?.isConnected)previous.focus({preventScroll:true});resolve(result);};
  copy.onclick=async()=>{if(!await window.mobile.copy(url)){p.textContent=url;return;}result='copied';copy.textContent=tr('Enlace copiado ✓');};
  button.onclick=async()=>{
   if(button.disabled)return;button.disabled=true;
   try{
    if(native)await nativeAPI.Share.share(payload);
    else await navigator.share({title:payload.title,text:payload.text,url:payload.url});
    result='shared';dialog.close('shared');
   }catch(e){if(e?.name==='AbortError'||/cancel/i.test(e?.message||''))return;withoutMenu();}
   finally{button.disabled=false;}
  };
  close.onclick=()=>dialog.close('cancel');
  dialog.addEventListener('cancel',e=>{e.preventDefault();dialog.close('cancel');});dialog.addEventListener('close',finish,{once:true});
  dialog.addEventListener('click',e=>{if(e.target===dialog){const r=dialog.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)dialog.close('cancel');}});
  try{dialog.showModal();}catch{legacy=true;if(screen!==document.body)screen.inert=true;dialog.setAttribute('open','');dialog.classList.add('hab-dialog-legacy');dialog.setAttribute('aria-modal','true');dialog.close=value=>{dialog.returnValue=value;finish();};}
  (button.hidden?copy:button).focus({preventScroll:true});
 });
}
const askExit=()=>ask({title:tr('¿Te vas?'),message:tr('Puedes volver más tarde a esta misma sala o dejarla del todo.'),cancel:tr('Seguir jugando'),later:{text:tr('Volver más tarde'),note:tr('Te guardamos el sitio')},accept:tr('Abandonar la sala'),danger:true});
const confirmExit=(toLobby=true)=>ask({title:toLobby?tr('¿Salir del juego?'):tr('¿Salir de la sala?'),message:toLobby?tr('Abandonarás la sala actual y volverás a Have a Bite. Si la partida está en curso, podrías perder tu progreso.'):tr('Abandonarás la sala actual. Podrás crear otra o unirte a una nueva.'),accept:toLobby?tr('Salir del juego'):tr('Salir de la sala'),cancel:tr('Seguir jugando'),danger:true});
function setStatus(status){const el=document.querySelector('[data-hab-connection]');if(!el)return;el.dataset.status=status;el.textContent=connectionLabel(status);}
function enterRoom(socket, event, data, enter, problem) {
 if (storedRoom || resumeProfile) return problem(tr('Intentando recuperar la partida…'));
 if (!roomEntry) {
  let button;
  roomEntry = createRoomEntry(socket, {
   available: () => !leaving && !navigating && !!validBase() && (!isAdultGame(game) || adultConfirmed()),
   offline: () => !navigator.onLine,
   checking: () => !!probe,
   timeout: () => tr(navigator.onLine ? 'Sin respuesta del servidor.' : 'Sin conexión.'),
   busy(action) {
    if (button) {
     button.disabled = false;
     button.removeAttribute('aria-busy');
     button = null;
    }
    if (!action) return seated();
    const id = action.startsWith('create') ? 'create' : 'join';
    button = document.querySelector('form#' + id + ' button:not([type=button]), #' + id + '-form button:not([type=button])');
    if (button?.disabled) button = null;
    if (button) {
     button.disabled = true;
     button.setAttribute('aria-busy','true');
    }
   }
  });
  window.addEventListener('pagehide', roomEntry.cancel);
 }
 roomEntry.submit(event, data, enter, problem);
}

function monitor(socket,valid=true){
 let connectedOnce=false,dropped;
 const update=state=>{clearTimeout(dropped);if(!leaving&&!navigating)setStatus(!valid?'offline':!navigator.onLine?'offline':state);};
 update('connecting');
 socket.on('connect',()=>{connectedOnce=true;update('online');});
 socket.on('disconnect',reason=>{
  if(reason==='io client disconnect')return;
  if(!navigator.onLine)return update('reconnecting');
  clearTimeout(dropped);
  dropped=setTimeout(()=>{if(!socket.connected)update('reconnecting');},quietMs);
 });
 socket.on('connect_error',()=>{if(!connectedOnce)update('offline');});

 window.addEventListener('offline',()=>update('offline'));
 window.addEventListener('online',()=>update(socket.connected?'online':connectedOnce?'reconnecting':'connecting'));
}

// El SO puede congelar el WebView sin cerrar TCP. Verificamos el transporte
// al volver, incluso cuando Socket.IO todavía lo considera conectado.
function watchConnection(socket,valid){
 let retry, failures=0, pageHidden=false;
 const active=()=>valid&&!pageHidden&&!navigating&&!leaving&&navigator.onLine&&
  (!isAdultGame(game)||adultConfirmed());
 const wake=()=>{
  if(!active()||probe||document.hidden)return;
  clearTimeout(retry);
  if(!socket.connected){if(!socket.active)socket.connect();return;}
  if(!client)return;
  const check=probe={id:socket.id};
  socket.timeout(4000).emit('hab:probe',storedRoom?.code||null,(error,reply)=>{
   if(probe!==check)return;
   probe=null;
   if(!active()||document.hidden||!socket.connected||socket.id!==check.id)return;
   if(error||!reply?.ok){
    // Los canales del lobby y del juego pueden compartir el mismo transporte.
    // Cerrar solo el namespace reutilizaría la conexión congelada.
    socket.io.engine?.transport.close();
   }else roomEntry?.ready();
  });
 };
 // Una red que cambia puede dejar la conexión abierta pero muda. Si una jugada
 // se queda sin respuesta, se comprueba ya en lugar de esperar al latido.
 const unconfirmed=new Set(['hab:probe','page:visible']);
 let unanswered;
 const heard=()=>{clearTimeout(unanswered);unanswered=null;};
 socket.io?.on?.('packet',heard);
 stopListening=()=>{clearTimeout(unanswered);socket.io?.off?.('packet',heard);};
 socket.onAnyOutgoing?.(event=>{
  if(unanswered||unconfirmed.has(event))return;
  unanswered=setTimeout(()=>{unanswered=null;wake();},3000);
 });
 socket.on('disconnect',()=>{probe=null;clearTimeout(unanswered);unanswered=null;});
 socket.on('connect',()=>{clearTimeout(retry);failures=0;});
 socket.on('connect_error',()=>{
  // Los rechazos del middleware (p. ej. base de datos ocupada) desactivan
  // la reconexión automática de Socket.IO.
  if(socket.active||!active())return;
  clearTimeout(retry);
  retry=setTimeout(wake,Math.min(30000,1500*2**Math.min(5,failures++))+Math.random()*500);
 });
 window.addEventListener('online',wake);
 window.addEventListener('hab-resume',wake);
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)wake();});
 window.addEventListener('pagehide',()=>{pageHidden=true;clearTimeout(retry);socket.disconnect();});
 window.addEventListener('pageshow',event=>{pageHidden=false;if(event.persisted)wake();});
}
function validBase(){if(central)return central+'/'+game;try{const u=new URL(base);return u.protocol==='https:'&&!u.username&&!u.password?u.href:null;}catch{return null;}}
function idleLobby() {
 return lobbyReady && launchHandled && nativeActive && document.visibilityState === 'visible'
  && !game && !shell?.current && !shell?.pending && !navigating && !leaving
  && !dialogPromise && !document.querySelector('dialog[open]');
}
function checkMobileUpdate(force = false) {
 if (!updater) return;
 updateOnIdle ||= force;
 if (!idleLobby()) return;
 const refresh = updateOnIdle;
 updateOnIdle = false;
 void updater.check(refresh)?.catch(() => {});
}
window.io=io;
window.mobile={
 version,
 enterRoom,
 invitation:code=>client ? new URL('/invite-'+game+'.html?room='+encodeURIComponent(code),inviteOrigin).href
  : window.HAB_NATIVE_INVITES?appInvitationUrl(inviteOrigin,game,code,games):invitationUrl(base,code),
 icons,icon,platform:review?{get:(_key,fallback=null)=>fallback,set(){}}:client,isNative:native,feedback:(type)=>feedback?.play(type),avatar:(profile,mode)=>avatarNode(profile,central,mode),
 warmConnection:()=>{if(client&&!game)warmConnection();},
 readyLobby:()=>{
  lobbyReady=true;
  void updater?.markReady().catch(() => {});
  checkMobileUpdate();
 },
 savedRoom:()=>client?storedRoom:storedRoom||(!invitedCode?readSession(keys[game]):null),
 saveRoom,
 clearRoomQuery(){
  const url=new URL(location.href);
  url.searchParams.delete('room');
  url.searchParams.delete('resume');
  url.searchParams.delete('join');
  history.replaceState(null,'',url);
 },
 bindResume(socket,event,enter,expired,problem){
  let timer, pending, failures=0;
  const cancel=()=>{
   clearTimeout(timer);
   pending=null;
  };
  const resume=()=>{
   const saved=window.mobile.savedRoom()||(resumeProfile?{code:invitedCode,byProfile:true}:null);
   if(!saved||!socket.connected||pending||navigating)return;
   clearTimeout(timer);
   const request=pending={id:socket.id,room:storedRoom};
   socket.timeout(7000).emit(event,{code:saved.code,token:saved.token,byProfile:saved.byProfile||resumeProfile},(error,result)=>{
    if(request!==pending)return;
    pending=null;
    if(!socket.connected||socket.id!==request.id||request.room!==storedRoom||navigating)return;
    if(result?.ok){
     failures=0;
     resumeProfile=false;
     enter(result);
    }else if(result?.requiresProfile){
     problem(result.error);
    }else if(result?.expired||(!client&&!error)){
     resumeProfile=false;
     expired();
     problem(result?.error||tr('Sesión caducada.'));
    }else{
     problem(result?.error||tr('Intentando recuperar la partida…'));
     timer=setTimeout(resume,Math.min(12000,1200*2**Math.min(failures++,4)));
    }
   });
  };
  socket.on('connect',resume);
  socket.on('disconnect',cancel);
  socket.on('roomClosed',cancel);
  socket.on('closed',cancel);
  socket.on('hab:resync',resume);
  socket.on('hab:handoff',code=>{transferred=code;});
 },
 savedRooms:()=>client?Object.keys(games).flatMap(id=>client.sessions(id).filter(room=>isRecent(room)).map(room=>({game:id,code:room.code,activity:room.activity,...(room.solo?{solo:room.solo}:{})}))).sort((a,b)=>b.activity-a.activity):[],
 // Pregunta al servidor qué partidas guardadas ya no existen y las olvida. Devuelve si ha cambiado algo.
 async forgetGoneRooms(){
  if(!client)return false;
  const rooms=Object.keys(games).flatMap(id=>client.sessions(id).filter(room=>room.token).map(room=>({game:id,code:room.code,token:room.token}))).slice(0,40);
  if(!rooms.length)return false;
  const {gone}=await client.api('/rooms/gone','POST',{rooms});
  for(const {game:id,code} of gone)client.saveSession(id,null,code);
  return gone.length>0;
 },
 // Acepta la invitación y deja a la vista que se está entrando.
 async answerInvitation(notice){
  const known=/^\/invite-([a-z0-9-]+)\.html/.exec(notice.path||'')?.[1]??notice.game;
  showEntering(known,titles[known]);
  try{return await client.api('/notifications/'+notice.id+'/respond','POST',{accept:true});}
  catch(error){hideEntering();throw error;}
 },
 openRoom(id,code,byProfile=false,join=false){
  if(Object.hasOwn(games,id)&&/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/.test(code)){
   navigate(new URL('/'+id+'/index.html?room='+code+(byProfile?'&resume=1':'')+(join?'&join=1':''),location.href).href);
  }
 },
 platformSocket(){
  if(!client)return null;
  const auth={profileToken:client.get('profile')?.token,foreground:foreground()};
  const socket=inboxSocket=!game?channel('/platform',auth):io(central+'/platform',{...options,auth});
  socket.on('connect',reportVisibility);
  keepInbox(socket);
  socket.on('notification',notice=>{
   if(notice.type!=='invite')return;
   // La mesa abierta es la que se ve: el lobby queda detrás.
   if(shell?.current)shell.current.showInvitation?.(notice);
   else invitations?.show(notice);
  });
  socket.on('notificationRemoved',id=>{
   shell?.current?.dismissInvitation?.(id);
   invitations?.dismiss(id);
  });
  return socket;
 },
 showInvitation:notice=>invitations?.show(notice),
 dismissInvitation:id=>invitations?.dismiss(id),
 // Para los avisos de cada juego: solo interrumpir si el corte dura.
 whenDown(socket,show){
  setTimeout(()=>{if(!socket.connected&&!leaving&&!navigating)show();},quietMs);
 },
 refreshNotices:push=>refreshPush(client,native,platform,push),
 enableNotices:push=>enablePush(client,native,platform,push),
 testNotices:push=>testPush(client,native,platform,push),
 disableNotices:()=>disablePush(client,native),
 dismissInvitationNotice:id=>{if(!native)void dismissInvitationNotice(id).catch(()=>{});},
 dismissResolvedInvitations:(ids,requestedAt)=>{if(!native)void dismissResolvedInvitations(ids,requestedAt).catch(()=>{});},
 embedded:!!host,routeInvitation,handleBack,hasSession:()=>!!window.mobile.savedRoom(),gestureBlocked:()=>navigating||leaving||!!dialogPromise||!!document.querySelector('dialog[open]'),stopTyping,navigate,lobby:()=>navigate('../index.html',true),confirmExit,ask,
 parseInvite:value=>{const parsed=parseDeepLink(value,inviteOrigin,games);return parsed?.game===game?parsed.code:roomCodeFromUrl(value,base);},
 connect(){
  if(review)return reviewSocket(review);
  const url=validBase();
  const account=client?.get('profile');
  const auth=client?{profileToken:account?.token,device:deviceId(),language:window.habLocale?.locale,adult:adultConfirmed(),platform,moves:true,page:pageInfo()}:undefined;
  return client&&host?.channel?host.channel('/'+game,auth,window):io(url||location.origin,{...options,auth});
 },
 async copy(text){
  try{
   if(native){await nativeAPI.Clipboard.write({string:text});return true;}
   if(navigator.clipboard){await navigator.clipboard.writeText(text);return true;}
  }catch{}
  const field=document.createElement('textarea'),previous=document.activeElement;
  field.value=text;field.style.cssText='position:fixed;opacity:0';
  (document.querySelector('dialog[open]')||document.body).append(field);field.select();
  try{return document.execCommand('copy');}
  catch{return false;}
  finally{field.remove();previous?.focus({preventScroll:true});}
 },
 async shareRoom(code){
  if(!code||sharing)return;sharing=true;let payload;
  try{payload=sharePayload(game,code,window.mobile.invitation(code),!!client);}
  catch{await ask({title:tr('Invitación no disponible'),message:tr('Comprueba la URL pública del juego.'),accept:tr('Entendido'),cancel:tr('Cerrar')});sharing=false;return;}
  try{return await shareSheet({title:payload.dialogTitle,message:tr('Escanead el código con la cámara para entrar directamente en la sala.'),url:payload.url,code,payload});}
  finally{sharing=false;}
 },
 async shareLink(url,title){
  if(sharing)return;sharing=true;
  try{return await shareSheet({title,message:tr('Escanea el código con la cámara o compártelo con quien quieras.'),url,payload:{title,url}});}
  finally{sharing=false;}
 },
 async closeLogin(){
  if(native)try{await nativeAPI.Browser.close();}catch{} // Android returns via its intent filter.
 },
 async open(url){
  if(!native)return location.assign(url);
  if(!followAppLink(new URL(url,location.href)))await nativeAPI.Browser.open({url});
 },
 dressSelect,openMenu,moderate,confirmAdult,adultConfirmed,adultAllowed,
 // Guarda un archivo de texto: descarga en la web y hoja de compartir en las apps (exportación de datos).
 async saveFile(name,text,type='application/json'){
  if(native){await nativeAPI.Share.share({title:name,text});return 'shared';}
  const url=URL.createObjectURL(new Blob([text],{type:type+';charset=utf-8'}));
  const link=document.createElement('a');link.href=url;link.download=name;link.hidden=true;document.body.append(link);link.click();link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);return 'downloaded';
 },
 disposeGame(){leaving=true;roomEntry?.cancel();stopListening?.();gameSocket?.disconnect();gameInbox?.disconnect();},
 // La página ya está montada: se destapa lo que look.js dejó en espera.
 pageReady,
 bindGame(socket,back){
  if(storedRoom||resumeProfile){document.documentElement.classList.add('hab-resume');socket.on('state',()=>requestAnimationFrame(pageReady));for(const event of ['closed','connect_error'])socket.on(event,pageReady);}
  gameSocket=socket;bindRoomCode();if(!review)dressDoor({profile:client?.get('profile'),avatar:profile=>avatarNode(profile,central)});
  if(!storedRoom&&!resumeProfile)pageReady();
  if(review){setStatus('online');return socket.start();}
  document.querySelectorAll('[data-portal-back]').forEach(a=>a.addEventListener('click',e=>{e.preventDefault();back();}));
  const valid=!!validBase();monitor(socket,valid);
  if(client){
   const profile=client.get('profile');
   if(profile)for(const input of document.querySelectorAll('input[name=name], #name, #create-name, #join-name')){
    if(!input.value)input.value=profile.name.slice(0,input.maxLength>0?input.maxLength:36);
   }
   feedback.bind(game,socket);
   let players = [];
   socket.on('state', state => { players = state.players || []; client.touchSession(game,state.code); });
   socket.on('hab:appearance', view => {
    for (const player of players) {
     if (player.profile?.id === view.id) player.profile = view;
    }
    for (const node of document.querySelectorAll('.hab-avatar[data-profile]')) {
     if (node.dataset.profile === view.id) node.replaceWith(avatarNode(view,central));
    }
   });
   bindRoomTools(socket,profile);
   bindAgain(socket);
   if(profile)bindGameNotices();
  }
  watchConnection(socket,valid);
  if(game==='bite-party'){
   let prompted=false;
   socket.on('state',state=>{
    if(!state.settings?.spicy||adultConfirmed()||prompted)return;
    prompted=true;
    void confirmAdult().then(ok=>{if(!ok){socket.timeout(5000).emit('leave',{},()=>{});navigate('../index.html',true);}});
   });
  }
  if(valid&&isAdultGame(game)&&!adultConfirmed()){
   if(!adultAllowed())void ask({title:tr('No disponible en la app'),message:tr('Este juego solo está disponible en la web.'),accept:tr('Volver'),cancel:tr('Cerrar')}).then(()=>navigate('../index.html',true));
   else void confirmAdult().then(ok=>{if(!ok)return navigate('../index.html',true);socket.connect();takeSeat();});
  }else if(valid){socket.connect();takeSeat();}else ask({title:tr('Servidor no configurado'),message:tr('Configura la URL HTTPS de ')+titles[game]+tr(' en src/config.js.'),accept:tr('Entendido'),cancel:tr('Cerrar')});
  window.mobile.initialized=true;
  void updater?.markReady().catch(() => {});
 },
 async leaveToLobby(socket,session,event,clear){
  if(leaving||navigating)return;leaving=true;
  try{
   const answer=!session||await(client?askExit():confirmExit(true));
   if(!answer){if(offset)await settle();return;}
   // La plaza sigue siendo suya: la partida queda en «Sigue donde lo dejaste».
   if(answer==='later'){roomEntry?.cancel();socket.disconnect();await navigate('../index.html',true);return;}
   const confirmed=!session||socket.connected&&await new Promise(resolve=>
    socket.timeout(4000).emit(event,{},(err,res)=>resolve(!err&&!!res?.ok)));
   if(!confirmed&&socket.connected&&!await ask({title:tr('Salida sin confirmar'),message:tr('No hemos recibido respuesta del servidor. Puedes esperar o volver al inicio; la sala procesará tu desconexión.'),accept:tr('Volver al inicio'),cancel:tr('Esperar'),danger:true}))return;
   roomEntry?.cancel();
   if(confirmed)clear();
   socket.disconnect();
   await navigate('../index.html',true);
  }finally{leaving=false;}
 }
};
// Con el teclado abierto, deslizar es volver: se cierra y no hace falta un segundo gesto.
function stopTyping(){const focused=document.activeElement;if(focused?.matches?.('input,textarea,[contenteditable=true]'))focused.blur();}
function pageReady(){document.documentElement.classList.remove('hab-wait');}
function handleBack(){
 if(shell?.pending)return;if(shell?.current)return shell.current.handleBack();
 // El diálogo abierto más reciente es el que está encima.
 const dialog=[...document.querySelectorAll('dialog[open]')].pop();if(dialog){dialog.close('cancel');return;}
 if(navigating||leaving)return;
 const focused=document.activeElement;if(focused?.matches('input,textarea,[contenteditable=true]')){focused.blur();return;}
 if(game){return window.returnToLobby?.();}
 if(Capacitor.getPlatform()==='android')App.exitApp();
}
if(native&&!host){
 App.addListener('backButton',()=>{if(gesture){gesture=null;settle();}handleBack();}).catch(()=>{});
 App.addListener('appStateChange',({isActive})=>{
  const resumed = isActive && !nativeActive;
  nativeActive = isActive;
  reportVisibility();
  if(isActive&&shell)shell.resume();else if(isActive&&game)window.dispatchEvent(new Event('hab-resume'));else if(!isActive&&gesture){gesture=null;settle();}
  if (isActive) checkMobileUpdate(resumed);
 }).catch(()=>{});
}
if(updater){
 document.addEventListener('visibilitychange',()=>checkMobileUpdate());
 document.addEventListener('close',()=>Promise.resolve().then(()=>checkMobileUpdate()),true);
}
// La franja del gesto tapa el borde de la página: un toque sin arrastre pasa a lo que haya debajo.
function tapUnderEdge(event,start){
 if(performance.now()-start.time>500||!document.elementFromPoint)return;
 edge.style.pointerEvents='none';
 let target=document.elementFromPoint(event.clientX,event.clientY);
 edge.style.pointerEvents='';
 if(target?.tagName==='IFRAME')try{const box=target.getBoundingClientRect();target=target.contentDocument.elementFromPoint(event.clientX-box.left,event.clientY-box.top);}catch{return;}
 target?.closest?.('button,a,summary,label,input,select,textarea,[role=button]')?.click();
}
if(edge){
 const cancel=()=>{if(!gesture)return;gesture=null;stopFrame();settle();};
 edge.addEventListener('pointerdown',e=>{
  if(!e.isPrimary||e.button!==0||navigating||leaving||animation||(shell&&!shell.current)||shell?.pending||shell?.current?.gestureBlocked()||dialogPromise||document.querySelector('dialog[open]'))return;
  gesture={id:e.pointerId,x:e.clientX,y:e.clientY,time:performance.now(),width:screen.clientWidth||innerWidth,drag:false,lastX:e.clientX,lastT:performance.now(),velocity:0};
  try{edge.setPointerCapture(e.pointerId);}catch{gesture=null;}
 },{passive:true});
 edge.addEventListener('pointermove',e=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;const x=e.clientX-g.x,y=Math.abs(e.clientY-g.y),now=performance.now();
  if(!g.drag){if(x< -10||y>16&&y>Math.max(0,x)*1.3){cancel();return;}if(x<7)return;g.drag=true;(shell?.current||window.mobile).stopTyping?.();screen.classList.add('hab-moving');if(shell?.current)shell.freezeActive(true);if(!shell?.current&&(!ios||host))showUnderlay(true);}
  const dt=now-g.lastT;if(dt>0)g.velocity=(e.clientX-g.lastX)/dt;g.lastX=e.clientX;g.lastT=now;
  if(motion()&&(!ios||host||shell?.current))queuePosition(Math.max(0,Math.min(g.width,x)));
 },{passive:true});
 edge.addEventListener('pointercancel',cancel,{passive:true});edge.addEventListener('lostpointercapture',cancel,{passive:true});
 edge.addEventListener('pointerup',async e=>{
  const g=gesture;if(!g||g.id!==e.pointerId)return;gesture=null;stopFrame();
  if(!g.drag){clearMotion();tapUnderEdge(e,g);return;}
  const end={x:e.clientX,y:e.clientY,time:performance.now(),velocity:performance.now()-g.lastT>100?0:Math.max(g.velocity,(e.clientX-g.x)/Math.max(1,performance.now()-g.time))};
  const accepted=shouldCommitSwipe(g,end,g.width);
  if(motion()&&(!ios||host||shell?.current))writePosition(Math.max(0,Math.min(g.width,e.clientX-g.x)));
  if(!accepted){await settle();return;}
  if(shell?.current?.hasSession()||readSession(keys[game])){await settle();await handleBack();}else{await handleBack();if(!navigating)await settle();}
 },{passive:true});
}
if(native){
 for(const name of ['gesturestart','gesturechange','gestureend'])document.addEventListener(name,e=>{if(e.cancelable)e.preventDefault();},{passive:false});
}
const appDestination=value=>parseAppLink(value,centralOrigin||inviteOrigin,games)
 ||parseAppLink(value,window.HAB_INVITE_ORIGIN,games);
function routeInvitation(value){return routeDestination(value,appDestination(value));}
async function routeDestination(value,dest){
 if (!dest) return false;
 if (shell?.pending) { shell.deferInvite(value); return false; }
 if (shell?.current) return shell.current.routeInvitation(value);
 if (navigating || leaving || dialogPromise) return false;
 if (!dest.game) {
  if (!game) return false;
  await window.returnToLobby?.();
  return true;
 }
 if (!dest.code && game === dest.game) return false;
 const currentCode=new URL(location.href).searchParams.get('room')||window.mobile.savedRoom()?.code;
 const remoteOrigin=new URL(value).origin;
 const oldEndpoint=dest.code&&window.HAB_SERVER_ORIGIN&&!sameService(remoteOrigin,centralOrigin||inviteOrigin)&&
  [new URL(games[dest.game]).origin,new URL(window.HAB_INVITE_ORIGIN).origin].includes(remoteOrigin);
 if(game===dest.game&&legacy===!!oldEndpoint&&currentCode===dest.code)return false;
 const current=game?window.mobile.savedRoom():null;
 if(current&&!await ask({title:tr('¿Abrir otra partida?'),message:tr('Podrás recuperar tu sala anterior mientras siga disponible.'),accept:dest.code?tr('Abrir invitación'):tr('Jugar ahora'),cancel:tr('Seguir jugando')}))return false;
 const target=new URL(`${game?'../':'./'}${dest.game}/index.html`,location.href);
 if(dest.code)target.searchParams.set('room',dest.code);
 if(dest.join)target.searchParams.set('join','1');
 if(oldEndpoint)target.searchParams.set('legacy','1');
 if(host){host.open(target);return true;}navigate(target.href);return true;
}
// Compartir la misma resolución para enlaces de Android, enlaces del contenido
// y llamadas a mobile.open. Solo se trasladan parámetros de rutas conocidas.
function followAppLink(target){
 if(target.username||target.password)return false;
 const trusted=sameService(target.origin,centralOrigin||inviteOrigin);
 if(trusted&&['/link-device.html','/add-friend.html'].includes(target.pathname)){
  const device=target.pathname==='/link-device.html';
  const code=device?/^#device=([A-F0-9]{24})$/.exec(target.hash)?.[1]:target.searchParams.get('friend');
  if(device?!code:!/^[A-F0-9]{12}$/i.test(code||''))return true;
  const lobby=new URL('/index.html',location.href);
  if(device){
   lobby.hash='device='+code;
   if(!game&&!shell?.current&&!shell?.pending){
    location.hash=lobby.hash;
    window.dispatchEvent(new Event('hab-device-link'));
    return true;
   }
  }else lobby.searchParams.set('friend',code);
  (host?window.parent:window).location.replace(lobby.href);
  return true;
 }
 if(trusted&&target.pathname==='/'&&target.searchParams.get('notifications')==='1'){
  openNotifications();
  return true;
 }
 const dest=appDestination(target.href);
 if(!dest)return false;
 void routeDestination(target.href,dest);
 return true;
}
if(native){
 document.addEventListener('click',event=>{
  if(event.defaultPrevented)return;
  const link=event.target.closest?.('a[href]');
  if(!link||link.hasAttribute('download'))return;
  let url;
  try{url=new URL(link.href,location.href);}catch{return;}
  if(isLocalPage(url))return;
  if(followAppLink(url)){event.preventDefault();return;}
  if(!host||link.target!=='_blank'||url.protocol!=='https:')return;
  event.preventDefault();
  void nativeAPI.Browser.open({url:url.href}).catch(()=>ask({title:tr('No se pudo abrir el enlace'),message:url.href,accept:tr('Cerrar'),cancel:tr('Volver')}));
 });
}
// Los anuncios de las apps van aparte y solo donde la versión instalada los admite. Un fallo suyo no toca el juego.
if(native&&!host&&Capacitor.isPluginAvailable('AdMob')){
 const load=()=>{const ads=document.createElement('script');ads.src='/app-ads.js';document.body.append(ads);};
 if(document.readyState==='complete')load();else window.addEventListener('load',load,{once:true});
}
if(host){
 const ready=()=>host.ready(window);if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',ready,{once:true});else requestAnimationFrame(ready);}
if(native&&!host){
 let lastUrl='',lastAt=0;
 const onUrl=url=>{
  if(!url||url===lastUrl&&Date.now()-lastAt<1500)return;
  lastUrl=url;lastAt=Date.now();
  let target;
  try{target=new URL(url);}catch{return;}
  // Con la dirección entera: los WebView antiguos no saben separar el dominio de un enlace propio.
  const back=/^haveabite:\/\/open\/auth\/google(?:\?code=(\d{6}))?$/.exec(url);
  if(back){
   window.dispatchEvent(Object.assign(new Event('hab-auth-return'),{code:back[1]??null}));
   return;
  }
  if(!['/link-device.html','/add-friend.html'].includes(target.pathname))sessionStorage.setItem('hab-launch-url',url);
  followAppLink(target);
 };
 if(client)listenForPush(client,platform,path=>{
  if(path==='/?notifications=1')openNotifications();
  else void routeInvitation(new URL(path,central).href);
 });
 App.addListener('appUrlOpen',({url})=>onUrl(url)).catch(()=>{});
 App.getLaunchUrl().then(result=>{if(result?.url&&sessionStorage.getItem('hab-launch-url')!==result.url)onUrl(result.url);})
  .catch(()=>{}).finally(()=>{launchHandled=true;checkMobileUpdate();});
 let opened;window.mobile.opening=new Promise(resolve=>{opened=resolve;});
 const startSplash=()=>{
  const first=!navigating&&!sessionStorage.getItem('hab-started');sessionStorage.setItem('hab-started','1');
  if(!first){opened();SplashScreen.hide().catch(()=>{});return;}
  const splash=document.createElement('div');splash.className='hab-splash';splash.setAttribute('aria-hidden','true');splash.append(wordmark());document.body.append(splash);
  const finish=()=>{opened();splash.classList.add('hab-splash-out');setTimeout(()=>splash.remove(),250);};
  requestAnimationFrame(()=>requestAnimationFrame(async()=>{
   try{await Promise.race([SplashScreen.hide({fadeOutDuration:120}),new Promise(resolve=>setTimeout(resolve,300))]);}catch{}
   splash.classList.add('hab-splash-ready');setTimeout(finish,motion()?1050:120);
  }));
 };
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',startSplash,{once:true});else startSplash();
}

function openNotifications(){
 if(!game&&!shell?.current&&!shell?.pending){
  window.dispatchEvent(new Event('hab-open-notifications'));
  return;
 }
 const current=host?window.parent:window;
 current.location.replace(new URL('/index.html?notifications=1',location.href).href);
}

// Si el servidor no puede comprobar el perfil en ese momento, Socket.IO deja de
// intentarlo. Sin esto no llegarían más avisos hasta recargar la página.
function keepInbox(socket){
 let failures=0, retry;
 socket.on('connect',()=>{clearTimeout(retry);failures=0;});
 socket.on('connect_error',error=>{
  if(socket.active||/^Perfil no válido/.test(error?.message||''))return;
  const token=socket.auth?.profileToken;
  clearTimeout(retry);
  retry=setTimeout(()=>{
   const current=socket===inboxSocket&&token===client.get('profile')?.token;
   if(current&&!socket.connected&&!socket.active&&!leaving)socket.connect();
  },Math.min(30000,1500*2**Math.min(5,failures++))+Math.random()*500);
 });
}

async function acceptInvitation(notice){
 try{
  const room=await window.mobile.answerInvitation(notice);
  invitations.dismiss(notice.id);
  // Con otra partida a medias primero se pregunta: el cartel taparía la pregunta.
  if(game&&window.mobile.savedRoom())hideEntering();
  if(!await routeDestination(new URL('/invite-'+room.game+'.html?room='+room.room,central).href,{game:room.game,code:room.room,join:true}))hideEntering();
 }catch(error){hideEntering();throw error;}
}

// Quien acepta la invitación de un amigo ya ha decidido entrar: no hace falta
// que vuelva a confirmarlo. Si algo falla, el formulario queda listo para repetir.
const invited=()=>params.get('join')==='1'&&!!invitedCode&&!storedRoom&&!!client?.get('profile');
function takeSeat(){
 if(!invited())return;
 const form=document.querySelector('input[name=code], input#room-code, input#code')?.form;
 if(!form)return hideEntering();
 showEntering(game,titles[game]);
 setTimeout(()=>{
  if(window.mobile.savedRoom()||leaving||navigating)return hideEntering();
  form.requestSubmit();
  // Si al formulario le falta algo no llega a enviarse.
  if(!roomEntry)hideEntering();
 },0);
}
// La petición ha terminado: con sala se espera a verla; sin ella vuelve el formulario con su aviso.
function seated(){
 if(!document.querySelector('.hab-entering'))return;
 const until=performance.now()+4000;
 const look=()=>{if(document.body.dataset.room||!window.mobile.savedRoom()||performance.now()>until)hideEntering();else setTimeout(look,60);};
 setTimeout(look,60);
}

// La barra del final y el salto de toda la mesa a otro juego.
function bindAgain(socket){
 const problem=error=>error?tr('Sin respuesta del servidor.'):'';
 const send=(event,data)=>new Promise(resolve=>{
  if(!socket.connected)return resolve(tr('Sin conexión.'));
  socket.timeout(6000).emit(event,data,(error,result)=>resolve(problem(error)||(result?.ok?'':result?.error||tr('No se recibió una respuesta.'))));
 });
 const again=createAgain({socket,game,title:id=>titles[id]||id,avatar:face=>avatarNode(face,central),send});
 socket.on('hab:next',next=>{
  if(!Object.hasOwn(games,next?.game)||!/^[A-HJ-NP-Z2-9]{6}$/.test(next.code||'')||navigating||leaving)return;
  leaving=true;
  if(next.token)client.saveSession(next.game,{code:next.code,token:next.token});
  if(storedRoom)client.saveSession(game,null,storedRoom.code);
  storedRoom=null;
  again.leaving(next.game);
  const target=new URL('../'+next.game+'/index.html?room='+next.code+(next.token?'':'&join=1'),location.href);
  setTimeout(()=>{
   roomEntry?.cancel();
   if(host){host.open(target);return;}
   navigating=true;
   sessionStorage.setItem('hab-started','1');
   location.replace(target.href);
  },motion()?700:250);
 });
}

function bindGameNotices(){
 // An embedded game already shares the lobby's authenticated presence.
 if(host?.channel)return;
 const inbox=gameInbox=window.mobile.platformSocket();
 inbox.on('notificationRemoved',window.mobile.dismissInvitationNotice);
 window.addEventListener('pagehide',()=>inbox.disconnect());
 window.addEventListener('pageshow',()=>{if(!inbox.connected&&!inbox.active)inbox.connect();});
 inbox.connect();
}

// Mayoría de edad para el juego +18 (frases) y el tono picante (AUDITORIA.md L-41).
function isAdultGame(id){return id==='frases';}
function adultAllowed(){return !native||window.HAB_APP_ADULT_CONTENT!==false;}
function adultConfirmed(){try{return !!(client?client.get('adult'):localStorage.getItem('hab:adult'));}catch{return false;}}
async function confirmAdult(){
 if(adultConfirmed())return true;
 if(!adultAllowed())return false;
 const ok=await ask({title:tr('Contenido para mayores de 18 años'),message:tr('Este juego incluye humor adulto y temas picantes. Confirma que tienes 18 años o más para continuar.'),accept:tr('Tengo 18 años o más'),cancel:tr('Volver'),danger:false});
 if(!ok)return false;
 try{if(client)client.set('adult',Date.now());else localStorage.setItem('hab:adult','1');}catch{}
 if(client?.get('profile')?.token)void client.api('/profile/adult','POST').catch(()=>{});
 if(gameSocket){gameSocket.auth={...(gameSocket.auth||{}),adult:true};if(gameSocket.connected)gameSocket.timeout(5000).emit('confirmAdult',{},()=>{});}
 return true;
}

// Reportar, bloquear y expulsar (AUDITORIA.md L-40). Lo usan el lobby y la barra de todas las salas.
const reportReasons=[['harassment',tr('Acoso o insultos')],['hate',tr('Odio o discriminación')],['sexual',tr('Contenido sexual')],['name',tr('Nombre inapropiado')],['photo',tr('Foto de perfil inapropiada')],['cheating',tr('Trampas')],['spam',tr('Spam')],['other',tr('Otro motivo')]];
// A quién ya se le ha pedido amistad o es amigo, para no volver a ofrecerlo.
const friendOf=new Set();
function moderate(target,{socket,canKick=false,face=target.face}={}){
 if(document.querySelector('dialog.hab-moderation-dialog'))return;
 const me=client?.get('profile');
 const dialog=document.createElement('dialog');dialog.className='hab-platform-dialog hab-moderation-dialog';dialog.setAttribute('aria-labelledby','hab-moderation-title');
 const title=document.createElement('h2');title.id='hab-moderation-title';title.textContent=target.name;
 title.tabIndex=-1;title.setAttribute('autofocus','');
 const body=document.createElement('div');body.className='hab-moderation-body';
 const note=document.createElement('p');note.className='hab-moderation-status';note.setAttribute('role','status');
 const close=document.createElement('button');close.type='button';close.className='hab-moderation-close';close.textContent=tr('Cerrar');close.onclick=()=>dialog.close();
 const person=document.createElement('div');person.className='hab-person';if(face)person.append(avatarNode(face,central));person.append(title);
 dialog.append(person,body,note,close);document.body.append(dialog);
 // Only dismiss a whole tap on the backdrop, never a drag from the form.
 const outside=event=>{
  if(event.target!==dialog)return false;
  const {left,right,top,bottom}=dialog.getBoundingClientRect();
  return event.clientX<left||event.clientX>right||event.clientY<top||event.clientY>bottom;
 };
 let backdrop=false;
 dialog.addEventListener('pointerdown',event=>{backdrop=outside(event);});
 dialog.addEventListener('pointercancel',()=>{backdrop=false;});
 dialog.addEventListener('click',event=>{
  if(backdrop&&outside(event))dialog.close();
  backdrop=false;
 });
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 const emit=(event,data)=>new Promise((resolve,reject)=>socket.timeout(6000).emit(event,data,(error,result)=>error||!result?.ok?reject(Error(result?.error||tr('No se recibió una respuesta.'))):resolve(result)));
 const action=(text,run,danger=false)=>{const b=document.createElement('button');b.type='button';b.textContent=text;if(danger)b.className='hab-danger';b.onclick=async()=>{b.disabled=true;try{await run();}catch(e){note.textContent=e.message;}finally{b.disabled=false;}};return b;};
 function menu(){
  const actions=[action(tr('Reportar'),async()=>reportForm())];
  if(socket&&client&&me?.token&&target.profile&&target.profile!==me.id&&!friendOf.has(target.profile)&&!(client.get('friendIds')||[]).includes(target.profile)){
   const add=action(tr('Añadir a mis amigos'),async()=>{
    await client.api('/friends','POST',{code:target.profile});
    friendOf.add(target.profile);
    add.remove();note.textContent=tr('Solicitud enviada.');
   });
   add.className='hab-friend';actions.unshift(add);
  }
  if(client&&me?.token&&target.profile&&target.profile!==me.id)actions.push(action(tr('Bloquear'),async()=>{
   if(!await ask({title:tr('¿Bloquear a ')+target.name+'?',message:tr('Dejaréis de ser amigos y no podrá enviarte solicitudes, invitarte ni entrar en salas donde estés.'),accept:tr('Bloquear'),cancel:tr('Cancelar'),danger:true}))return;
   await client.api('/blocks','POST',{profile:target.profile});
   body.replaceChildren();note.textContent=tr('Has bloqueado a esta persona. Puedes desbloquearla desde Amigos.');
   target.onBlocked?.();
  },true));
  if(target.onRemove)actions.push(action(tr('Quitar de mis amigos'),async()=>{
   if(!await ask({title:tr('¿Quitar a {name} de tus amigos?').replace('{name}',target.name),message:tr('Tendréis que volver a añadiros para invitaros.'),accept:tr('Quitar'),cancel:tr('Cancelar'),danger:true}))return;
   await target.onRemove();
   dialog.close();
  }));
  if(canKick&&socket&&target.player)actions.push(action(tr('Expulsar de la sala'),async()=>{
   if(!await ask({title:tr('¿Expulsar a ')+target.name+'?',message:tr('Saldrá de la sala y no podrá volver a entrar con su perfil.'),accept:tr('Expulsar'),cancel:tr('Cancelar'),danger:true}))return;
   await emit('kickPlayer',{player:target.player});
   dialog.close();
  },true));
  body.replaceChildren(...actions);
 }
 function reportForm(){
  const form=document.createElement('form');form.className='hab-report-form';
  const reasonLabel=document.createElement('label');reasonLabel.textContent=tr('Motivo');
  const reason=document.createElement('select');reason.name='reason';reason.required=true;
  for(const [value,text] of reportReasons)reason.append(new Option(text,value));
  reasonLabel.append(reason);dressSelect(reason,tr('Motivo'));
  const detailsLabel=document.createElement('label');detailsLabel.textContent=tr('Cuéntanos qué ha pasado (opcional)');
  const details=document.createElement('textarea');details.name='details';details.maxLength=500;details.rows=3;
  detailsLabel.append(details);
  const send=document.createElement('button');send.type='submit';send.textContent=tr('Enviar reporte');
  form.append(reasonLabel,detailsLabel,send);
  form.onsubmit=async event=>{
   event.preventDefault();send.disabled=true;
   try{
    const data={reason:reason.value,details:details.value};
    if(socket&&target.player)await emit('reportPlayer',{player:target.player,...data});
    else if(client&&target.profile)await client.api('/reports','POST',{profile:target.profile,...data});
    else throw Error(tr('No se pudo enviar el reporte.'));
    body.replaceChildren();note.textContent=tr('Gracias. Revisaremos el reporte lo antes posible.');
   }catch(e){note.textContent=e.message;send.disabled=false;}
  };
  body.replaceChildren(form);note.textContent='';reason.focus();
 }
 menu();
 try{dialog.showModal();}catch{dialog.setAttribute('open','');}
}

function bindRoomTools(socket,profile) {
 const share=document.querySelector('#share, #share-room');
 if(!share)return;
 const toolbar=share.parentElement,invite={click(){}};
 if(game!=='frases'){
  toolbar.classList.add('hab-room-toolbar');
  toolbar.parentElement.classList.add('hab-room-heading');
  share.textContent=tr('Compartir');
  share.setAttribute('aria-label',tr('Compartir enlace de la sala'));
  share.dataset.roomAction='share';
 }else{
  share.textContent=tr('Compartir');share.dataset.roomAction='share';
 }
 share.hidden=true;
 const allowsShare=state=>state.canInvite??(state.phase==='lobby'||game==='secuencia'&&state.phase==='lost');
 const heading=toolbar.parentElement;
 socket.on('state',state=>{
  const compact=!allowsShare(state);
  if(share.hidden!==compact)share.hidden=compact;
  heading.classList.toggle('hab-compact',compact);
 });
 // Quien se fue y ya ha agotado su espera deja una fila bajo la barra para liberar su sitio.
 const gone=document.createElement('div'),goneText=document.createElement('span'),seats=document.createElement('button');
 gone.className='hab-gone';gone.hidden=true;gone.setAttribute('role','status');
 seats.type='button';
 seats.textContent=tr('Liberar su sitio');
 seats.dataset.roomAction='seats';
 gone.append(goneText,seats);
 heading.after(gone);
 let latest;
 function releasable(){
  if(!latest)return [];
  const hostId=latest.host??latest.hostId,myId=latest.me??latest.myId;
  const host=latest.players.find(p=>p.id===hostId);
  const now=Date.now();
  const acting=host?.online||host?.releaseAt>now?host:latest.players.find(p=>p.online);
  return acting?.id===myId?latest.players.filter(p=>!p.online&&p.releaseAt&&p.releaseAt<=now):[];
 }
 let timer;
 function updateSeats(){
  const [away]=releasable();
  gone.hidden=!away;
  if(away)goneText.textContent=tr('{name} se ha ido.').replace('{name}',away.name);
  clearTimeout(timer);
  const now=Date.now();
  const next=latest?.players.filter(p=>p.releaseAt>now).map(p=>p.releaseAt)??[];
  if(next.length)timer=setTimeout(updateSeats,Math.min(...next)-now+20);
 }
 socket.on('state',state=>{
  latest=state;
  updateSeats();
 });
 window.addEventListener('pagehide',()=>clearTimeout(timer));
 const people=document.createElement('button');
 people.type='button';
 people.className=share.className;
 people.textContent=tr('Jugadores');
 people.dataset.roomAction='players';
 people.hidden=true;
 share.after(people);
 const actingId=()=>{
  const host=latest.players.find(p=>p.id===(latest.host??latest.hostId));
  return (host?.online||host?.releaseAt>Date.now()?host:latest.players.find(p=>p.online))?.id;
 };
 // Cada silla abre a quien la ocupa; la libre, la lista de amigos.
 const openPlayer=player=>{if(!document.querySelector('dialog[open]'))moderate({name:player.name,player:player.id,profile:player.profile?.id},{socket,canKick:actingId()===(latest.me??latest.myId),face:player.profile||{id:player.id,name:player.name}});};
 const paintRoom=createWaitingRoom({avatar:player=>avatarNode(player,central),invite:()=>profile?.token?invite.click():share.click(),openPlayer});
 socket.on('state',paintRoom);
 // Keep each localized action name available when only its icon is visible.
 for(const action of toolbar.querySelectorAll('[data-room-action]')){
  if(!action.title)action.title=action.textContent;
 }
 socket.on('state',state=>{people.hidden=state.phase==='lobby'||!(state.players?.length>1);});
 people.addEventListener('click',()=>{
  if(!latest||document.querySelector('dialog[open]'))return;
  const hostId=latest.host??latest.hostId,myId=latest.me??latest.myId;
  const dialog=document.createElement('dialog');dialog.className='hab-platform-dialog hab-players-dialog';dialog.setAttribute('aria-labelledby','hab-players-title');
  const title=document.createElement('h2');title.id='hab-players-title';title.textContent=tr('Jugadores de la sala');
  const list=document.createElement('ul');list.className='hab-players-list';
  for(const player of latest.players){
   const item=document.createElement('li'),row=document.createElement('button'),name=document.createElement('strong'),detail=document.createElement('small');
   row.type='button';row.disabled=player.id===myId;
   name.textContent=player.name;
   detail.textContent=[player.id===myId&&tr('Tú'),player.id===hostId&&tr('Anfitrión'),player.online===false&&tr('Sin conexión')].filter(Boolean).join(', ');
   name.append(detail);
   row.append(avatarNode(player.profile||{id:player.id,name:player.name},central),name);
   if(player.online===false)item.className='is-away';
   if(!row.disabled){row.setAttribute('aria-label',tr('Opciones para ')+player.name);row.onclick=()=>{dialog.close();openPlayer(player);};}
   item.append(row);list.append(item);
  }
  const close=document.createElement('button');close.type='button';close.textContent=tr('Cerrar');close.onclick=()=>dialog.close();
  dialog.append(title,list,close);document.body.append(dialog);
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  dialog.addEventListener('click',event=>{if(event.target===dialog){const r=dialog.getBoundingClientRect();if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();}});
  try{dialog.showModal();}catch{dialog.setAttribute('open','');}
 });
 seats.onclick=async()=>{
  const target=releasable()[0];
  if(!target)return;
  if(!await ask({title:tr('¿Liberar la plaza de ')+target.name+'?',message:game==='secuencia'?tr('La persona perderá su plaza y podréis empezar una nueva partida.'):tr('La persona perderá su plaza en esta sala.'),accept:tr('Liberar plaza'),cancel:tr('Esperar'),danger:true}))return;
  socket.timeout(5000).emit('releaseSeat',{player:target.id},(error,result)=>{
   if(error||!result?.ok)void ask({title:tr('Plaza reservada'),message:result?.error||tr('No se recibió una respuesta.'),accept:tr('Entendido'),cancel:tr('Cerrar')});
  });
 };
 if(!profile)return;
 let sentRoom, refreshInvites;
 const sent=new Set(), present=new Set(), sentAt=new Map(), resendMs=30000;
 socket.on('state',state=>{
  sentRoom=state.code+':'+(state.invitationWindow||'');
  sent.clear();
  for(const id of state.invitedFriends||[])sent.add(id);
  present.clear();
  for(const player of state.players||[])if(player.profile?.id)present.add(player.profile.id);
  refreshInvites?.();
 });
 invite.click=async()=>{
  if(document.querySelector('dialog[open]'))return;
  const dialog=document.createElement('dialog');
  dialog.className='hab-platform-dialog room-invite-dialog';
  dialog.setAttribute('aria-labelledby','room-invite-title');
  const title=document.createElement('h2');
  title.textContent=tr('Invitar amigos');
  title.id='room-invite-title';
  const intro=document.createElement('p');
  intro.textContent=tr('Elige quién quieres que se una a esta sala.');
  const status=document.createElement('p');
  status.className='room-invite-status';
  status.setAttribute('role','status');
  const list=document.createElement('ul');
  list.className='room-invite-list';
  const close=document.createElement('button');
  close.type='button';
  close.textContent=tr('Cerrar');
  close.onclick=()=>dialog.close();
  const link=document.createElement('button');
  link.type='button';
  link.textContent=tr('Compartir enlace o QR');
  link.onclick=()=>{dialog.close();share.click();};
  dialog.append(title,intro,list,status,link,close);
  document.body.append(dialog);
  const rows=[];
  refreshInvites=()=>rows.forEach(mark=>mark());
  dialog.addEventListener('close',()=>{refreshInvites=null;dialog.remove();},{once:true});
  dialog.addEventListener('click',event=>{if(event.target===dialog){
   const bounds=dialog.getBoundingClientRect();
   if(event.clientX<bounds.left||event.clientX>bounds.right||event.clientY<bounds.top||event.clientY>bounds.bottom)dialog.close();
  }});
  dialog.showModal();
  try{
   status.textContent=tr('Cargando amigos…');
   const friends=await client.api('/friends');
   status.textContent=friends.length?'':tr('Añade amigos desde tu perfil en el lobby.');
   if(!dialog.open)return;
   for(const friend of friends){
    const row=document.createElement('li');
    const info=document.createElement('div');
    const name=document.createElement('strong');
    name.textContent=friend.name;
    info.append(name);
    if(friend.username){
     const handle=document.createElement('small');
     handle.textContent='@'+friend.username;
     info.append(handle);
    }
    const send=document.createElement('button');
    send.type='button';
    let sending=false,again;
    const mark=()=>{
     const seated=present.has(friend.id),invited=sent.has(friend.id);
     const wait=invited?(sentAt.get(friend.id)||0)+resendMs-Date.now():0;
     send.disabled=sending||seated||wait>0;
     send.textContent=sending?tr('Enviando…'):seated?tr('En la sala'):wait>0?tr('✓ Enviada'):invited?tr('Reenviar'):tr('Invitar');
     send.setAttribute('aria-label',wait>0?tr('Invitación enviada a ')+friend.name:seated||invited?send.textContent+' · '+friend.name:tr('Invitar a ')+friend.name);
     clearTimeout(again);
     if(wait>0)again=setTimeout(()=>{if(dialog.open)mark();},wait+50);
    };
    rows.push(mark);
    mark();
    send.onclick=()=>{
     const windowKey=sentRoom;
     sending=true;
     mark();
     socket.timeout(10000).emit('inviteFriend',{friend:friend.id},(error,result)=>{
      sending=false;
      if(result?.ok&&windowKey===sentRoom){sent.add(friend.id);sentAt.set(friend.id,Date.now());}
      status.textContent=result?.ok?tr('Invitación enviada a ')+friend.name+'.':result?.error||tr('No se pudo enviar la invitación.');
      mark();
     });
    };
    row.append(window.mobile.avatar(friend),info,send);
    list.append(row);
   }
  }catch(error){status.textContent=error.message;}
 };
}

function bindRoomCode(){
 for(const input of document.querySelectorAll('input[name=code], input#room-code, input#code')){
  input.classList.add('hab-room-input');
  input.autocapitalize='characters';input.spellcheck=false;input.autocomplete='off';
  const format=value=>value.replace(/[^a-z0-9]/gi,'').toUpperCase().slice(0,6);
  input.addEventListener('input',()=>{
   if(/^https?:/i.test(input.value))return;
   const value=format(input.value);
   if(value===input.value)return;
   const caret=format(input.value.slice(0,input.selectionStart)).length;
   input.value=value;
   input.setSelectionRange(caret,caret);
  });
  input.addEventListener('paste',event=>{
   const text=event.clipboardData?.getData('text')?.trim();
   if(!text)return;
   const code=window.mobile.parseInvite(text);
   if(code){event.preventDefault();input.value=code;}
  });
 }
 const code=document.querySelector('[data-room-code]');
 if(!code)return;
 code.setAttribute('aria-label',tr('Copiar código de sala'));
 const status=document.createElement('span');
 code.parentElement.classList.add('hab-code-anchor');
 status.className='hab-copy-status';
 status.setAttribute('role','status');
 code.after(status);
 let timer;
 code.addEventListener('click',async()=>{
  const text=code.textContent.trim();
  if(!/^[A-Z0-9]{6}$/.test(text))return;
  status.textContent=await window.mobile.copy(text)?tr('Código copiado'):tr('No se pudo copiar');
  clearTimeout(timer);
  timer=setTimeout(()=>{status.textContent='';},2200);
 });
}
