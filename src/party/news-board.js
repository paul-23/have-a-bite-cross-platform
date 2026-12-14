import { tr } from '../mobile-utils.js';
import { cloneShowcase } from './art-motion.js';

function node(tag, text, classes) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (classes) item.className = classes;
  return item;
}

function newsButton(label, click, classes) {
  const button = node('button', label, classes);
  button.type = 'button';
  button.onclick = click;
  return button;
}

function storyCard(s) {
  const card = node('article', undefined, 'news-story');
  const title = node('h2');
  const [before, after] = s.headline.split('___');
  const gap = node('span', s.recap?.truth || '…', 'news-gap');
  if (!s.recap) gap.setAttribute('aria-label', tr('Respuesta por descubrir'));
  title.append(before, gap, after);
  card.append(cloneShowcase(), node('div', s.recap ? tr('Hecho verificado') : tr('Titular por completar'), 'news-label'), title);
  if (s.recap) {
    const source = node('a', tr('Leer la fuente'), 'news-source');
    const ns = 'http://www.w3.org/2000/svg';
    const icon = document.createElementNS(ns, 'svg');
    icon.setAttribute('viewBox', '0 0 16 16');
    icon.setAttribute('aria-hidden', 'true');
    const arrow = document.createElementNS(ns, 'path');
    arrow.setAttribute('d', 'M4 12 12 4M6 4h6v6');
    icon.append(arrow);
    source.append(icon);
    source.href = s.recap.url;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    source.setAttribute('aria-label', tr('Leer la fuente en ') + s.recap.source);
    if (window.mobile.isNative) source.onclick = event => {
      event.preventDefault();
      void window.mobile.open(source.href).catch(() => { window.open(source.href, '_blank', 'noopener'); });
    };
    card.append(node('p', s.recap.fact), source);
  }
  return card;
}

function writePanel(s, lock) {
  const panel = node('section', undefined, 'game-panel news-response');
  if (s.committed.includes(s.me)) {
    panel.append(node('h2', tr('Respuesta enviada')), node('p', tr('La votación se abre cuando responda el resto.')));
    return panel;
  }
  panel.append(node('h2', tr('Cuela tu versión')), node('p', tr('Completa el titular con una mentira breve que suene creíble.')));
  const form = node('form', undefined, 'news-form');
  const label = node('label', tr('Tu respuesta falsa'));
  const field = node('textarea');
  field.rows = 2;
  field.maxLength = 80;
  field.required = true;
  field.placeholder = tr('Invento, lugar, persona…');
  label.append(field);
  const buttons = node('div', undefined, 'news-actions');
  const confirm = node('button', tr('Enviar respuesta'), 'primary');
  confirm.type = 'submit';
  buttons.append(confirm, newsButton(tr('Pasar'), () => lock(null)));
  form.append(label, buttons);
  form.onsubmit = event => {
    event.preventDefault();
    lock(field.value);
  };
  panel.append(form);
  return panel;
}

function votePanel(s, lock) {
  const panel = node('section', undefined, 'game-panel news-response');
  const done = s.committed.includes(s.me);
  panel.append(node('h2', done ? tr('Voto cerrado') : tr('¿Qué ocurrió de verdad?')));
  const options = node('ul', undefined, 'news-options');
  for (const [index, option] of s.options.entries()) {
    const row = node('li');
    const chosen = option.id === s.selected;
    const label = option.own ? tr('Tu respuesta') : chosen ? tr('Tu voto') : '';
    const button = newsButton(undefined, () => lock(option.id), 'news-choice');
    button.disabled = option.own || done;
    if (chosen) button.classList.add('news-choice--selected');
    button.append(node('span', String.fromCharCode(65 + index), 'news-letter'), node('strong', option.text));
    if (label) button.append(node('small', label));
    row.append(button);
    options.append(row);
  }
  panel.append(options);
  if (!done) panel.append(newsButton(tr('Pasar sin votar'), () => lock(null), 'news-pass'));
  return panel;
}

function recapPanel(s) {
  const panel = node('section', undefined, 'game-panel news-response');
  const points = s.recap.points[s.me];
  panel.append(node('h2', tr('Así votó la mesa')));
  if (points) panel.append(node('p', tr('Tu ronda · ') + (points.found + points.fooled) + ' puntos: '
    + points.found + tr(' por acertar y ') + points.fooled + tr(' por engañar.')));
  const list = node('ul', undefined, 'news-options news-tally');
  for (const option of s.recap.options) {
    const author = s.players.find(player => player.id === option.author);
    const authorName = author?.id === s.me ? tr('Tu respuesta') : author?.name;
    const row = node('li', undefined, option.truth ? 'news-truth' : undefined);
    const title = node('div');
    title.append(node('strong', option.text), node('small', option.truth ? tr('Era verdad') : authorName || tr('Señuelo de la redacción')));
    row.append(title, node('span', option.votes + (option.votes === 1 ? tr(' voto') : tr(' votos'))));
    list.append(row);
  }
  panel.append(list);
  return panel;
}

function standings(s) {
  const panel = node('section', undefined, 'game-panel news-standings');
  panel.append(node('h2', tr('Marcador final')));
  const winners = s.players.filter(player => s.winners.includes(player.id));
  const names = new Intl.ListFormat(document.documentElement.lang).format(winners.map(player => player.name));
  panel.append(node('p', winners.length === 0 ? tr('La mesa se queda sin ganador.')
    : winners.length === 1 ? names + tr(' gana la partida.') : names + tr(' comparten la victoria.')));
  const list = node('ol', undefined, 'news-options news-tally');
  for (const player of [...s.players].sort((a, b) => b.score - a.score)) {
    const row = node('li', undefined, s.winners.includes(player.id) ? 'news-truth' : undefined);
    row.append(node('strong', player.name), node('span', player.score + (player.score === 1 ? tr(' punto') : tr(' puntos'))));
    list.append(row);
  }
  panel.append(list);
  return panel;
}

export function newsScene(s, lock) {
  const board = node('div', undefined, 'news-board');
  const response = s.phase === 'write' ? writePanel(s, lock) : s.phase === 'vote' ? votePanel(s, lock) : recapPanel(s);
  board.append(storyCard(s), response);
  if (s.phase === 'finished') board.append(standings(s));
  return board;
}
