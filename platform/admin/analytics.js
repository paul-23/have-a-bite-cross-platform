'use strict';

const $ = id => document.getElementById(id);
const fmt = new Intl.NumberFormat('es-ES');
const number = n => fmt.format(n);
const percentage = (n,total) => total ? (100*n/total).toLocaleString('es-ES',{maximumFractionDigits:1})+' %' : '—';
const regions = new Intl.DisplayNames(['es'], {type:'region'});
const dates = new Intl.DateTimeFormat('es-ES',{day:'numeric', month:'short', timeZone:'UTC'});
const full = new Intl.DateTimeFormat('es-ES',{dateStyle:'medium',timeZone:'UTC'});
const dateKey = time => new Date(time).toISOString().slice(0,10);
const dayMs = 86400000;
const metrics = { views:'Vistas', created:'Salas creadas', started:'Partidas iniciadas', finished:'Terminadas' };
const fields = {...metrics,closed:'Interrumpidas',seats:'Participaciones'};
const sources = {internal:'Interno',invite:'Invitaciones',app:'Apertura de la app',direct:'Directo o sin referencia',
  search:'Buscadores',instagram:'Instagram',facebook:'Facebook',whatsapp:'WhatsApp',tiktok:'TikTok',youtube:'YouTube',
  x:'X',other:'Otras webs',campaign:'Otras campañas'};
