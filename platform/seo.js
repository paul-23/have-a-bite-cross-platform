// Páginas en ?lang=ca|en|es: el servidor entrega la cabecera ya traducida (título, descripción, canonical,
// og:locale) para que buscadores y vistas previas de enlaces vean el idioma correcto sin ejecutar nada.
// El cuerpo lo traduce el cliente al cargar, como en el resto de la app.
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ui } from './language.js';
import { seoLanguages, seoLocales } from '../src/seo.js';

const entities = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'" };
const decode = text => text.replace(/&(?:amp|lt|gt|quot|#39);/g, entity => entities[entity]);
const encode = text => text.replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);

export const pageLanguage = value => seoLanguages.includes(value) ? value : null;

export function localizeHead(html, language) {
  const t = ui(language);
  const head = html.indexOf('</head>');
  if (head < 0) return html;
  const withLanguage = href => {
    const url = new URL(decode(href));
    url.searchParams.set('lang', language);
    return encode(url.href);
  };
  const localized = html.slice(0, head)
    .replace(/<html lang="[^"]*"/, `<html lang="${language}"`)
    .replace(/<title>([^<]*)<\/title>/, (_, title) => `<title>${encode(t(decode(title)))}</title>`)
    .replace(/(<meta (?:name|property)="(?:description|og:title|og:description|og:image:alt|twitter:title|twitter:description|twitter:image:alt)" content=")([^"]*)(")/g,
      (_, before, value, after) => before + encode(t(decode(value))) + after)
    .replace(/(<link rel="canonical" href=")([^"]*)(")/, (_, before, href, after) => before + withLanguage(href) + after)
    .replace(/(<meta property="og:url" content=")([^"]*)(")/, (_, before, href, after) => before + withLanguage(href) + after)
    .replace(/<meta property="og:locale(?::alternate)?" content="[^"]*">\n?/g, '')
    .replace(/(<link rel="image_src"[^>]*>)/, [`$1`, `<meta property="og:locale" content="${seoLocales[language]}">`,
      ...seoLanguages.filter(other => other !== language).map(other => `<meta property="og:locale:alternate" content="${seoLocales[other]}">`)].join('\n'));
  return localized + html.slice(head);
}

// Para las páginas que no pasan por los anuncios (Lengua Suelta, privacidad o dominios sin AdSense).
export function localizedPages(www, paths) {
  const files = new Map();
  for (const path of paths) {
    const file = join(www, path === '/' ? 'index.html' : path.endsWith('/') ? path + 'index.html' : path);
    if (existsSync(file)) files.set(path, file).set(path.endsWith('/') ? path + 'index.html' : path, file);
  }
  const cache = new Map();
  return (req, res, next) => {
    const language = pageLanguage(req.query.lang);
    const file = files.get(req.path);
    if (!language || !file || !['GET', 'HEAD'].includes(req.method)) return next();
    const key = file + '|' + language;
    if (!cache.has(key)) cache.set(key, localizeHead(readFileSync(file, 'utf8'), language));
    res.set('Cache-Control', 'private, no-store').type('html').send(cache.get(key));
  };
}
