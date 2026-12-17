import { tr } from '../mobile-utils.js';
import { chapters, icon, names, panorama, prism, riddles, story } from './lantern.js';

const arrows = ['↑', '→', '↓', '←'];
const keys = 'ABCDEF';
const glyphs = ['●', '▲', '■', '◆', '✦', '✚'];
const colors = ['#ff9086','#ffc95e','#77eada','#87b8ff','#c6a2ff','#ff9cd7'];
const clock = ms => [Math.floor(ms / 60000), Math.floor(ms / 1000) % 60].map(n => String(n).padStart(2, '0')).join(':');
const instructions = [
  ['Sal del punto luminoso y sigue las flechas en orden.', 'Gira cada flecha 90° a la izquierda antes de avanzar.', 'Avanza en sentido contrario a cada flecha.'],
  ['Busca cada símbolo en la leyenda y pulsa su letra.', 'Traduce los símbolos y toca las letras del último al primero.', 'Traduce los símbolos y mueve la primera letra al final.'],
  ['Suma cada pista al valor inicial de su dial. Después del 9 viene el 0.', 'Aplica los ajustes con su signo. Por debajo de 0 vuelves al 9.', 'Duplica cada ajuste antes de aplicarlo. Los diales van del 0 al 9.']
];

const devices = ['La carta celeste','Las campanas','El astrolabio'];
const offsets = [-5,1,5,-1];

