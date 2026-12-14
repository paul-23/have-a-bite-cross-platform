import { languageOf, translator } from '../src/i18n/language.js';
import messages from '../src/i18n/ui.json' with { type: 'json' };
import cards from './translations.json' with { type: 'json' };

export const ui = tag => translator(languageOf(tag), messages);

// Only built-in cards pass through this function, before players can add any text.
// Deal the translated version so guesses, forbidden words and reveals all use the same deck.
export function localCard(room, value) {
  if (!['ca', 'en'].includes(room.language)) return value;
  const translate = translator(room.language, cards);
  function visit(item) {
    if (Array.isArray(item)) return item.map(visit);
    if (!item || typeof item !== 'object') return translate(item);
    const copy = { ...item };
    for (const key of ['prompt', 'options', 'alt', 'headline', 'truth', 'decoys', 'fact', 'aliases']) {
      if (Object.hasOwn(item, key)) copy[key] = visit(item[key]);
    }
    return copy;
  }
  return visit(value);
}

export function systemText(text, t) {
  if (!text || typeof text !== 'string') return text;
  const fixed = t(text);
  if (fixed !== text) return fixed;
  // Match server-generated messages only. Keep the name and numeric parts intact.
  return text
    .replace(/^(Necesitáis al menos |Hacen falta |Elige una cantidad entera entre 0 y |La respuesta era |Tiempo agotado · |Para el tono picante, todas las personas deben confirmar que son mayores de edad: )/u, t)
    .replace(/^(\d+) de (\d+) votos /u, (_, yes, total) => yes + t(' de ') + total + ' votos ')
    .replace(/( jugadores conectados\.| jugadores como mínimo, todos conectados\.| votos dieron el reto por válido\.)$/u, t)
    .replace(/^(Nivel )(\d+)( superado)( · \+ (?:estrella|vida))?$/u,
      (_, level, n, done, reward) => t(level) + n + t(done) + t(reward || ''))
    .replace(/ (encontró la clave\.|se planta\.|completa el espectro y suma 15 puntos extra\.|pierde un fusible y la carga del turno\.|se queda sin fusibles\.|bloquea la sobrecarga con el escudo\.|roba y pierde su turno\.)$/u, t)
    .replace(/ (asegura la carga|baraja los módulos|envía el primer módulo al fondo)\.$/u, (_, action) => ' ' + t(action) + '.')
    .replace(/ (ha repetido el|usa Vida extra y descarta el|repite el|se planta con|ha descartado|guarda) (\d+)(.*)$/u,
      (_, action, n, tail) => ' ' + t(action) + ' ' + n + t(tail))
    .replace(/ encuentra (celda|núcleo|sobrecarga|reparación|suministros)\.$/u,
      (_, card) => t(' encuentra ') + t(card[0].toUpperCase() + card.slice(1)) + '.')
    .replace(/ recibe (.+)\.$/u, (_, list) => t(' recibe ') + list.replace(/comodín|Eco|\(vida usada\)/gu, t) + '.')
    .replace(/ entrega (Vida extra|Roba tres|Bloqueo) a /u, (_, card) => t(' entrega ') + t(card) + t(' a '));
}

export function localizeState(state, language) {
  if (language === 'es') return;
  const t = ui(language);
  for (const key of ['message', 'resolution', 'log']) {
    if (state[key]) state[key] = systemText(state[key], t);
  }
  if (state.last?.text) state.last = { ...state.last, text: systemText(state.last.text, t) };
  if (state.availableCategories) state.availableCategories = state.availableCategories.map(c => ({ ...c, name: t(c.name) }));
  if (state.result?.heading) {
    const { heading, note } = state.result;
    state.result = { ...state.result, heading: systemText(heading, t), note: systemText(note, t) };
  }
  if (state.mode === 'never' || state.phase === 'jury') {
    if (Array.isArray(state.options)) state.options = state.options.map(t);
    if (state.result?.chart) state.result.chart = state.result.chart.map(row => ({ ...row, label: t(row.label) }));
  }
  if (state.mode === 'identity' && Array.isArray(state.questions)) state.questions = state.questions.map(q => q.answer ? { ...q, answer: t(q.answer) } : q);
}
