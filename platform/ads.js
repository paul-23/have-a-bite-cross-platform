import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gameIds } from './games.js';
import { siteOrigin } from '../src/origins.js';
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

// El lobby y la portada de cada juego. Lengua Suelta es +18 y no lleva anuncios.
// Las apps usan su propia copia del HTML, así que nunca reciben esta etiqueta:
// AdSense no está permitido dentro de ellas.
export function adPages(www) {
  const host = new URL(siteOrigin).hostname;
  const pages = new Map();
  function add(path, file, extra = '') {
    if (!existsSync(file)) return;
    const html = readFileSync(file, 'utf8').replace('</head>',
      extra + '<link rel="stylesheet" href="/ads.css"><script defer src="/ads.js"></script></head>');
    // Una versión por idioma de buscador (?lang=), preparada al arrancar.
    const versions = { '': html.split('<script') };
    for (const language of ['es', 'ca', 'en']) versions[language] = localizeHead(html, language).split('<script');
    pages.set(path, versions).set(path + 'index.html', versions);
  }
  add('/', join(www, 'index.html'), tag);
  for (const id of gameIds) if (id !== 'frases') add(`/${id}/`, join(www, id, 'index.html'));

  return (req, res, next) => {
    const html = pages.get(req.path)?.[pageLanguage(req.query.lang) ?? ''];
    // Los dominios anteriores y el relé no están dados de alta en AdSense. La revisión de un reporte no lleva anuncios.
    if (!html || 'review' in req.query || !['GET', 'HEAD'].includes(req.method) || req.headers['x-hab-relay']
      || req.headers.host?.toLowerCase().replace(/:\d+$/, '') !== host) return next();
    const nonce = randomBytes(16).toString('base64');
    // Rocket Loader de Cloudflare aplaza los scripts con uno suyo sin nonce, que la
    // CSP bloquea: sin data-cfasync la página entera se quedaría sin arrancar.
    res.set({ 'Content-Security-Policy': policy(nonce), 'Cache-Control': 'private, no-store' })
      .type('html').send(html.join(`<script data-cfasync="false" nonce="${nonce}"`));
  };
}
