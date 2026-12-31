import { node } from '../table/elements.js';
import { hues } from './art.js';
import { picture, thing } from './pieces.js';

export const still = () => document.hidden || matchMedia('(prefers-reduced-motion: reduce)').matches;
const rectOf = item => item?.getBoundingClientRect();
const visible = rect => rect?.width > 0 && rect.top + rect.height > -80 && rect.top < innerHeight + 80;
const middle = rect => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
const around = ({ x, y }, width, height = width) => ({ left: x - width / 2, top: y - height / 2, width, height });
const tints = color => color === 'wild' ? ['red', 'yellow', 'green', 'blue'].map(key => hues[key][1]) : hues[color].slice(0, 3);
const ease = 'cubic-bezier(.3,.7,.25,1)';
const loud = { infect: 'germ-hit', destroy: 'germ-break', unvaccine: 'germ-pop', cure: 'germ-cure', vaccine: 'germ-shield', immune: 'germ-lock', place: 'germ-place', steal: 'germ-steal',
  swap: 'germ-swap', beds: 'germ-swap', sneeze: 'germ-sneeze', quarantine: 'germ-tape', discard: 'deal' };

// Cada jugada se cuenta por tiempos: la carta llega, golpea y deja su efecto. La mesa se pinta en ese mismo instante.
export function createMotion({ root, field, stock, pile, rows, hand, paint, sound }) {
  const air = node('div', undefined, 'an-air');
  air.setAttribute('aria-hidden', 'true');
  root.append(air);
  const pending = new Set(), flights = new Set();

  // Lo que queda por pasar. Un estado nuevo lo da todo por hecho: la mesa nunca va por detrás de la partida.
  function later(ms, run) {
    if (ms <= 0) return void run();
    const job = { run, timer: setTimeout(() => { pending.delete(job); run(); }, ms) };
    pending.add(job);
  }
  function finish() {
    for (const job of [...pending]) { clearTimeout(job.timer); pending.delete(job); job.run(); }
    for (const land of [...flights]) land();
    air.replaceChildren();
  }

  // Con retraso, la pieza no existe hasta que le toca salir.
  function launch(item, frames, { delay = 0, ...options }, done) {
    if (delay > 0) return later(delay, () => launch(item, frames, options, done));
    air.append(item);
    const animation = item.animate(frames, { fill: 'both', easing: ease, ...options });
    const land = () => {
      if (!flights.delete(land)) return;
      item.remove();
      animation.cancel();
      done?.();
    };
    flights.add(land);
    animation.onfinish = land;
  }
  // De un sitio a otro. `stops` son paradas intermedias: { rect, turn, offset }.
  function fly(content, from, to, { delay = 0, duration = 380, turn = 0, arc = 0, stops = [], flip = false, fade = false, easing = ease, hide, done } = {}) {
    if (!visible(from) && !visible(to)) return done?.();
    const size = [from, to, ...stops.map(stop => stop.rect)].reduce((most, rect) => rect.width > most.width ? rect : most);
    const item = node('div', undefined, 'an-flight');
    item.style.width = size.width + 'px';
    item.classList.toggle('tight', content.dataset.tight === 'true');
    item.append(content);
    if (flip) {
      item.append(picture());
      item.lastChild.classList.add('rear');
    }
    const place = (rect, angle, lift = 0, face = '') => {
      const { x, y } = middle(rect);
      return `translate(${x - size.width / 2}px,${y - size.height / 2 + lift}px) rotate(${angle}deg) scale(${rect.width / size.width})${face}`;
    };
    const frames = [{ transform: place(from, 0, 0, flip ? ' rotateY(180deg)' : ''), ...(fade && { opacity: 1 }) }];
    for (const stop of stops) frames.push({ transform: place(stop.rect, stop.turn ?? 0), offset: stop.offset, ...(fade && { opacity: 1 }) });
    if (arc) {
      const a = middle(from), b = middle(to);
      frames.push({ transform: place(around({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, Math.max(from.width, to.width) * 1.2, Math.max(from.height, to.height) * 1.2), turn / 2, arc, flip ? ' rotateY(70deg)' : ''), offset: .5, ...(fade && { opacity: 1 }) });
    }
    // La opacidad aplana el giro en tres dimensiones: solo la lleva quien se desvanece.
    frames.push({ transform: place(to, turn, 0, flip ? ' rotateY(0deg)' : ''), ...(fade && { opacity: 0 }) });
    // Con paradas, cada tramo lleva su propio ritmo.
    if (stops.length) for (const frame of frames) frame.easing = ease;
    if (hide) hide.style.visibility = 'hidden';
    launch(item, frames, { duration, delay, easing: stops.length ? 'linear' : easing }, () => { if (hide) hide.style.visibility = ''; done?.(); });
  }

  function burst(rect, colors, { count = 12, reach = 46, size = 9, kind = '' } = {}) {
    if (!visible(rect)) return;
    const { x, y } = middle(rect);
    for (let i = 0; i < count; i++) {
      const drop = node('i', undefined, 'an-drop ' + kind), turn = (i + Math.random() * .7) / count * Math.PI * 2, far = reach * (.6 + Math.random() * .7);
      drop.style.cssText = `background:${colors[i % colors.length]};width:${size * (.6 + Math.random() * .8)}px`;
      const from = `translate(${x}px,${y}px) translate(-50%,-50%)`;
      launch(drop, [{ transform: from + ' scale(.4)', opacity: 1 },
        { transform: `${from} translate(${Math.cos(turn) * far}px,${Math.sin(turn) * far}px) scale(1)`, opacity: 1, offset: .55 },
        { transform: `${from} translate(${Math.cos(turn) * far * 1.15}px,${Math.sin(turn) * far * 1.15 + reach * .5}px) scale(.2)`, opacity: 0 }], { duration: 520 + Math.random() * 240, easing: 'ease-out' });
    }
  }
  function wave(rect, color, inward = false) {
    if (!visible(rect)) return;
    const item = node('i', undefined, 'an-wave'), { x, y } = middle(rect), size = rect.width * 1.1;
    item.style.cssText = `width:${size}px;border-color:${color}`;
    const place = `translate(${x - size / 2}px,${y - size / 2}px)`;
    launch(item, inward ? [{ transform: place + ' scale(2)', opacity: 0 }, { transform: place + ' scale(1)', opacity: 1 }] : [{ transform: place + ' scale(.6)', opacity: 1 }, { transform: place + ' scale(1.9)', opacity: 0 }],
      { duration: inward ? 260 : 480, easing: 'ease-out' });
  }
  function rise(rect, color) {
    if (!visible(rect)) return;
    const { x, y } = middle(rect);
    for (let i = 0; i < 5; i++) {
      const plus = node('b', '+', 'an-plus'), side = (i - 2) * rect.width * .2;
      plus.style.color = color;
      launch(plus, [{ transform: `translate(${x + side}px,${y + rect.height * .25}px) translate(-50%,-50%) scale(.4)`, opacity: 0 }, { opacity: 1, offset: .25 },
        { transform: `translate(${x + side * 1.3}px,${y - rect.height * (.5 + i % 2 * .25)}px) translate(-50%,-50%) scale(1)`, opacity: 0 }], { duration: 700, delay: i * 55, easing: 'ease-out' });
    }
  }
  const jolt = (item, strength = 6) => item?.animate?.([0, -1, 1, -.7, .5, 0].map(step => ({ translate: step * strength + 'px 0' })), { duration: 340, easing: 'ease-out' });
  const pop = item => item?.animate?.([{ scale: .5 }, { scale: 1.16, offset: .55 }, { scale: .96, offset: .8 }, { scale: 1 }], { duration: 420, easing: 'ease-out' });

  const thud = item => item?.animate?.([{ scale: 1.14 }, { scale: .95, offset: .55 }, { scale: 1 }], { duration: 260, easing: 'ease-out' });

  const slot = (player, color) => rows.get(player)?.slots.get(color)?.item;
  // El virus o la medicina sale de la carta y cae de golpe sobre el órgano.
  function slam(type, color, rect, delay, done) {
    const art = around(middle(rect), rect.width * .8);
    fly(thing(type, color), around({ x: middle(rect).x, y: middle(rect).y - rect.height * .55 }, rect.width * 1.5), art, { delay, duration: 210, turn: type === 'virus' ? 200 : 0, easing: 'cubic-bezier(.6,0,.9,.5)', done });
  }
  // El brazo de Manos largas: sale de quien roba, cruza la mesa y vuelve con el botín.
  function snatch(from, to, organ, delay, grabbed, done) {
    const a = middle(from), b = middle(to), length = Math.hypot(b.x - a.x, b.y - a.y), turn = Math.atan2(b.y - a.y, b.x - a.x);
    const arm = node('div', undefined, 'an-arm'), sleeve = node('i'), glove = node('div', undefined, 'an-glove'), size = Math.max(66, to.width * 1.2);
    arm.append(sleeve);
    // La manga asoma por un extremo fijo, como si saliera de dentro.
    const reach = Math.max(0, length - size * .3);
    arm.style.cssText = `width:${reach}px;left:${a.x}px;top:${a.y - 12}px;transform:rotate(${turn}rad)`;
    glove.style.width = size + 'px';
    glove.append(thing('tool', 'hand'));
    const hold = point => `translate(${point.x - size / 2}px,${point.y - size / 2}px) rotate(${turn - Math.PI / 2}rad)`;
    launch(arm, [{ opacity: 1 }, { opacity: 1 }], { duration: 760, delay });
    later(delay, () => sleeve.animate([{ transform: 'translateX(-100%)', easing: ease }, { transform: 'none', offset: .36 }, { transform: 'none', offset: .48, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: 'translateX(-100%)' }], { duration: 760, fill: 'both' }));
    launch(glove, [{ transform: hold(a) + ' scale(.6)', easing: ease }, { transform: hold(b) + ' scale(1.1)', offset: .36, easing: 'linear' }, { transform: hold(b) + ' scale(.95)', offset: .48, easing: 'cubic-bezier(.5,0,.3,1)' }, { transform: hold(a) + ' scale(.9)' }], { duration: 760, delay, easing: 'linear' }, done);
    later(delay + 320, () => {
      grabbed();
      fly(organ, to, from, { duration: 395, delay: 45, easing: 'cubic-bezier(.5,0,.3,1)' });
    });
  }

  const cardRect = width => around({ x: innerWidth / 2, y: innerHeight * .42 }, width, width * 1.4);
  function seat(id, size = 30) {
    const rect = rectOf(rows.get(id)?.who);
    return visible(rect) ? around({ x: rect.left + Math.min(rect.width / 2, 40), y: rect.top + rect.height / 2 }, size, size * 1.4) : null;
  }

  // El órgano con lo que lleve encima, para que viaje entero.
  function tile(item) {
    const copy = item.cloneNode(true);
    copy.classList.remove('target', 'over', 'chosen', 'looked');
    copy.tabIndex = -1;
    copy.dataset.tight = String(!!item.closest('.tight'));
    copy.querySelector('.an-chip')?.remove();
    return copy;
  }

  // Lo que hay en la mesa antes de cambiarla.
  function capture(dropped) {
    finish();
    const cards = new Map([...hand].map(([id, item]) => [id, rectOf(item)])), organs = new Map();
    for (const row of rows.values()) for (const { item, organ } of row.slots.values()) if (organ) organs.set(organ.id, { rect: rectOf(item), art: tile(item) });
    if (dropped) cards.set(dropped.id, dropped.rect);
    return { cards, organs };
  }

  // Cuándo se pinta cada cosa: `hit` es el golpe de la carta y `at` el momento de cada hueco.
  function plan(before, s) {
    const { last } = s;
    if (still() || !root.animate || !last || !before || before.match !== s.match || s.seq !== before.seq + 1) return null;
    const mine = last.by === s.me, aimed = !!last.a, big = ['swap', 'beds', 'sneeze', 'quarantine'].includes(last.effect);
    const hit = last.effect === 'discard' ? 60 : mine ? (big ? 640 : 330) : 1080, times = new Map();
    let end = hit + 260;
    const mark = (player, color, ms) => { times.set(player + color, ms); end = Math.max(end, ms); };
    if (['infect', 'destroy', 'vaccine', 'immune'].includes(last.effect)) mark(last.a.player, last.a.color, hit + 200);
    else if (last.effect === 'steal') { mark(last.a.player, last.a.color, hit + 320); mark(last.by, last.a.color, hit + 770); }
    else if (last.effect === 'swap') for (const ref of [last.a, last.b]) for (const color of [last.a.color, last.b.color]) mark(ref.player, color, hit + 640);
    else if (last.effect === 'beds') for (const player of [last.by, last.player]) for (const color of ['red', 'green', 'blue', 'yellow', 'wild']) mark(player, color, hit + 760);
    else if (last.effect === 'sneeze') last.moves.forEach((move, i) => {
      const source = before.players.find(player => player.id === last.by)?.body.find(organ => organ.id === move.from);
      if (source) mark(last.by, source.color, hit + i * 130);
      mark(move.to.player, move.to.color, hit + i * 130 + 470);
    });
    return { mine, aimed, hit, end, at: (player, color) => times.get(player + color) ?? hit };
  }

  function show(cue, last, seen, target) {
    const { card } = last, from = seen.cards.get(card.id), center = cardRect(Math.min(innerWidth * .44, 190));
    const landing = target ? around(middle(target), target.width * .5, target.width * .7) : around(middle(center), center.width * .75, center.height * .75);
    if (cue.mine && target) return fly(picture(card), from ?? landing, landing, { duration: cue.hit, fade: true, turn: -8 });
    // Las de los demás se paran en el centro para que dé tiempo a leerlas.
    fly(picture(card), (cue.mine ? from : seat(last.by)) ?? center, landing, { duration: cue.hit + 60, fade: true, stops: [{ rect: center, offset: .26, turn: -3 }, { rect: center, offset: .76, turn: 2 }] });
  }

  function effect(cue, last, seen) {
    const { hit } = cue, target = last.a && slot(last.a.player, last.a.color), rect = rectOf(target), old = last.a && seen.organs.get(last.a.organ), colors = last.card && last.card.color !== 'purple' ? tints(last.card.color) : ['#ffd049', '#fff', '#c79bff'];
    if (last.effect === 'place') later(hit, () => { pop(target); wave(rect, hues[last.card.color][1]); burst(rect, colors, { count: 10, reach: rect.width * .8 }); });
    if (['infect', 'destroy', 'vaccine', 'immune'].includes(last.effect)) slam(last.card.type, last.card.color, rect, hit - 20, () => {
      if (last.effect === 'infect') { jolt(target); burst(rect, colors, { count: 16, reach: rect.width }); }
      if (last.effect === 'vaccine') { pop(target); wave(rect, '#d9f6ff', true); rise(rect, '#d9f6ff'); }
      if (last.effect === 'immune') { pop(target); wave(rect, '#ffe07a', true); wave(rect, '#ffe07a'); burst(rect, ['#ffe07a', '#fff'], { count: 12, reach: rect.width, kind: 'star' }); }
      if (last.effect === 'destroy') { jolt(target, 9); shatter(old, rect, last.a.color); }
    });
    if (last.effect === 'unvaccine') {
      slam('virus', last.card.color, rect, hit - 200);
      later(hit, () => { jolt(target); wave(rect, '#d9f6ff'); burst(rect, ['#e9fbff', '#a9e3ff', '#ffffff'], { count: 16, reach: rect.width, kind: 'shard' }); });
    }
    if (last.effect === 'cure') {
      slam('medicine', last.card.color, rect, hit - 200);
      later(hit, () => {
        pop(target);
        rise(rect, '#a9f58a');
        const small = around(middle(rect), rect.width * .5);
        fly(thing('virus', last.layer), small, { ...small, top: small.top - rect.height * .7 }, { duration: 520, turn: 160, fade: true });
        burst(rect, tints(last.layer), { count: 9, reach: rect.width * .8 });
      });
    }
    if (last.effect === 'steal' && old) {
      const to = rectOf(slot(last.by, last.a.color));
      snatch(to, old.rect, old.art, hit, () => jolt(target), () => { const own = slot(last.by, last.a.color); thud(own); burst(to, tints(last.a.color), { count: 10, reach: to.width * .8 }); });
    }
    if (last.effect === 'swap') later(hit, () => {
      for (const [ref, other, arc] of [[last.a, last.b, -46], [last.b, last.a, 46]]) {
        const from = seen.organs.get(ref.organ), to = slot(other.player, ref.color);
        if (!from || !to) continue;
        paint(ref.player, ref.color, null);
        fly(from.art, from.rect, rectOf(to), { duration: 640, arc, turn: 360, easing: 'cubic-bezier(.45,0,.3,1)', done: () => thud(to) });
      }
    });
    if (last.effect === 'beds') later(hit, () => {
      for (const [id, other, arc] of [[last.by, last.player, -18], [last.player, last.by, 18]]) [...rows.get(id)?.slots ?? []].forEach(([color, { item, organ }], i) => {
        if (!organ) return;
        const from = rectOf(item), art = tile(item), to = slot(other, color);
        paint(id, color, null);
        fly(art, from, rectOf(to), { duration: 560, delay: i * 45, arc, easing: 'cubic-bezier(.45,0,.3,1)', done: () => thud(to) });
      });
    });
    if (last.effect === 'sneeze') last.moves.forEach((move, i) => {
      const from = seen.organs.get(move.from)?.rect, to = slot(move.to.player, move.to.color), there = rectOf(to);
      if (!from || !to) return;
      later(hit + i * 130, () => {
        burst(from, ['#ffffff', '#d5f1ff', '#a9e3ff'], { count: 14, reach: from.width * 1.3, size: 11 });
        fly(thing('virus', move.layer), around(middle(from), from.width * .6), around(middle(there), there.width * .6), { duration: 470, arc: -34, turn: 260, done: () => { jolt(to); burst(there, tints(move.layer), { count: 14, reach: there.width }); } });
      });
    });
  }
  // El órgano se parte en dos y cae.
  function shatter(old, rect, color) {
    if (!old) return;
    for (const side of [-1, 1]) {
      const half = node('div', undefined, 'an-flight an-half'), { x, y } = middle(rect), size = rect.width, place = `translate(${x - size / 2}px,${y - rect.height / 2}px)`;
      half.style.width = size + 'px';
      half.style.clipPath = side < 0 ? 'polygon(-20% -20%,56% -20%,42% 30%,60% 55%,44% 120%,-20% 120%)' : 'polygon(56% -20%,120% -20%,120% 120%,44% 120%,60% 55%,42% 30%)';
      half.classList.toggle('tight', old.art.dataset.tight === 'true');
      half.append(old.art.cloneNode(true));
      launch(half, [{ transform: place, opacity: 1 }, { transform: `${place} translate(${side * size * .3}px,${-size * .14}px) rotate(${side * 16}deg)`, opacity: 1, offset: .35 }, { transform: `${place} translate(${side * size * .62}px,${size * .8}px) rotate(${side * 58}deg)`, opacity: 0 }], { duration: 720, easing: 'ease-in' });
    }
    burst(rect, tints(color), { count: 20, reach: rect.width * 1.25, size: 11 });
  }

  function tapes(ids, delay) {
    for (const [i, id] of ids.entries()) {
      const rect = rectOf(rows.get(id)?.item);
      if (!visible(rect)) continue;
      const tape = node('div', undefined, 'an-tape'), { y } = middle(rect);
      tape.style.cssText = `left:${rect.left - 8}px;top:${y - 15}px;width:${rect.width + 16}px`;
      launch(tape, [{ transform: 'rotate(-3deg) scaleX(0)', opacity: 1 }, { transform: 'rotate(-3deg) scaleX(1)', offset: .22 }, { transform: 'rotate(-3deg) scaleX(1)', opacity: 1, offset: .85 }, { transform: 'rotate(-3deg) scaleX(1)', opacity: 0 }], { duration: 1500, delay: delay + i * 110 });
    }
  }

  // Cartas que se van al descarte y cartas que se roban.
  function deal(cue, before, s, seen) {
    const { last } = s, heap = rectOf(pile), pack = rectOf(stock), gone = before.hand.filter(card => !hand.has(card.id) && card.id !== last.card?.id);
    gone.forEach((card, i) => seen.cards.get(card.id) && fly(picture(card), seen.cards.get(card.id), heap, { delay: (last.effect === 'quarantine' ? cue.hit : 0) + i * 70, turn: 12 - i * 9, fade: true }));
    for (const player of s.players) {
      if (player.id === s.me) continue;
      const spot = seat(player.id), prior = before.players.find(item => item.id === player.id);
      if (!spot || !prior) continue;
      const out = last.effect === 'quarantine' && player.id !== last.by ? prior.count : last.effect === 'discard' && player.id === last.by ? last.count : 0;
      for (let i = 0; i < out; i++) fly(picture(), spot, heap, { delay: (last.effect === 'quarantine' ? cue.hit : 0) + i * 70, turn: 10 - i * 8, fade: true });
      const taken = player.count - (prior.count - out - (last.card && player.id === last.by ? 1 : 0));
      for (let i = 0; i < taken; i++) fly(picture(), pack, spot, { delay: cue.end + i * 80, fade: true });
    }
    const fresh = s.hand.filter(card => !before.hand.some(old => old.id === card.id));
    fresh.forEach((card, i) => {
      const item = hand.get(card.id);
      fly(picture(card), pack, rectOf(item), { delay: (last.effect === 'discard' ? 200 : cue.mine ? cue.hit : cue.end) + i * 90, duration: 420, flip: true, arc: -24, hide: item });
    });
    slide(seen);
  }
  // Las que se quedan se corren a su sitio nuevo.
  function slide(seen) {
    for (const [id, item] of hand) {
      const was = seen.cards.get(id), now = rectOf(item);
      if (was && Math.abs(was.left - now.left) > 1) item.animate([{ translate: `${was.left - now.left}px 0` }, { translate: '0 0' }], { duration: 300, easing: ease });
    }
  }

  function run(cue, before, s, seen) {
    const { last } = s;
    later(cue.hit, () => sound(loud[last.effect]));
    if (last.card) show(cue, last, seen, last.effect === 'swap' ? null : last.a && rectOf(slot(last.a.player, last.a.color)));
    effect(cue, last, seen);
    if (last.effect === 'quarantine') tapes(s.players.filter(player => player.id !== last.by).map(player => player.id), cue.hit);
    deal(cue, before, s, seen);
  }
  // El reparto de una partida nueva.
  function opening(s) {
    if (still() || !root.animate) return;
    const pack = rectOf(stock);
    s.hand.forEach((card, i) => { const item = hand.get(card.id); fly(picture(card), pack, rectOf(item), { delay: 180 + i * 130, duration: 480, flip: true, arc: -30, hide: item }); });
    for (const player of s.players) if (player.id !== s.me) for (let i = 0; i < player.count; i++) { const spot = seat(player.id); if (spot) fly(picture(), pack, spot, { delay: 120 + i * 130, fade: true }); }
  }
  // Cada órgano sano sube de la mesa a la vitrina de quien gana.
  function celebrate({ box, veil, tiles, champion }) {
    const from = tiles.map(tile => rectOf(slot(champion, tile.dataset.color)));
    root.append(veil);
    box.classList.add('fresh');
    const leave = () => { if (!veil.classList.contains('gone')) { veil.classList.add('gone'); setTimeout(() => veil.remove(), 500); } };
    veil.onclick = leave;
    box.scrollIntoView({ block: 'nearest' });
    tiles.forEach((tile, i) => {
      const to = rectOf(tile);
      tile.style.visibility = 'hidden';
      later(520 + i * 170, () => fly(tile.cloneNode(true), from[i] ?? to, to, { duration: 460, arc: -30, turn: 360, easing: 'cubic-bezier(.4,0,.3,1)', done: () => { tile.style.visibility = ''; thud(tile); burst(to, tints(tile.dataset.color), { count: 9, reach: to.width * .8 }); sound('germ-place'); } }));
    });
    const face = rectOf(box.querySelector('.an-champion'));
    later(330, () => { burst(face, ['#ffe07a', '#fff', '#ffb52e'], { count: 18, reach: face.width * 1.1, size: 13, kind: 'star' }); });
    later(3400, leave);
  }
  return { capture, plan, run, later, finish, opening, celebrate };
}
