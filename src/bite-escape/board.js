import { tr } from '../mobile-utils.js';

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

function panorama(level) {
  const scenery = [
    '<circle cx="187" cy="58" r="44" fill="#7293f7"/><path d="M143 55q30 10 82-20M148 80q54-6 79-31" fill="none" stroke="#afc7ff" stroke-width="8"/><ellipse cx="187" cy="58" rx="77" ry="12" transform="rotate(-22 187 58)" stroke="#ffe0a6" stroke-width="5" fill="none"/><path d="M67 102h93l-11-8h-12V72h-7V46h-3v26h-8v22H90Z" fill="#1e244f"/>',
    '<path d="M51 0h143L80 108H19ZM221 0h38l-77 108h-31Z" fill="#a3ffff" opacity=".12"/><g fill="#093b4f"><path d="M0 109q54-46 121-8l44-8 39-35 33 16 31-20v55Z"/><path d="M120 43q39-29 86-7l24-14-6 19 6 16-25-10q-47 20-85-4Z"/></g><path d="M172 91V63l18-14 18 14v28Z" fill="#1d7784" stroke="#5addd0" stroke-width="3"/><circle cx="190" cy="72" r="6" fill="#ffda87"/>',
    '<circle cx="175" cy="50" r="38" fill="#ffb767"/><path d="M10 107 124 55l27 19 45-39h22l50 69Z" fill="#782f46"/><path d="M105 105l90-70h22l49 72Z" fill="#341e3b"/><path d="M199 38l-26 30 18-3-41 41m64-67 13 40" stroke="#ff9154" fill="none" stroke-width="5"/>'
  ];
  return `<svg viewBox="0 0 260 108" aria-hidden="true">${scenery[level]}
    <g fill="#fff3c1">${Array.from({ length: 14 }, (_,i) => `<circle cx="${(41*i)%253}" cy="${(57*i)%99}" r="${i%3+1}" opacity=".68"/>`).join('')}</g></svg>`;
}

