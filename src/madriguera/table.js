import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { handle } from '../guindilla/touch.js';
import { createMotion, rectOf, seatRect, still } from './motion.js';
import { button, cardEffect, cardName, guide, picture, signed, sorted, suitName } from './pieces.js';

const fill = (text, values) => text.replace(/\{(\w+)\}/g, (_, key) => values[key]);

// La mesa se crea una vez por partida y cada estado solo cambia lo que hace falta.
export function createTable(match, send, mobile) {
  const { feedback } = mobile;
  const root = node('div', undefined, 'mg-table'), mat = node('div', undefined, 'mg-mat');
  const ring = node('div', undefined, 'mg-ring'), bidding = node('div', undefined, 'mg-bid'), choice = node('div', undefined, 'mg-choice');
  bidding.hidden = choice.hidden = true;
  mat.append(ring, bidding, choice);
  const hint = node('p', undefined, 'mg-hint'), line = node('div', undefined, 'mg-line'), goal = node('div', undefined, 'mg-goal'), log = node('span');
  hint.setAttribute('role', 'status');
  line.append(goal, log);
  const hand = node('div', undefined, 'mg-hand'), score = node('section', undefined, 'mg-score');
  score.hidden = true;
  root.append(mat, score, hint, line, hand, guide(false));

  const held = new Map(), slots = new Map(), motion = createMotion(root, mat);
  let current = null, nameOf = () => '', guidance = '', explained = false, dropped = null, burning = null, picking = null, count = 0;

  // ---- Mano
  function throwCard(card, from) {
    const s = current;
    if (!s?.options.includes(card.id)) return refuse(card);
    dropped = from ? { id: card.id, rect: from } : null;
    if (card.kind === 'zarigueya') return pick(card);
    closePick();
    send('play', { card: card.id });
  }
  function refuse(card) {
    const s = current, item = held.get(card.id);
    if (!still()) item?.animate?.([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], { duration: 210 });
    if (s?.phase === 'play' && s.actor === s.me && s.led) hint.textContent = fill(tr('Tienes que seguir el palo: {suit}'), { suit: suitName(s.led) });
  }
  // Lo que se está leyendo no se borra aunque cambie la mesa.
  const explain = card => on => {
    explained = on;
    hint.textContent = on ? [cardName(card), cardEffect(card)].filter(Boolean).join(' · ') : guidance;
  };

  function closePick() {
    picking = null;
    choice.hidden = true;
    choice.replaceChildren();
  }
  // La zarigüeya se juega de dos maneras; tocarla otra vez la devuelve a la mano.
  function pick(card) {
    if (picking === card.id) return closePick();
    picking = card.id;
    const option = (as, title, detail) => {
      const item = button(undefined, 'mg-option', () => { closePick(); send('play', { card: card.id, as }); });
      item.append(picture({ kind: as }), node('strong', title), node('small', detail));
      return item;
    };
    const first = option('erizo', tr('Sacar las uñas'), tr('Vale como un erizo'));
    choice.replaceChildren(node('h2', tr('¿Qué hace la zarigüeya?')), first, option('niebla', tr('Hacerse la muerta'), tr('Vale como la niebla')));
    choice.hidden = false;
    first.focus({ preventScroll: true });
  }

  // Las cartas nunca se montan: si en una fila quedarían pequeñas, se reparten en dos.
  function spread(amount) {
    count = amount;
    const style = getComputedStyle(hand), gap = parseFloat(style.columnGap) || 0, full = parseFloat(style.getPropertyValue('--full')) || 90;
    const room = hand.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    if (!count || room <= 0) return;
    const fits = perRow => (room - gap * (perRow - 1)) / perRow;
    const most = Math.min(full, innerWidth * .225, innerHeight * .135);
    let perRow = count, size = Math.min(most, fits(count));
    if (count > 5 && size < most * .86) {
      perRow = Math.ceil(count / 2);
      size = Math.min(most, fits(perRow));
    }
    hand.style.setProperty('--per', perRow);
    hand.style.setProperty('--size', size.toFixed(2) + 'px');
  }
  const resized = new ResizeObserver(() => spread(count));
  resized.observe(hand);

  function syncHand(s) {
    const cards = sorted(s.hand), ids = new Set(cards.map(card => card.id)), options = new Set(s.options);
    for (const [id, item] of held) if (!ids.has(id)) { item.remove(); held.delete(id); explained = false; }
    const fresh = [];
    cards.forEach((card, i) => {
      let item = held.get(card.id);
      if (!item) {
        item = button(undefined, 'mg-card', () => throwCard(card));
        item.setAttribute('aria-label', [cardName(card), cardEffect(card)].filter(Boolean).join('. '));
        item.append(picture(card));
        handle(item, { root, target: mat, drop: rect => throwCard(card, rect), explain: explain(card) });
        held.set(card.id, item);
        fresh.push([item, card]);
      }
      if (hand.children[i] !== item) hand.insertBefore(item, hand.children[i] || null);
      item.setAttribute('aria-disabled', String(!options.has(card.id)));
    });
    hand.classList.toggle('playing', s.phase === 'play' && s.actor === s.me);
    hand.hidden = !cards.length;
    spread(cards.length);
    return fresh;
  }

  // ---- Baza: un hueco por persona, en el orden en que se juega.
  function syncRing(s) {
    const first = s.trick[0]?.by ?? s.actor ?? s.lead, start = Math.max(0, s.players.findIndex(player => player.id === first));
    const order = [...s.players.slice(start), ...s.players.slice(0, start)];
    for (const id of slots.keys()) if (!s.players.some(player => player.id === id)) slots.delete(id);
    const items = order.map(player => {
      let slot = slots.get(player.id);
      if (!slot) {
        slot = node('div', undefined, 'mg-slot');
        slot.append(node('div', undefined, 'mg-spot'), node('span'));
        slots.set(player.id, slot);
      }
      const [spot, label] = slot.children, play = s.trick.find(item => item.by === player.id), id = play ? String(play.card.id) : '';
      if (spot.dataset.card !== id) {
        spot.dataset.card = id;
        spot.replaceChildren(...play ? [picture(play.as ? { kind: play.as } : play.card)] : []);
        if (play?.as) spot.append(node('b', tr('Zarigüeya'), 'mg-disguise'));
      }
      label.textContent = player.id === s.me ? tr('Tú') : player.name;
      slot.classList.toggle('is-turn', s.phase === 'play' && s.actor === player.id);
      slot.classList.toggle('is-best', !!play && s.leading === player.id);
      slot.classList.toggle('is-beaten', s.phase === 'take' && s.leading !== player.id);
      return slot;
    });
    if (items.some((item, i) => ring.children[i] !== item) || ring.children.length !== items.length) ring.replaceChildren(...items);
    const columns = items.length <= 4 ? items.length : Math.ceil(items.length / 2);
    ring.style.setProperty('--columns', columns);
    ring.classList.toggle('is-double', columns < items.length);
  }

  // ---- Apuesta
  function syncBid(s) {
    const open = s.phase === 'bid', mine = s.bids[s.me];
    bidding.hidden = !open;
    if (!open) { bidding.dataset.key = ''; return bidding.replaceChildren(); }
    const key = s.round + ':' + s.cards + ':' + s.last.again;
    if (bidding.dataset.key !== key || !bidding.firstChild) {
      bidding.dataset.key = key;
      const options = node('div', undefined, 'mg-numbers'), numbers = s.cards + 1;
      options.style.setProperty('--columns', numbers > 6 ? Math.ceil(numbers / 2) : numbers);
      options.setAttribute('role', 'radiogroup');
      options.setAttribute('aria-label', tr('Tu apuesta'));
      for (let bid = 0; bid <= s.cards; bid++) {
        const item = button(String(bid), undefined, () => send('bid', { bid }));
        item.setAttribute('role', 'radio');
        options.append(item);
      }
      bidding.replaceChildren(node('h2', tr('¿Cuántas bazas vas a ganar?')), options, node('p'));
    }
    const [, options, note] = bidding.children;
    [...options.children].forEach((item, bid) => item.setAttribute('aria-checked', String(mine === bid)));
    const waiting = s.players.filter(player => !(player.id in s.bids));
    note.textContent = mine === undefined ? (s.lead === s.me ? tr('Empiezas tú.') : fill(tr('Empieza {name}.'), { name: nameOf(s.lead) })) + ' ' + tr('Nadie ve tu apuesta hasta que hablen todos.')
      : fill(tr('Aún puedes cambiarla. Falta: {names}'), { names: waiting.map(player => player.name).join(', ') });
  }

  // ---- Marcador entre rondas y al final
  function burn(bar, remaining, whole) {
    burning?.cancel();
    burning = remaining && bar.animate ? bar.animate([{ transform: `scaleX(${Math.min(1, remaining / whole)})` }, { transform: 'scaleX(0)' }], { duration: remaining, fill: 'forwards' }) : null;
  }
  function syncScore(s) {
    const over = s.phase === 'finished', open = (over || s.phase === 'score') && s.results;
    score.hidden = !open;
    mat.hidden = line.hidden = !!open;
    root.classList.toggle('scoring', !!open);
    if (!open) { score.dataset.key = ''; burning?.cancel(); burning = null; return score.replaceChildren(); }
    const key = s.round + ':' + s.results.length + ':' + s.phase + ':' + (s.host === s.me);
    if (score.dataset.key === key) return;
    score.dataset.key = key;
    const list = node('ul'), rows = [...s.results].sort((a, b) => over ? b.total - a.total : b.points - a.points), best = Math.max(...s.results.map(row => row.total));
    rows.forEach((row, i) => {
      const player = s.players.find(other => other.id === row.id), item = node('li'), text = node('div'), nailed = row.bid === row.won;
      item.classList.toggle('is-me', row.id === s.me);
      item.classList.toggle('is-first', row.total === best && best > 0);
      item.style.setProperty('--i', i);
      text.append(node('strong', row.id === s.me ? tr('Tú') : nameOf(row.id)),
        node('span', fill(tr('Dijo {bid} · ganó {won}'), row) + (row.prey ? ' · ' + tr('presas') + ' +' + row.prey : '')));
      const gain = node('b', (row.points > 0 ? '+' : '') + signed(row.points), nailed ? 'is-good' : 'is-bad');
      const total = node('em', signed(row.total));
      total.setAttribute('aria-label', tr('Total') + ': ' + row.total);
      item.append(mobile.avatar(player?.profile || player || { name: '?' }), text, gain, total);
      list.append(item);
    });
    const hits = s.results.filter(row => row.bid === row.won).length;
    score.replaceChildren(node('h2', over ? tr('Marcador final') : hits === s.results.length ? tr('¡La clava toda la mesa!') : hits ? tr('Recuento de la ronda') : tr('No la clava nadie')), list);
    if (over) return;
    const bar = node('i', undefined, 'mg-wait');
    score.append(bar);
    if (s.host === s.me) score.append(button(tr('Siguiente ronda'), 'primary', () => send('next')));
    burn(bar, s.remaining, 20000);
  }

  // ---- Textos
  function syncGoal(s) {
    const bid = s.bids[s.me], me = s.players.find(player => player.id === s.me), won = me?.won ?? 0;
    goal.hidden = typeof bid !== 'number';
    if (goal.hidden) return;
    const pips = node('span', undefined, 'mg-pips');
    for (let i = 0; i < Math.max(bid, won); i++) pips.append(node('i', undefined, i >= bid ? 'over' : i < won ? 'on' : undefined));
    pips.setAttribute('aria-hidden', 'true');
    goal.replaceChildren(node('strong', fill(tr('{won} de {bid}'), { won, bid })), pips);
    goal.classList.toggle('exact', won === bid);
    goal.classList.toggle('over', won > bid);
  }
  function advice(s) {
    if (s.phase === 'finished') return tr('Partida terminada');
    if (s.phase === 'score') return tr('Enseguida se reparte la siguiente ronda');
    const bid = s.bids[s.me], won = s.players.find(player => player.id === s.me)?.won ?? 0;
    if (s.phase === 'bid') return bid === undefined ? tr('Mira tus cartas y elige un número') : tr('Apuesta hecha');
    if (s.phase === 'take') return fill(s.taker === s.me ? tr('Te llevas la baza') : tr('{name} se lleva la baza'), { name: nameOf(s.taker) });
    if (s.actor !== s.me) return fill(tr('Le toca a {name}'), { name: nameOf(s.actor) });
    if (s.led && s.options.length < s.hand.length) return fill(tr('Tu turno: sigue el palo, {suit}'), { suit: suitName(s.led).toLowerCase() });
    return won === bid ? tr('Tu turno: ya tienes las justas, intenta no ganar') : tr('Tu turno: echa una carta');
  }
  function report(s) {
    const { type, by, card, as } = s.last;
    return type === 'play' ? (by === s.me ? tr('Tú') : nameOf(by)) + ' · ' + cardName(as ? { kind: as } : card) : '';
  }

  // ---- Lo que acaba de pasar
  function announce(s, previous) {
    const { type, taker, prey, again } = s.last;
    if (type === 'deal' && again) motion.flash(tr('Se reparte otra vez'), tr('Alguien ha dejado la mesa'), 'cool');
    if (type === 'reveal') {
      const asked = s.players.reduce((sum, player) => sum + s.bids[player.id], 0), gap = asked - s.cards;
      motion.flash(fill(tr('Pedidas {asked} de {cards}'), { asked, cards: s.cards }), gap > 0 ? tr('No hay bazas para todos') : gap < 0 ? tr('Sobran bazas: alguien cargará con ellas') : tr('Podéis clavarla todos'), gap > 0 ? 'bad' : gap < 0 ? 'cool' : '');
      feedback('vote');
    }
    if (type === 'play') {
      if (!taker) feedback('den-play');
      else {
        const mine = taker === s.me, hunted = prey > 0;
        motion.flash(mine ? tr('¡Baza para ti!') : fill(tr('Baza para {name}'), { name: nameOf(taker) }), hunted ? tr('Presas') + ' +' + prey : '', 'slim ' + (mine ? '' : 'cool'));
        feedback(hunted ? 'den-hunt' : 'den-take');
      }
    }
    if (type === 'score') {
      const row = s.results.find(item => item.id === s.me);
      if (row && s.phase === 'score') feedback(row.bid === row.won ? 'den-hit' : 'den-miss');
    }
    if (s.phase === 'play' && s.actor === s.me && (previous.actor !== s.me || previous.phase !== 'play')) feedback('chime-2');
  }

  function update(s, previous, name) {
    const moved = previous?.beat !== s.beat;
    if (moved) motion.settle();
    // Dónde estaba cada cosa antes de cambiarla, para que salga de ahí.
    const before = moved && previous ? {
      hand: new Map([...held].map(([id, item]) => [id, rectOf(item)])),
      trick: previous.trick.map(play => ({ play, rect: rectOf(slots.get(play.by)?.firstChild) }))
    } : null;
    current = s;
    nameOf = name;
    if (picking !== null && !s.options.includes(picking)) closePick();
    syncScore(s);
    syncRing(s);
    syncBid(s);
    syncGoal(s);
    const fresh = syncHand(s);
    guidance = advice(s);
    if (!explained) hint.textContent = guidance;
    hint.classList.toggle('mine', s.phase === 'play' && s.actor === s.me || s.phase === 'bid' && s.bids[s.me] === undefined);
    log.textContent = report(s);
    ring.classList.toggle('is-idle', s.phase === 'bid');
    if (!before) return;

    const { type, by, card } = s.last;
    // La baza terminada se va a la madriguera de quien la ha ganado.
    if (previous.phase === 'take' && s.phase !== 'take') {
      const home = seatRect(previous.taker);
      before.trick.forEach(({ play, rect }, i) => motion.fly({ from: rect, to: home, card: play.as ? { kind: play.as } : play.card, delay: i * 35, vanish: true, arc: 26, duration: 430 }));
    }
    if (type === 'play' && !previous.trick.some(play => play.card.id === card.id)) {
      const own = dropped?.id === card.id ? dropped.rect : before.hand.get(card.id);
      const shown = s.last.as ? { kind: s.last.as } : card;
      motion.fly({ from: own || seatRect(by), to: rectOf(slots.get(by)?.firstChild), card: shown, hide: slots.get(by)?.firstChild, flip: !own, arc: own ? 0 : 14 });
    }
    dropped = null;
    if (type === 'deal') {
      const box = rectOf(ring.offsetParent ? ring : mat), from = { left: box.left + box.width / 2 - 24, top: box.top + box.height / 2 - 34, width: 48, height: 67, right: box.left + box.width / 2 + 24, bottom: box.top + box.height / 2 + 33 };
      const wait = previous.phase === 'take' ? 380 : 60;
      fresh.forEach(([item, dealt], i) => motion.fly({ from, to: rectOf(item), card: dealt, hide: item, flip: true, delay: wait + i * 55 }));
    }
    for (const [id, item] of held) {
      const old = before.hand.get(id), now = rectOf(item);
      if (!old || still()) continue;
      const x = old.left - now.left, y = old.top - now.top;
      if (Math.abs(x) + Math.abs(y) > 1) item.animate?.([{ translate: `${x}px ${y}px` }, { translate: '0 0' }], { duration: 230, easing: 'ease-out' });
    }
    announce(s, previous);
  }

  function stop() {
    motion.clear();
    burning?.cancel();
    resized.disconnect();
  }
  return { match, root, update, stop };
}
