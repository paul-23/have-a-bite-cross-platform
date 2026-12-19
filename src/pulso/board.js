import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { face, back, palette } from './art.js';
import { snapshot, animateMove } from './motion.js';

const suits = ['Coral','Jade','Oro','Violeta'];
const lanes = ['Sol','Luna'];
const names = { flip:'Giro', skip:'Salto', wave:'Marea', dawn:'Aurora' };
const effects = {
  flip:'Invierte el sentido de juego.', skip:'El siguiente jugador pierde el turno.',
  wave:'El siguiente roba dos y juega.', dawn:'Elige el nuevo color de la pila.'
};
function label(card) {
  return [names[card.rank] ? tr(names[card.rank]) : card.rank, card.suit !== null && tr(suits[card.suit])].filter(Boolean).join(' · ');
}
function button(text, cls, click, enabled = true) {
  const b = node('button', text, cls);
  b.type = 'button';
  b.disabled = !enabled;
  b.onclick = click;
  return b;
}
function picture(card) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('viewBox','0 0 120 168');
  svg.setAttribute('aria-hidden','true');
  svg.innerHTML = card ? face(card) : back();
  return svg;
}

function draggable(el, select, drop) {
  let drag;
  const stop = () => {
    if (!drag) return;
    drag.ghost?.remove();
    drag = null;
  };
  el.onpointerdown = e => {
    if (!e.isPrimary || e.button !== 0 || el.disabled) return;
    drag = {x:e.clientX, y:e.clientY, id:e.pointerId};
    el.setPointerCapture(e.pointerId);
  };
  el.onpointermove = e => {
    if (drag?.id !== e.pointerId) return;
    if (!drag.ghost) {
      if (Math.abs(e.clientY - drag.y) < 9) return;
      select();
      const ghost = drag.ghost = el.firstElementChild.cloneNode(true);
      ghost.style.visibility = '';
      ghost.classList.add('pulse-ghost');
      el.closest('.pulse-board').append(ghost);
    }
    drag.ghost.style.transform = 'translate('+(e.clientX-38)+'px,'+(e.clientY-62)+'px) rotate(6deg)';
  };
  el.onpointerup = e => {
    if (drag?.id !== e.pointerId) return;
    if (drag.ghost) {
      const target = document.elementFromPoint(e.clientX,e.clientY)?.closest('.pulse-lane');
      // A drop can synthesize a click on the captured button; don't swallow the next tap.
      const suppress = event => event.stopImmediatePropagation();
      el.addEventListener('click',suppress,{capture:true,once:true});
      setTimeout(()=>el.removeEventListener('click',suppress,true),0);
      if (target) drop(Number(target.dataset.lane));
    }
    stop();
  };
  el.onpointercancel = el.onlostpointercapture = stop;
}

