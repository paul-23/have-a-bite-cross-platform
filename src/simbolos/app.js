const tr = window.habLocale.t;
const icons=['⭐','🌙','☀️','⚡','🔥','❄️','🌈','☁️','🍎','🍌','🍉','🍇','🍓','🍍','🥑','🍋','🍒','🥕','🍄','🌵','🌻','🌷','🐶','🐱','🐭','🐸','🦋','🐝','🐙','🐢','🐬','🦀','🦉','🐧','🦊','🐼','🎈','🎁','🎸','🎺','🎲','🎯','⚽','🏀','🚗','🚀','🚲','🚁','⛵','⏰','🔑','💡','🎩','👑','💎','🧲','🧩'];
const socket=window.mobile.connect(),$=id=>document.getElementById(id);$('trophy').append(window.mobile.icon('trophy'));let state=null,session=null,toastTimer,blocked=0;
session=window.mobile.savedRoom();
function toast(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,2200)}
function reset(){session=null;window.mobile.saveRoom(null);state=null;$('home').hidden=false;$('room').hidden=true;window.mobile.clearRoomQuery();$('create').hidden=false;$('join').elements.code.readOnly=false}
function send(event,data={},done){if(!socket.connected)return toast(tr('Reconectando…'));socket.timeout(5000).emit(event,data,(err,res)=>{if(err)return toast(tr('Sin respuesta del servidor.'));if(!res?.ok){if(event==='resume')reset();return toast(res?.error||'Error')}done?.(res)})}
function enter(res){session={code:res.code,token:res.token};window.mobile.saveRoom(session)}
window.mobile.bindResume(socket,'resume',enter,reset,toast);socket.on('disconnect',reason=>{if(state && reason!=='io client disconnect')window.mobile.whenDown(socket, () => toast(tr('Conexión perdida. Reconectando…')));});socket.on('closed',m=>{reset();toast(m)});
const invite=new URLSearchParams(location.search).get('room');if(invite){$('join').elements.code.value=invite.toUpperCase();$('create').hidden=true;$('join').elements.code.readOnly=true}
for(const event of ['create','join'])$(event).onsubmit=e=>{e.preventDefault();window.mobile.enterRoom(socket,event,Object.fromEntries(new FormData(e.target)),enter,toast)};
$('share').onclick=()=>window.mobile.shareRoom(state?.code);
$('leave').onclick=async()=>{if(await window.mobile.confirmExit(false))send('leave',{},reset)};$('start').onclick=()=>send('start');$('restart').onclick=()=>send('restart');
function draw(id,card){const el=$(id);if(!card){el.replaceChildren();delete el.dataset.card;return}if(el.dataset.card===String(card.id))return;el.dataset.card=card.id;el.replaceChildren();for(const s of card.symbols){const b=document.createElement('button');b.className='symbol';b.type='button';b.textContent=icons[s.symbol];b.setAttribute('aria-label',icons[s.symbol]);b.style.cssText=`left:${s.x}%;top:${s.y}%;--size:${s.size}%;--n:${s.size};--angle:${s.angle}deg`;b.onclick=()=>{if(!state?.mine||Date.now()<blocked)return;blocked=Date.now()+150;send('hit',{rev:state.rev,card:state.mine.id,symbol:s.symbol})};el.append(b)}el.classList.remove('enter');void el.offsetWidth;el.classList.add('enter')}
socket.on('state',s=>{const prev=state;state=s;$('home').hidden=true;$('room').hidden=false;$('code').textContent=s.code;for(const phase of ['lobby','play','finished'])$(phase).hidden=s.phase!==phase;$('players').replaceChildren();for(const p of [...s.players].sort((a,b)=>b.score-a.score)){const d=document.createElement('div');d.className='player'+(p.id===s.me?' me':'');const n=document.createElement('strong');n.textContent=(!p.profile&&p.avatar?p.avatar+' ':'')+p.name+(p.id===s.host?' ★':'');const detail=document.createElement('small');detail.textContent=p.online?`${p.score}${tr(" puntos · ")}${p.left}${tr(" cartas")}`:tr('Reconectando…');if(p.profile){
  const info=document.createElement('div');
  info.append(n,detail);
  d.classList.add('with-avatar');
  d.append(window.mobile.avatar(p.profile),info);
}else d.append(n,detail);
$('players').append(d)}$('start').hidden=s.host!==s.me;$('start').disabled=s.players.length<2||s.players.some(p=>!p.online);$('waiting').textContent=`${s.players.length}/8${tr(" jugadores")}`;if(s.phase==='play'){if(prev?.phase!=='play'){delete $('central').dataset.card;delete $('mine').dataset.card}draw('central',s.central);draw('mine',s.mine);$('left').textContent=`· ${s.mine?s.players.find(p=>p.id===s.me).left:0}`;$('status').textContent=s.last?`${s.last.name}${tr(" acertó ")}${icons[s.last.symbol]}${tr(" · ¡Busca otra!")}`:tr('¡Encuentra el símbolo común!')}if(s.phase==='finished'){$('trophy').hidden=!!s.matchClosed;$('winner').textContent=s.matchClosed?tr('Partida cerrada'):(s.players.find(p=>p.id===s.winner)?.name||tr('Jugador'))+tr(' gana');$('results').textContent=[...s.players].sort((a,b)=>b.score-a.score).map(p=>`${p.name}: ${p.score}${tr(" puntos")}`).join(' · ');$('restart').hidden=s.host!==s.me}});

window.returnToLobby=()=>window.mobile.leaveToLobby(socket,session,'leave',()=>{window.mobile.saveRoom(null)});
window.mobile.bindGame(socket,window.returnToLobby);
