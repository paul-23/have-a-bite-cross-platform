// Revisión visual de un reporte: la pantalla de cada persona, pintada por el propio juego, y lo que fue pasando en la mesa.
import { h, icon, tr, fill, stamp, skeleton, failure, empty, segmented, lang } from './kit.js';
import { offensive } from '../../platform/moderation.js';
import { gameIconSvg } from '../game-icons.js';

// Qué significa cada jugada. Varias salas comparten el mismo nombre de acción.
const moves = {
  create: ['🚪', 'Creó la sala'], join: ['🚪', 'Entró en la sala'], leave: ['👋', 'Salió de la sala'], kicked: ['⛔', 'Se le expulsó de la sala'],
  start: ['▶️', 'Empezó la partida'], startGame: ['▶️', 'Empezó la partida'], blind: ['▶️', 'Empezó la partida'],
  reset: ['🔁', 'Volvió a la sala de espera'], restart: ['🔁', 'Volvió a la sala de espera'], restartGame: ['🔁', 'Volvió a la sala de espera'],
  configure: ['⚙️', 'Cambió los ajustes'], configureRoom: ['⚙️', 'Cambió los ajustes'],
  next: ['⏭️', 'Pasó a lo siguiente'], nextRound: ['⏭️', 'Pasó a lo siguiente'], go: ['⏭️', 'Pasó a lo siguiente'], ready: ['👍', 'Marcó que puede seguir'],
  hurry: ['⏭️', 'Metió prisa'], reveal: ['⏭️', 'Reveló la ronda'], finish: ['⏭️', 'Cerró la ronda'], closePhase: ['⏭️', 'Cerró la fase'], closeReview: ['⏭️', 'Cerró la revisión'],
  skip: ['⏩', 'Pasó'], pass: ['⏩', 'Pasó'], giveUp: ['🏳️', 'Se rindió'],
  clue: ['💬', 'Dio una pista'], ask: ['❓', 'Hizo una pregunta'], answer: ['✏️', 'Respondió'], guess: ['🎯', 'Probó una respuesta'], say: ['💬', 'Mandó un mensaje'],
  submit: ['✏️', 'Envió su respuesta'], choose: ['👉', 'Eligió'], vote: ['🗳️', 'Votó'], lock: ['🔒', 'Fijó su respuesta'], unlock: ['🔓', 'Cambió de idea'],
  mark: ['✅', 'Puntuó una respuesta'], hint: ['💡', 'Usó una pista'], voteHint: ['💡', 'Pidió una pista'], identity: ['🎭', 'Eligió un personaje'],
  submitCard: ['🃏', 'Jugó una carta'], play: ['🃏', 'Hizo una jugada'], draw: ['🃏', 'Robó una carta'], discard: ['🗑️', 'Descartó'], exchangeCards: ['🔄', 'Cambió cartas'],
  give: ['🃏', 'Entregó una carta'], nope: ['✋', 'Bloqueó la jugada'], hide: ['🃏', 'Escondió la chispa'], dream: ['🌙', 'Eligió carta y pista'], offer: ['🃏', 'Ofreció una carta'],
  takeBack: ['↩️', 'Recuperó su carta'], swap: ['🔄', 'Cambió de tema'], call: ['📣', 'Cantó «¡Última!»'], catch: ['🫵', 'Pilló a alguien sin cantar'],
  addCustomCard: ['📝', 'Añadió una carta propia'], removeCustomCard: ['🗑️', 'Quitó una carta propia'], hit: ['👆', 'Señaló un símbolo'], stop: ['✋', 'Paró la ronda'],
  bank: ['💰', 'Se plantó'], decide: ['👉', 'Decidió'], star: ['⭐', 'Propuso usar una estrella'], pause: ['⏸️', 'Pidió una pausa'],
  move: ['🧩', 'Movió una pieza'], step: ['🧩', 'Movió una pieza'], turn: ['🧩', 'Movió una pieza']
};
const written = new Set(['text', 'value', 'answer', 'answers', 'clue', 'caption', 'question', 'lie']);

// Separa lo escrito a mano, que es lo que casi siempre importa, del resto de datos de la jugada.
function contents(data) {
  const texts = [], facts = [];
  (function visit(value, key) {
    if (Array.isArray(value)) value.forEach(item => visit(item, key));
    else if (value && typeof value === 'object') for (const [name, item] of Object.entries(value)) visit(item, name);
    else if (typeof value === 'number' && key !== 'index') facts.push(String(value));
    else if (typeof value === 'string' && value && !/^[\da-f]{8}-[\da-f-]{27}$/.test(value)) (written.has(key) ? texts : facts).push(value);
  })(data);
  return { texts, facts: [...new Set(facts)].slice(0, 6) };
}
const clock = time => new Date(time).toLocaleTimeString(lang(), { hour12: false });

