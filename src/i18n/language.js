export const preferenceKey = 'hab:language';
export const names = Object.freeze({ es: 'Castellano', ca: 'Català', en: 'English' });

export function languageOf(tag) {
  const language = typeof tag === 'string' ? tag.toLowerCase().split(/[-_]/, 1)[0] : '';
  return Object.hasOwn(names, language) ? language : 'es';
}

export function resolveLanguage(preference, device) {
  return Object.hasOwn(names, preference) ? preference : languageOf(device);
}

const places = { ca: 0, en: 1 };
function translate(text, messages, read) {
  if (typeof text !== 'string') return text;
  const key = text.trim().replace(/\s+/gu, ' ');
  if (!Object.hasOwn(messages, key)) return text;
  return text.replace(/\S[\s\S]*\S|\S/u, () => read(messages[key]));
}
export function translator(locale, messages) {
  const index = places[locale];
  return index === undefined ? text => text : text => translate(text, messages, entry => entry[index]);
}
// Lo mismo con los textos de un solo idioma, que es lo que descarga cada página.
export const wordsOf = words => text => translate(text, words, entry => entry);
export const wordsFor = (locale, messages) => Object.hasOwn(places, locale)
  ? Object.fromEntries(Object.entries(messages).map(([key, entry]) => [key, entry[places[locale]]]).filter(([key, value]) => key !== value)) : {};
