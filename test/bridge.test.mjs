import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {createMobileUpdates} from '../src/mobile-update.js';
import {createAppVersion} from '../src/app-version.js';
import {canonicalOrigin,sameService} from '../src/origins.js';
import {classicTitles} from '../src/game-titles.js';
import {reviewSocket} from '../src/review.js';
const src=new URL('../src/',import.meta.url);
const source=readFileSync(new URL('mobile-utils.js',src),'utf8').replace(/^import .*?;\n/gm,'').replace(/export function/g,'function')+'\n'+readFileSync(new URL('bridge.js',src),'utf8').replace(/^import .*?;\n/gm,'');
const games={frases:'https://have-a-bite.onrender.com/frases/',organos:'https://have-a-bite.onrender.com/organos/',simbolos:'https://have-a-bite.onrender.com/simbolos/',secuencia:'https://have-a-bite.onrender.com/secuencia/',stop:'https://have-a-bite.onrender.com/stop/'};
// Compartir abre primero la hoja con el QR; el botón de abajo lanza el menú del sistema.
const find=(node,name)=>node.className?.split?.(' ').includes(name)?node:node.children?.map(child=>find(child,name)).find(Boolean);
async function shareFrom(f,mobile=f.mobile){const pending=mobile.shareRoom('ABC234');const sheet=f.active();assert.ok(sheet&&find(sheet,'hab-share-qr'),'la hoja muestra el QR');await find(sheet,'hab-dialog-accept').onclick();return {pending,sheet};}
function emitter(){const handlers=new Map();return {on(name,fn){if(!handlers.has(name))handlers.set(name,[]);handlers.get(name).push(fn);},fire(name,...args){for(const fn of handlers.get(name)||[])fn(...args);}};}
function element(tag='div'){
 const events=emitter(),classes=new Set(),el={tagName:tag.toUpperCase(),children:[],dataset:{},style:{setProperty(key,value){this[key]=value}},clientWidth:390,isConnected:true,hidden:false,textContent:'',open:false,className:'',classList:{add(x){classes.add(x)},remove(x){classes.delete(x)},contains(x){return classes.has(x)}},append(...nodes){for(const n of nodes){n.parentElement=el;el.children.push(n);}},prepend(n){n.parentElement=el;el.children.unshift(n)},setAttribute(key,value){if(key==='open')el.open=true;el[key]=value},addEventListener:events.on,setPointerCapture(){},focus(){},matches(){return false},remove(){el.isConnected=false;if(el.parentElement)el.parentElement.children=el.parentElement.children.filter(x=>x!==el)},showModal(){el.open=true},close(value){el.returnValue=value;el.open=false;events.fire('close')},fire:events.fire};return el;
}
function setup(game,{rejectShare=false,ack=true,started=false,platform='android',reducedMotion=true,parentHost=null,legacyFrame=false,safeTop=0,ota,review=null}={}){
 const body=element('body'),html=element('html'),status=element('span'),docEvents=emitter(),winEvents=emitter(),storage=new Map(),session=new Map(),browserUrls=[],shares=[],emits=[],paths=[],appEvents={},barStyles=[];
 if(started)session.set('hab-started','1');if(legacyFrame)session.set(platform==='ios'?'hab-ios-no-frame':'hab-android-no-frame','1');
 const active=()=>body.children.find(e=>e.tagName==='DIALOG'&&e.open);
 const document={body,documentElement:html,readyState:'loading',visibilityState:'visible',activeElement:body,createElement:element,querySelector(q){return q==='[data-hab-connection]'?status:q==='dialog[open]'?active():q==='.hab-screen'?body.children.find(e=>e.className==='hab-screen'):null},querySelectorAll(q){const open=q==='dialog[open]'&&active();return open?[open]:[]},addEventListener:docEvents.on};
 const pathname=game?`/${game}/index.html`:'/index.html';
 const location={pathname,protocol:'https:',host:'localhost',href:`https://localhost${pathname}`,origin:'https://localhost',replace(url){paths.push(url)}};
 const navigator={onLine:true};
 const window={document,Event,GAME_URLS:games,HAB_INVITE_ORIGIN:'https://have-a-bite.onrender.com',HAB_NATIVE_INVITES:true,addEventListener:winEvents.on,dispatchEvent:e=>winEvents.fire(e.type)};
 window.parent=parentHost?{habIOSHost:parentHost}:window;
 const localStorage={getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)};const sessionStorage={getItem:k=>session.get(k)||null,setItem:(k,v)=>session.set(k,v)};
 const socketEvents=emitter(),manager=emitter();const socket={connected:false,io:manager,on:socketEvents.on,connect(){socket.connected=true;socketEvents.fire('connect');return socket},disconnect(){socket.connected=false;socketEvents.fire('disconnect');return socket},timeout(){return socket},emit(name,data,done){emits.push(name);done(null,{ok:ack});return socket}};
 const context={createAppVersion,registerPlugin:()=>({}),watchErrors(){},dressDoor(){},hideEntering(){},showEntering(){},icon: () => ({}), createWaitingRoom:()=>()=>{},dressSelect(){},openMenu(){},animateDetails(){},followKeyboard(){},markKeyboardUse(){},reviewData:()=>review,prepareReview(){},reviewSocket,canonicalOrigin,sameService,classicTitles,window,document,location,navigator,localStorage,sessionStorage,URL,Event,innerWidth:390,matchMedia:()=>({matches:reducedMotion}),getComputedStyle:()=>({getPropertyValue:key=>key==='padding-top'?`${safeTop}px`:'0px'}),performance,setTimeout,clearTimeout,requestAnimationFrame:fn=>setTimeout(fn,0),cancelAnimationFrame:clearTimeout,Capacitor:{isNativePlatform:()=>true,getPlatform:()=>platform,isPluginAvailable:()=>false},SystemBars:{setStyle:async value=>{barStyles.push(value.style)}},SystemBarsStyle:{Light:'LIGHT',Dark:'DARK'},SystemBarType:{StatusBar:'StatusBar'},App:{addListener:(name,fn)=>{appEvents[name]=fn;return Promise.resolve()},getLaunchUrl:()=>Promise.resolve(null),exitApp(){}},Browser:{open:async({url})=>{browserUrls.push(url)}},Share:{share:async data=>{shares.push(data);if(rejectShare)throw Error('Share canceled')}},SplashScreen:{hide:async()=>{}},qrImage:url=>'data:image/svg+xml,'+encodeURIComponent(url),Clipboard:{write:async()=>{}},io:()=>socket};
 if(ota){
  window.HAB_SERVER_ORIGIN='https://have-a-bite.onrender.com';
  window.HAB_MOBILE_BUILD={enabled:true,bundleId:'a'.repeat(64)};
  context.Capacitor.isPluginAvailable=()=>true;
  context.platformClient=()=>({get:()=>null,session:()=>null,rooms:()=>[]});
  context.createFeedback=()=>({});
  context.createInvitationBanner=()=>({show(){},dismiss(){}});
  context.listenForPush=()=>{};
  context.LiveUpdate=ota.plugin;
  context.createMobileUpdates=options=>createMobileUpdates({...options,request:ota.request});
 }
 vm.runInNewContext(source,context);return {mobile:window.mobile,socket,status,navigator,winEvents,socketEvents,manager,shares,emits,paths,appEvents,active,body,storage,session,docEvents,win:window,document,html,platform,barStyles,browserUrls};
}
for(const game of Object.keys(games))test(`bridge ${game}: conexión y menú nativo de invitación`,async()=>{
 const f=setup(game);if(game==='frases')f.storage.set('hab:adult','1');f.mobile.bindGame(f.mobile.connect(),()=>{});assert.equal(f.status.textContent,'En línea');assert.equal(f.status.dataset.status,'online');
 f.socket.connected=false;f.socketEvents.fire('disconnect','transport close');assert.equal(f.status.textContent,'En línea','un corte breve no se anuncia');await new Promise(resolve=>setTimeout(resolve,1300));assert.equal(f.status.textContent,'Reconectando…');f.navigator.onLine=false;f.winEvents.fire('offline');assert.equal(f.status.textContent,'Sin conexión');f.navigator.onLine=true;f.winEvents.fire('online');assert.equal(f.status.textContent,'En línea');
 const {pending,sheet}=await shareFrom(f);assert.equal(await pending,'shared');assert.equal(f.shares.length,1);assert.equal(new URL(f.shares[0].url).pathname,`/invite-${game}.html`);
 assert.equal(decodeURIComponent(find(sheet,'hab-share-qr').children[0].src.split(',')[1]),f.shares[0].url,'el QR lleva el mismo enlace');assert.equal(find(sheet,'hab-share-code').textContent,'ABC234');assert.equal(f.active(),undefined);
});
test('cancelar el menú de compartir no copia ni muestra otro diálogo: el QR sigue a la vista',async()=>{const f=setup('frases',{rejectShare:true});const {pending,sheet}=await shareFrom(f);assert.equal(f.shares.length,1);assert.equal(f.active(),sheet);find(sheet,'hab-share-close').onclick();assert.equal(await pending,undefined);assert.equal(f.active(),undefined);});
test('confirmación de salida: cancelar conserva la sesión y aceptar avisa al servidor',async()=>{
 const f=setup('organos');f.socket.connect();let cleared=false;
 const first=f.mobile.leaveToLobby(f.socket,true,'leave',()=>{cleared=true});assert.equal(f.active().children[1].textContent,'¿Salir del juego?');f.appEvents.backButton();await first;assert.equal(cleared,false);assert.deepEqual(f.emits,[]);
 const second=f.mobile.leaveToLobby(f.socket,true,'leave',()=>{cleared=true});f.active().children.at(-1).children[1].onclick();await second;assert.equal(cleared,true);assert.deepEqual(f.emits,['leave']);assert.equal(f.socket.connected,false);assert.equal(f.paths[0],'https://localhost/index.html');
});

