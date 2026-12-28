import { summaries } from './summaries.js';

// La «i» de cada ficha: la gira como una carta y detrás cuenta de qué va. Solo hay una girada a la vez.
export function createFlip({ mobile, tr, open }) {
  let turned = null;

  function back(card) {
    const side = document.createElement('div'), title = document.createElement('strong'), text = document.createElement('p'), play = document.createElement('button');
    side.className = 'game-back';
    title.textContent = card.querySelector('h3').textContent;
    text.textContent = tr(summaries[card.querySelector('.play').dataset.game]);
    play.type = 'button';
    play.className = 'back-play';
    play.textContent = tr('Jugar');
    play.addEventListener('click', event => {
      event.stopPropagation();
      open(card);
    });
    side.append(title, text, play);
    side.addEventListener('click', () => turn(card));
    return side;
  }
  // La letra más grande con la que la descripción cabe sin tener que deslizar.
  function fit(card) {
    const text = card.querySelector('.game-back p');
    for (let size = 17; size > 12; size -= .5) {
      text.style.fontSize = size + 'px';
      if (text.scrollHeight <= text.clientHeight) return;
    }
  }
  function turn(card) {
    const showing = card !== turned, previous = turned;
    if (previous) {
      previous.classList.remove('is-turned');
      // La cara espera a que el dorso se ponga de canto; después vuelve a responder al dedo sin demora.
      previous.classList.add('is-turning');
      setTimeout(() => previous.classList.remove('is-turning'), 600);
      label(previous, false);
    }
    turned = showing ? card : null;
    if (!showing) return;
    if (!card.querySelector('.game-back')) {
      card.querySelector('.game-face').after(back(card));
      // El dorso tiene que existir de espaldas antes de girar.
      void card.offsetWidth;
    }
    fit(card);
    card.classList.add('is-turned');
    label(card, true);
  }
  function label(card, showing) {
    const button = card.querySelector('.game-info'), side = card.querySelector('.game-back');
    button.setAttribute('aria-expanded', String(showing));
    button.setAttribute('aria-label', (showing ? tr('Cerrar') : tr('De qué va')) + ' · ' + card.querySelector('h3').textContent);
    if (side) side.inert = !showing;
    card.querySelector('.play').inert = showing;
  }
  return {
    add(card) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'game-info';
      button.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path class="info-dot" d="M12 7.2h.01"/><path class="info-stem" d="M12 11.4v5.6"/><path class="info-close" d="m7.5 7.5 9 9m0-9-9 9"/></svg>';
      button.addEventListener('click', () => {
        mobile.feedback?.('deal');
        turn(card);
      });
      card.append(button);
      label(card, false);
    },
    reset() { if (turned) turn(turned); }
  };
}
