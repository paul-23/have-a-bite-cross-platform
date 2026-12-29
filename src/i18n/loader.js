// Pide los textos del idioma del jugador y de ninguno más. Tienen que estar antes que el primer script de la página, y eso solo lo
// garantiza el propio lector de HTML: por eso se escribe la etiqueta en su sitio en vez de añadirla después.
import { choice } from './choice.js';

// En las páginas con anuncios la política de seguridad solo admite scripts con la clave de esa visita: se hereda la de este.
const { dataset, src, nonce } = document.currentScript;
const { locale } = choice();
const file = dataset[locale] || new URL('language-' + locale + '.js', src).href;
document.write('<script' + ('late' in dataset ? ' defer' : '') + (nonce ? ' nonce="' + nonce + '"' : '') + ' src="' + file + '"></' + 'script>');