test('al salir se puede guardar el sitio: no avisa al servidor de que se abandona ni olvida la sala',async()=>{
 const f=setup('organos',{ota:{plugin:{},request:async()=>null}});f.socket.connect();let cleared=false;
 const leaving=f.mobile.leaveToLobby(f.socket,true,'leave',()=>{cleared=true});
 const [stay,later,leave]=f.active().children.at(-1).children;
 assert.equal(stay.textContent,'Seguir jugando');assert.match(leave.textContent,/^Abandonar/);
 later.onclick();await leaving;
 assert.equal(cleared,false);assert.deepEqual(f.emits,[]);assert.equal(f.socket.connected,false);assert.equal(f.paths[0],'https://localhost/index.html');
});

test('la capa de transición nunca muestra el logotipo central',()=>{
 const f=setup('frases');const layer=f.body.children.find(e=>e.className==='hab-underlay');assert.ok(layer);assert.equal(layer.children.length,0);assert.equal(layer.hidden,true);
});
test('volver al lobby no reproduce la animación de arranque',()=>{
 const f=setup(null,{started:true});f.docEvents.fire('DOMContentLoaded');assert.equal(f.body.children.some(e=>e.className==='hab-splash'),false);
});
test('la navegación interna conserva la marca de arranque',()=>{
 const f=setup('frases');f.mobile.lobby();assert.equal(f.session.get('hab-started'),'1');assert.equal(f.paths[0],'https://localhost/index.html');
});
test('la barra nativa aplica la zona segura superior una sola vez',()=>{
 const css=readFileSync(new URL('mobile.css',src),'utf8');const screen=css.match(/\.hab-screen\{([^}]+)\}/g).find(rule=>rule.includes('position:fixed'));assert.match(screen,/padding:0 env\(safe-area-inset-right/);assert.match(css,/html\.hab-native \.hab-screen>header\{[^}]*top:0;[^}]*padding-block:calc\(5px \+ env\(safe-area-inset-top,0px\)\) 5px/);assert.match(css,/html\.hab-native \.hab-screen>header::before\{content:none\}/);
});

