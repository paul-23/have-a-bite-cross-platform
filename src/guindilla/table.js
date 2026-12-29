import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { pot } from './art.js';
import { createMotion, still } from './motion.js';
import { button, cardEffect, cardName, drawing, guide, isSpecial, picture, pourGlasses, sorted } from './pieces.js';
import { handle } from './touch.js';

const limit = 21;
// Del caldo suave al rojo vivo.
const soups = [[0, '#ffdf8a'], [7, '#ffc22e'], [14, '#ff8427'], [21, '#ee2436']];
function soup(total) {
  const next = Math.max(1, soups.findIndex(([at]) => at >= total)), [from, a] = soups[next - 1], [to, b] = soups[next];
  const mix = (total - from) / (to - from), part = (hex, i) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return 'rgb(' + [0, 1, 2].map(i => Math.round(part(a, i) + (part(b, i) - part(a, i)) * mix)).join(' ') + ')';
}

// La mesa se crea una vez por partida y cada estado solo cambia lo que hace falta.
export function createTable(match, send, feedback) {
  const root = node('div', undefined, 'gd-table'), mat = node('div', undefined, 'gd-mat');
  const stock = node('div', undefined, 'gd-stock'), left = node('span'), deck = picture();
  stock.append(deck, left);
  const vessel = node('div', undefined, 'gd-pot'), broth = drawing(pot(), '0 0 240 262'), total = node('strong', undefined, 'gd-total');
  const bump = node('b', undefined, 'gd-bump');
  vessel.append(broth, total, bump);
  vessel.setAttribute('role', 'img');
  const pile = node('div', undefined, 'gd-pile'), slot = node('div', undefined, 'gd-slot'), caption = node('span');
  pile.append(slot, caption);
  const board = node('div', undefined, 'gd-board');
  board.hidden = true;
  mat.append(stock, vessel, pile, board);

  const hint = node('div', undefined, 'gd-hint'), message = node('span');
  message.setAttribute('role', 'status');
  const drink = button(tr('Beber un vaso'), 'gd-drink', () => send('sip'));
  const fuse = node('i', undefined, 'gd-fuse');
  hint.append(message, drink, fuse);
  const line = node('div', undefined, 'gd-line'), milk = node('div', undefined, 'gd-milks'), log = node('span');
  line.append(milk, log);
  const hand = node('div', undefined, 'gd-hand');
  root.append(mat, hint, line, hand, guide(false));

  const level = broth.querySelector('.gd-level'), held = new Map();
  const motion = createMotion({ root, mat, stock: deck, vessel, slot, hand, held });
  let current = null, guidance = '', shown = 0, counting, burning, dropped = null, overflow, explained = false, count = 0;

  // El líquido llega a la marca y el número sube contando.
  function setPot(value, animated) {
    clearInterval(counting);
    level.style.transform = `translateY(${198 - 6 * Math.max(value, 1.4)}px)`;
    vessel.style.setProperty('--soup', soup(value));
    vessel.style.setProperty('--heat', (value / limit).toFixed(3));
    vessel.classList.toggle('hot', value >= 17);
    vessel.classList.toggle('full', value === limit);
    vessel.setAttribute('aria-label', tr('Picante en la olla') + ': ' + value + ' / ' + limit);
    const from = shown, change = value - from;
    shown = value;
    if (!animated || !change || still()) return void (total.textContent = value);
    const steps = Math.min(Math.abs(change), 9);
    let step = 0;
    counting = setInterval(() => {
      step++;
      total.textContent = Math.round(from + change * step / steps);
      if (step >= steps) clearInterval(counting);
    }, 38);
    for (const item of [total, bump]) item.getAnimations?.().forEach(animation => animation.cancel());
    total.animate?.([{ scale: 1 }, { scale: 1.28, offset: .4 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });
  }

  function throwCard(card, from) {
    const s = current;
    if (!s?.options.includes(card.id)) return refuse(card);
    dropped = from ? { id: card.id, rect: from } : null;
    send(s.phase === 'bomb' ? 'bread' : 'play', { card: card.id });
  }
  function refuse(card) {
    const s = current, item = held.get(card.id);
    if (!still()) item?.animate?.([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], { duration: 210 });
    const reason = s?.phase === 'bomb' && s.waiting.includes(s.me) ? tr('Solo el pan apaga la bomba')
      : s?.phase === 'play' && s.actor === s.me ? tr('Con esa carta la olla rebosa') : null;
    if (reason) message.textContent = reason;
  }
  // Lo que se está leyendo no se borra aunque cambie la mesa.
  const explain = card => on => {
    explained = on;
    message.textContent = on ? cardName(card) + ' · ' + cardEffect(card) : guidance;
  };

  // Las cartas nunca se montan: si en una fila quedarían pequeñas, se reparten en dos o más.
  function spread(amount) {
    count = amount;
    const style = getComputedStyle(hand), gap = parseFloat(style.columnGap) || 0, full = deck.getBoundingClientRect().width / .74;
    const room = hand.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (!count || !full || room <= 0) return;
    const fits = perRow => (room - gap * (perRow - 1)) / perRow, least = parseFloat(style.getPropertyValue('--least'));
    let perRow = count, size = Math.min(full, fits(count));
    if (size < Math.min(count > 5 ? least : 50, full)) {
      const most = Math.max(1, Math.floor((room + gap) / (50 + gap)));
      perRow = Math.min(most, Math.max(4, Math.ceil(count / 2)));
      size = Math.min(full, fits(perRow), Math.max(56, innerHeight * .098));
    }
    hand.style.setProperty('--per', perRow);
    hand.style.setProperty('--size', size.toFixed(2) + 'px');
  }
  const resized = new ResizeObserver(() => spread(count));
  resized.observe(hand);

  function syncHand(s) {
    const cards = sorted(s.hand), ids = new Set(cards.map(card => card.id)), options = new Set(s.options);
    // En cada reparto los números internos pueden volver a empezar: con otra carta detrás, la que había no vale.
    for (const card of cards) if (held.has(card.id) && held.get(card.id).dataset.rank !== String(card.rank)) { held.get(card.id).remove(); held.delete(card.id); }
    for (const [id, item] of held) if (!ids.has(id)) { item.remove(); held.delete(id); explained = false; }
    cards.forEach((card, i) => {
      let item = held.get(card.id);
      if (!item) {
        item = button(undefined, 'gd-card', () => throwCard(card));
        item.setAttribute('aria-label', cardName(card) + (isSpecial(card) ? '. ' + cardEffect(card) : ''));
        item.dataset.rank = card.rank;
        item.append(picture(card));
        handle(item, { root, target: vessel, drop: rect => throwCard(card, rect), explain: explain(card) });
        held.set(card.id, item);
      }
      if (hand.children[i] !== item) hand.insertBefore(item, hand.children[i] || null);
      item.setAttribute('aria-disabled', String(!options.has(card.id)));
    });
    spread(s.hand.length);
    hand.classList.toggle('playing', s.actor === s.me || s.waiting.includes(s.me));
  }

  function syncPile(s) {
    if (!s.pile) slot.replaceChildren();
    else if (slot.dataset.top !== s.pile.id + ' ' + s.pile.rank || !slot.firstChild) {
      slot.append(picture(s.pile));
      while (slot.children.length > 2) slot.firstChild.remove();
    }
    slot.dataset.top = s.pile ? s.pile.id + ' ' + s.pile.rank : '';
    caption.textContent = s.pile ? cardName(s.pile) : '';
  }

  // El tiempo que queda para contestar a la bomba o para el siguiente reparto.
  function burn(bar, remaining, whole) {
    burning?.cancel();
    burning = remaining && bar.animate ? bar.animate([{ transform: `scaleX(${Math.min(1, remaining / whole)})` }, { transform: 'scaleX(0)' }], { duration: remaining, fill: 'forwards' }) : null;
  }

  function syncBoard(s, name) {
    const paused = s.phase === 'pause';
    board.hidden = !paused;
    if (!paused) return board.replaceChildren();
    if (board.dataset.round === String(s.round) && board.firstChild) return;
    mat.querySelector('.gd-flash')?.remove();
    board.dataset.round = s.round;
    const mine = s.closer === s.me, bar = node('i', undefined, 'gd-wait');
    board.replaceChildren(node('strong', mine ? tr('¡Te has quedado sin cartas!') : name(s.closer) + ' ' + tr('se queda sin cartas')),
      node('span', mine ? tr('Todos los demás beben un vaso.') : tr('Los demás bebéis un vaso. Se reparte otra vez.')), bar);
    if (s.host === s.me) board.append(button(tr('Repartir ya'), 'primary', () => send('next')));
    burn(bar, s.remaining, 9000);
  }

  function advice(s, me) {
    if (s.phase === 'finished') return tr('Partida terminada');
    if (s.phase === 'pause') return tr('Preparando la siguiente mano…');
    if (!me?.glasses) return tr('Te has quedado sin leche. Mira cómo acaba.');
    if (s.phase === 'bomb') return s.waiting.includes(s.me) ? tr('¡Bomba! Echa un pan') : tr('Esperando a que echen pan…');
    if (s.actor !== s.me) {
      // Mientras esperas, la última especial explica qué acaba de pasar.
      const { type, card } = s.last;
      return type === 'play' && isSpecial(card) ? cardName(card) + ' · ' + cardEffect(card) : tr('Espera tu turno');
    }
    if (s.mustSip) return tr('Nada cabe sin que rebose');
    return s.total === limit ? tr('Está a tope: pan o una especial') : tr('Echa una carta a la olla');
  }

  function report(s, name) {
    const { type, by, card, target, burnt = [] } = s.last;
    const who = by ? name(by) + ' · ' : '', sipped = type !== 'sip' && burnt.length && !s.last.closes ? ' · ' + burnt.map(name).join(', ') + ' −1' : '';
    if (type === 'play' || type === 'bread') return who + cardName(card) + (target ? ' → ' + name(target) : '') + sipped;
    return type === 'sip' ? who + tr('Bebe un vaso') : '';
  }

  // Lo que pasa en la mesa, justo cuando la carta toca la olla.
  function splash(s, previous, name) {
    const { type, by, card, from = 0, burnt = [], target } = s.last, rank = card?.rank;
    const hurt = burnt.includes(s.me);
    clearTimeout(overflow);
    if (type === 'sip') {
      // Primero rebosa; después la olla se vacía.
      setPot(limit + 1.5, false);
      total.textContent = from;
      motion.particles('milk', 10, 90);
      motion.particles('soup', 9, 110);
      motion.flash(tr('¡Rebosa!'), hurt ? tr('Te bebes un vaso') : name(by) + ' ' + tr('bebe un vaso'), 'bad');
      feedback('pot-sip');
      overflow = setTimeout(() => setPot(s.total, true), still() ? 0 : 520);
    } else {
      setPot(s.total, true);
      if (type === 'play') {
        motion.particles('soup', 7, 64);
        if (typeof rank === 'number') {
          bump.textContent = '+' + rank;
          if (rank && !still()) bump.animate?.([{ opacity: 0, transform: 'translate(-50%,10px) scale(.6)' }, { opacity: 1, transform: 'translate(-50%,-16px) scale(1.15)', offset: .3 }, { opacity: 0, transform: 'translate(-50%,-52px) scale(1)' }], { duration: 950, easing: 'ease-out' });
          feedback(s.total >= 17 ? 'pot-hot' : 'pot-drop');
        } else if (rank === 'bomb') {
          motion.particles('fire', 16, 150);
          motion.flash(cardName(card), hurt ? tr('Sin pan: un vaso menos') : name(by), 'bad');
          if (!still()) mat.animate?.([{ translate: '0' }, { translate: '-7px 3px' }, { translate: '6px -4px' }, { translate: '-4px 2px' }, { translate: '0' }], { duration: 380 });
          feedback('pot-bomb');
        } else {
          motion.flash(cardName(card), target === s.me ? tr('Pierdes el turno') : target ? name(target) + ' ' + tr('pierde el turno') : cardEffect(card), target === s.me ? 'bad' : 'cool');
          feedback('pot-clear');
        }
      } else if (type === 'bread') feedback('pot-bread');
    }
    if (burnt.length) motion.spill(burnt);
    if (hurt && type !== 'sip' && rank !== 'bomb') feedback('pot-sip');
    if (s.phase === 'play' && s.actor === s.me && previous.actor !== s.me) feedback('chime-2');
  }

  function update(s, previous, name) {
    const me = s.players.find(player => player.id === s.me), moved = previous?.beat !== s.beat;
    const before = moved ? motion.capture() : null;
    current = s;
    left.textContent = s.stock;
    stock.setAttribute('aria-label', tr('Cartas en el mazo') + ': ' + s.stock);
    guidance = advice(s, me);
    drink.hidden = !s.mustSip;
    const called = s.phase === 'bomb' && s.waiting.includes(s.me);
    hint.classList.toggle('alarm', called || s.mustSip);
    hint.classList.toggle('mine', s.phase === 'play' && s.actor === s.me);
    fuse.hidden = s.phase !== 'bomb';
    if (s.phase === 'bomb' && (previous?.phase !== 'bomb' || moved)) burn(fuse, s.remaining, 7000);
    pourGlasses(milk, me?.glasses ?? 0, s.settings.glasses);
    syncHand(s);
    if (!explained) message.textContent = guidance;
    log.textContent = report(s, name);
    root.classList.toggle('finished', s.phase === 'finished');
    root.classList.toggle('out', !me?.glasses);
    // El cartel de fin de mano espera a que la última carta caiga en la olla.
    if (!moved || !previous || s.phase !== 'pause') syncBoard(s, name);
    if (!moved) return;
    if (!previous) {
      syncPile(s);
      setPot(s.total, false);
      return;
    }
    const rect = dropped && dropped.id === s.last.card?.id && s.last.by === s.me ? dropped.rect : null;
    dropped = null;
    motion.animate(s, before, () => {
      syncPile(s);
      splash(s, previous, name);
      if (s.phase === 'pause') syncBoard(s, name);
    }, rect);
  }

  function stop() {
    clearInterval(counting);
    clearTimeout(overflow);
    burning?.cancel();
    resized.disconnect();
  }
  return { match, root, update, stop };
}
