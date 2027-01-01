import { tr } from '../mobile-utils.js';
import { node, figure } from './elements.js';
import { prismColors, prismShape } from './figures.js';

const powers = {
  life: {
    title: tr('Vida extra'), color: '#ffacbe',
    detail: tr('Protege la fila de un repetido esta ronda. También puedes conservarla y decidir cuando repitas.'),
    art: `<path fill="#9b315a" d="M60 106 12 57 9 36 23 18 44 17 60 31 76 17 97 18 111 36 108 57Z"/>
      <path fill="#fa507c" d="m60 96-45-43 28 1 17-22 17 22 28-1Z"/>
      <path fill="#ffdbbd" d="M15 53 13 37 26 22 43 21 24 40Zm90 0 2-16-13-15-17-1 19 19Z"/>
      <path fill="#cb285f" d="m43 54 17 42 17-42Z"/>
      <path fill="#fff7ed" d="M54 37h12v13h13v12H66v13H54V62H41V50h13Z"/>`
  },
  freeze: {
    title: tr('Bloqueo'), color: '#8ce3ff',
    detail: tr('La persona elegida se planta de inmediato y conserva los puntos de su fila.'),
    art: `<path fill="#275790" d="m60 7 45 17v34q-3 32-45 54Q18 90 15 58V24Z"/>
      <path fill="#c6faff" d="m60 13 39 15v28q0 26-39 49Q21 82 21 56V28Z"/>
      <path fill="#3ba3e7" d="m60 21 31 12v23Q88 80 60 96 32 80 29 56V33Z"/>
      <path fill="#2364b4" d="M60 21v75q28-16 31-40V33Z"/>
      <path d="M60 32v48M39 44l42 24M39 68l42-24M52 35l8 7 8-7M52 77l8-7 8 7M40 53l8-4-1-9m0 32 1-9-8-4m40 0-8 4 1 9m0-32-1 9 8 4" stroke="white" stroke-width="4" fill="none" stroke-linecap="round"/>`
  },
  triple: {
    title: tr('Roba tres'), color: '#d8b2ff',
    detail: tr('Recibe hasta tres cartas seguidas. Si repite, puede gastar una vida para continuar el robo.'),
    art: `<g stroke="#402578" stroke-width="4">
      <rect x="34" y="23" width="54" height="78" rx="8" fill="#9068dc" transform="rotate(-25 60 91)"/>
      <rect x="34" y="23" width="54" height="78" rx="8" fill="#c597f5" transform="rotate(25 60 91)"/>
      <rect x="32" y="14" width="56" height="80" rx="8" fill="#ffebba"/>
      <path fill="#7140ba" d="m60 24 20 30-20 30-20-30Z" stroke="none"/>
      <path fill="none" d="M52 44h16l-9 10q11-1 9 7-2 8-16 3" stroke="#fff9dc" stroke-linecap="round" stroke-linejoin="round"/>
    </g>`
  }
};
const outLabels = { stay: tr('Se plantó'), repeat: tr('Repetido'), freeze: tr('Bloqueo') };
let picker;

function cardFace(value) {
  const power = powers[value];
  const number = Number.isInteger(value);
  const label = power?.title ?? (value === 'eco' ? tr('Eco') : String(value));
  const card = node('span', undefined, 'deal-card');
  const tone = power?.color ?? (number ? prismColors[value % 7] : '#ffe399');
  card.style.setProperty('--tone', tone);
  card.setAttribute('aria-label', label);
  if (power) {
    card.classList.add('deal-wild');
    card.append(figure(power.art), node('strong', label));
  } else {
    const corner = node('small', label);
    corner.setAttribute('aria-hidden', 'true');
    card.append(corner, figure(prismShape(tone)), node('strong', label), corner.cloneNode(true));
    if (!number) card.classList.add('modifier');
  }
  return card;
}

function identity(player, me) {
  const block = node('span', undefined, 'deal-identity');
  block.append(window.mobile.avatar(player.profile || player),
    node('strong', player.name + (player.id === me ? tr(' (tú)') : '')));
  return block;
}

export function closePicker() {
  picker?.dialog.close();
  picker = null;
}