function embedGame(lobby,game,options={}){
 const host=lobby.win.habIOSHost;
 lobby.mobile.navigate(`https://localhost/${game}/index.html`);
 const frame=lobby.body.children.find(e=>e.className==='hab-game-frame'&&e.style.visibility==='hidden');
 assert.ok(frame);
 if(options.onAnimate)frame.animate=options.onAnimate;
 const child=setup(game,{platform:lobby.platform,parentHost:host,...options});
 frame.contentWindow=child.win;
 child.mobile.bindGame(child.mobile.connect(),()=>{});
 child.win.returnToLobby=()=>child.mobile.leaveToLobby(child.socket,child.mobile.hasSession(),'leave',()=>child.storage.delete(game==='stop'?'altoSession':`${game}-session`));
 child.docEvents.fire('DOMContentLoaded');
 assert.equal(frame.style.visibility,'visible');
 return {frame,child,host};
}
test('iOS aplica el paquete preparado cuando se cierra la sala y el lobby vuelve a estar visible',async()=>{
 const started=Promise.withResolvers(), download=Promise.withResolvers(), staged=Promise.withResolvers();
 const bundleId='b'.repeat(64), lifecycle=[];
 const ota={
  request:async()=>({ok:true,json:async()=>({version:1,bundleId,checksum:'c'.repeat(64),signature:'d'.repeat(342)+'=='})}),
  plugin:{
   ready:async()=>{lifecycle.push('ready')},
   getNextBundle:async()=>({bundleId:null}), getBundles:async()=>({bundleIds:[]}), getBlockedBundles:async()=>({bundleIds:[]}),
   downloadBundle:async()=>{started.resolve();await download.promise},
   setNextBundle:async()=>{lifecycle.push('staged');staged.resolve()},
   reload:async()=>{lifecycle.push('reload')}
  }
 };
 const lobby=setup(null,{platform:'ios',started:true,ota});
 lobby.mobile.readyLobby();
 await started.promise;
 const {child,frame}=embedGame(lobby,'secuencia');
 download.resolve();
 await staged.promise;
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(lifecycle,['ready','staged']);
 lobby.appEvents.appStateChange({isActive:false});
 await child.win.returnToLobby();
 assert.equal(frame.isConnected,false);
 assert.deepEqual(lifecycle,['ready','staged']);
 lobby.appEvents.appStateChange({isActive:true});
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(lifecycle,['ready','staged','reload']);
 assert.deepEqual(lobby.paths,[]);
});

