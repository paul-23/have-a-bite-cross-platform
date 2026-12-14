const t=window.habLocale?.t || (text=>text);
const params=new URLSearchParams(location.search),route=document.body.dataset.game,game=route||params.get('game'),room=(params.get('room')||'').toUpperCase(),games=window.GAME_URLS||{};
const status=document.getElementById('status'),join=document.getElementById('join');
try{
 if(!Object.hasOwn(games,game)||!games[game]||!(/^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/).test(room)||params.getAll('room').length!==1||(route?params.getAll('game').length!==0:params.getAll('game').length!==1))throw Error();
 const url=window.HAB_SERVER_ORIGIN?new URL('/'+game+'/',location.origin):new URL(games[game]);if(!['http:','https:'].includes(url.protocol))throw Error();
 url.searchParams.set('room',room);join.href=url.href;join.hidden=false;status.textContent=t('Invitación a la sala')+' '+room;location.replace(url.href);
}catch{status.textContent=t('La invitación no es válida.');}