function canPlay(s) {
  return s.phase === 'deal' && !s.rescue && !s.rows.find(row => row.id === s.me).out;
}

function refreshPicker(s) {
  if (!picker) return;
  const { card, list, confirm, round, match } = picker;
  if (!canPlay(s) || !s.wilds.includes(card) || round !== s.round || match !== s.match) return closePicker();
  const options = s.rows.filter(row => !row.out && !(card === 'life' && row.line.includes('life')));
  if (!options.some(row => row.id === picker.selected)) picker.selected = null;
  const focused = document.activeElement?.dataset.recipient;
  list.replaceChildren();
  function select(id) {
    picker.selected = id;
    for (const button of list.children) button.setAttribute('aria-pressed', String(button.dataset.recipient === id));
    confirm.disabled = !id;
    const player = s.players.find(item => item.id === id);
    confirm.textContent = !id ? tr('Elige a quién entregarla') : id === s.me ? tr('Usar en mi fila') : tr('Entregar a ') + player.name;
  }
  for (const row of options) {
    const player = s.players.find(item => item.id === row.id);
    const button = node('button');
    button.type = 'button';
    button.dataset.recipient = row.id;
    button.append(identity(player, s.me), node('span', row.points + ' pts'), node('i'));
    button.onclick = () => select(row.id);
    list.append(button);
    if (focused === row.id) button.focus({ preventScroll: true });
  }
  select(picker.selected);
  if (!options.length) list.append(node('p', tr('Todas las filas activas están protegidas.')));
}

function chooseTarget(s, card, send) {
  const power = powers[card];
  const dialog = node('dialog', undefined, 'deal-picker');
  dialog.setAttribute('aria-labelledby', 'deal-picker-title');
  dialog.style.setProperty('--tone', power.color);
  const header = node('div', undefined, 'deal-preview');
  const copy = node('div');
  const title = node('h2', power.title);
  title.id = 'deal-picker-title';
  copy.append(title, node('p', power.detail));
  header.append(cardFace(card), copy);
  const list = node('div', undefined, 'deal-targets');
  const cancel = node('button', tr('Guardar para después'), 'deal-cancel');
  const confirm = node('button', undefined, 'primary');
  cancel.onclick = closePicker;
  confirm.onclick = () => {
    const targetId = picker.selected;
    closePicker();
    send('decide', { move: 'play', card, targetId });
  };
  dialog.onclick = event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) closePicker();
  };
  dialog.onclose = () => {
    if (picker?.dialog === dialog) picker = null;
    dialog.remove();
  };
  picker = { dialog, list, confirm, card, round: s.round, match: s.match };
  dialog.append(header, list, confirm, cancel);
  document.body.append(dialog);
  refreshPicker(s);
  dialog.showModal();
}

function wildHand(s, send) {
  const hand = node('div', undefined, 'deal-hand');
  hand.append(node('strong', tr('Tus comodines')));
  if (!s.wilds.length) {
    hand.append(node('span', tr('Los que robes se guardarán aquí.')));
    return hand;
  }
  const rack = node('div', undefined, 'deal-rack');
  for (const card of new Set(s.wilds)) {
    const count = s.wilds.filter(value => value === card).length;
    const button = node('button', undefined, 'deal-use');
    button.type = 'button';
    button.disabled = !canPlay(s);
    button.setAttribute('aria-label', powers[card].title + ' · ' + count);
    button.append(cardFace(card));
    if (count > 1) button.append(node('b', '×' + count));
    button.onclick = () => chooseTarget(s, card, send);
    rack.append(button);
  }
  hand.append(rack);
  return hand;
}

function spectrumProgress(row) {
  const count = new Set(row.line.filter(Number.isInteger)).size;
  const progress = node('span', undefined, 'deal-progress');
  progress.append(node('span', count + tr('/7 números')));
  for (const [index, color] of prismColors.entries()) {
    const gem = node('i');
    if (index < count) gem.style.setProperty('--gem', color);
    progress.append(gem);
  }
  return progress;
}

