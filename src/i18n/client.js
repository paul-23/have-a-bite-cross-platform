// Los textos de la página en un idioma. Cada idioma es su propio archivo (scripts/build.mjs) y loader.js pide solo el del jugador.
import { names, preferenceKey, wordsOf } from './language.js';
import { choice } from './choice.js';

export function start(locale, words) {
  const { requested, selected } = choice();
  const t = wordsOf(words);
  document.documentElement.lang = locale;

  // Only the initial application markup. Player names, inputs and chat never pass through this walk.
  if (locale !== 'es') {
    document.title = t(document.title);
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.parentElement.matches('script,style,textarea') || !node.data.trim()) continue;
      const value = t(node.data);
      if (node.data !== value) node.data = value;
    }
    for (const attr of ['aria-label', 'title', 'placeholder', 'alt']) {
      for (const node of document.querySelectorAll('[' + attr + ']')) {
        node.setAttribute(attr, t(node.getAttribute(attr)));
      }
    }
  }

  function change(language) {
    if ((language === selected && !requested) || (language !== 'auto' && !Object.hasOwn(names, language))) return;
    if (language === 'auto') localStorage.removeItem(preferenceKey);
    else localStorage.setItem(preferenceKey, language);
    try { sessionStorage.setItem('hab:reopen-settings', '1'); } catch {}
    // Sin quitar ?lang=, la página volvería a abrirse en el idioma del enlace y no en el elegido.
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.delete('lang');
      location.replace(url);
    } else location.reload();
  }

  window.habLocale = { locale, selected, names, t, change };
}
