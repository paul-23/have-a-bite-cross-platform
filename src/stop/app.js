const tr = window.habLocale.t;
const words=window.StopWords;
// Tocar cualquier parte de la casilla lleva a escribir en ella.
document.addEventListener('pointerdown',e=>{const box=e.target.closest?.('.answer');if(box&&e.target.tagName!=='INPUT'){e.preventDefault();box.querySelector('input').focus()}});
const $=s=>document.querySelector(s),socket=window.mobile.connect(),escapeHtml=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const invite=new URL(location.href).searchParams.get('room')?.toUpperCase()||'';let state=null,view='',draft=[],unsent=false,closeTimer,reject=new Set(),categories=[],offset=0,toastTimer,session=null;
session=window.mobile.savedRoom();
if(invite){$('#join input[name=code]').value=invite;$('#codeLabel').hidden=true;$('#create').hidden=true;$('#join h2').textContent=`${tr("Únete a ")}${invite}`;if(session?.code!==invite)session=null}
categories=window.STOP_CATEGORIES;
function notify(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,3500)}
function request(event,data={}){return new Promise((resolve,reject)=>{if(!socket.connected)return reject(Error(tr('Sin conexión.')));socket.timeout(5000).emit(event,data,(err,result)=>err||!result?.ok?reject(Error(err?tr('No se recibió respuesta.'):result.error)):resolve(result))})}
function act(event,data={}){return request(event,data).catch(e=>{notify(e.message);return null})}
function save(s){session=s;window.mobile.saveRoom(s)}
function reset(){save(null);state=null;view='';unsent=false;$('#home').hidden=false;$('#room').hidden=true;window.mobile.clearRoomQuery();$('#codeLabel').hidden=false;$('#create').hidden=false;$('#join h2').textContent=tr('Únete a la mesa')}
window.mobile.bindResume(socket,'resume',r=>{save({code:r.code,token:r.token});if(state?.phase==='write'){updateDraft();flush()}},reset,notify);
socket.on('disconnect',()=>{if(state?.phase==='write')updateDraft()});socket.on('roomClosed',m=>{reset();notify(m)});
for (const event of ['create','join']) $('#'+event).addEventListener('submit', e => {
  e.preventDefault();
  window.mobile.enterRoom(socket, event, Object.fromEntries(new FormData(e.target)),
    r => save({ code: r.code, token: r.token }), notify);
});
$('#leave').onclick=async()=>{if(await window.mobile.confirmExit(false)&&await act('leave'))reset()};$('#share').onclick=()=>window.mobile.shareRoom(state?.code);
socket.on('state',s=>{offset=s.serverNow-Date.now();state=s;$('#home').hidden=true;$('#room').hidden=false;render()});
const host=()=>state.host===state.me, name=id=>state.players.find(p=>p.id===id)?.name||tr('Jugador');
function button(text,event,cls='primary'){return `<button class="${cls}" data-action="${event}">${text}</button>`}
function banner(title){
  const timed=state.phase==='write'&&state.deadline;
  const caption=timed?'<div class="progress"><i id="bar"></i></div>':`<small>${state.phase==='write'?tr('Sin límite de tiempo'):tr('Hasta que todos confirmen')}</small>`;
  return `<div class="round-banner"><div class="letter">${escapeHtml(state.letter)}</div><div><small>${tr("RONDA ")}${state.round} / ${state.settings.rounds}</small><h2>${title}</h2>${caption}</div>${timed?'<div class="time" id="clock">—</div>':''}</div>`;
}
const stepper=(id,label,min,max,step,value,on)=>{const off=on?'':'disabled';return `<div class="rule"><label for="${id}">${label}</label><div class="stepper"><button type="button" data-step="-${step}" data-for="${id}" aria-label="${tr('Menos')}" ${off}>−</button><input id="${id}" type="number" inputmode="numeric" min="${min}" max="${max}" value="${value}" ${off}><button type="button" data-step="${step}" data-for="${id}" aria-label="${tr('Más')}" ${off}>+</button></div></div>`};
const toggle=(id,label,on)=>`<label class="rule">${label}<input id="${id}" type="checkbox" role="switch" ${on?'checked':''} ${host()?'':'disabled'}></label>`;
function render(){const s=state;$('#code').textContent=s.code;
  $('#players').replaceChildren(...s.players.map(p => {
    const row = document.createElement('div');
    row.className = p.online ? 'player' : 'player offline';
    const dot = document.createElement('i');
    dot.className = 'dot';
    row.append(dot);
    if (p.profile) row.append(window.mobile.avatar(p.profile));
    const name = document.createElement('span');
    name.textContent = (!p.profile && p.avatar ? p.avatar + ' ' : '') + p.name +
      (p.id === s.me ? tr(' (tú)') : '') + (p.id === s.host ? ' ♛' : '');
    const score = document.createElement('b');
    score.textContent = s.phase === 'write' ? `${p.filled}/${s.settings.categories.length}` :
      s.phase === 'review' ? (p.ready ? '✓' : '…') : p.score + ' pts';
    row.append(name, score);
    return row;
  }));
  const key=`${s.code}:${s.phase}:${s.round}`;const changed=view!==key;const content=$('#content');if(changed){view=key;content.classList.remove('reveal');void content.offsetWidth;content.classList.add('reveal')}
if(s.phase==='lobby'){if(!changed&&content.contains(document.activeElement)&&document.activeElement.name==='category')return;const cats=[...new Set([...(s.categoryOptions || categories),...s.settings.categories])];content.innerHTML=`<div class="panel rules"><h2>${tr("Las reglas de tu mesa")}</h2>${stepper('rounds',tr("Rondas"),1,15,1,s.settings.rounds,host())}${stepper('seconds',tr("Segundos por ronda"),20,180,10,s.settings.seconds,host()&&s.settings.timed!==false)}${toggle('untimed',tr(" Sin límite de tiempo al escribir"),s.settings.timed===false)}${toggle('bonus',tr(" 20 puntos si eres el único con respuesta válida"),s.settings.bonus)}<h3>${tr("Categorías · ")}${s.settings.categories.length}/12</h3><div class="chips">${cats.map(c=>`<button class="chip ${s.settings.categories.includes(c)?'on':''}" data-cat="${escapeHtml(c)}" ${host()?'':'disabled'}>${s.settings.categories.includes(c)?'✓ ':''}${escapeHtml(c)}</button>`).join('')}</div>${host()?`<form id="custom"><input name="category" maxlength="40" placeholder="${tr('Tu propia categoría')}" required><button class="outline">${tr("Añadir")}</button></form>`:''}<div class="actionbar">${host()?button(tr('Empezar partida ↗'),'start'):''}</div></div>`;if(host()){for(const step of content.querySelectorAll('[data-step]'))step.onclick=()=>{const field=$('#'+step.dataset.for);field.value=Math.min(field.max,Math.max(field.min,Number(field.value)+Number(step.dataset.step)));field.onchange()};for(const id of ['rounds','seconds','untimed','bonus'])$('#'+id).onchange=()=>act('configure',{rounds:Number($('#rounds').value),seconds:Number($('#seconds').value),timed:!$('#untimed').checked,bonus:$('#bonus').checked});$('#custom').onsubmit=e=>{e.preventDefault();const c=e.target.category.value.trim();if(c)act('configure',{categories:[...s.settings.categories,c]})}}}
else if(s.phase==='write'){if(changed){draft=[...s.answers];unsent=false;clearTimeout(closeTimer);if(s.deadline)closeTimer=setTimeout(flush,Math.max(0,s.deadline-s.serverNow-250));content.innerHTML=banner(tr('¡A escribir!'))+`<div class="answers">${s.settings.categories.map((c,i)=>`<div class="answer"><label for="a${i}">${escapeHtml(c)}</label><input id="a${i}" data-index="${i}" maxlength="60" autocomplete="off" autocorrect="off" spellcheck="false" enterkeyhint="next" aria-describedby="h${i}" placeholder="${escapeHtml(s.letter)}…" value="${escapeHtml(draft[i])}"><small id="h${i}" class="hint"></small></div>`).join('')}</div><div class="actionbar"><span id="filled" class="muted"></span><button id="stop" class="primary stop">${tr("✋ ¡ALTO EL LÁPIZ!")}</button></div>`;content.querySelectorAll('[data-index]').forEach(input=>{input.oninput=()=>{const i=Number(input.dataset.index);draft[i]=input.value;unsent=true;updateDraft();flushSoon()};input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();focusNext(Number(input.dataset.index))}}});$('#stop').onclick=async()=>{const round=s.round;clearTimeout(flushTimer);unsent=false;
// ¡Alto! lleva todas las respuestas: lo que se ve en pantalla es lo que se revisa.
if(state?.phase==='write'&&state.round===round&&!await act('stop',{round,answers:[...draft]})&&state?.phase==='write')unsent=true}}updateDraft()}
else if(s.phase==='review'){if(changed){reject=new Set(s.rejected);clearTimeout(closeTimer);if(unsent)flush()}content.innerHTML=banner(tr('Revisad las respuestas'))+`<p class="muted">${s.stopper?escapeHtml(s.stopper)+tr(' ha dicho ¡alto! · '):''}${tr("Marca las palabras que no encajan. La mayoría de los otros jugadores decide.")}</p><div class="review-grid">${groups(s.entries,false)}</div><div class="actionbar"><span class="muted">${s.players.filter(p=>p.ready).length}/${s.players.length}${tr(" han confirmado")}</span><button id="confirm" class="primary" ${s.voted?'disabled':''}>${s.voted?tr('Revisión enviada ✓'):tr('Confirmar revisión')}</button></div>`;$('#confirm').onclick=()=>act('vote',{round:s.round,reject:[...reject]});
  if (s.voted && s.reviewAfter && s.players.filter(p => p.ready).length * 2 >= s.players.length) {
    const close = document.createElement('button');
    close.id = 'close-review';
    close.className = 'outline';
    close.hidden = true;
    close.textContent = tr('Cerrar con los votos recibidos');
    close.onclick = () => act('closeReview', {round:s.round});
    content.append(close);
  }
}
else{content.innerHTML=`<div class="panel"><small>${s.phase==='finished'?tr('FIN DE LA PARTIDA'):`${tr("RESULTADOS · RONDA ")}${s.round}`}</small><h2>${s.phase==='finished'?(s.matchClosed?tr('Partida cerrada'):tr('¡Tenemos resultado!')):tr('¡Tiempo de sumar!')}</h2><div class="ranking">${[...s.players].sort((a,b)=>b.score-a.score).map((p,i)=>`<div class="rank"><b>${i+1}.</b><span>${escapeHtml(p.avatar?p.avatar+' '+p.name:p.name)}</span><strong>${p.score} pts</strong></div>`).join('')}</div><div class="review-grid">${groups(s.results,true)}</div><div class="actionbar">${host()?button(s.phase==='finished'?tr('Volver a jugar ↗'):tr('Siguiente letra ↗'),s.phase==='finished'?'restart':'next',s.phase==='finished'?'primary hab-own-again':'primary'):`<span class="muted">${tr("Esperando al anfitrión.")}</span>`}</div></div>`}updateClock()}
function groups(entries,results){return state.settings.categories.map((c,i)=>`<section class="review-group"><h3>${escapeHtml(c)}</h3>${entries.filter(e=>e.index===i).map(e=>`<div class="entry"><div><small>${escapeHtml(name(e.player))}</small><b class="${e.valid?'':'invalid'}">${escapeHtml(e.text||'—')}</b>${note(e,results)}</div>${results?`<span class="score">+${e.points}</span>`:e.valid&&e.player!==state.me?`<button class="outline ${reject.has(e.id)?'rejected':''}" data-reject="${e.id}" ${state.voted?'disabled':''}>${reject.has(e.id)?tr('Impugnada'):tr('No vale')}</button>`:''}</div>`).join('')}</section>`).join('')}
$('#content').onclick=e=>{const b=e.target.closest('button');if(!b)return;if(b.dataset.action)act(b.dataset.action);if(b.dataset.cat){const c=b.dataset.cat;act('configure',{categories:state.settings.categories.includes(c)?state.settings.categories.filter(x=>x!==c):[...state.settings.categories,c]})}if(b.dataset.reject){const id=b.dataset.reject;reject.has(id)?reject.delete(id):reject.add(id);b.classList.toggle('rejected',reject.has(id));b.textContent=reject.has(id)?tr('Impugnada'):tr('No vale')}};
// Por qué no vale una respuesta, o por qué ha puntuado distinto.
function reason(problem){return problem==='letter'?tr('Empieza por ')+state.letter:problem==='short'?tr('Una letra no vale'):''}
function note(e,results){
  const text=e.text&&!e.valid?reason(words.problem(e.text,state.letter)):!results||!e.valid?'':e.points===5?tr('Repetida'):e.points===20?tr('Única'):e.points?'':tr('Rechazada por la mesa');
  return text?`<em class="note">${escapeHtml(text)}</em>`:'';
}
// Intro salta a la siguiente casilla que falte, dando la vuelta al llegar al final.
function focusNext(from){
  for(let step=1;step<draft.length;step++){const i=(from+step)%draft.length;if(!words.valid(draft[i],state.letter)){$('#a'+i).focus();return}}
}
function updateDraft(){if(!state||state.phase!=='write')return;let n=0;draft.forEach((v,i)=>{const problem=words.problem(v,state.letter),good=!problem,bad=!good&&problem!=='empty';if(good)n++;const input=$('#a'+i);if(!input)return;input.parentElement.classList.toggle('good',good);input.parentElement.classList.toggle('bad',bad);input.setAttribute('aria-invalid',bad);const hint=$('#h'+i),text=reason(problem);if(hint.textContent!==text)hint.textContent=text});$('#filled').textContent=`${n}${tr(" de ")}${draft.length}${tr(" categorías completadas")}`;$('#stop').disabled=n!==draft.length||!socket.connected}
// Una sola copia con todas las respuestas, la más reciente al enviarla: si una petición tarda, la siguiente ya
// lleva lo último y no se pierde ni se corta nada. Si alguien canta ¡alto!, lo pendiente aún llega a tiempo.
let flushTimer,inflight=Promise.resolve();function flushSoon(){clearTimeout(flushTimer);flushTimer=setTimeout(flush,80)}
function flush(){clearTimeout(flushTimer);const round=state?.round;if(!unsent||!['write','review'].includes(state?.phase))return inflight;unsent=false;inflight=inflight.then(async()=>{if(state?.round!==round||!['write','review'].includes(state?.phase))return;const r=await request('answer',{round,answers:[...draft]}).catch(e=>{if(state?.phase==='write')notify(e.message);return null});if(!r&&state?.phase==='write'&&state.round===round)unsent=true});return inflight}
function updateClock(){
  const close = $('#close-review');
  if (close && close.hidden && state?.phase === 'review' && Date.now() + offset >= state.reviewAfter) close.hidden = false;
  const clock=$('#clock');if(!clock||!state?.deadline)return;const remaining=Math.max(0,Math.ceil((state.deadline-Date.now()-offset)/1000));clock.textContent=`${Math.floor(remaining/60)}:${String(remaining%60).padStart(2,'0')}`;clock.classList.toggle('urgent',remaining<=10);$('#bar').style.width=`${Math.min(100,remaining/state.settings.seconds*100)}%`}
setInterval(updateClock,200);

window.returnToLobby=()=>window.mobile.leaveToLobby(socket,session,'leave',()=>{window.mobile.saveRoom(null)});
window.mobile.bindGame(socket,window.returnToLobby);
