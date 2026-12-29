import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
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

// Solo hay anuncios donde hay algo que leer: el lobby, las guías y los artículos (site.js). Ni en los juegos, ni en
// sus portadas, ni en Lengua Suelta (+18), ni en las páginas de información.
// Las apps usan su propia copia del HTML, así que nunca reciben esta etiqueta: AdSense no está permitido dentro de ellas.
const dress = html => html.replace('</head>', tag + '<link rel="stylesheet" href="/ads.css"><script defer src="/ads.js"></script></head>');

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

export function adPages(www) {
  const file = join(www, 'index.html'), send = adSender(), versions = {};
  if (existsSync(file)) {
    versions[''] = readFileSync(file, 'utf8');
    // Una versión por idioma de buscador (?lang=), preparada al arrancar.
    for (const language of seoLanguages) versions[language] = localizeHead(versions[''], language);
  }
  return (req, res, next) => {
    const html = ['/', '/index.html'].includes(req.path) && versions[pageLanguage(req.query.lang) ?? ''];
    if (!html || !send(req, res, html)) next();
  };
}
