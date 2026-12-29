import { names, preferenceKey, resolveLanguage } from './language.js';

// Qué idioma toca: ?lang= fija el de esa visita (enlaces de buscadores y hreflang) sin cambiar la preferencia guardada;
// después manda lo elegido en Ajustes y, si no hay nada, el del dispositivo.
export function choice() {
  const requested = new URLSearchParams(location.search).get('lang');
  let selected = 'auto';
  try {
    const saved = localStorage.getItem(preferenceKey);
    if (Object.hasOwn(names, saved)) selected = saved;
  } catch { /* Private browsing may disable storage. */ }
  const locale = Object.hasOwn(names, requested) ? requested : resolveLanguage(selected, navigator.language || navigator.languages?.[0]);
  return { requested, selected, locale };
}