export function steps(list, { names = false, focus } = {}) {
  return h('ol.adm-steps', list.map(({ at, id, who, event, data, times }) => {
    const [emoji, label] = moves[event] ?? ['🎲', 'Hizo una jugada'], { texts, facts } = contents(data);
    const flagged = texts.some(text => offensive(text, { strict: true }));
    return h('li' + (flagged ? '.is-flagged' : '') + (names && id === focus ? '.is-focus' : ''), h('i', { 'aria-hidden': 'true' }, emoji),
      h('div', h('p', names && h('b', who + ' · '), tr(label), times > 1 && h('small', ' ×' + times), facts.map(fact => h('span.adm-fact', fact))),
        texts.map(text => h('q', text)), flagged && h('small.adm-flag', icon('alert'), tr('Posible insulto'))),
      h('time', { dateTime: new Date(at).toISOString() }, clock(at)));
  }));
}

export async function openEvidence({ api, mobile, title }, report) {
  const mark = h('span.profile-game-mark', { 'aria-hidden': 'true' });
  mark.innerHTML = gameIconSvg(report.game);
  const close = h('button.adm-icon-button', { type: 'button', 'aria-label': tr('Cerrar'), onclick: () => dialog.close() }, icon('close'));
  const screen = h('div.adm-screen', skeleton(4)), events = h('div.adm-events', skeleton(4)), tabs = h('div.adm-view-tabs');
  const dialog = h('dialog.adm-viewer', { 'aria-labelledby': 'adm-viewer-title' },
    h('header', mark, h('div', h('h2', { id: 'adm-viewer-title' }, title(report.game)), h('p.adm-muted', fill('Sala {code}', { code: report.room }) + ' · ' + stamp(report.created))), close),
    h('div.adm-viewer-body', h('section', { 'aria-label': tr('Pantalla') }, tabs, screen), events));
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.querySelector('dialog.adm[open]').append(dialog);
  dialog.showModal();

  async function load() {
    let evidence;
    try { evidence = await api('/reports/' + report.id); } catch (error) {
      return screen.replaceChildren(failure(error, load));
    }
    let content = null;
    try { content = JSON.parse(evidence.content); } catch { /* Los reportes antiguos se guardaban recortados. */ }
    paintScreens(content, evidence);
    paintEvents(evidence);
  }

  function paintScreens(content, { created, game }) {
    const target = report.targetName || content?.name || tr('Jugador sin cuenta');
    const views = [['reporter', content?.view, content?.reporterName || tr('quien reporta')], ['target', content?.targetView, target]].filter(([, state]) => state?.players);
    if (!views.length) {
      return screen.replaceChildren(empty(tr('Este reporte es antiguo y no guarda la pantalla completa. Tienes lo que se conserva en «Lo que veía quien reportó».'), 'eye'));
    }
    const show = id => {
      const [, state] = views.find(([key]) => key === id);
      const cover = h('div.adm-screen-cover', skeleton(4));
      const frame = h('iframe', { title: fill('Pantalla de {name}', { name: views.find(([key]) => key === id)[2] }) });
      const slow = setTimeout(() => { if (cover.isConnected) cover.replaceChildren(failure(Error(tr('No se pudo pintar la partida.')), () => show(id))); }, 15_000);
      frame.habReview = { state, at: created };
      frame.addEventListener('hab-review-ready', () => { clearTimeout(slow); cover.remove(); });
      frame.src = './' + game + '/index.html?review=1';
      screen.replaceChildren(frame, cover);
    };
    if (views.length > 1) tabs.replaceChildren(segmented(tr('Pantalla'), views.map(([id, , name]) => [id, fill('Pantalla de {name}', { name })]), 'target', show).node);
    show(views.at(-1)[0]);
  }

  function paintEvents({ trail, player }) {
    if (!trail.length) return events.replaceChildren(h('h3', tr('Qué pasó')), empty(tr('No hay jugadas guardadas para este reporte.'), 'eye'));
    const own = trail.filter(item => item.id === player), name = report.targetName || own[0]?.who || '?';
    const list = h('div');
    const paint = view => {
      const chosen = view === 'own' ? own : trail;
      list.replaceChildren(chosen.length ? steps([...chosen].reverse(), { names: view !== 'own', focus: player }) : empty(tr('No llegó a hacer nada en la partida.'), 'eye'));
    };
    events.replaceChildren(h('h3', tr('Qué pasó')), h('p.adm-muted', tr('De lo más reciente a lo más antiguo, con los textos tal como se escribieron.')),
      segmented(tr('Mostrar'), [['own', name], ['all', tr('Toda la mesa')]], 'own', paint).node, list);
    paint('own');
  }
  await load();
}