export function createEscape({ send, node, person, toast }) {
  let timer, last, input;
  const control = (label, fn, cls) => {
    const button = node('button', label, cls);
    button.type = 'button';
    button.onclick = fn;
    return button;
  };
  return s => {
    clearInterval(timer);
    const level = Math.floor((s.round - 1) / 3), kind = (s.round - 1) % 3;
    const active = s.operator === s.me;
    const changed = last?.match !== s.match || last?.round !== s.round || last?.operator !== s.operator;
    const failed = !changed && last.mistakes !== s.mistakes;
    if (changed || failed) input = s.panel?.base?.slice() || [];
    if (failed) toast(tr('Cierre de seguridad · −15 s'));
    if (last && last.match === s.match && s.round > last.round) window.mobile.feedback('unlock');
    last = s;
    const board = node('section', undefined, 'escape-board zone-' + level + (changed || s.phase === 'finished' ? ' arrival' : ''));
    const scene = document.getElementById('scene');
    scene.replaceChildren(board);
    const status = document.getElementById('game-status');
    status.textContent = '';
    const header = node('div', undefined, 'escape-sky');
    header.innerHTML = panorama(level);
    const title = node('div');
    title.append(node('small', tr('ZONA') + ' 0' + (level + 1) + '  /  03'),
      node('h2', tr(['Estación Vega', 'Fosa abisal', 'Caldera solar'][level])));
    header.append(title);
    board.append(header);
    if (s.phase === 'finished') {
      const result = node('div', undefined, 'escape-result');
      result.append(node('h2', tr(s.won ? '¡Habéis escapado!' : 'Se agotó el tiempo')),
        node('strong', (s.won ? s.locks : s.round - 1) + '/' + s.locks + ' · ' + clock(s.remaining)),
        node('p', tr('Fallos') + ' · ' + s.mistakes + '   /   ' + tr('Ayudas') + ' · ' + s.hints));
      board.append(result);
      return;
    }
    const time = node('time');
    const end = performance.now() + (s.deadline - s.now);
    function tick() {
      const ms = Math.max(0, end - performance.now());
      time.textContent = clock(Math.ceil(ms / 1000) * 1000);
      time.classList.toggle('urgent', ms < 60000);
      if (!ms || !board.isConnected || board.closest('[hidden]')) clearInterval(timer);
    }
    header.append(time);
    timer = setInterval(tick, 500);
    tick();
    const track = node('div', undefined, 'escape-track');
    for (let i=1;i<=s.locks;i++) track.append(node('i', undefined, i < s.round ? 'done' : i === s.round ? 'here' : ''));
    board.append(track);
    const desk = node('div', undefined, 'escape-desk');
    const role = active ? tr('Tienes el control') : tr('Al mando') + ' · ' + person(s, s.operator);
    desk.append(node('small', role), node('h3', s.round + '/' + s.locks + ' · ' + tr(['Ruta de salida','Transmisor','Turbinas'][kind])),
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
      desk.append(relay);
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
      refresh();
    });
    const help = control(tr('Ayuda') + ' −20s', () => send('hint'));
    help.disabled = s.hint.length >= s.length - 1;
    tools.append(clear, help, unlock);
    desk.append(panel, output, tools);
    const cells = [];
    function refresh() {
      unlock.disabled = input.length !== s.length;
      clear.disabled = !input.length;
      if (kind === 0) {
        const path = [s.panel.start];
        for (const dir of input) path.push(path.at(-1) + [-5,1,5,-1][dir]);
        cells.forEach((cell, i) => {
          const index = path.indexOf(i);
          const delta = i - path.at(-1);
          cell.className = index < 0 ? '' : i === path.at(-1) ? 'cursor' : 'trail';
          cell.textContent = index < 0 ? '' : index ? String(index) : '◎';
          cell.disabled = ![-5,-1,1,5].includes(delta) || (Math.abs(delta) === 1 && Math.floor(i/5) !== Math.floor(path.at(-1)/5))
            || index >= 0 || !unlock.disabled;
        });
      }
      if (kind === 2) {
        cells.forEach((el, i) => {
          el.textContent = input[i];
          el.style.setProperty('--angle', input[i]*36 + 'deg');
        });
        return;
      }
      output.textContent = input.map(v => kind === 0 ? arrows[v] : keys[v]).join(' ') + ' ·'.repeat(s.length-input.length);
    }
    function press(fn) {
      return () => { fn(); refresh(); window.mobile.feedback('select'); };
    }
    if (kind === 0) {
      panel.classList.add('escape-map');
      for (let i=0;i<25;i++) {
        const cell = control('', press(() => {
          const current = s.panel.start + input.reduce((n, d) => n + [-5,1,5,-1][d], 0);
          input.push([-5,1,5,-1].indexOf(i-current));
        }));
        cell.setAttribute('aria-label', keys[i%5] + (Math.floor(i/5)+1));
        cells.push(cell);
        panel.append(cell);
      }
    } else if (kind === 1) {
      panel.classList.add('escape-keys');
      if (s.legend) panel.append(legend);
      [...keys].forEach((key, i) => {
        const button = control(key, press(() => { if (input.length < s.length) input.push(i); }));
        button.style.setProperty('--key', s.legend ? colors[s.legend.indexOf(i)] : '#d6e5f7');
        panel.append(button);
      });
    } else {
      panel.classList.add('escape-dials');
      s.panel.base.forEach((start, i) => {
        const dial = node('div'), value = node('strong');
        cells.push(value);
        dial.append(node('small', (i+1) + ' · ' + start),
          control('+',press(() => input[i] = (input[i]+1)%10)), value,
          control('−',press(() => input[i] = (input[i]+9)%10)));
        panel.append(dial);
      });
    }
    refresh();
  };
}
