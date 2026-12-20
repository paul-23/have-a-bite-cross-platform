import { tr } from '../mobile-utils.js';
import { node } from '../table/elements.js';
import { aimed, button, cardFace, crew, details, name as cardName, picture, sorted } from './pieces.js';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// Reinicia la barra de tiempo solo cuando empieza una cuenta nueva.
function countdown(bar, key, ms) {
  bar.hidden = !key;
  if (!key || bar.dataset.key === key) return;
  bar.dataset.key = key;
  bar.style.animation = 'none';
  void bar.offsetWidth;
  bar.style.setProperty('--ms', ms + 'ms');
  bar.style.animation = '';
}

// La mesa se crea una vez por partida y cada estado solo cambia lo que hace falta,
// así lo que estás eligiendo no se pierde cuando otra persona juega.
export function createTable(match, send, feedback) {
  const root = node('div', undefined, 'spark-table');
  const mat = node('div', undefined, 'spark-mat');
  const stock = button(undefined, 'spark-stock', () => { clear(); send('draw'); });
  const stockLabel = node('strong'), stockCount = node('small');
  stock.append(picture(), stockLabel, stockCount);
  const pile = node('div', undefined, 'spark-pile');
  const slot = node('div', undefined, 'spark-slot');
  pile.append(slot);
  const nope = button(undefined, 'spark-nope', () => current?.pending && send('nope', { pending: current.pending.id }));
  const nopeWord = node('strong', tr('¡Negativo!')), nopeLeft = node('small');
  nope.append(nopeWord, nopeLeft);

  // Lo último que ha pasado; mientras una carta espera respuesta, con su cuenta atrás.
  const banner = node('div', undefined, 'spark-event');
  const bannerText = node('strong'), bannerNote = node('span'), bannerTime = node('i', undefined, 'spark-time');
  banner.append(bannerText, bannerNote, bannerTime);

  const shelter = node('div', undefined, 'spark-hide');
  const spot = node('input'), spotText = node('output'), hideTime = node('i', undefined, 'spark-time');
  Object.assign(spot, { type: 'range', min: 0, step: 1, value: 0 });
  spot.setAttribute('aria-label', tr('Posición en el mazo'));
  const quick = node('div', undefined, 'spark-quick');
  const choose = depth => { spot.value = depth === 'end' ? spot.max : depth; describeSpot(); };
  quick.append(button(tr('Arriba'), '', () => choose(0)), button(tr('Al fondo'), '', () => choose('end')),
    button(tr('Al azar'), '', () => send('hide', { depth: 'random' })));
  spot.oninput = describeSpot;
  shelter.append(node('strong', tr('¡Escudo!')), node('p', tr('Esconde la sobrecarga en el mazo. Solo tú sabrás dónde.')),
    spot, spotText, quick, button(tr('Esconderla aquí'), 'primary', () => send('hide', { depth: Number(spot.value) })), hideTime);
  mat.append(stock, pile, nope);

  const risk = node('div', undefined, 'spark-risk');
  const meter = node('div', undefined, 'spark-meter'), fill = node('b'), riskText = node('span');
  meter.append(fill);
  risk.append(meter, riskText);
  const intel = node('div', undefined, 'spark-intel');

  const hint = node('div', undefined, 'spark-hint');
  const message = node('p'), actions = node('div', undefined, 'spark-actions');
  message.setAttribute('role', 'status');
  hint.append(message, actions);
  const line = node('div', undefined, 'spark-line');
  const count = node('strong'), log = node('span');
  line.append(count, log);
  const hand = node('div', undefined, 'spark-hand');
  root.append(mat, banner, shelter, risk, intel, hint, line, hand);

  const held = new Map();
  let current = null, chosen = [], name = id => id;

  function describeSpot() {
    const depth = Number(spot.value), size = Number(spot.max);
    spotText.textContent = depth === 0 ? tr('Arriba: será la próxima carta')
      : depth === size ? tr('Al fondo del mazo') : tr('Posición') + ' ' + (depth + 1) + ' ' + tr('de') + ' ' + (size + 1);
  }

  function clear() {
    chosen = [];
    if (current) refresh(current);
  }

  function pick(card) {
    const s = current;
    if (!s || s.phase !== 'play' || me(s).out) return;
    if (chosen.includes(card.id)) chosen = [];
    else {
      chosen = [card.id];
      // Un tripulante busca solo a su pareja.
      const twin = crew.includes(card.kind) && s.hand.find(item => item.kind === card.kind && item.id !== card.id);
      if (twin && s.favor?.from !== s.me) chosen.push(twin.id);
    }
    refresh(s);
  }

  const me = s => s.players.find(player => player.id === s.me);
  const label = kind => kind === 'pair' ? tr('Pareja de tripulantes') : cardName(kind);
  const targets = s => s.players.filter(player => player.id !== s.me && !player.out && player.count > 0);

  function syncHand(s) {
    const cards = sorted(s.hand), ids = new Set(cards.map(card => card.id)), fresh = held.size > 0;
    for (const [id, item] of held) {
      if (ids.has(id)) continue;
      item.remove();
      held.delete(id);
    }
    cards.forEach((card, i) => {
      let item = held.get(card.id);
      if (!item) {
        item = button(undefined, 'spark-card' + (fresh && !still() ? ' fresh' : ''), () => pick(card));
        item.dataset.kind = card.kind;
        item.setAttribute('aria-label', cardName(card.kind));
        item.append(picture(card.kind), node('span', cardName(card.kind)));
        held.set(card.id, item);
      }
      if (hand.children[i] !== item) hand.insertBefore(item, hand.children[i] || null);
      item.classList.toggle('chosen', chosen.includes(card.id));
      item.disabled = s.phase !== 'play';
    });
    hand.style.setProperty('--steps', Math.max(1, cards.length - 1));
    hand.classList.toggle('choosing', chosen.length > 0);
  }

  // Qué puedes hacer ahora mismo, en una frase y con sus botones.
  function guide(s) {
    const mine = me(s), picked = chosen.map(id => s.hand.find(card => card.id === id)).filter(Boolean);
    const first = picked[0], buttons = [];
    if (s.phase !== 'play') return [tr('La misión ha terminado.'), buttons];
    if (mine.out) return [tr('Te has quedado fuera. Mira quién aguanta a bordo.'), buttons];
    if (s.favor?.from === s.me) {
      if (!first) return [name(s.favor.to) + ' ' + tr('te pide una carta. Toca la que le das.'), buttons];
      buttons.push(button(tr('Dar') + ' ' + cardName(first.kind), 'primary', () => { send('give', { card: first.id }); clear(); }));
      return [tr('Se la darás a') + ' ' + name(s.favor.to) + '.', buttons];
    }
    if (s.hiding?.by === s.me) return [tr('Elige dónde vuelve la sobrecarga.'), buttons];
    if (first) {
      const kind = picked.length === 2 ? 'pair' : first.kind;
      const text = tr(details[crew.includes(first.kind) ? 'crew' : first.kind]);
      buttons.push(button(tr('Cancelar'), '', clear));
      if (!s.canPlay) return [text, buttons];
      if (crew.includes(kind)) return [text + ' ' + tr('Te falta otra igual.'), buttons];
      if (['nope', 'shield'].includes(kind)) return [text, buttons];
      const cards = picked.map(card => card.id);
      if (aimed(kind) || kind === 'pair') {
        const people = targets(s);
        if (!people.length) return [tr('Nadie tiene cartas que darte.'), buttons];
        for (const player of people) {
          buttons.unshift(button((kind === 'pair' ? tr('Robar a') : tr('Pedir a')) + ' ' + player.name, 'primary',
            () => { send('play', { cards, target: player.id }); clear(); }));
        }
        return [text, buttons];
      }
      buttons.unshift(button(tr('Jugar') + ' ' + cardName(kind), 'primary', () => { send('play', { cards }); clear(); }));
      return [text, buttons];
    }
    if (s.pending) {
      if (s.pending.latest === s.me) return [tr('Esperando por si alguien la frena…'), buttons];
      return [s.hand.some(card => card.kind === 'nope') ? tr('Pulsa «¡Negativo!» para frenarla.') : tr('Alguien podría frenarla…'), buttons];
    }
    if (s.favor) return [name(s.favor.from) + ' ' + tr('elige qué carta dar a') + ' ' + name(s.favor.to) + '…', buttons];
    if (s.hiding) return [name(s.hiding.by) + ' ' + tr('esconde la sobrecarga en el mazo…'), buttons];
    if (s.canPlay) return [(s.turns > 1 ? tr('Te quedan dos turnos.') + ' ' : '') + tr('Juega cartas o roba para acabar el turno.'), buttons];
    return [tr('Espera tu turno. Toca una carta para ver qué hace.'), buttons];
  }

  function refresh(s) {
    chosen = chosen.filter(id => s.hand.some(card => card.id === id));
    syncHand(s);
    const [text, buttons] = guide(s);
    if (message.textContent !== text) message.textContent = text;
    actions.replaceChildren(...buttons);
  }

  function report(s) {
    const { type, by, target, kind, card, secret, count: nopes } = s.last;
    const who = name(by), to = target ? ' → ' + name(target) : '';
    const mine = secret && (by === s.me || target === s.me);
    switch (type) {
      case 'deal': return tr('Despegamos. ¡Suerte!');
      case 'play': return who + ' · ' + label(kind === 'pair' ? card : kind) + (kind === 'pair' ? ' ×2' : '') + to;
      case 'nope': return who + ' · ' + tr('¡Negativo!') + (nopes > 1 ? ' ×' + nopes : '');
      case 'cancelled': return tr('Anulada') + ' · ' + label(kind);
      case 'skip': return who + ' · ' + tr('Salta su turno');
      case 'turbo': return name(target) + ' · ' + tr('Juega dos turnos');
      case 'shuffle': return tr('Mazo barajado');
      case 'radar': return who + ' · ' + tr('Mira el radar');
      case 'favor': return who + ' · ' + tr('Pide una carta') + to;
      case 'given': return who + ' · ' + tr('Da una carta') + to + (mine ? ' · ' + cardName(secret) : '');
      case 'steal': return who + ' · ' + tr('Roba una carta') + to + (mine ? ' · ' + cardName(secret) : '');
      case 'draw': return who + ' · ' + tr('Roba') + (mine ? ' · ' + cardName(secret) : '');
      case 'shielded': return who + ' · ' + tr('¡Escudo!');
      case 'hidden': return who + ' · ' + tr('Esconde la sobrecarga');
      case 'out': return who + ' · ' + tr('Queda fuera');
      case 'leave': return tr('Alguien ha dejado la nave');
      default: return '';
    }
  }

  function flash(title, detail, tone = 'good') {
    root.querySelector('.spark-flash')?.remove();
    const item = node('div', undefined, 'spark-flash ' + tone);
    item.setAttribute('aria-hidden', 'true');
    item.append(node('strong', title), node('span', detail));
    root.append(item);
    setTimeout(() => item.remove(), 1300);
  }

  // Lo que debe notarse aunque estés mirando tus cartas.
  function react(s, previous) {
    const { type, by, target, secret } = s.last;
    if (type === 'nope') { flash(tr('¡Negativo!'), name(by), 'nope'); feedback('last-caught'); }
    else if (type === 'cancelled') flash(tr('Anulada'), label(s.last.kind), 'nope');
    else if (type === 'out') { flash(tr('¡Sobrecarga!'), name(by) + ' ' + tr('queda fuera'), 'bad'); feedback('last-caught'); }
    else if (type === 'shielded') { flash(tr('¡Escudo!'), name(by), 'good'); feedback('last-call'); }
    else if (type === 'turbo' && target === s.me) { flash(tr('Turbo'), tr('Te tocan dos turnos'), 'bad'); feedback('last-caught'); }
    else if (['steal', 'given'].includes(type) && secret && [by, target].includes(s.me)) {
      const gain = (type === 'steal') === (by === s.me);
      flash((gain ? '+ ' : '− ') + cardName(secret), gain ? tr('Para tu mano') : tr('Se la lleva') + ' ' + name(type === 'steal' ? by : target), gain ? 'good' : 'bad');
    } else if (type === 'play') feedback('select');
    if (s.phase === 'play' && s.actor === s.me && previous.actor !== s.me && !me(s).out) feedback('chime-2');
  }

  function update(s, previous, names) {
    name = names;
    current = s;
    const mine = me(s), playing = s.phase === 'play';
    const moved = previous?.beat !== s.beat;

    stock.disabled = !s.canDraw;
    stock.classList.toggle('ready', s.canDraw);
    stockLabel.textContent = s.canDraw ? tr('Robar y acabar') : tr('Mazo');
    stockCount.textContent = s.deck + ' ' + tr(s.deck === 1 ? 'carta' : 'cartas');

    const danger = s.deck ? s.surges / s.deck : 0;
    fill.style.width = Math.round(Math.min(1, danger * 2.5) * 100) + '%';
    risk.dataset.level = danger >= .25 ? 'high' : danger >= .1 ? 'mid' : 'low';
    riskText.textContent = s.surges + ' ' + tr(s.surges === 1 ? 'sobrecarga' : 'sobrecargas') + ' ' + tr('en el mazo') + ' · ' + Math.round(danger * 100) + ' %';

    if (slot.dataset.kind !== String(s.discard)) {
      slot.dataset.kind = s.discard;
      slot.replaceChildren(s.discard ? picture(s.discard) : node('em', tr('Descartes')));
      if (previous && s.discard) {
        slot.classList.remove('landed');
        void slot.offsetWidth;
        slot.classList.add('landed');
      }
    }

    const nopes = s.hand.filter(card => card.kind === 'nope').length;
    const canNope = playing && !mine.out && !!s.pending && s.pending.latest !== s.me && nopes > 0;
    nope.disabled = !canNope;
    nope.classList.toggle('ready', canNope);
    nopeLeft.textContent = nopes ? tr('Tienes') + ' ' + nopes : tr('No tienes');

    const { pending, favor, hiding } = s;
    banner.dataset.tone = 'idle';
    if (pending) {
      bannerText.textContent = name(pending.by) + ' · ' + label(pending.kind) + (pending.target ? ' → ' + name(pending.target) : '');
      bannerNote.textContent = pending.nopes ? (pending.nopes % 2 ? tr('Anulada') : tr('Vuelve a valer')) + ' · ' + '✕'.repeat(pending.nopes) : tr('¿Alguien la frena?');
      banner.dataset.tone = pending.nopes % 2 ? 'off' : 'on';
    } else if (favor) {
      bannerText.textContent = name(favor.to) + ' · ' + cardName('favor');
      bannerNote.textContent = name(favor.from) + ' ' + tr('elige qué carta dar');
      banner.dataset.tone = 'on';
    } else if (hiding) {
      bannerText.textContent = name(hiding.by) + ' · ' + tr('¡Escudo!');
      bannerNote.textContent = tr('Está escondiendo la sobrecarga');
      banner.dataset.tone = 'on';
    } else {
      bannerText.textContent = s.last ? report(s) : '';
      bannerNote.textContent = '';
    }
    const timer = pending || favor || hiding;
    countdown(bannerTime, timer && String(s.beat), timer?.left);

    const sheltering = hiding?.by === s.me;
    shelter.hidden = !sheltering;
    root.classList.toggle('sheltering', sheltering);
    if (sheltering && spot.max !== String(hiding.size)) {
      spot.max = hiding.size;
      spot.value = Math.min(Number(spot.value), hiding.size);
      describeSpot();
    }
    countdown(hideTime, sheltering && String(s.beat), hiding?.left);

    intel.replaceChildren();
    if (playing && s.radar?.length) {
      const strip = node('div', undefined, 'spark-radar');
      strip.append(node('strong', tr('Radar · próximas cartas')));
      s.radar.forEach((kind, i) => {
        const item = cardFace(kind, 'spark-mini');
        item.prepend(node('b', String(i + 1)));
        strip.append(item);
      });
      intel.append(strip);
    }
    if (playing && s.hidden !== null) {
      intel.append(node('p', s.hidden === 0 ? tr('Tu sobrecarga escondida es la próxima carta.')
        : tr('Tu sobrecarga escondida está en la posición') + ' ' + (s.hidden + 1) + '.', 'spark-secret'));
    }
    intel.hidden = !intel.childElementCount;

    refresh(s);
    count.textContent = tr('Tu mano') + ' · ' + s.hand.length;
    log.textContent = s.last?.type === 'draw' && s.last.by === s.me && s.last.secret ? tr('Has robado') + ' · ' + cardName(s.last.secret) : '';
    root.classList.toggle('finished', !playing);
    root.classList.toggle('out', !!mine.out);
    if (moved && previous) react(s, previous);
  }

  return { match, root, update };
}
