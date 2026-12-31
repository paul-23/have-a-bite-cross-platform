import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { button, cardName, chips, colors, effects, mark, organName, outcome, picture, thing } from './pieces.js';
import { createFinale } from './finale.js';
import { createMotion, still } from './motion.js';
import { news } from './news.js';
import { handle } from './touch.js';

const fill = (text, values) => tr(text).replace(/\{(\w+)\}/g, (_mark, key) => values[key]);
const same = (a, b) => a.player === b.player && a.organ === b.organ;
const picks = { virus: 'Toca el órgano que quieres atacar', medicine: 'Toca el órgano que quieres proteger', thief: 'Toca el órgano que quieres robar',
  transplant: 'Toca los dos órganos que quieres cambiar', error: 'Toca el cuerpo que quieres quedarte' };
const none = { virus: 'Ahora no hay ningún órgano que pueda infectar', medicine: 'Ahora no hay ningún órgano que pueda curar o vacunar', thief: 'Nadie tiene un órgano que te falte y se deje robar',
  transplant: 'Ahora no hay dos órganos que se puedan cambiar', contagion: 'No tienes virus que pasar, o nadie a quien pasarlos', organ: 'Este órgano ya lo tienes' };

// La mesa se crea una vez y cada estado solo cambia lo que hace falta.
export function createTable(send, mobile, rules) {
  const root = node('div', undefined, 'an-table');
  const top = node('div', undefined, 'an-top'), words = node('div', undefined, 'an-words'), heading = node('strong'), story = node('span');
  heading.setAttribute('role', 'status');
  words.append(heading, story);
  const stock = node('div', undefined, 'an-stock'), left = node('b'), pile = node('div', undefined, 'an-pile');
  stock.append(picture(), left);
  top.append(words, stock, pile);
  // Lo único que se desliza, y solo si no caben todos, es la lista de rivales.
  const field = node('div', undefined, 'an-field'), others = node('div', undefined, 'an-others'), own = node('div', undefined, 'an-own');
  const dock = node('section', undefined, 'an-dock'), bar = node('div', undefined, 'an-bar'), advice = node('div', undefined, 'an-advice'), title = node('strong'), detail = node('span');
  dock.setAttribute('aria-label', tr('Tu mano'));
  advice.setAttribute('aria-live', 'polite');
  advice.append(title, detail);
  const no = button(undefined, 'an-no', () => { mode = {}; refresh(); }), go = button('', 'an-go');
  no.append(mark('close'));
  no.setAttribute('aria-label', tr('Cancelar'));
  bar.append(advice, no, go);
  const tray = node('div', undefined, 'an-hand');
  dock.append(bar, tray);
  const wires = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  wires.setAttribute('class', 'an-wires');
  wires.setAttribute('aria-hidden', 'true');
  field.append(others);
  root.append(top, field, own, wires, dock);

  const rows = new Map(), hand = new Map();
  // `mode` es lo que se está haciendo: apuntar con una carta, elegir qué descartar o mirar un órgano.
  let s = null, mode = {}, targets = [], dropped = null, busy = false, over = null, finale = null, live = false;

  const playing = () => s?.phase === 'play' && s.turn === s.me && !busy;
  const cardOf = id => s.hand.find(card => card.id === id);
  const playerOf = id => s.players.find(player => player.id === id);
  const organOf = ref => playerOf(ref.player)?.body.find(organ => organ.id === ref.organ);

  // Asientos y huecos
  function createRow(id) {
    const item = node('article', undefined, 'an-row'), who = node('div', undefined, 'an-who'), face = node('span', undefined, 'an-face'), name = node('strong'), line = node('span', undefined, 'an-line');
    const pips = node('span', undefined, 'an-pips'), count = node('span', undefined, 'an-count'), info = node('div'), body = node('div', undefined, 'an-body');
    for (let i = 0; i < 4; i++) pips.append(node('i'));
    pips.setAttribute('role', 'img');
    line.append(pips, count);
    info.append(name, line);
    who.append(face, info);
    const all = button(undefined, 'an-all');
    all.hidden = true;
    const slots = new Map();
    for (const color of colors) {
      const slot = button(undefined, 'an-slot ' + color);
      slot.dataset.color = color;
      slot.onclick = () => touch(id, color);
      slots.set(color, { item: slot, organ: undefined, key: null });
      body.append(slot);
    }
    item.append(who, body, all);
    return { item, who, face, name, pips, count, all, slots, look: '' };
  }
  function status(organ) {
    const [layer] = organ.layers;
    return !layer ? '' : layer.type === 'virus' ? tr('Infectado') : organ.layers.length > 1 ? tr('Inmune') : tr('Vacunado');
  }
  function paint(id, color, organ) {
    const slot = rows.get(id)?.slots.get(color), key = organ ? organ.id + organ.layers.map(layer => layer.id).join() : '';
    if (!slot || slot.key === key) return;
    Object.assign(slot, { key, organ });
    const { item } = slot, [layer, second] = organ?.layers ?? [], sick = layer?.type === 'virus', parts = [thing('organ', color, organ ? 'an-organ' : 'an-missing')];
    if (sick) parts.push(thing('virus', layer.color, 'an-virus'));
    else if (layer) {
      parts.push(node('i', undefined, 'an-bubble'));
      const badge = node('i', undefined, 'an-badge ' + layer.color);
      badge.append(mark(second ? 'lock' : 'plus'));
      parts.push(badge);
    }
    const label = node('span', undefined, 'an-label');
    label.textContent = organ && layer ? status(organ) : color === 'wild' ? tr('Célula') : organName(color);
    item.replaceChildren(...parts, label);
    item.className = ['an-slot', color, organ && 'full', sick && 'sick', layer && !sick && (second ? 'immune' : 'safe')].filter(Boolean).join(' ');
    item.setAttribute('aria-label', [organName(color), organ ? status(organ) || tr('Sano') : tr('Falta'), playerOf(id)?.name].join(', '));
  }
  function seat(player) {
    const row = rows.get(player.id), look = JSON.stringify([player.profile, player.name]);
    if (row.look !== look) {
      row.look = look;
      row.face.replaceChildren(mobile.avatar(player.profile || player));
      row.name.textContent = player.name;
    }
    [...row.pips.children].forEach((pip, i) => pip.classList.toggle('on', i < player.healthy));
    row.pips.setAttribute('aria-label', fill('{n} de 4 órganos sanos', { n: player.healthy }));
    row.count.textContent = player.online ? player.count : tr('Sin conexión');
    row.count.classList.toggle('off', !player.online);
    row.item.classList.toggle('close', s.phase === 'play' && player.healthy === 3);
    row.item.classList.toggle('winner', s.phase === 'finished' && s.winners.includes(player.id));
  }

  // Lo que se puede tocar con la carta elegida.
  function aim() {
    const card = mode.card && cardOf(mode.card), options = card && s.options[card.id] || [];
    if (!card) return [];
    const on = (ref, chip, run, extra) => ({ slot: rows.get(ref.player)?.slots.get(organOf(ref)?.color), chip, run, ...extra });
    const play = index => () => commit(card, index);
    if (card.type === 'organ') return options.map((_option, i) => ({ slot: rows.get(s.me).slots.get(card.color), chip: 'place', run: play(i) }));
    if (card.type === 'virus' || card.type === 'medicine') return options.map((option, i) => on(option.a, outcome(card.type, organOf(option.a)), play(i)));
    if (card.type === 'thief') return options.map((option, i) => on(option.a, 'steal', play(i)));
    if (card.type === 'error') return options.map((option, i) => ({ row: rows.get(option.player), chip: 'beds', run: play(i) }));
    if (card.type === 'transplant') {
      if (!mode.first) {
        const seen = [];
        for (const { a, b } of options) for (const ref of [a, b]) if (!seen.some(item => same(item, ref))) seen.push(ref);
        return seen.map(ref => on(ref, 'pick', () => { mode.first = ref; refresh(); }));
      }
      return [on(mode.first, null, () => { mode.first = null; refresh(); }, { chosen: true }),
        ...options.flatMap(({ a, b }, i) => same(a, mode.first) ? [on(b, 'swap', play(i))] : same(b, mode.first) ? [on(a, 'swap', play(i))] : [])];
    }
    if (card.type === 'contagion' && options.length) {
      // Se propone un reparto y tocar otro órgano lo cambia por el que más se le parece.
      mode.plan ??= 0;
      const now = options[mode.plan].moves, seen = [], alike = moves => moves.filter(move => now.some(other => other.from === move.from && same(other.to, move.to))).length;
      for (const { moves } of options) for (const { to } of moves) if (!seen.some(item => same(item, to))) seen.push(to);
      return seen.map(ref => {
        const chosen = now.some(move => same(move.to, ref));
        return on(ref, chosen ? 'sneeze' : 'pick', () => {
          const best = options.map(({ moves }, i) => [moves.some(move => same(move.to, ref)) ? alike(moves) : -1, i]).sort((a, b) => b[0] - a[0])[0][1];
          mode.plan = chosen ? mode.plan : best;
          refresh();
        }, { chosen });
      });
    }
    return [];
  }
  // Las cartas que se juegan de una vez llevan su botón.
  function direct() {
    const card = mode.card && cardOf(mode.card), options = card && s.options[card.id] || [];
    if (!options.length) return null;
    if (card.type === 'organ') return [tr('Colocar'), 0];
    if (card.type === 'glove') return [tr('¡A cuarentena!'), 0];
    if (card.type === 'contagion') return [tr('¡Achís!'), mode.plan ?? 0];
    return null;
  }
  function commit(card, index, rect) {
    if (!playing()) return;
    dropped = rect ? { id: card.id, rect } : null;
    act('play', { id: card.id, index });
  }
  function act(event, data) {
    busy = true;
    root.classList.add('busy');
    // Con la jugada aceptada, quien libera la mesa es el estado que la trae.
    const asked = s;
    send(event, data, ok => {
      if (ok && s === asked) return;
      if (!ok) dropped = null;
      release();
      refresh();
    });
  }

  function release() {
    busy = false;
    root.classList.remove('busy');
  }

  function choose(id) {
    mobile.feedback('select');
    if (mode.discard) {
      mode.discard.has(id) ? mode.discard.delete(id) : mode.discard.add(id);
      return refresh();
    }
    mode = mode.card === id ? {} : { card: id };
    refresh();
    reveal();
  }
  // Si lo que se puede tocar queda fuera de la vista, la lista baja o sube hasta ello.
  function reveal() {
    if (!playing() || !targets.length) return;
    const frame = field.getBoundingClientRect(), spots = targets.map(target => (target.slot ?? target.row).item);
    if (field.scrollHeight <= field.clientHeight + 1 || spots.some(item => own.contains(item))) return;
    const inside = item => { const rect = item.getBoundingClientRect(); return rect.top >= frame.top && rect.bottom <= frame.bottom; };
    if (spots.some(inside)) return;
    const rect = spots[0].getBoundingClientRect();
    field.scrollTo({ top: field.scrollTop + rect.top - frame.top - (frame.height - rect.height) / 2, behavior: still() ? 'auto' : 'smooth' });
  }
  function touch(id, color) {
    const slot = rows.get(id).slots.get(color), target = targets.find(item => item.slot === slot);
    if (target && playing()) { mobile.feedback('select'); return target.run(); }
    if (mode.discard) return;
    if (mode.card && playing()) return nudge();
    mode = slot.organ ? { look: { id, color } } : {};
    refresh();
  }
  const nudge = () => advice.animate?.([{ translate: '0' }, { translate: '-5px' }, { translate: '5px' }, { translate: '0' }], { duration: 220 });

  // La barra dice siempre qué se puede hacer ahora.
  function advise() {
    const card = mode.card && cardOf(mode.card), mine = playing() || busy && s.turn === s.me, options = card && s.options[card.id] || [];
    let text, more = '', action = null, second = false;
    if (mode.discard) {
      const count = mode.discard.size;
      text = tr('¿Cuáles tiras?');
      more = tr('Robas las mismas y pasas');
      action = [count ? fill('Descartar {n}', { n: count }) : tr('Descartar'), () => act('discard', { ids: [...mode.discard] }), !count];
      second = true;
    } else if (card) {
      const move = direct();
      text = cardName(card);
      if (!mine) more = card.type === 'organ' ? tr('Va a tu cuerpo. Con cuatro sanos ganas.') : card.type === 'virus' ? tr('Infecta un órgano de su color. Dos virus lo destruyen.')
        : card.type === 'medicine' ? tr('Cura o vacuna un órgano de su color. Dos vacunas lo blindan.') : tr(effects[card.type]);
      else if (!options.length) more = tr(none[card.type]);
      else if (card.type === 'transplant' && mode.first) more = tr('Ahora toca el órgano por el que lo cambias');
      else if (card.type === 'contagion') more = targets.some(target => !target.chosen) ? tr('Toca otro órgano si prefieres contagiar ese') : tr(effects.contagion);
      else more = card.type === 'organ' ? tr('Colócalo en tu cuerpo') : tr(picks[card.type] ?? effects[card.type]);
      if (mine) action = move ? [move[0], () => commit(card, move[1])] : [tr('Descartar'), () => { mode = { discard: new Set([card.id]) }; refresh(); }, false, true];
    } else if (mode.look) {
      const { id, color } = mode.look, organ = rows.get(id)?.slots.get(color).organ, layer = organ?.layers[0];
      text = organName(color) + (organ && status(organ) ? ' · ' + status(organ).toLowerCase() : '');
      more = !layer ? tr('Sano. Un virus de su color lo infecta y una medicina lo vacuna.') : layer.type === 'virus' ? tr('Otro virus lo destruye. Una medicina lo cura.')
        : organ.layers.length > 1 ? tr('Nada lo infecta ni lo roba. Solo se mueve con Camillas cruzadas.') : tr('Aguanta un virus. Con otra medicina queda inmune.');
    } else {
      text = mine ? tr('Elige una carta') : tr('Tu mano');
      more = mine ? tr('Tócala o arrástrala hasta su objetivo') : s.hand.length ? tr('Toca una carta para ver qué hace') : tr('Estás en cuarentena: robas en tu próximo turno');
    }
    if (!action && mine) action = [tr('Descartar'), () => { mode = { discard: new Set() }; refresh(); }, false, true];
    title.textContent = text;
    detail.textContent = more;
    no.hidden = !second;
    go.hidden = !action;
    if (action) {
      [go.textContent, go.onclick] = action;
      go.disabled = !!action[2] || busy;
      go.classList.toggle('quiet', !!action[3]);
    }
  }

  function refresh() {
    if (!s) return;
    const live = playing();
    targets = live ? aim() : [];
    const card = mode.card && cardOf(mode.card), aiming = live && !!card && !mode.discard;
    root.classList.toggle('aiming', aiming && targets.length > 0);
    root.classList.toggle('discarding', !!mode.discard);
    for (const [id, row] of rows) {
      const whole = targets.find(target => target.row === row);
      row.all.hidden = !whole;
      row.all.onclick = whole?.run ?? null;
      row.item.classList.toggle('target', !!whole || aiming && card.type === 'glove' && id !== s.me);
      if (whole) {
        row.all.replaceChildren(node('span', tr(chips.beds), 'an-chip'));
        row.all.setAttribute('aria-label', tr(chips.beds) + ', ' + playerOf(id).name);
      }
      for (const slot of row.slots.values()) {
        const target = targets.find(item => item.slot === slot), { item } = slot;
        item.querySelector('.an-chip')?.remove();
        item.classList.toggle('target', !!target);
        item.classList.toggle('chosen', !!target?.chosen);
        item.classList.toggle('looked', !!mode.look && mode.look.id === id && slot === row.slots.get(mode.look.color));
        if (target?.chip) item.append(node('span', tr(chips[target.chip]), 'an-chip ' + target.chip));
      }
    }
    for (const [id, item] of hand) {
      const picked = mode.discard ? mode.discard.has(id) : mode.card === id;
      item.classList.toggle('picked', picked);
      item.classList.toggle('useless', live && !mode.discard && !(s.options[id]?.length));
      item.setAttribute('aria-pressed', String(picked));
    }
    advise();
    wire();
  }
  // Las flechas del estornudo: de tus órganos infectados a quien los recibe.
  function wire() {
    wires.replaceChildren();
    for (const { item } of rows.get(s?.me)?.slots.values() ?? []) item.classList.remove('source');
    const card = mode.card && cardOf(mode.card);
    if (card?.type !== 'contagion' || mode.discard || !playing() || !targets.length) return;
    const home = root.getBoundingClientRect(), center = item => { const rect = item.getBoundingClientRect(); return [rect.left - home.left + rect.width / 2, rect.top - home.top + rect.height / 2]; };
    for (const move of s.options[card.id][mode.plan].moves) {
      const source = organOf({ player: s.me, organ: move.from }), start = rows.get(s.me).slots.get(source.color).item, [x, y] = center(start), [a, b] = center(rows.get(move.to.player).slots.get(organOf(move.to).color).item);
      const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      path.setAttribute('d', `M${x} ${y}Q${(x + a) / 2 + (a >= x ? 1 : -1) * 28} ${(y + b) / 2} ${a} ${b}`);
      path.setAttribute('class', source.layers[0].color);
      wires.append(path);
      start.classList.add('source');
    }
  }

  // Arrastrar: el objetivo más cercano al dedo se enciende y soltar encima es tocarlo.
  const inside = (rect, { x, y }, margin) => x > rect.left - margin && x < rect.right + margin && y > rect.top - margin && y < rect.bottom + margin;
  function under(point) {
    if (inside(pile.getBoundingClientRect(), point, 14)) return { pile: true };
    let best = null, least = Infinity;
    for (const target of targets) {
      if (target.chosen && mode.first) continue;
      const rect = (target.slot ?? target.row).item.getBoundingClientRect(), far = Math.hypot(rect.left + rect.width / 2 - point.x, rect.top + rect.height / 2 - point.y);
      if (inside(rect, point, 16) && far < least) { best = target; least = far; }
    }
    if (best) return best;
    const card = cardOf(mode.card), move = direct();
    return move && point.y < dock.getBoundingClientRect().top - 6 ? { run: () => commit(card, move[1]), direct: true } : null;
  }
  function hover(target) {
    if (over === target) return;
    (over?.slot ?? over?.row)?.item.classList.remove('over');
    over = target;
    (over?.slot ?? over?.row)?.item.classList.add('over');
    pile.classList.toggle('over', !!over?.pile);
  }
  function createCard(card) {
    const item = button(undefined, 'an-card');
    item.append(picture(card));
    const tick = node('i', undefined, 'an-tick');
    tick.append(mark('check'));
    item.append(tick);
    item.setAttribute('aria-label', cardName(card));
    item.onclick = () => choose(card.id);
    handle(item, {
      scroller: field,
      allowed: () => playing() && !mode.discard,
      ghost() {
        const copy = picture(card);
        copy.classList.add('an-ghost');
        root.append(copy);
        return copy;
      },
      start() { if (mode.card !== card.id) mode = { card: card.id }; root.classList.add('dragging'); refresh(); },
      move(point) { hover(under(point)); return !!over; },
      drop(point, rect) {
        root.classList.remove('dragging');
        const target = point && playing() ? under(point) : null;
        hover(null);
        if (!target) return;
        if (target.pile) { mode = { discard: new Set([card.id]) }; return refresh(); }
        dropped = { id: card.id, rect };
        const saved = dropped;
        target.run();
        if (busy) dropped = saved;
      }
    });
    return item;
  }

  const motion = createMotion({ root, field, stock, pile, rows, hand, paint, sound: mobile.feedback });
  function pour(next) {
    const { last } = next, open = !last?.card || ['discard', 'infect', 'vaccine', 'immune', 'place'].includes(last.effect) ? null : last.card;
    if (!next.discard) pile.replaceChildren();
    else if (open) pile.replaceChildren(picture(open));
    else if (last?.effect === 'discard' || !pile.firstChild) pile.replaceChildren(picture());
    left.textContent = next.deck;
    stock.setAttribute('aria-label', fill('{n} cartas por robar', { n: next.deck }));
    stock.classList.toggle('empty', !next.deck);
  }

  // Alguien se conecta o vota la revancha: la partida sigue igual y nada de lo que se está viendo se corta.
  const unmoved = next => s && ['match', 'seq', 'turn', 'phase', 'matchClosed'].every(key => s[key] === next[key])
    && next.players.length === s.players.length && next.players.every((player, i) => player.id === s.players[i].id && player.count === s.players[i].count);
  function render(next) {
    if (unmoved(next)) {
      s = next;
      for (const player of s.players) seat(player);
      return refresh();
    }
    const before = s, seen = motion.capture(dropped);
    const fresh = !before || before.match !== next.match, cue = motion.plan(before, next);
    if (fresh || before.seq !== next.seq || before.turn !== next.turn || before.phase !== next.phase) mode = {};
    s = next;
    dropped = null;
    release();
    clearFinale();
    if (rules.parentNode !== field) field.append(rules);
    // El siguiente en jugar va el primero, así se ve de quién viene el peligro.
    const start = s.players.findIndex(player => player.id === s.me), order = s.players.map((_player, i) => s.players[(start + i + 1) % s.players.length]);
    for (const [id, row] of rows) if (!s.players.some(player => player.id === id)) { row.item.remove(); rows.delete(id); }
    for (const player of order) {
      if (!rows.has(player.id)) rows.set(player.id, createRow(player.id));
      const row = rows.get(player.id), parent = player.id === s.me ? own : others;
      if (row.item.parentNode !== parent) parent.append(row.item);
      row.item.classList.toggle('active', s.phase === 'play' && player.id === s.turn);
      motion.later(cue ? cue.hit : 0, () => seat(player));
      for (const color of colors) {
        const organ = player.body.find(item => item.color === color) ?? null, slot = row.slots.get(color);
        if (slot.key === null || !cue) paint(player.id, color, organ);
        else motion.later(cue.at(player.id, color), () => paint(player.id, color, organ));
      }
    }
    others.dataset.count = s.players.length - 1;
    const playing = s.phase === 'play';
    const won = s.phase === 'finished' && !s.matchClosed && s.players.some(player => s.winners.includes(player.id));
    // La jugada que gana aún se ve en la mesa de siempre.
    hold(playing || won && !!cue);
    if (!won || !cue) heading.textContent = s.matchClosed ? tr('Partida cerrada antes de terminar.') : playing ? (s.turn === s.me ? tr('¡Te toca!') : fill('Juega {name}', { name: playerOf(s.turn)?.name ?? '' })) : '';
    top.classList.toggle('mine', playing && s.turn === s.me);
    story.textContent = s.matchClosed ? '' : news(s);
    motion.later(cue ? cue.hit : 0, () => pour(next));
    for (const [id, item] of hand) if (!s.hand.some(card => card.id === id)) { item.remove(); hand.delete(id); }
    for (const card of s.hand) if (!hand.has(card.id)) { const item = createCard(card); hand.set(card.id, item); tray.append(item); }
    refresh();
    if (cue) motion.run(cue, before, s, seen);
    else if (fresh && playing && !s.seq) motion.opening(s);
    // Primero se ve la jugada que gana y después a quien gana.
    if (won) motion.later(cue ? cue.end + 320 : 0, () => crownWinner(!!cue));
    else if (!playing) ended();
  }
  // La mesa ocupa la pantalla justa. Se prueba de más holgada a más apretada hasta que caben todos.
  function fit() {
    if (!s) return;
    const rivals = s.players.length - 1, narrow = innerWidth < 720, low = innerHeight < 521, playing = live;
    for (let level = 0; level < 4; level++) {
      others.classList.toggle('tight', narrow ? rivals > 1 : low);
      own.classList.toggle('tight', narrow ? playing && rivals > 1 && level > 0 : low);
      root.classList.toggle('crowded', narrow && playing && level > 1);
      root.classList.toggle('tiny', playing && level > 2 && (narrow || low));
      if (level > 2) others.style.setProperty('--slot', Math.max(34, Math.floor((field.clientHeight - 12 - 6 * (rivals - 1)) / rivals) - 9) + 'px');
      if (!playing || others.offsetHeight <= field.clientHeight - 12) break;
    }
    // Las reglas, a mano si sobra sitio; con la mesa llena no asoman a medias.
    rules.hidden = !playing || !rules.open && others.offsetHeight + 74 > field.clientHeight;
    peek();
    wire();
  }
  const peek = () => field.classList.toggle('more', field.scrollTop + field.clientHeight < field.scrollHeight - 6);
  new ResizeObserver(fit).observe(root);
  field.addEventListener('scroll', () => { peek(); wire(); }, { passive: true });
  rules.addEventListener('toggle', fit);

  // En partida la página no se mueve: ni barras del navegador que van y vienen, ni mano flotante. Al acabar vuelve a ser una página normal.
  function hold(on) {
    live = on;
    document.documentElement.toggleAttribute('data-fixed', on);
    root.dataset.phase = on ? 'play' : 'finished';
    dock.hidden = !on;
    fit();
  }
  // El final: se aparta todo lo demás y quien gana sube arriba con su cuerpo.
  function crownWinner(animated) {
    finale = createFinale(s, mobile);
    hold(false);
    root.prepend(finale.box);
    top.hidden = true;
    if (animated) motion.celebrate(finale);
    ended();
  }
  // Quien pone la música y el confeti escucha este mismo estado: se le avisa cuando ya lo tiene.
  const ended = () => setTimeout(() => document.dispatchEvent(new Event('hab:finale')), 0);
  function clearFinale() {
    finale?.box.remove();
    finale?.veil.remove();
    finale = null;
    top.hidden = false;
  }
  root.addEventListener('keydown', event => { if (event.key === 'Escape' && (mode.card || mode.discard || mode.look)) { mode = {}; refresh(); } });
  function stop() {
    motion.finish();
    clearFinale();
    document.documentElement.removeAttribute('data-fixed');
  }
  return { root, render, stop };
}