const devices = {android:'App Android',ios:'App iOS',desktop:'Web de escritorio',mobile:'Web móvil'};
function label(dimension,key) {
  if (key === 'unknown') return 'Sin determinar';
  if (dimension === 'country') return regions.of(key) || key;
  if (dimension === 'hour') return key+' h';
  return (dimension === 'source' ? sources : devices)[key] || 'Sin determinar';
}
function el(tag,text,cls) {
  const node=document.createElement(tag);
  if (text !== undefined) node.textContent=text;
  if (cls) node.className=cls;
  return node;
}
function svg(tag,attrs) {
  const node=document.createElementNS('http://www.w3.org/2000/svg',tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
  return node;
}
function account() {
  try {return JSON.parse(localStorage.getItem('hab:'+location.origin+':profile'));}
  catch {return null;}
}
let live, historyData, selected='views', unit='day', latest=0, polling=false, refreshed=0, authorized=false;
let identity = account()?.token;
function deny(message, retry=false) {
  authorized=false;
  latest++;
  live=historyData=null;
  $('gate').hidden=false;
  $('panel').hidden=$('nav').hidden=true;
  $('access').textContent=message;
  $('retry').hidden=!retry;
  const id=account()?.id;
  $('identity').hidden=!id;
  $('my-id').textContent=id || '';
}
async function request(path) {
  const token=account()?.token;
  if (!token || token !== identity) {deny('Inicia sesión con tu perfil de administrador en este navegador.');return;}
  const res=await fetch('/api/admin/estadisticas'+path,{
    headers:{Authorization:'Bearer '+token},cache:'no-store',signal:AbortSignal.timeout(12000)
  });
  if (token !== account()?.token) return;
  if (res.status===401 || res.status===403) {
    deny(res.status===401 ? 'Tu sesión ha caducado. Vuelve a iniciar sesión desde el lobby.' :
      'Tu perfil no tiene acceso. Quien administra el servidor puede añadir tu ID a HAB_ADMIN_PROFILES.');
    return;
  }
  if (!res.ok) throw Error(res.status===429?'Demasiadas consultas. Espera un minuto.':'No se han podido actualizar los datos.');
  return res.json();
}
function renderLive() {
  if (!live) return;
  for (const key of ['online','playing','waiting','rooms']) $(key).textContent=number(live[key]);
  const filter=$('live-filter').value;
  const dimension={sources:'source',devices:'device',countries:'country'}[filter];
  const playingText=n=>n?' ('+number(n)+' jugando)':'';
  const rows=filter==='games'
    ? [...live.games].sort((a,b)=>b.playing-a.playing || b.online-a.online).map(r =>
      live.titles[r.game]+' · '+number(r.online)+playingText(r.playing))
    : Object.entries(live[filter]).sort((a,b)=>b[1]-a[1]).map(([key,n])=>label(dimension,key)+' · '+number(n)+playingText(live.playingBy[filter][key]));
  $('now').replaceChildren(...rows.map(text=>el('span',text,'pill')));
  if (!rows.length) $('now').textContent='Sin pantallas activas en este momento.';
}
async function refresh(force=false) {
  if (polling || document.hidden) return;
  polling=true;
  try {
    const data=await request('/directo');
    if (!data) return;
    const first=!authorized;
    const newDay=live?.today!==data.today;
    live=data;
    authorized=true;
    $('gate').hidden=true;
    $('panel').hidden=$('nav').hidden=false;
    $('warning').hidden=true;
    $('sync').parentNode.classList.remove('failed');
    $('sync').textContent='En directo · '+new Date().toLocaleTimeString('es-ES',{hour12:false});
    if (first) {
      $('game').replaceChildren(new Option('Toda la app',''));
      for (const [key,name] of Object.entries(live.titles)) $('game').add(new Option(name,key));
    }
    renderLive();
    if (newDay) {
      $('from').max=$('to').max=live.today;
      if ($('range').value!=='custom') preset();
    }
    if (first || force || newDay || Date.now()-refreshed>=60000) void loadHistory();
  } catch {
    if (!authorized) deny('No se pudo comprobar el acceso. Revisa tu conexión.',true);
    else {
      $('sync').textContent='En pausa';
      $('sync').parentNode.classList.add('failed');
      $('warning').textContent='Sin conexión con el servidor. Se muestran los últimos datos recibidos.';
      $('warning').hidden=false;
    }
  } finally {polling=false;}
}
function preset() {
  const range=$('range').value;
  $('dates').hidden=range!=='custom';
  if (range==='custom') return;
  $('to').value=live.today;
  $('from').value=dateKey(Date.parse(live.today)-(Number(range)-1)*dayMs);
}
async function loadHistory() {
  if (!authorized) return;
  const seq=++latest;
  const game=$('game').value,from=$('from').value,to=$('to').value;
  const same=historyData && from===historyData.from && to===historyData.to && game===historyData.game;
  $('history-error').hidden=true;
  if (!same) {
    $('data').hidden=$('export').disabled=true;
    $('period').textContent='Consultando el histórico…';
  }
  refreshed=Date.now();
  try {
    if (!from || !to || from>to || to>live.today || Date.parse(to)-Date.parse(from)>=366*dayMs) {
      throw Error('Elige un periodo de 1 a 366 días que termine hoy o antes.');
    }
    const result=await request('?'+new URLSearchParams({from,to,game}));
    if (!result || seq!==latest || !authorized) return;
    historyData=result;
    $('period').textContent=full.format(Date.parse(from))+' — '+full.format(Date.parse(to))+
      (result.since ? ' · Medición desde el '+full.format(Date.parse(result.since)) : ' · Aún no se han registrado vistas');
    $('data').hidden=$('export').disabled=false;
    renderHistory();
  } catch(error) {
    if (seq!==latest) return;
    $('history-error').textContent=error.message;
    $('history-error').hidden=false;
    if (!same) $('period').textContent='';
  }
}
function totals(rows) {
  return Object.fromEntries(Object.keys(fields).map(key=>[key,rows.reduce((n,r)=>n+r[key],0)]));
}
function buckets() {
  const {days,from,to,since}=historyData;
  const index=new Map(days.map(d=>[d.day,d]));
  const groups=new Map();
  if (!since) return [];
  for (let t=Date.parse(from<since?since:from);t<=Date.parse(to);t+=dayMs) {
    const day=dateKey(t);
    const key=unit==='day'?day:unit==='month'?day.slice(0,7):dateKey(t-((new Date(t).getUTCDay()+6)%7)*dayMs);
    if (!groups.has(key)) groups.set(key,{from:day,rows:[]});
    const group=groups.get(key);
    group.to=day;
    if (index.has(day)) group.rows.push(index.get(day));
  }
  return [...groups.values()].map(({from,to,rows})=>({from,to,...totals(rows)}));
}
function chart() {
  const container=$('chart');
  if (!historyData || !container.clientWidth) return;
  const series=buckets(),w=container.clientWidth,h=container.clientHeight;
  $('measure').textContent=metrics[selected];
  $('readout').textContent='';
  if (!series.length) return container.replaceChildren(el('p','Sin mediciones en este periodo.','empty'));
  const root=svg('svg',{viewBox:'0 0 '+w+' '+h,role:'img','aria-label':metrics[selected]+' por periodo'});
  const left=45,right=w-12,top=14,bottom=h-28;
  const step=(right-left)/series.length;
  const peak=Math.max(...series.map(p=>p[selected]));
  const tick=Math.max(1,Math.ceil(peak/4));
  const axis=(x,y,text,align='end')=>{
    const item=svg('text',{x,y,'text-anchor':align});
    item.textContent=text;
    root.append(item);
  };
  for (let i=0;i<=4;i++) {
    const y=bottom-i*(bottom-top)/4;
    root.append(svg('line',{x1:left,x2:right,y1:y,y2:y,stroke:'#343442','stroke-dasharray':i?'3 4':'0'}));
    axis(left-8,y+4,new Intl.NumberFormat('es-ES',{notation:'compact'}).format(i*tick));
  }
  const stride=Math.ceil(series.length/Math.max(1,Math.floor((right-left)/80)));
  const bars=series.map((item,i)=>{
    const x=left+(i+.5)*step, height=(bottom-top)*item[selected]/(4*tick);
    const width=Math.min(68,step*.76);
    const bar=svg('rect',{x:x-width/2,y:bottom-height,width,height,rx:Math.min(5,width/3),fill:'#baff39',opacity:.68});
    root.append(bar);
    if (i%stride===0) axis(Math.min(right-21,Math.max(left+12,x)),h-6,dates.format(Date.parse(item.from)),'middle');
    return bar;
  });
  let current=-1;
  function show(i) {
    if (i===current || !series[i]) return;
    if (current>=0) bars[current].setAttribute('opacity',.68);
    current=i;
    bars[i].setAttribute('opacity',1);
    const row=series[i];
    $('readout').textContent=full.format(Date.parse(row.from))+(row.to===row.from?'':' – '+full.format(Date.parse(row.to)))+
      ' · '+number(row[selected])+' '+metrics[selected].toLowerCase();
  }
  container.replaceChildren(root);
  container.tabIndex=0;
  container.setAttribute('aria-label','Gráfico. Usa las flechas para consultar cada intervalo.');
  container.onkeydown=e=>{
    if (['ArrowLeft','ArrowRight'].includes(e.key)) {e.preventDefault();show(current+(e.key==='ArrowRight'?1:-1));}
  };
  root.onpointermove=root.onpointerdown=e=>{
    const i=Math.floor((e.clientX-root.getBoundingClientRect().left-left)/step);
    show(Math.max(0,Math.min(series.length-1,i)));
  };
  show(series.length-1);
}
function distribution(key,rows,total) {
  const box=$(key);
  box.replaceChildren();
  if (!rows.length) box.append(el('p','Sin vistas en este periodo.','empty'));
  for (const row of rows) {
    const wrap=el('div',undefined,'dist'), title=el('div'), value=el('b',number(row.total));
    value.append(el('small',' · '+percentage(row.total,total)));
    title.append(el('span',label(key,row.label)),value);
    const track=svg('svg',{'aria-hidden':true});
    track.append(svg('rect',{width:(100*row.total/total)+'%',height:5,rx:2}));
    wrap.append(title,track);
    box.append(wrap);
  }
  box.scrollTop=0;
}
function hours(rows) {
  const peak=rows[0]?.total || 0;
  const box=$('hours');
  box.replaceChildren();
  $('hour-readout').textContent='';
  if (!peak) return box.append(el('p','Sin vistas en este periodo.','empty'));
  for (let i=0;i<24;i++) {
    const hour=String(i).padStart(2,'0');
    const total=rows.find(item=>item.label===hour)?.total || 0;
    const button=el('button'),bar=svg('svg',{'aria-hidden':true,viewBox:'0 0 24 110',preserveAspectRatio:'none'});
    const y=110-106*total/peak;
    bar.append(svg('rect',{x:0,y,width:24,height:110-y,rx:3}));
    button.append(bar,document.createTextNode(hour));
    const text=hour+':00 – '+hour+':59 · '+number(total)+' vistas';
    button.setAttribute('aria-label',text);
    button.onclick=button.onfocus=button.onpointerenter=()=>{
      for (const node of box.children) node.setAttribute('aria-pressed',String(node===button));
      $('hour-readout').textContent=text;
    };
    box.append(button);
    if (hour===rows[0].label) button.onclick();
  }
}
function advice(total) {
  const {games,breakdown}=historyData;
  const value=key=>breakdown.find(r=>r.dimension==='device' && r.label===key)?.total || 0;
  const mobile=value('mobile'),desktop=value('desktop'),apps=value('android')+value('ios');
  const lobby=games.find(r=>r.game==='lobby')?.views;
  const best=games.filter(r=>r.finished).sort((a,b)=>b.finished-a.finished)[0];
  const ideas=[];
  if (lobby) ideas.push(['Lobby',number(lobby)+' vistas. Prueba un bloque pequeño bajo la lista de juegos, lejos de los botones para entrar.']);
  if (best) ideas.push([live.titles[best.game],number(best.finished)+' partidas terminadas. Valora un espacio opcional en los resultados, sin retrasar la revancha.']);
  if (mobile || desktop || apps) {
    if (apps>mobile+desktop) ideas.push(['Apps móviles',percentage(apps,total.views)+' de las vistas llegan de la app. Evalúa un formato nativo en el menú, fuera de la partida.']);
    else if (mobile>desktop) ideas.push(['Web móvil',percentage(mobile,total.views)+' de las vistas. Prueba un banner adaptable que no tape las cartas ni los controles.']);
    else ideas.push(['Web de escritorio',percentage(desktop,total.views)+' de las vistas. Prueba un lateral solo donde haya espacio libre.']);
  }
  const box=$('ideas');
  box.replaceChildren();
  if (total.views<30) return box.append(el('p','Muestra pequeña. Espera a reunir al menos 30 vistas para explorar ubicaciones.','empty'));
  for (const [title,copy] of ideas) {
    const item=el('article');
    item.append(el('strong',title),el('p',copy));
    box.append(item);
  }
  if (!ideas.length) box.append(el('p','Aún faltan datos sobre dispositivos y partidas.','empty'));
}
function renderHistory() {
  const {games,breakdown}=historyData;
  const total=totals(games);
  $('metrics').replaceChildren();
  for (const [key,name] of Object.entries(metrics)) {
    const button=el('button',name);
    button.append(el('strong',number(total[key])));
    button.setAttribute('aria-pressed',String(key===selected));
    button.onclick=()=>{
      selected=key;
      for (const item of $('metrics').children) item.setAttribute('aria-pressed',String(item===button));
      chart();
    };
    $('metrics').append(button);
  }
  chart();
  $('games').replaceChildren();
  for (const row of games) {
    const tr=el('tr'),td=el('td'),button=el('button',live.titles[row.game]);
    button.onclick=()=>{$('game').value=historyData.game===row.game?'':row.game;void loadHistory();};
    td.append(button);
    tr.append(td);
    for (const key of Object.keys(fields)) tr.append(el('td',row.game==='lobby' && key!=='views'?'—':number(row[key])));
    $('games').append(tr);
  }
  if (!games.length) {
    const tr=el('tr'),td=el('td','No hay actividad registrada para este filtro.','empty');
    td.colSpan=7;tr.append(td);$('games').append(tr);
  }
  for (const key of ['source','device','country']) distribution(key,breakdown.filter(item=>item.dimension===key),total.views);
  hours(breakdown.filter(item=>item.dimension==='hour'));
  advice(total);
}
$('export').onclick=()=>{
  if (!historyData || !authorized) return;
  const {from,to,games,breakdown}=historyData;
  const rows=[['Desde','Hasta','Grupo','Detalle',...Object.values(fields)]];
  for (const row of buckets()) rows.push([row.from,row.to,'Periodo',live.titles[historyData.game]||'Toda la app',...Object.keys(fields).map(k=>row[k])]);
  for (const row of games) rows.push([from,to,'Pantalla',live.titles[row.game],...Object.keys(fields).map(k=>row[k])]);
  for (const {dimension,label:key,total} of breakdown) rows.push([from,to,({device:'Dispositivo',country:'País',hour:'Hora',source:'Origen'})[dimension],label(dimension,key),total,'','','','','']);
  const csv=rows.map(row=>row.map(v=>'"'+String(v).replaceAll('"','""')+'"').join(';')).join('\r\n');
  const a=el('a');
  a.href=URL.createObjectURL(new Blob(['\ufeff',csv],{type:'text/csv;charset=utf-8'}));
  a.download='have-a-bite-'+from+'-'+to+'.csv';
  a.click();
  setTimeout(()=>URL.revokeObjectURL(a.href),10000);
};
$('range').onchange=()=>{preset();if ($('dates').hidden) void loadHistory();};
$('game').onchange=()=>void loadHistory();
$('dates').onsubmit=e=>{e.preventDefault();void loadHistory();};
$('live-filter').onchange=renderLive;
for (const button of $('units').children) button.onclick=()=>{
  unit=button.value;
  for (const item of $('units').children) item.setAttribute('aria-pressed',String(item===button));
  chart();
};
$('retry').onclick=$('refresh').onclick=()=>void refresh(true);
new ResizeObserver(chart).observe($('chart'));
window.addEventListener('storage',()=>{
  if (account()?.token!==identity) location.reload();
});
document.addEventListener('visibilitychange',()=>{if (!document.hidden) void refresh(true);});
window.addEventListener('pageshow',e=>{if (e.persisted) location.reload();});
setInterval(()=>{if (authorized) void refresh();},5000);
void refresh();