for(const platform of ['ios','android']){
test(`${platform} conserva el lobby real al abrir y cerrar los cinco juegos`,async()=>{
 const lobby=setup(null,{platform,started:true});
 const screen=lobby.body.children.find(e=>e.className==='hab-screen');
 const edge=lobby.body.children.find(e=>e.className==='hab-edge');
 for(const game of Object.keys(games)){
  const {frame,child,host}=embedGame(lobby,game);
  assert.equal(host.current,child.mobile);assert.equal(screen.inert,true);assert.equal(edge.hidden,false);
  assert.equal(child.body.children.some(e=>e.className==='hab-splash'),false);
  assert.equal(child.body.children.some(e=>e.className==='hab-edge'),false);
  await child.win.returnToLobby();
  assert.equal(frame.isConnected,false);assert.equal(screen.inert,false);assert.equal(edge.hidden,true);
  assert.equal(host.current,null);assert.deepEqual(lobby.paths,[]);assert.deepEqual(child.paths,[]);
  assert.equal(lobby.body.children.find(e=>e.className==='hab-screen'),screen);
 }
});
test(`${platform} reenvía compartir y reconexión desde el marco al componente nativo principal`,async()=>{
 const lobby=setup(null,{platform,started:true});const {child}=embedGame(lobby,'secuencia');
 assert.equal(child.appEvents.appUrlOpen,undefined);assert.equal(child.appEvents.appStateChange,undefined);
 await (await shareFrom(child,child.mobile)).pending;assert.equal(lobby.shares.length,1);assert.equal(child.shares.length,0);
 child.socket.disconnect();lobby.appEvents.appStateChange({isActive:true});assert.equal(child.socket.connected,true);
 await child.win.returnToLobby();
});
test(`${platform} abre y cierra por pulsación sin animar el marco, incluso con movimiento activado`,async()=>{
 const lobby=setup(null,{platform,started:true,reducedMotion:false});
 const animations=[];
 const {frame,child,host}=embedGame(lobby,'simbolos',{
  reducedMotion:false,
  onAnimate:frames=>{animations.push(frames);return {finished:Promise.resolve(),cancel(){}};}
 });
 assert.equal(host.pending,false);
 assert.equal(frame.style.transform||'','');
 await child.win.returnToLobby();
 assert.equal(frame.isConnected,false);
 assert.deepEqual(animations,[]);
 assert.deepEqual(lobby.paths,[]);
});
test(`${platform} desliza el marco desde el lobby real y cancela o confirma sin recargar`,async()=>{
 const lobby=setup(null,{platform,started:true,reducedMotion:false});const {frame,child}=embedGame(lobby,'simbolos');
 const edge=lobby.body.children.find(e=>e.className==='hab-edge');
 const pointer=(x,y=150)=>({isPrimary:true,button:0,pointerId:1,clientX:x,clientY:y});
 edge.fire('pointerdown',pointer(8));edge.fire('pointermove',pointer(39));await new Promise(r=>setTimeout(r,5));
 assert.equal(frame.style.transform,'translate3d(31px,0,0)');
 edge.fire('pointercancel',pointer(39));await new Promise(r=>setTimeout(r,5));assert.equal(frame.style.transform,'');assert.equal(frame.isConnected,true);
 edge.fire('pointerdown',pointer(8));edge.fire('pointermove',pointer(210));edge.fire('pointerup',pointer(210));await new Promise(r=>setTimeout(r,5));
 assert.equal(frame.isConnected,false);assert.equal(child.socket.connected,false);assert.deepEqual(lobby.paths,[]);
});
test(`${platform} vuelve deslizando aunque el pulgar haga un arco o el teclado siga abierto`,async()=>{
 const lobby=setup(null,{platform,started:true,reducedMotion:false});const {frame,child}=embedGame(lobby,'simbolos');
 const edge=lobby.body.children.find(e=>e.className==='hab-edge');
 let typing=true;child.document.activeElement={matches:selector=>selector.includes('input'),blur(){typing=false;child.document.activeElement=null;}};
 const pointer=(x,y=150)=>({isPrimary:true,button:0,pointerId:1,clientX:x,clientY:y});
 edge.fire('pointerdown',pointer(18));edge.fire('pointermove',pointer(30,160));edge.fire('pointermove',pointer(120,195));edge.fire('pointermove',pointer(180,220));edge.fire('pointerup',pointer(180,220));await new Promise(r=>setTimeout(r,5));
 assert.equal(typing,false);assert.equal(frame.isConnected,false);
});
test(`${platform} cancelar la salida de una sala conserva marco, sesión y WebSocket`,async()=>{
 const lobby=setup(null,{platform,started:true});const {frame,child}=embedGame(lobby,'organos');
 child.storage.set('organos-session',JSON.stringify({code:'ABC234',token:'t'}));
 const leaving=child.win.returnToLobby();assert.equal(child.active().children[1].textContent,'¿Salir del juego?');
 child.active().children.at(-1).children[0].onclick();await leaving;
 assert.equal(frame.isConnected,true);assert.equal(child.socket.connected,true);assert.equal(child.mobile.hasSession(),true);assert.deepEqual(child.emits,[]);
 const confirm=child.win.returnToLobby();child.active().children.at(-1).children[1].onclick();await confirm;
 assert.equal(frame.isConnected,false);assert.equal(child.mobile.hasSession(),false);assert.deepEqual(child.emits,['leave']);assert.deepEqual(lobby.paths,[]);
});
}
test('iOS limita desplazamiento nativo al contenido, sin sumar dos zonas seguras',()=>{
 const config=JSON.parse(readFileSync(new URL('../capacitor.config.json',import.meta.url),'utf8'));
 assert.equal(config.ios.scrollEnabled,false);assert.equal(config.ios.contentInset,'never');
 const css=readFileSync(new URL('mobile.css',src),'utf8');
 assert.match(css,/html\.hab-ios \.hab-screen\{[^}]*overflow:hidden/);
 assert.match(css,/html\.hab-ios \.hab-screen>header\{[^}]*position:relative;flex:0 0 auto/);
 assert.match(css,/html\.hab-ios \.hab-screen>main\{[^}]*overflow-y:auto;overscroll-behavior:none/);
});

