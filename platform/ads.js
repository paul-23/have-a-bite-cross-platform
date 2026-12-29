import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gameIds } from './games.js';
import { siteOrigin } from '../src/origins.js';
import { seoLanguages } from '../src/seo.js';
import { localizeHead, pageLanguage } from './seo.js';

export const adClient = 'ca-pub-5410328670734652';
const tag = `<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${adClient}" crossorigin="anonymous"></script>`;

// Google solo admite AdSense con una CSP de nonce: sus dominios cambian y una
// lista fija acabaría bloqueando anuncios. Se relaja solo en estas páginas.
const policy = nonce => [
  "default-src 'self'", `script-src 'nonce-${nonce}' 'strict-dynamic' 'unsafe-inline' 'unsafe-eval' https:`,
  "style-src 'self' 'unsafe-inline' https:", "font-src 'self' data: https:", "img-src 'self' data: blob: https:",
  "connect-src 'self' https:", "media-src 'self' https:", "worker-src 'self'", "manifest-src 'self'",
  "frame-src 'self' https:", "fenced-frame-src https:", "frame-ancestors 'self'", "base-uri 'self'",
  "form-action 'self'", "object-src 'none'"
].join('; ');

// Solo hay anuncios donde hay algo que leer: el lobby, las guías y los artículos (site.js) y, antes de la partida, la
// entrada y la sala de espera de cada juego, que llevan sus consejos. Ni durante la partida, ni en Lengua Suelta (+18), ni en las páginas de información.
// Las apps usan su propia copia del HTML, así que nunca reciben esta etiqueta: AdSense no está permitido dentro de ellas.
// En los juegos la etiqueta la pide ads.js: a quien vuelve a una partida en marcha no le debe salir el mensaje de consentimiento.
// Cloudflare guarda los .js y .css durante horas aunque se le pida que no: la huella en la dirección hace que un cambio se vea al momento.
export const stamped = (url, file) => existsSync(file) ? `${url}?v=${createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 16)}` : url;
const [style, script] = ['css', 'js'].map(type => stamped(`/ads.${type}`, fileURLToPath(new URL(`../www/ads.${type}`, import.meta.url))));
const dress = html => html.replace('</head>', (html.includes('data-tips=') ? '' : tag) + `<link rel="stylesheet" href="${style}"><script defer src="${script}"></script></head>`);

// Envía la página con anuncios y su nonce, o devuelve false si esta visita no los lleva.
export function adSender() {
  const host = new URL(siteOrigin).hostname, ready = new Map();
  return (req, res, html) => {
    // Los dominios anteriores y el relé no están dados de alta en AdSense. La revisión de un reporte no lleva anuncios.
    if ('review' in req.query || !['GET', 'HEAD'].includes(req.method) || req.headers['x-hab-relay']
      || req.headers.host?.toLowerCase().replace(/:\d+$/, '') !== host) return false;
    if (!ready.has(html)) ready.set(html, dress(html).replaceAll(' data-cfasync="false"', '').split('<script'));
    const nonce = randomBytes(16).toString('base64');
    // Rocket Loader de Cloudflare aplaza los scripts con uno suyo sin nonce, que la
    // CSP bloquea: sin data-cfasync la página entera se quedaría sin arrancar.
    res.set({ 'Content-Security-Policy': policy(nonce), 'Cache-Control': 'private, no-store' })
      .type('html').send(ready.get(html).join(`<script data-cfasync="false" nonce="${nonce}"`));
    return true;
  };
}

export function adPages(www, tips = () => '') {
  const send = adSender(), pages = new Map();
  function add(path, id) {
    const file = join(www, id, 'index.html');
    if (!existsSync(file)) return;
    const html = readFileSync(file, 'utf8'), end = html.lastIndexOf('</main>');
    const read = language => id ? html.slice(0, end) + tips(id, language) + html.slice(end) : html;
    // Una versión por idioma de buscador (?lang=), preparada al arrancar.
    const versions = { '': read('es') };
    for (const language of seoLanguages) versions[language] = localizeHead(read(language), language);
    pages.set(path, versions).set(path + 'index.html', versions);
  }
  add('/', '');
  for (const id of gameIds) if (id !== 'frases') add(`/${id}/`, id);
  return (req, res, next) => {
    const html = pages.get(req.path)?.[pageLanguage(req.query.lang) ?? ''];
    if (!html || !send(req, res, html)) next();
  };
}
