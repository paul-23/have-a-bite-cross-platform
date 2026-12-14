import { names, preferenceKey, resolveLanguage, translator } from './language.js';
import messages from './ui.json';

function deviceLanguage() {
  return navigator.language || navigator.languages?.[0];
}

function preference() {
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (Object.hasOwn(names, saved)) return saved;
  } catch { /* Private browsing may disable storage. */ }
  return 'auto';
}

const selected = preference();
const locale = resolveLanguage(selected, deviceLanguage());
const t = translator(locale, messages);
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
  if (language === selected || (language !== 'auto' && !Object.hasOwn(names, language))) return;
  if (language === 'auto') localStorage.removeItem(preferenceKey);
  else localStorage.setItem(preferenceKey, language);
  try { sessionStorage.setItem('hab:reopen-settings', '1'); } catch {}
  location.reload();
}

window.habLocale = { locale, selected, names, t, change };