function playerRow(s, row, previous) {
  const player = s.players.find(item => item.id === row.id);
  const strip = node('section', undefined, 'deal-row');
  strip.classList.toggle('is-me', row.id === s.me);
  strip.classList.toggle('is-turn', row.id === s.actor);
  strip.classList.toggle('is-out', row.out === 'repeat');
  const info = node('div', undefined, 'deal-info');
  const state = outLabels[row.out] || (row.rainbow ? tr('Espectro completo') : '');
  const score = node('div', undefined, 'deal-score');
  score.append(node('b', '+' + row.points), node('small', player.score + tr(' pts en total')));
  info.append(identity(player, s.me), score);
  strip.append(info);
  if (state || !player.online) strip.append(node('small', [state, !player.online && tr('Sin conexión')].filter(Boolean).join(' · ')));
  const oldLine = previous?.round === s.round && previous.rows?.find(item => item.id === row.id)?.line;
  const cards = node('div', undefined, 'deal-cards');
  for (const [index, value] of row.line.entries()) {
    const face = cardFace(value);
    if (!oldLine || oldLine[index] !== value) {
      face.classList.add('new-card');
    }
    if (row.out === 'repeat' && index === row.line.length - 1) face.classList.add('duplicate');
    cards.append(face);
  }
  if (!row.line.length) cards.append(node('small', tr('Sin cartas en la fila')));
  strip.append(cards);
  if (row.id === s.me) strip.append(spectrumProgress(row));
  if (row.out !== 'repeat') {
    const math = [row.base, row.factor > 1 ? '× 2' : '', row.bonus ? '+ ' + row.bonus : '', row.rainbow ? '+ 15' : ''].filter(part => part !== '');
    if (math.length > 1) strip.append(node('small', math.join(' ') + ' = ' + row.points));
  }
  return strip;
}

export function dealScene(s, send, previous) {
  refreshPicker(s);
  const panel = node('section', undefined, 'table-stage deal-stage');
  const mine = s.actor === s.me;
  const recap = s.phase === 'result';
  const playerName = id => s.players.find(player => player.id === id).name;
  const heading = recap ? tr('Recuento de la ronda') : mine ? tr('Tu turno') : tr('Turno de ') + playerName(s.actor);
  const title = node('div', undefined, 'deal-title');
  title.append(node('h2', heading), node('span', tr('Mazo · ') + s.remaining));
  panel.append(title);
  const notice = node('div', undefined, 'deal-news');
  notice.setAttribute('role', 'status');
  if (s.delivery && s.serverNow - s.delivery.at < 4500) {
    const { card, from, to } = s.delivery;
    notice.append(cardFace(card), node('span', playerName(from) + ' → ' + playerName(to) + ' · ' + powers[card].title));
    if (card === 'triple') notice.append(node('span', s.message));
  } else notice.append(node('span', s.message));
  panel.append(notice);

  const self = s.rows.find(row => row.id === s.me);
  panel.append(playerRow(s, self, previous));
  if (mine) {
    const controls = node('div', undefined, 'deal-actions');
    const moves = s.rescue ? [['save', tr('Usar vida extra')], ['decline', tr('Perder la ronda')]]
      : [['hit', tr('Pedir carta')], ['stay', tr('Plantarme · ') + self.points]];
    if (s.rescue) panel.append(node('p', tr('Has repetido el ') + s.rescue.number + tr('. Si pierdes la ronda, conservas tu vida.'), 'table-alert'));
    for (const [move, label] of moves) {
      const button = node('button', label, move === moves[0][0] ? 'primary' : undefined);
      button.dataset.dealMove = move;
      button.onclick = () => send('decide', { move });
      controls.append(button);
    }
    panel.append(controls);
  } else if (!recap && !self.out) {
    const hint = s.rescue ? tr('Esperando a que ') + playerName(s.actor) + tr(' decida si usa una vida.')
      : tr('Podrás pedir cartas en tu turno.') + (s.wilds.length ? tr(' Ya puedes usar tus comodines.') : '');
    panel.append(node('p', hint, 'table-note'));
  }
  if (!recap) panel.append(wildHand(s, send));
  const rivals = node('div', undefined, 'deal-rivals');
  for (const row of s.rows) if (row !== self) rivals.append(playerRow(s, row, previous));
  panel.append(rivals, node('p', tr('Meta · ') + s.target + tr(' puntos'), 'table-note'));
  return panel;
}
