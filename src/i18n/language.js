export const preferenceKey = 'hab:language';
export const names = Object.freeze({ es: 'Castellano', ca: 'Català', en: 'English' });

export function languageOf(tag) {
  const language = typeof tag === 'string' ? tag.toLowerCase().split(/[-_]/, 1)[0] : '';
  return Object.hasOwn(names, language) ? language : 'es';
}

export function resolveLanguage(preference, device) {
  return Object.hasOwn(names, preference) ? preference : languageOf(device);
}

export function translator(locale, messages) {
  const index = { ca: 0, en: 1 }[locale];
  return text => {
    if (index === undefined || typeof text !== 'string') return text;
    const key = text.trim().replace(/\s+/gu, ' ');
    if (!Object.hasOwn(messages, key)) return text;
    return text.replace(/\S[\s\S]*\S|\S/u, () => messages[key][index]);
  };
}