export function createBoard(send, avatar) {
  const $ = id => document.getElementById(id);
  const scene = $('scene'), controls = $('controls'), status = $('game-status');
  let state;
  function clear() {
    state = null;
    scene.replaceChildren();
    controls.replaceChildren();
  }
  function render(s) {
    const previous = state;
    const old = snapshot();
    const lobby = s.phase === 'lobby';
    const finished = s.phase === 'finished';
    const active = s.actor === s.me && !finished;
    state = s;
    $('room-intro').hidden = !lobby;
    $('players').classList.toggle('pulse-seats',!lobby);
    $('players').replaceChildren(...s.players.map(p => {
      const item = node('li',undefined,!finished && p.id === s.actor ? 'active' : '');
      item.dataset.key = p.id;
      const info = node('div');
      info.append(node('strong',p.name+(s.me === p.id ? tr(' (tú)') : '')));
      const detail = lobby ? tr('En sala') : p.count+' '+tr(p.count === 1 ? 'carta' : 'cartas');
      info.append(node('small',p.online ? detail : tr('Sin conexión')));
      item.append(avatar(p.profile || p),info);
      return item;
    }));
    const seats = $('players');
    const current = seats.querySelector('.active');
    if (current && previous?.actor !== s.actor && seats.scrollWidth > seats.clientWidth) {
      seats.scrollLeft += current.getBoundingClientRect().left - seats.getBoundingClientRect().left
        - (seats.clientWidth - current.offsetWidth) / 2;
    }
    controls.replaceChildren();
    if (lobby || s.matchClosed) {
      status.classList.remove('pulse-winner');
      scene.replaceChildren();
      const enough = s.players.length >= 2 && s.players.every(p => p.online);
      status.textContent = lobby ? (enough ? tr('Todo listo para jugar') : tr('Esperando a más jugadores…')) : tr('Partida cerrada');
      if (s.host === s.me) controls.append(lobby
        ? button(tr('Empezar partida'),'primary',()=>send('start'),enough)
        : button(tr('Volver a la sala'),'primary',()=>send('reset')));
      return;
    }
    const player = id => s.players.find(p => p.id === id)?.name || tr('Jugador');
    status.classList.toggle('pulse-winner',finished);
    status.textContent = finished ? (s.winner === s.me ? tr('¡Has ganado!') : tr('Victoria de')+' '+player(s.winner))
      : (s.direction === 1 ? '↻  ' : '↺  ') + (active ? tr('Tu turno') : tr('Turno de')+' '+player(s.actor));
    if (finished && s.host === s.me) controls.append(button(tr('Volver a la sala'),'primary',()=>send('reset')));
    if (previous?.rev === s.rev && previous?.match === s.match && scene.firstChild) return;

    const board = node('div',undefined,'pulse-board');
    const mat = node('div',undefined,'pulse-mat');
    const hand = node('div',undefined,'pulse-hand');
    const hint = node('div',undefined,'pulse-hint');
    hint.setAttribute('role','status');
    const message = node('span');
    const picker = node('div',undefined,'pulse-picker');
    picker.hidden = true;
    const stock = button(undefined,'pulse-stock',()=>send('draw'),s.canDraw);
    stock.append(node('b',tr('Mazo')), picture(),node('span',tr('Robar')+' · '+s.stock));
    const piles = s.tops.map((card,i) => {
      const b = button(undefined,'pulse-lane',()=>drop(i),false);
      b.dataset.lane = i;
      b.style.setProperty('--tone',palette[s.colors[i]][0]);
      b.append(node('b',(i ? '☾ ' : '☀ ')+tr(lanes[i])),picture(card),node('span',tr(suits[s.colors[i]])));
      b.setAttribute('aria-label',tr(lanes[i])+', '+label(card)+(card.suit === null ? ', '+tr(suits[s.colors[i]]) : ''));
      return b;
    });
    mat.append(piles[0],stock,piles[1],picker);
    hint.append(message);
    if (s.canPass) hint.append(button(tr('Pasar'),'pulse-pass',()=>send('pass')));
    let selected;
    function select(card) {
      selected = card;
      picker.hidden = true;
      piles.forEach((el,i) => { el.disabled = !s.options[card?.id]?.includes(i); });
      for (const el of hand.children) el.setAttribute('aria-pressed',String(el.dataset.key === String(card?.id)));
      if (finished) message.textContent = tr('Partida terminada');
      else if (card) message.textContent = effects[card.rank] ? tr(names[card.rank])+' · '+tr(effects[card.rank]) :
        s.options[card.id].length === 2 ? tr('¡Doble pulso! Elige la primera pila.') : tr('Toca la pila iluminada.');
      else if (!active) message.textContent = tr('Espera tu turno');
      else if (s.bonus !== null) message.textContent = tr('Jugada extra')+' · '+tr(lanes[s.bonus]);
      else if (s.drawn !== null) message.textContent = tr('Juega la carta robada o pasa.');
      else if (!Object.values(s.options).some(o => o.length)) message.textContent = tr('Sin coincidencias. Roba una carta.');
      else message.textContent = tr('Elige una carta o roba del mazo.');
    }
    function drop(lane) {
      if (!s.options[selected?.id]?.includes(lane)) return;
      const card = selected.id;
      if (selected.rank !== 'dawn') return send('play',{card,lane});
      picker.hidden = false;
      picker.replaceChildren(node('strong',tr('Elige color')+' · '+tr(lanes[lane])));
      suits.forEach((name,color) => {
        const option = button(tr(name),'pulse-color',()=>send('play',{card,lane,color}));
        option.style.setProperty('--tone',palette[color][0]);
        picker.append(option);
      });
      picker.append(button(tr('Cancelar'),'pulse-cancel',()=>select(selected)));
    }
    for (const card of s.hand) {
      const legal = !!s.options[card.id]?.length;
      const el = button(undefined,'pulse-card',()=>select(selected === card ? null : card),legal);
      el.dataset.key = card.id;
      el.setAttribute('aria-label',label(card));
      el.title = label(card);
      el.append(picture(card));
      if (legal) draggable(el,()=>select(card),drop);
      hand.append(el);
    }
    select(s.hand.find(c => c.id === s.drawn));
    const line = node('div',undefined,'pulse-line');
    line.append(node('strong',tr('Tu mano')+' · '+s.hand.length));
    if (s.last.type === 'play') {
      const card = s.tops[s.last.lane];
      line.append(node('span',player(s.last.by)+' → '+tr(lanes[s.last.lane])+' · '+label(card)));
    } else if (s.last.type === 'pass' || s.last.type === 'draw') {
      line.append(node('span',player(s.last.by)+' · '+tr(s.last.type === 'draw' ? 'Roba una carta' : 'Pasa')));
    }
    board.append(mat,hint,line,hand);
    scene.replaceChildren(board);
    animateMove(s,previous,old);
  }
  return {render,clear};
}