export function createEscape({ socket, send, node, person, toast }) {
  let timer, last, input, echo, broadcast, suggest;
  const control = (label, fn, cls) => {
    const button = node('button',label,cls);
    button.type = 'button';
    button.onclick = fn;
    return button;
  };
  for (const art of document.querySelectorAll('.game-hero-art')) {
    const relic = prism([0,2,1,3], null);
    art.innerHTML = panorama(0);
    art.append(relic.space);
  }

  socket.on('instrument', s => {
    if (s.match !== last?.match || s.round !== last.round || s.operator !== last.operator) return;
    if (s.reader) suggest?.(s);
    else echo?.(s.input);
  });

  function showSeal(s, board, active) {
    const {faces,count,runes,keeper,shared} = s.seal;
    const label = node('span');
    const choose = node('div', undefined, 'seal-select');
    const {space,turn,selected} = prism(faces,label,() => {
      refresh();
      window.mobile.feedback('select');
    });
    board.querySelector('.escape-sky').append(space);
    const desk = node('div',undefined,'escape-desk seal-desk');
    board.append(desk);
    desk.append(node('p',tr(story[(s.round-1)/3]),'chronicle'));
    const rule = node('div',undefined,'inscription');
    if (runes) runes.forEach((v,i) => {
      const row = node('p');
      row.append(node('small',String(i+1)),node('span',tr(riddles[v])));
      rule.append(row);
    });
    else rule.append(node('p',tr('El enigma lo tiene')+' · '+person(s,keeper)));
    desk.append(rule);
    const role = active ? tr('Gira el prisma y marca los símbolos en orden.') : tr('Al mando')+' · '+person(s,s.operator);
    desk.append(node('strong',role));
    const previous = control('‹',()=>turn(-1));
    previous.setAttribute('aria-label',tr('Girar a la izquierda'));
    const next = control('›',()=>turn(1));
    next.setAttribute('aria-label',tr('Girar a la derecha'));
    const mark = control('',()=>{
      if (!active) {
        if (!socket.connected) return toast(tr('Reconectando…'));
        socket.emit('instrument',{match:s.match,round:s.round,rune:selected()});
        toast(tr('Sugerencia enviada')+' · '+tr(names[selected()]));
        return;
      }
      if (input.includes(selected()) || input.length === count) return;
      input.push(selected());
      window.mobile.feedback('select');
      refresh();
    },'seal-mark');
    mark.append(label);
    mark.append(node('small',tr(active ? 'Marcar' : 'Sugerir')));
    choose.append(previous,mark,next);
    const suggestion = node('output',undefined,'suggestions');
    suggest = ({reader,rune}) => {
      suggestion.textContent = person(s,reader)+' · '+tr(names[rune]);
    };
    desk.append(choose,suggestion);
    if (!active) {
      if (s.me === keeper) {
        const relay = control(tr(shared?'Enigma enviado':'Enviar enigma'),()=>send('transmit',{seal:true}),'escape-relay primary');
        relay.disabled = shared;
        desk.append(relay);
      }
      return;
    }
    const bar = node('div',undefined,'escape-tools');
    const slots = node('div',undefined,'seal-slots');
    const clear = control(tr('Borrar'),()=>{input.pop();refresh();});
    const open = control(tr('Abrir sello'),()=>send('inspect',{input:input.slice()}),'primary');
    bar.append(clear,slots,open);
    desk.append(bar);
    function refresh() {
      if (!active) return;
      slots.replaceChildren();
      for (let i=0;i<count;i++) {
        const slot = node('span',String(i+1));
        if (input[i] != null) {
          slot.innerHTML = icon(input[i]);
          slot.setAttribute('aria-label',tr(names[input[i]]));
        }
        slots.append(slot);
      }
      open.disabled = input.length !== count;
      clear.disabled = !input.length;
      mark.disabled = input.length === count || input.includes(selected());
    }
    refresh();
  }

  return s => {
    clearInterval(timer);
    clearTimeout(broadcast);
    echo = suggest = null;
    const level = Math.floor((s.round-1)/3), kind = (s.round-1)%3;
    const active = s.operator === s.me;
    const same = last?.match === s.match && last?.round === s.round;
    const opened = same && last?.seal && !s.seal && s.phase === 'escape';
    const changed = !same || opened || last?.operator !== s.operator;
    const failed = same && last?.mistakes < s.mistakes;
    if (changed || failed && kind !== 2) input = s.panel?.base?.slice() || [];
    if (failed) {
      toast(tr(s.seal ? 'Sello incorrecto · −10 s' : 'Cierre de seguridad · −15 s'));
      window.mobile.feedback('ah-miss');
    }
    if (opened || last && last.match === s.match && s.round > last.round) window.mobile.feedback('unlock');
    last = s;
    const board = node('section',undefined,'escape-board zone-'+level);
    board.classList.toggle('arrival',!!changed);
    board.classList.toggle('mistake',!!failed);
    board.classList.toggle('has-seal',!!s.seal);
    const scene = document.getElementById('scene');
    const old = opened && scene.querySelector('.escape-sky');
    scene.replaceChildren(board);
    if (old && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const curtain = node('div', undefined, 'seal-flash');
      old.querySelector('time')?.remove();
      old.querySelector('.escape-title')?.remove();
      curtain.setAttribute('aria-hidden','true');
      curtain.append(old);
      scene.append(curtain);
      setTimeout(()=>curtain.remove(),820);
    }
    document.getElementById('game-status').textContent = '';
    const header = node('div',undefined,'escape-sky');
    header.innerHTML = panorama(level);
    const title = node('div',undefined,'escape-title');
    title.append(node('small',tr('CAPÍTULO')+' 0'+(level+1)+'  /  03'),node('h2',tr(chapters[level])));
    header.append(title);
    board.append(header);
    if (changed && document.getElementById('room').getBoundingClientRect().top < 0) {
      document.getElementById('room').scrollIntoView({block:'start'});
    }
    if (s.phase === 'finished') {
      const result = node('div',undefined,'escape-result');
      header.append(prism([0,2,3,1]).space);
      board.classList.add('ending');
      result.append(node('h2',tr(s.won?'El faro vuelve a brillar':'Se agotó el tiempo')),
        node('p',tr(s.won?'El farero enciende la linterna. Entre la niebla aparece el camino a casa.':'La niebla ha cubierto el muelle. Vuelve a intentarlo.')),
        node('strong',(s.won?s.locks:s.round-1)+'/'+s.locks+' · '+clock(s.remaining)),
        node('p',tr('Fallos')+' · '+s.mistakes+'   /   '+tr('Ayudas')+' · '+s.hints));
      board.append(result);
      return;
    }
    let help;
    const time = node('time');
    const end = Date.now()+s.deadline-s.now;
    function tick() {
      const ms = Math.max(0,end-Date.now());
      time.textContent = clock(Math.ceil(ms/1000)*1000);
      time.classList.toggle('urgent',ms<60000);
      if (help && ms<=20000) help.disabled = true;
      if (!ms || !board.isConnected || board.closest('[hidden]')) clearInterval(timer);
    }
    header.append(time);
    timer = setInterval(tick,500);
    tick();
    const track = node('div',undefined,'escape-track');
    for(let i=1;i<=s.locks;i++) track.append(node('i',undefined,i<s.round?'done':i===s.round?'here':''));
    header.append(track);
    if (s.seal) return showSeal(s,board,active);
    const desk = node('div', undefined, 'escape-desk');
    const role = active ? tr('Tienes el control') : tr('Al mando') + ' · ' + person(s, s.operator);
    desk.append(node('small', role), node('h3', s.round + '/' + s.locks + ' · ' + tr(devices[kind])),
      node('p', s.manual ? tr(instructions[kind][level]) : tr('Manual') + ' · ' + person(s, s.strips[0].owner)));
    if (kind === 1 && !s.legend) desk.append(node('p', tr('Código de colores') + ' · ' + person(s, s.strips[1].owner)));
    const legend = node('div', undefined, 'escape-legend');
    if (s.legend) {
      s.legend.forEach((letter, i) => {
        const code = node('b', glyphs[i] + ' ' + keys[letter]);
        code.style.color = colors[i];
        legend.append(code);
      });
      if (!active) desk.append(node('small', tr('Código de colores')), legend);
    }
    if (!active) desk.append(node('strong', tr('Lee tus pistas por orden o envíalas al panel.')));
    else if (s.strips.some(strip => strip.value == null)) desk.append(node('strong', tr('Pide las pistas por número a tu equipo.')));
    const strips = node('div', undefined, 'escape-strips');
    s.strips.forEach(({owner, value, shared}, i) => {
      const item = node('span', undefined, value == null ? 'private' : shared ? 'received' : '');
      const label = value == null ? person(s, owner) : [arrows[value], glyphs[value], value > 0 ? '+' + value : String(value)][kind];
      const clue = node('b', label);
      if (value == null) item.title = label;
      else if (kind === 1) clue.style.color = colors[value];
      item.append(node('small', String(i+1)), clue);
      strips.append(item);
    });
    desk.append(strips);
    board.append(desk);
    if (!active) {
      const sent = !s.strips.some(strip => strip.owner === s.me && !strip.shared);
      const relay = control(tr(sent ? 'Pistas enviadas' : 'Transmitir mis pistas'), () => send('transmit'), 'escape-relay primary');
      relay.disabled = sent;
      const live = node('output',undefined,'instrument-echo');
      live.setAttribute('aria-live','polite');
      echo = values => {
        live.textContent = values.length ? values.map(n=>[arrows[n],keys[n],n][kind]).join('  ') : '···';
      };
      echo([]);
      desk.append(relay,node('small',tr('Panel en directo')),live);
      return;
    }

    if (s.hint.length) {
      desk.append(node('p', tr('Primeros pasos') + ' · ' + s.hint.map(v => [arrows[v], keys[v], v][kind]).join('  '), 'escape-tip'));
    }
    const panel = node('div', undefined, 'escape-device');
    const output = node('div', undefined, 'escape-output');
    const tools = node('div', undefined, 'escape-tools');
    const unlock = control(tr('Desbloquear'), () => send('unlock', { input: input.slice() }), 'primary');
    const clear = control(tr('Borrar'), () => {
      if (kind === 2) input = s.panel.base.slice();
      else input.pop();
      refresh(true);
    });
    help = control(tr('Ayuda')+' −20s',()=>send('hint'));
    help.disabled = s.hint.length >= s.length-1 || s.deadline-s.now<=20000;
    tools.append(clear,help,unlock);
    desk.append(panel,output,tools);
    const cells = [];
    function refresh(changedInput=false) {
      if (changedInput && s.players.length>1) {
        clearTimeout(broadcast);
        broadcast = setTimeout(()=>{
          if (socket.connected && board.isConnected) socket.emit('instrument',{match:s.match,round:s.round,input:input.slice()});
        },130);
      }
      unlock.disabled = input.length!==s.length;
      clear.disabled = kind===2 ? input.every((n,i)=>n===s.panel.base[i]) : !input.length;
      if (kind === 0) {
        const path = [s.panel.start];
        for (const dir of input) path.push(path.at(-1)+offsets[dir]);
        cells.forEach((cell,i)=>{
          const index = path.indexOf(i);
          const delta = i-path.at(-1);
          cell.className = index<0?'':i===path.at(-1)?'cursor':'trail';
          cell.textContent = index<0?'':index?String(index):'◎';
          cell.disabled = !offsets.includes(delta) || (Math.abs(delta)===1 && Math.floor(i/5)!==Math.floor(path.at(-1)/5))
            || index>=0 || !unlock.disabled;
        });
        panel.querySelector('polyline').setAttribute('points',path.map(i=>(10+i%5*20)+','+(10+Math.floor(i/5)*20)).join(' '));
      }
      if (kind === 2) {
        cells.forEach((el,i)=>{
          el.textContent = input[i];
          el.style.setProperty('--angle',input[i]*36+'deg');
        });
        return;
      }
      output.textContent = input.map(v=>kind===0?arrows[v]:keys[v]).join(' ')+' ·'.repeat(s.length-input.length);
    }
    function press(fn,sound='select') {
      return ()=>{ fn(); refresh(true); window.mobile.feedback(sound); };
    }
    if (kind===0) {
      panel.classList.add('escape-map');
      panel.innerHTML = '<svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none"><polyline fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/></svg>';
      for(let i=0;i<25;i++) {
        const cell = control('',press(()=>{
          const current = s.panel.start+input.reduce((n,d)=>n+offsets[d],0);
          input.push(offsets.indexOf(i-current));
        }));
        cell.setAttribute('aria-label',keys[i%5]+(Math.floor(i/5)+1));
        cells.push(cell);
        panel.append(cell);
      }
      let stroke;
      function trace(e) {
        if (stroke!==e.pointerId) return;
        const el = document.elementFromPoint(e.clientX,e.clientY);
        if (cells.includes(el) && !el.disabled) el.click();
      }
      panel.onpointerdown = e=>{
        if (!e.isPrimary || e.button!==0) return;
        stroke = e.pointerId;
        panel.setPointerCapture(stroke);
        trace(e);
      };
      panel.onpointermove = trace;
      panel.onlostpointercapture = ()=>{ stroke=null; };
    } else if (kind===1) {
      panel.classList.add('escape-keys');
      if (s.legend) panel.append(legend);
      [...keys].forEach((key,i)=>{
        const button = control(key,press(()=>{ if (input.length<s.length) input.push(i); },'chime-'+i));
        button.style.setProperty('--key',s.legend?colors[s.legend.indexOf(i)]:'#d6e5f7');
        panel.append(button);
      });
    } else {
      panel.classList.add('escape-dials');
      s.panel.base.forEach((start,i)=>{
        const dial = node('div'), value = node('strong');
        const adjust = delta=>{ input[i]=(input[i]+delta+10)%10; };
        cells.push(value);
        let y;
        value.onpointerdown = e=>{
          if (!e.isPrimary) return;
          value.setPointerCapture(e.pointerId);
          y=e.clientY;
        };
        value.onpointermove = e=>{
          if (!value.hasPointerCapture(e.pointerId)) return;
          const steps = Math.trunc((y-e.clientY)/19);
          if (!steps) return;
          y-=steps*19;
          press(()=>adjust(steps%10))();
        };
        dial.append(node('small',(i+1)+' · '+start),
          control('+',press(()=>adjust(1))),value,control('−',press(()=>adjust(-1))));
        panel.append(dial);
      });
    }
    refresh();
  };
}
