// Revisión visual de un reporte: la pantalla de cada persona, pintada por el propio juego, y lo que fue pasando en la mesa.
import { h, icon, tr, fill, count, stamp, skeleton, failure, empty, segmented, lang } from './kit.js';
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

// Los reportes antiguos se guardaban recortados a mitad del texto. Se cierra lo que quedó abierto tras el último dato completo.
function salvage(text) {
  const open = [];
  let quoted = false, end = 0, closing = '';
  for (let i = 0; i < text.length; i++) {
    const char = text[i];
    if (char === '\\') i++;
    else if (char === '"') quoted = !quoted;
    else if (quoted) continue;
    else if (char === '{' || char === '[') open.unshift(char === '{' ? '}' : ']');
    else if (char === '}' || char === ']' || char === ',') {
      if (char !== ',') open.shift();
      end = char === ',' ? i : i + 1;
      closing = open.join('');
    }
  }
  return JSON.parse(text.slice(0, end) + closing);
}
function readContent(text) {
  try { return { ...JSON.parse(text), whole: true }; } catch { /* Recortado. */ }
  try { return salvage(text); } catch { return {}; }
}

// Lo esencial de una mesa, sin depender del juego: quién estaba, cómo iban y qué había escrito.
function summary(mobile, state) {
  const texts = [...new Set(contents(state).texts)].filter(text => text.length > 1).slice(0, 12);
  return h('div.adm-summary', h('p.adm-muted', tr('Este reporte es antiguo y su mesa ya no se puede volver a pintar. Aquí tienes lo que se guardó.')),
    h('ol', state.players.map(player => h('li', mobile.avatar({ ...player.profile, name: player.name, avatar: player.profile?.avatar || player.avatar }),
      h('strong', player.name || '?'), Number.isFinite(player.score) && h('span', count(player.score) + ' ' + tr('puntos'))))),
    texts.length > 0 && h('div', h('span.adm-eyebrow', tr('Lo que había escrito')), texts.map(text => h('q', text))));
}

export async function openEvidence({ api, client, mobile, title }, report) {
  const mark = h('span.profile-game-mark', { 'aria-hidden': 'true' });
  mark.innerHTML = gameIconSvg(report.game);
  const close = h('button.adm-icon-button', { type: 'button', 'aria-label': tr('Cerrar'), onclick: () => dialog.close() }, icon('close'));
  const tabs = h('div.adm-viewer-tabs'), screen = h('div.adm-screen', skeleton(4)), events = h('div.adm-events', skeleton(4));
  const body = h('div.adm-viewer-body', tabs, screen, events);
  const dialog = h('dialog.adm-viewer', { 'aria-labelledby': 'adm-viewer-title' },
    h('div.adm-viewer-bar', mark, h('div', h('h2', { id: 'adm-viewer-title', tabIndex: -1, autofocus: true }, title(report.game)), h('p.adm-muted', fill('Sala {code}', { code: report.room }) + ' · ' + stamp(report.created))), close),
    body);
  dialog.addEventListener('close', () => dialog.remove());
  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  document.querySelector('dialog.adm[open]').append(dialog);
  dialog.showModal();

  async function load() {
    try {
      const { content, trail = [], player, created } = await api('/reports/' + report.id);
      paintScreens(readContent(content), created, trail.length);
      paintEvents(trail, player);
    } catch (error) {
      screen.replaceChildren(failure(error, load));
      events.replaceChildren();
    }
  }

  function paintScreens({ whole, view, targetView, name, reporterName }, at, played) {
    const views = [['reporter', view, reporterName || '?', tr('Quien reporta')], ['target', targetView, report.targetName || name || '?', tr('Persona reportada')]]
      .filter(([, state]) => Array.isArray(state?.players));
    let shown;
    // En el móvil solo cabe una cosa a la vez: una de las pantallas o la lista de lo que pasó.
    const show = id => {
      body.dataset.view = id === 'events' ? id : 'screen';
      if (id === 'events' || id === shown) return;
      shown = id;
      const [, state, person] = views.find(([key]) => key === id);
      if (whole) paintGame(state, person, at);
      else screen.replaceChildren(summary(mobile, state));
    };
    if (!views.length) {
      if (played) body.dataset.view = 'events';
      return screen.replaceChildren(empty(tr('Este reporte no guarda la pantalla.'), 'eye'));
    }
    const first = views.at(-1)[0];
    tabs.classList.toggle('is-single', views.length === 1);
    tabs.replaceChildren(segmented(tr('Mostrar'), [...views.map(([id, , person, role]) => [id, [h('b', person), h('small', role)]]), ['events', h('b', tr('Qué pasó'))]], first, show).node);
    show(first);
  }

  // El propio juego pinta la mesa. Si es de una versión anterior y no la entiende, queda el resumen.
  function paintGame(state, person, at) {
    const cover = h('div.adm-screen-cover', skeleton(4));
    const frame = h('iframe', { title: fill('Pantalla de {name}', { name: person }) });
    const settle = node => {
      clearTimeout(slow);
      if (frame.isConnected) screen.replaceChildren(node);
    };
    const slow = setTimeout(() => settle(failure(Error(tr('No se pudo pintar la partida.')), () => paintGame(state, person, at))), 15_000);
    frame.habReview = { state, at, origin: client.endpoint };
    frame.addEventListener('hab-review-failed', () => settle(summary(mobile, state)));
    frame.addEventListener('hab-review-ready', () => {
      if (/\b(undefined|NaN)\b/.test(frame.contentDocument.body.innerText)) return settle(summary(mobile, state));
      clearTimeout(slow);
      cover.remove();
    });
    frame.src = './' + report.game + '/index.html?review=1';
    screen.replaceChildren(frame, cover);
  }

  function paintEvents(trail, player) {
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
