import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { palette } from './art.js';
import { draggable } from './drag.js';
import { createMotion, tilt } from './motion.js';
import { button, cardName, picture, sorted, suits } from './pieces.js';

const isWild = card => card.suit === null;

// La mesa se crea una vez por partida y cada estado solo cambia lo que hace
// falta. Así, que otra persona cante o pille no interrumpe lo que estás eligiendo.
export function createTable(match, send, feedback) {
  const root = node('div', undefined, 'ultima-table');
  const mat = node('div', undefined, 'ultima-mat');
  const stock = button(undefined, 'ultima-stock', () => send('draw'));
  const left = node('span');
  stock.append(picture(), left);
  const pile = node('div', undefined, 'ultima-pile');
  const slot = node('div', undefined, 'ultima-slot'), tone = node('span'), debt = node('b', undefined, 'ultima-debt');
  pile.append(slot, tone, debt);
  const shout = button(undefined, 'ultima-shout', () => shouting?.());
  const word = node('strong'), detail = node('small');
  shout.append(word, detail);
  const picker = node('div', undefined, 'ultima-picker');
  picker.setAttribute('role', 'group');
  picker.setAttribute('aria-label', tr('Elige color'));
  picker.hidden = true;
  mat.append(stock, pile, shout, picker);

  const hint = node('div', undefined, 'ultima-hint');
  const message = node('span');
  message.setAttribute('role', 'status');
  const pass = button(tr('Pasar'), 'ultima-pass', () => send('pass'));
  const throwAll = button(undefined, 'primary ultima-throw', () => throwSelection());
  const unselect = button(tr('Cancelar'), 'ultima-unselect', () => clearSelection());
  hint.append(message, pass, throwAll, unselect);
  const line = node('div', undefined, 'ultima-line');
  const count = node('strong'), log = node('span');
  line.append(count, log);
  const hand = node('div', undefined, 'ultima-hand');
  root.append(mat, hint, line, hand);

  const held = new Map();
  const motion = createMotion({ root, mat, stock: stock.firstChild, slot, hand, held });
  let choosing = null, shouting = null, guidance = '', current = null;
  // Cartas del mismo número elegidas para echarlas juntas, en el orden en que se tocan.
  let selection = [];

  suits.forEach((name, color) => {
    const option = button(tr(name), 'ultima-color', () => {
      const card = choosing;
      closePicker();
      if (card !== null) send('play', { card, color });
    });
    option.style.setProperty('--tone', palette[color][0]);
    picker.append(option);
  });
  picker.append(button(tr('Cancelar'), 'ultima-cancel', closePicker));

  function closePicker() {
    held.get(choosing)?.classList.remove('chosen');
    choosing = null;
    picker.hidden = true;
    message.textContent = guidance;
  }
  const grouping = s => s.settings?.mode === 'free' && s.settings.multi && s.drawn === null && !s.stack;
  const twins = (s, card) => typeof card.rank === 'number' ? s.hand.filter(item => item.rank === card.rank) : [];

  function showSelection() {
    const active = selection.length > 0;
    for (const [id, item] of held) {
      const at = selection.indexOf(id);
      item.classList.toggle('chosen', at >= 0);
      if (at >= 0) item.dataset.order = at + 1;
      else delete item.dataset.order;
    }
    throwAll.hidden = unselect.hidden = !active;
    throwAll.textContent = tr('Echar') + ' ' + selection.length;
    hand.classList.toggle('grouping', active);
    if (current) syncHand(current, new Set(current.options));
    message.textContent = active ? tr('Toca más cartas del mismo número') : guidance;
  }
  function clearSelection() {
    if (!selection.length) return;
    selection = [];
    showSelection();
  }
  function throwSelection() {
    const cards = selection;
    clearSelection();
    if (cards.length) send('play', { cards });
  }

  function pick(card) {
    closePicker();
    if (selection.length) {
      const at = selection.indexOf(card.id);
      if (at === 0) clearSelection();
      else if (at > 0) selection.splice(at, 1);
      else selection.push(card.id);
      if (selection.length) showSelection();
      return;
    }
    if (current && grouping(current) && twins(current, card).length > 1) {
      selection = [card.id];
      return showSelection();
    }
    if (!isWild(card)) return send('play', { card: card.id });
    choosing = card.id;
    held.get(card.id).classList.add('chosen');
    picker.hidden = false;
    message.textContent = tr('Elige color');
    picker.firstChild.focus({ preventScroll: true });
  }

  function syncHand(s, options) {
    const cards = sorted(s.hand), ids = new Set(cards.map(card => card.id));
    for (const [id, item] of held) {
      if (ids.has(id)) continue;
      item.remove();
      held.delete(id);
    }
    cards.forEach((card, i) => {
      let item = held.get(card.id);
      if (!item) {
        item = button(undefined, 'ultima-card', () => pick(card));
        item.setAttribute('aria-label', cardName(card));
        item.append(picture(card));
        draggable(item, pile, () => selection.includes(card.id) ? throwSelection() : pick(card));
        held.set(card.id, item);
      }
      if (hand.children[i] !== item) hand.insertBefore(item, hand.children[i] || null);
      // Al juntar, solo se pueden tocar las del mismo número.
      const rank = selection.length ? s.hand.find(item => item.id === selection[0])?.rank : null;
      item.disabled = selection.length ? card.rank !== rank : !options.has(card.id);
      item.classList.toggle('drawn', card.id === s.drawn);
    });
    hand.style.setProperty('--steps', Math.max(1, cards.length - 1));
    hand.classList.toggle('playing', options.size > 0 || selection.length > 0);
  }

  function syncPile(s) {
    if (slot.dataset.top !== String(s.top.id)) {
      const card = picture(s.top);
      card.style.setProperty('--tilt', tilt(s.top) + 'deg');
      slot.append(card);
      slot.dataset.top = s.top.id;
      while (slot.children.length > 4) slot.firstChild.remove();
    }
    root.style.setProperty('--tone', palette[s.color][0]);
    tone.textContent = tr(suits[s.color]);
    debt.textContent = s.stack ? '+' + s.stack : '';
    pile.classList.toggle('owed', s.stack > 0);
    slot.setAttribute('role', 'img');
    slot.setAttribute('aria-label', cardName(s.top) + (isWild(s.top) ? ' · ' + tr(suits[s.color]) : ''));
    mat.classList.toggle('reversed', s.direction === -1);
  }

  function syncShout(s, me, name) {
    const playing = s.phase === 'play';
    const mine = playing && ['grace', 'open'].includes(me?.alert);
    const prey = playing && !mine && s.players.find(player => player.id !== s.me && player.alert === 'open');
    const mode = mine ? 'call ' + me.alert : prey ? 'catch' : 'idle';
    shouting = mine ? () => send('call') : prey ? () => send('catch', { player: prey.id }) : null;
    shout.disabled = !shouting;
    if (shout.dataset.mode !== mode) shout.dataset.mode = mode;
    word.textContent = prey ? tr('¡Pillar!') : tr('¡Última!');
    detail.textContent = prey ? name(prey.id) : mine ? tr('¡Cántala ya!') : '';
    return mode;
  }

  function advice(s, me) {
    if (s.phase === 'finished') return tr('Partida terminada');
    if (['grace', 'open'].includes(me?.alert)) return tr('Te queda una carta. ¡Cántala!');
    if (s.actor !== s.me) return s.stack ? tr('Se acumulan') + ' +' + s.stack : tr('Espera tu turno');
    if (s.stack) return (s.options.length ? tr('Suma otra carta o roba') : tr('No puedes sumar. Roba')) + ' ' + s.stack;
    if (s.drawn !== null) return tr('Juega la carta robada o pasa.');
    if (s.options.length) return tr('Juega una carta o roba del mazo.');
    return s.canDraw ? tr('No te encaja ninguna. Roba una carta.') : tr('No quedan cartas en el mazo. Pasa el turno.');
  }

  function report(s, name) {
    const { type, by, target, count: drawn, cards, stack } = s.last;
    const victim = target ? ' → ' + name(target) : '';
    switch (type) {
      case 'play': return name(by) + ' · ' + cardName(s.top) + (cards ? ' ×' + cards.length : '') + victim + (stack ? ' · +' + stack : '');
      case 'draw': return name(by) + ' · ' + (drawn > 1 ? tr('Roba') + ' ' + drawn : tr('Roba una carta'));
      case 'pass': return name(by) + ' · ' + tr('Pasa');
      case 'call': return name(by) + ' · ' + tr('¡Última!');
      case 'caught': return name(by) + ' · ' + tr('¡Pillar!') + victim + ' +' + drawn;
      default: return '';
    }
  }

  // Lo que debe notarse aunque estés mirando tus cartas.
  function react(s, previous, name) {
    const { type, by, target, count: drawn } = s.last;
    const hit = target === s.me;
    if (type === 'call') {
      motion.flash(tr('¡Última!'), name(by));
      feedback('last-call');
    } else if (type === 'caught') {
      motion.flash(hit ? tr('¡Te han pillado!') : tr('¡Pillado!'), name(target) + ' +' + drawn, 'bad');
      feedback('last-caught');
    } else if (type === 'play' && hit && s.last.stack) {
      motion.flash('+' + s.last.stack, tr('Suma otra o roba'), 'bad');
      feedback('last-caught');
    } else if (type === 'play' && s.last.cards) {
      motion.flash('×' + s.last.cards.length, name(by));
    } else if (type === 'play' && hit) {
      motion.flash(drawn ? '+' + drawn : tr('Sin turno'), name(by), 'bad');
      feedback('last-caught');
    } else if (s.phase === 'play' && s.actor === s.me && previous.actor !== s.me) feedback('chime-2');
  }

  function update(s, previous, name) {
    const me = s.players.find(player => player.id === s.me);
    const options = new Set(s.options);
    const moved = previous?.beat !== s.beat;
    const before = moved ? motion.capture() : null;
    const known = new Map((current?.hand || []).map(card => [card.id, card]));
    current = s;
    if (choosing !== null && !options.has(choosing)) closePicker();
    // Perder el turno o las cartas elegidas deshace la selección; que otro cante no.
    if (selection.length && (!grouping(s) || s.actor !== s.me || !selection.every(id => s.hand.some(card => card.id === id)))) {
      selection = [];
      showSelection();
    }

    stock.disabled = !s.canDraw;
    stock.classList.toggle('needed', s.canDraw && !options.size);
    stock.classList.toggle('owed', s.stack > 0);
    left.textContent = s.stack ? tr('Robar') + ' ' + s.stack : tr('Robar') + ' · ' + s.stock;
    syncPile(s);
    const last = shout.dataset.mode, mode = syncShout(s, me, name);
    if (mode === 'catch' && last !== mode) feedback('chime-5');
    guidance = advice(s, me);
    if (choosing === null && !selection.length) message.textContent = guidance;
    pass.hidden = !s.canPass || selection.length > 0;
    throwAll.hidden = unselect.hidden = !selection.length;
    syncHand(s, options);
    count.textContent = tr('Tu mano') + ' · ' + s.hand.length + (s.settings?.mode === 'free' ? ' · ' + tr('Libre') : '');
    log.textContent = report(s, name);
    root.classList.toggle('finished', s.phase === 'finished');
    if (!moved) return;
    motion.animate(s, before, known);
    if (previous) react(s, previous, name);
  }

  return { match, root, update };
}
