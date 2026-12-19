// Capture the previous hand before rendering. For opponents we know only
// the seat position, never the contents of their hands.
const box = el => el?.getBoundingClientRect();
const positions = nodes => new Map(Array.from(nodes, el => [el.dataset.key, box(el)]));
export function snapshot() {
  return {
    hand: positions(document.querySelectorAll('.pulse-hand [data-key]')),
    seats: positions(document.querySelectorAll('#players [data-key]')),
    scroll: document.querySelector('.pulse-hand')?.scrollLeft || 0
  };
}

export function animateMove(s, previous, old) {
  const stock = document.querySelector('.pulse-stock svg');
  const deck = box(stock);
  const hand = document.querySelector('.pulse-hand');
  const cards = [...hand.children];
  const lanes = document.querySelectorAll('.pulse-lane svg');
  const seats = positions(document.querySelectorAll('#players [data-key]'));
  const last = s.last;
  const deal = !previous || previous.match !== s.match || previous.phase === 'lobby';
  const drew = !deal && s.hand.length > previous.hand.length;
  hand.scrollLeft = deal ? 0 : drew ? hand.scrollWidth : old.scroll;
  if (!stock.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Animate each landing face directly so a new state also cancels old flights.
  function land(el, from, delay, twist) {
    if (!from?.width) return;
    const dest = box(el);
    const x = from.x - dest.x + (from.width - dest.width) / 2;
    const y = from.y - dest.y + (from.height - dest.height) / 2;
    const scale = Math.min(1,from.width / dest.width,from.height / dest.height);
    // The hand is horizontally scrollable. A floating copy traverses its clip.
    const floating = el.closest('.pulse-hand');
    const moving = floating ? el.cloneNode(true) : el;
    if (floating) {
      Object.assign(moving.style,{position:'fixed',left:dest.x+'px',top:dest.y+'px',width:dest.width+'px',zIndex:12});
      hand.parentElement.append(moving);
      el.style.visibility = 'hidden';
    }
    const animation = moving.animate([
      {transform:'translate('+x+'px,'+y+'px) rotate('+twist+'deg) rotateY(88deg) scale('+scale+')', opacity:0},
      {transform:'translate('+x*.46+'px,'+(y*.46-31)+'px) rotate('+twist*.45+'deg) rotateY(30deg) scale(1.05)', opacity:1, offset:.46},
      {transform:'none',opacity:1}
    ], {duration:395, delay, easing:'cubic-bezier(.18,.69,.32,1)', fill:'backwards'});
    if (floating) animation.onfinish = animation.oncancel = () => {
      moving.remove();
      el.style.visibility = '';
    };
  }
  function toOpponent(id,count,delay) {
    const dest = seats.get(id);
    if (!dest?.width || dest.right < 0 || dest.left > innerWidth) return;
    for (let i=0; i<count; i++) {
      const copy = stock.cloneNode(true);
      copy.classList.add('pulse-flight');
      stock.parentElement.append(copy);
      const x = dest.x + dest.width/2 - deck.x - deck.width/2;
      const y = dest.y + dest.height/2 - deck.y - deck.height/2;
      const flight = copy.animate([
        {transform:'scale(.94)', opacity:1},
        {transform:'translate('+x+'px,'+y+'px) rotate(25deg) scale(.22)',opacity:0}
      ],{duration:380, delay:delay+i*115, fill:'backwards', easing:'ease-out'});
      flight.onfinish = () => copy.remove();
    }
  }
  if (deal) {
    lanes.forEach((lane,i) => land(lane,deck,80*i,i ? 26 : -26));
    s.players.forEach((p,i) => { if (p.id !== s.me) toOpponent(p.id,1,i*62); });
  } else if (last.type === 'play') {
    const id = String(s.tops[last.lane].id);
    const from = old.hand.get(id) || old.seats.get(last.by);
    const origin = from && from.left < innerWidth && from.right > 0 ? from : deck;
    land(lanes[last.lane],origin,0,last.lane ? -18 : 18);
    lanes[last.lane].animate([{filter:'brightness(1.38)'},{filter:'brightness(1)'}],
      {delay:345,duration:320,easing:'ease-out'});
  }
  const recipient = last.type === 'draw' ? last.by : last.target;
  const delay = last.type === 'play' ? 230 : 0;
  if (!deal && recipient && recipient !== s.me) toOpponent(recipient,last.count,delay);
  let index = 0;
  for (const card of cards) {
    const before = old.hand.get(card.dataset.key);
    if (deal || !before) {
      const area = box(card);
      if (area.left < innerWidth && area.right > 0) {
        land(card.firstElementChild,deck,delay+Math.min(index++,6)*80,-21);
      }
    } else {
      const dx = before.x - box(card).x;
      if (Math.abs(dx) > 1 && Math.abs(dx) < 180) {
        card.firstElementChild.animate([{transform:'translateX('+dx+'px)'},{transform:'none'}],
          {duration:255,easing:'ease-out'});
      }
    }
  }
}