for(const platform of ['ios','android']){
test(`${platform} recibe una invitación mientras un juego está abierto sin sustituir el lobby`,async()=>{
 const lobby=setup(null,{platform,started:true});const {frame,child,host}=embedGame(lobby,'secuencia');
 const url='https://have-a-bite.onrender.com/invite-virus.html?room=ABC234';
 assert.equal(await lobby.mobile.routeInvitation(url),true);
 const next=lobby.body.children.find(e=>e.className==='hab-game-frame'&&e!==frame);assert.ok(next);assert.equal(new URL(next.src).searchParams.get('room'),'ABC234');assert.equal(frame.isConnected,true);
 const organos=setup('organos',{platform,parentHost:host});next.contentWindow=organos.win;organos.mobile.bindGame(organos.socket,()=>{});organos.docEvents.fire('DOMContentLoaded');
 assert.equal(frame.isConnected,false);assert.equal(host.current,organos.mobile);assert.deepEqual(lobby.paths,[]);await organos.mobile.leaveToLobby(organos.socket,false,'leave',()=>{});
});
test(`${platform} conserva un modo compatible sin transición oscura si el marco no está disponible`,()=>{
 const lobby=setup(null,{platform,started:true,legacyFrame:true});assert.equal(lobby.win.habIOSHost,undefined);
 lobby.mobile.navigate('https://localhost/frases/index.html');assert.deepEqual(lobby.paths,['https://localhost/frases/index.html']);assert.equal(lobby.body.children.some(e=>e.className==='hab-game-frame'),false);
});
}

test('Android: botón de sistema vuelve al lobby persistente',async()=>{
 const lobby=setup(null,{platform:'android',started:true});const {frame,child}=embedGame(lobby,'frases');
 lobby.appEvents.backButton();await new Promise(r=>setTimeout(r,5));
 assert.equal(frame.isConnected,false);assert.equal(child.socket.connected,false);assert.deepEqual(lobby.paths,[]);
});

test('Android ajusta el contraste de la barra de estado al juego y al regresar',async()=>{const lobby=setup(null,{platform:'android',started:true,safeTop:24});assert.equal(lobby.barStyles.at(-1),'DARK','la cabecera del lobby es oscura: iconos claros');const {child}=embedGame(lobby,'stop');assert.equal(lobby.barStyles.at(-1),'LIGHT');await child.win.returnToLobby();assert.equal(lobby.barStyles.at(-1),'DARK');});
test('la cabecera del lobby iOS ocupa el ancho completo sin márgenes automáticos',()=>{const css=readFileSync(new URL('mobile.css',src),'utf8');assert.match(css,/html\.hab-ios body\[data-screen=lobby\] \.hab-screen>header\{width:100%;max-width:none;align-self:stretch;margin:0;/);});

test('Android mantiene iconos claros cuando el WebView no ocupa la barra nativa',async()=>{const lobby=setup(null,{platform:'android',started:true});const {child}=embedGame(lobby,'stop');assert.equal(lobby.barStyles.at(-1),'DARK');await child.win.returnToLobby();assert.equal(lobby.barStyles.at(-1),'DARK');});
test('iOS no recibe cambios de estilo de barra de estado',async()=>{const lobby=setup(null,{platform:'ios',started:true,safeTop:47});const {child}=embedGame(lobby,'stop');await child.win.returnToLobby();assert.deepEqual(lobby.barStyles,[]);});

test('el juego +18 pide confirmar la mayoría de edad antes de conectar y vuelve al lobby si se rechaza',async()=>{
 const accepted=setup('frases');accepted.mobile.bindGame(accepted.mobile.connect(),()=>{});
 assert.equal(accepted.socket.connected,false);
 const gate=accepted.active();assert.ok(gate,'debe mostrarse el aviso de edad');
 gate.close('accept');await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(accepted.socket.connected,true);assert.equal(accepted.storage.get('hab:adult'),'1');
 const declined=setup('frases');declined.mobile.bindGame(declined.mobile.connect(),()=>{});
 declined.active().close('cancel');await new Promise(resolve=>setTimeout(resolve,0));
 assert.equal(declined.socket.connected,false);
});

for (const platform of ['android', 'ios']) {
 test(`${platform} abre la sala desde el navegador y el juego sin sala desde HTTPS`, () => {
  for (const [url, suffix] of [['haveabite://open/organos/?room=abc234','?room=ABC234'],
   ['https://haveabiteplay.com/organos/', '']]) {
   const lobby = setup(null, { platform, started:true });
   lobby.appEvents.appUrlOpen({url});
   const frame = lobby.body.children.find(e => e.className === 'hab-game-frame');
   assert.equal(frame?.src, 'https://localhost/organos/index.html' + suffix);
   frame.fire('load');
  }
 });
}

test('Android mantiene los enlaces de la app en el paquete local, incluso desde una configuración anterior', async () => {
 const old = 'https://have-a-bite-cross-platform.onrender.com';
 const site = 'https://haveabiteplay.com';
 for (const origin of [old,site,'https://have-a-bite.enzonic.dev','https://have-a-bite.onrender.com']) {
  for (const source of ['open','navigate','click','appUrlOpen']) {
   const lobby=setup(null,{platform:'android',started:true,legacyFrame:true});
   const url=origin+'/invite-virus.html?room=abc234';
   if(source==='open')await lobby.mobile.open(url);
   if(source==='navigate')lobby.mobile.navigate(url);
   if(source==='appUrlOpen')lobby.appEvents.appUrlOpen({url});
   if(source==='click'){
    let stopped=false;
    const link={href:url,target:'_blank',hasAttribute:()=>false};
    lobby.docEvents.fire('click',{target:{closest:()=>link},preventDefault:()=>{stopped=true;}});
    assert.ok(stopped);
   }
   assert.deepEqual(lobby.paths,['https://localhost/organos/index.html?room=ABC234']);
   assert.deepEqual(lobby.browserUrls,[]);
  }
 }
 const lobby=setup(null,{platform:'android',started:true});
 await lobby.mobile.open(old+'/');
 await lobby.mobile.open(site+'/index.html');
 assert.deepEqual(lobby.paths,[]);
 assert.deepEqual(lobby.browserUrls,[]);
 const external='https://accounts.google.com/o/oauth2/v2/auth';
 await lobby.mobile.open(external);
 assert.deepEqual(lobby.browserUrls,[external]);
 lobby.mobile.navigate('https://haveabiteplay.com.example/organos/');
 assert.deepEqual(lobby.paths,[]);
 assert.ok(!lobby.win.habIOSHost.pending);
});

test('la OTA de Android usa el servidor canónico sin abrir el navegador ni navegar fuera de localhost',async()=>{
 const requests=[];
 const ota={
  request:async(url,options)=>{
   requests.push([url.href,options.redirect]);
   return {ok:true,json:async()=>({bundleId:'a'.repeat(64)})};
  },
  plugin:{ready:async()=>{}}
 };
 const lobby=setup(null,{platform:'android',started:true,ota});
 lobby.mobile.readyLobby();
 await new Promise(resolve=>setImmediate(resolve));
 assert.deepEqual(requests,[['https://haveabiteplay.com/mobile-updates/v1/manifest.json','error']]);
 assert.deepEqual(lobby.paths,[]);
 assert.deepEqual(lobby.browserUrls,[]);
});

test('la revisión de un reporte pinta la mesa guardada sin conectarse ni guardar nada',async()=>{
 const state={code:'ABC234',players:[{id:'a',name:'Lola'}]},f=setup('stop',{review:{state,at:1}}),seen=[];
 const socket=f.mobile.connect();
 socket.on('state',value=>seen.push(value));
 f.mobile.bindGame(socket,()=>{});
 assert.equal(seen.length,0,'el juego termina de cargar antes de recibir la mesa');
 await new Promise(resolve=>setTimeout(resolve,5));
 assert.deepEqual(seen,[{match:'review',...state}]);
 f.mobile.saveRoom?.({code:'ABC234',token:'x'});
 assert.equal(f.storage.size,0);
 assert.deepEqual(f.emits,[]);
 assert.equal(f.socket.connected,false);
});

test('al volver de Google, la app recibe el código de su enlace y no navega a ningún sitio',()=>{
 const f=setup(''),seen=[];
 f.win.dispatchEvent=event=>{if(event.type==='hab-auth-return')seen.push(event.code);};
 f.appEvents.appUrlOpen({url:'haveabite://open/auth/google?code=123456'});
 f.appEvents.appUrlOpen({url:'haveabite://open/auth/google'});
 f.appEvents.appUrlOpen({url:'haveabite://open/auth/google?code=123456&x=1'});
 assert.deepEqual(seen,['123456',null]);
});
