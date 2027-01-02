// Guías de los juegos, artículos y páginas de información: HTML completo en castellano, catalán e inglés,
// sin depender de JavaScript. Los textos están en src/guides y src/pages, uno por página, con este formato:
//   === es                          empieza un idioma
//   # Título | Descripción          título de la página y resumen para los buscadores
//   ## Apartado    - punto de lista    | celda | celda (la primera fila es la cabecera)
//   ? Pregunta | Respuesta          va al final, como pregunta frecuente
//   **negrita**   [texto](guides)   enlace a otra página o a una dirección completa   [id-del-juego]
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import express from 'express';
import { gameIds, titles } from './games.js';
import { gameColors, gameIconSvg as gameIcon } from '../src/game-icons.js';
import { gameSeo, seoLanguages, seoLocales } from '../src/seo.js';
import { contactEmail as email, siteOrigin } from '../src/origins.js';
import { accountPages, articles, info, roots, sitePath, slugOf } from '../src/site-links.js';
import { ui } from './language.js';
import { adSender, stamped } from './ads.js';

const source = fileURLToPath(new URL('../src/', import.meta.url));
const style = stamped('/guias/a/site.css', join(source, 'site/site.css')), look = stamped('/look.js', join(source, '../www/look.js')), accountScript = stamped('/guias/a/account.js', join(source, 'site/account.js'));
const published = '2026-12-29';
const files = { about: 'sobre', contact: 'contacto', terms: 'condiciones', news: 'novedades', privacy: 'privacidad' };
// Las guías se ordenan por lo que apetece jugar, no por el abecedario.
const groups = [
  [['Cartas para ir a por los demás', 'Cartes per anar a pels altres', 'Card games with some bite'], ['ultima', 'guindilla', 'madriguera', 'organos', 'spark']],
  [['Arriesgar o plantarse', 'Arriscar o plantar-se', 'Push your luck'], ['espectro-7', 'motitas', 'codicia']],
  [['Palabras y pistas', 'Paraules i pistes', 'Words and clues'], ['stop', 'ahorcado', 'clue', 'orbit', 'duermevela']],
  [['Reflejos', 'Reflexos', 'Reflexes'], ['simbolos', 'totem-relampago', 'bite-chaos']],
  [['Pensar, a solas o en equipo', 'Pensar, sol o en equip', 'Thinking, alone or as a team'], ['michi-club', 'secuencia', 'bite-escape']],
  [['Fiesta y conversación', 'Festa i conversa', 'Party and conversation'], ['bite-party', 'alter-ego', 'fake-news', 'frases']]
];
const words = {
  es: { play: 'Jugar', guides: 'Guías', news: 'Novedades', about: 'Sobre Have a Bite', contact: 'Contacto', terms: 'Condiciones de uso', privacy: 'Privacidad y cookies',
    players: 'Personas', kind: 'Tipo', price: 'Precio', free: 'Gratis, sin descargas', range: (a, b) => a === b ? String(a) : `De ${a} a ${b}`, adult: 'Solo mayores de 18 años',
    faq: 'Preguntas frecuentes', more: 'Otras guías', all: 'Todas las guías', read: 'Para organizar la partida', shot: title => `Una partida de ${title}`, playName: title => `Jugar a ${title}`, language: 'Idioma',
    ads: 'Anuncios', preferences: 'Preferencias de anuncios', skip: 'Ir al contenido', tips: title => `Consejos para ${title}`,
    hub: ['Guías de juegos: reglas, trucos y dudas', 'Guías de los 23 juegos de Have a Bite: reglas completas, puntuación, casos dudosos y consejos para jugar mejor, además de ideas para organizar la partida.',
      'Las reglas completas de cada juego, lo que pasa en los casos raros y unos cuantos consejos para la siguiente partida. Si solo quieres empezar, abre el juego: se explica en un minuto.'] },
  ca: { play: 'Jugar', guides: 'Guies', news: 'Novetats', about: 'Sobre Have a Bite', contact: 'Contacte', terms: "Condicions d'ús", privacy: 'Privacitat i galetes',
    players: 'Persones', kind: 'Tipus', price: 'Preu', free: 'Gratis, sense descàrregues', range: (a, b) => a === b ? String(a) : `${a === 1 ? "D'" : 'De '}${a} a ${b}`, adult: 'Només majors de 18 anys',
    faq: 'Preguntes freqüents', more: 'Altres guies', all: 'Totes les guies', read: 'Per organitzar la partida', shot: title => `Una partida de ${title}`, playName: title => `Jugar a ${title}`, language: 'Idioma',
    ads: 'Anuncis', preferences: "Preferències d'anuncis", skip: 'Ves al contingut', tips: title => `Consells per a ${title}`,
    hub: ['Guies de jocs: regles, trucs i dubtes', "Guies dels 23 jocs de Have a Bite: regles completes, puntuació, casos dubtosos i consells per jugar millor, a més d'idees per organitzar la partida.",
      'Les regles completes de cada joc, el que passa en els casos estranys i uns quants consells per a la partida següent. Si només vols començar, obre el joc: s\'explica en un minut.'] },
  en: { play: 'Play', guides: 'Guides', news: "What's new", about: 'About Have a Bite', contact: 'Contact', terms: 'Terms of use', privacy: 'Privacy and cookies',
    players: 'Players', kind: 'Type', price: 'Price', free: 'Free, nothing to download', range: (a, b) => a === b ? String(a) : `${a} to ${b}`, adult: 'Adults only (18+)',
    faq: 'Common questions', more: 'More guides', all: 'All guides', read: 'Planning your game night', shot: title => `A game of ${title}`, playName: title => `Play ${title}`, language: 'Language',
    ads: 'Ads', preferences: 'Ad preferences', skip: 'Skip to content', tips: title => `Tips for ${title}`,
    hub: ['Game guides: rules, tips and tricky cases', 'Guides to all 22 Have a Bite games: full rules, scoring, tricky cases and tips for playing better, plus ideas for planning your game night.',
      'The full rules for each game, what happens in the odd cases and a few tips for next time. If you just want to start, open the game: it explains itself in a minute.'] }
};
// En la partida, el apellido de la tripulación se traduce.
const nameOf = (id, language) => id === 'spark' ? { es: titles.spark, ca: 'Tripulación Espurna', en: 'Tripulación Spark' }[language] : titles[id];
const accountWords = {
  es: { noscript: 'Activa JavaScript para usar este formulario o escríbenos a {email}.' },
  ca: { noscript: "Activa JavaScript per fer servir aquest formulari o escriu-nos a {email}." },
  en: { noscript: 'Turn on JavaScript to use this form, or write to us at {email}.' }
};
const languageNames = { es: 'Castellano', ca: 'Català', en: 'English' };

const escape = text => String(text).replace(/[&<>"]/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char]);
const guidePath = (id, language) => sitePath(slugOf(titles[id]), language);
const playPath = (id, language) => `/${id === 'lobby' ? '' : id + '/'}${language === 'es' ? '' : '?lang=' + language}`;

function inline(text, language) {
  return escape(text).replaceAll('{email}', email)
    .replace(/\*\*([^*]+)\*\*/g, (_, bold) => `<strong>${bold === email ? `<a href="mailto:${email}">${email}</a>` : bold}</strong>`)
    .replace(/\[([^\]]+)\](?:\(([^)]+)\))?/g, (_, label, target) => {
      if (!target) {
        if (!titles[label]) throw Error('Enlace a un juego que no existe: ' + label);
        return `<a href="${guidePath(label, language)}">${escape(nameOf(label, language))}</a>`;
      }
      const href = target === 'guides' || info[target] || accountPages[target] ? sitePath(target, language) : target;
      if (!/^(?:\/|https:)/.test(href)) throw Error('Enlace desconocido: ' + target);
      return `<a href="${href}"${href.startsWith('https:') ? ' target="_blank" rel="noopener"' : ''}>${label}</a>`;
    });
}

// Texto a bloques. Cada idioma tiene que llevar los mismos apartados: si falta uno, se nota al arrancar las pruebas.
export function parsePage(text) {
  const pages = {};
  for (const section of text.split(/^=== /m).slice(1)) {
    const [language, ...lines] = section.trim().split('\n');
    const page = pages[language.trim()] = { blocks: [], faq: [] };
    for (const line of lines.map(line => line.trim()).filter(Boolean)) {
      const last = page.blocks.at(-1);
      const push = (type, value) => last?.type === type ? last.items.push(value) : page.blocks.push({ type, items: [value] });
      if (line.startsWith('# ')) [page.title, page.description] = line.slice(2).split(' | ');
      else if (line.startsWith('## ')) page.blocks.push({ type: 'heading', text: line.slice(3) });
      else if (line.startsWith('- ')) push('list', line.slice(2));
      else if (line.startsWith('| ')) push('table', line.slice(2).split(' | '));
      else if (line.startsWith('? ')) page.faq.push(line.slice(2).split(' | '));
      else page.blocks.push({ type: 'paragraph', text: line });
    }
    // La cabecera de las preguntas la pone la plantilla.
    if (page.faq.length && page.blocks.at(-1).type === 'heading') page.blocks.pop();
  }
  return pages;
}

function render(blocks, language) {
  const html = value => inline(value, language);
  return blocks.map(block => {
    if (block.type === 'heading') return `<h2 id="${slugOf(block.text)}">${html(block.text)}</h2>`;
    if (block.type === 'paragraph') return `<p>${html(block.text)}</p>`;
    if (block.type === 'list') return `<ul>${block.items.map(item => `<li>${html(item)}</li>`).join('')}</ul>`;
    if (block.type === 'ad') return '<div class="ad-place" data-ad-place></div>';
    const [head, ...rows] = block.items;
    return `<table><thead><tr>${head.map(cell => `<th scope="col">${html(cell)}</th>`).join('')}</tr></thead><tbody>${rows.map(row =>
      `<tr>${row.map((cell, i) => `<td${i ? ` data-label="${escape(head[i] ?? '')}"` : ''}>${html(cell)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  }).join('\n');
}

// El anuncio va entre dos apartados, con texto de sobra por encima y por debajo.
function withAdPlace(blocks) {
  const headings = blocks.map((block, i) => block.type === 'heading' ? i : -1).filter(i => i > 0);
  const place = headings[Math.ceil(headings.length / 2)];
  return place ? [...blocks.slice(0, place), { type: 'ad' }, ...blocks.slice(place)] : blocks;
}

const absolute = path => new URL(path, siteOrigin).href;
const publisher = { '@type': 'Organization', '@id': absolute('/#organization'), name: 'Have a Bite', url: absolute('/'), logo: absolute('/app-icon.png') };

function layout({ language, paths, title, description, image, body, data, kind, ads, hidden, script }) {
  const t = words[language], path = paths[language];
  const nav = (key, label = t[key]) => `<a href="${sitePath(key, language)}"${path === sitePath(key, language) ? ' aria-current="page"' : ''}>${escape(label)}</a>`;
  const full = title.includes('Have a Bite') ? title : `${title} | Have a Bite`;
  return `<!doctype html>
<html lang="${language}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<title>${escape(full)}</title>
<meta name="description" content="${escape(description)}">
<link rel="canonical" href="${absolute(path)}">
${Object.entries(paths).map(([code, href]) => `<link rel="alternate" hreflang="${code}" href="${absolute(href)}">`).join('\n')}
<link rel="alternate" hreflang="x-default" href="${absolute(paths.es ?? path)}">
<meta name="robots" content="${hidden ? 'noindex' : 'index, follow, max-image-preview:large, max-snippet:-1'}">
<meta name="theme-color" content="#1a1b21">
<meta property="og:type" content="${kind === 'article' ? 'article' : 'website'}">
<meta property="og:site_name" content="Have a Bite">
<meta property="og:title" content="${escape(title)}">
<meta property="og:description" content="${escape(description)}">
<meta property="og:url" content="${absolute(path)}">
<meta property="og:image" content="${absolute(image)}">
<meta property="og:locale" content="${seoLocales[language]}">
<meta name="twitter:card" content="summary_large_image">
<link rel="icon" type="image/svg+xml" href="/favicon.svg">
<link rel="apple-touch-icon" sizes="192x192" href="/app-icon.png">
<link rel="preload" href="/fonts/anybody-latin.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/fonts/fonts.css">
<link rel="stylesheet" href="${style}">
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': data }).replace(/</g, '\\u003c')}</script>
<script data-cfasync="false" src="${look}"></script>${script ? `
<script data-cfasync="false" defer src="${script}"></script>` : ''}
</head>
<body data-screen="${ads ? 'article' : 'page'}">
<a class="skip" href="#contenido">${t.skip}</a>
<header class="top">
<a class="brand" href="${playPath('lobby', language)}" aria-label="Have a Bite"><img src="/favicon.svg" alt="" width="32" height="32"><span>have a bite<b>.</b></span></a>
<nav>${nav('guides')}${nav('news')}</nav>
</header>
<main id="contenido">
${body}
</main>
<footer class="foot">
<nav>${['guides', 'news', 'about', 'contact', 'terms', 'privacy'].map(key => nav(key)).join('')}</nav>
<nav class="tongues" aria-label="${t.language}">${Object.entries(paths).map(([code, href]) => `<a href="${href}" hreflang="${code}" lang="${code}"${code === language ? ' aria-current="page"' : ''}>${languageNames[code]}</a>`).join('')}</nav>
</footer>
</body>
</html>
`;
}

const crumbs = (language, ...items) => ({ '@type': 'BreadcrumbList', itemListElement: [['Have a Bite', playPath('lobby', language)], ...items]
  .map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: absolute(path) })) });
const articleData = (page, path, language, image) => ({ '@type': 'Article', headline: page.title, description: page.description, inLanguage: language, image: absolute(image),
  datePublished: published, dateModified: published, mainEntityOfPage: absolute(path), author: { '@id': publisher['@id'] }, publisher });

const gameRow = (id, language) => `<li><a href="${guidePath(id, language)}"><span class="icon">${gameIcon(id)}</span><span class="row-text"><b>${escape(nameOf(id, language))}</b><span>${escape(ui(language)(gameSeo[id].description))}</span></span></a></li>`;

// Los consejos de la guía, para leerlos en la entrada del juego y mientras llega la gente. Lengua Suelta (+18) no los lleva.
export function gameTips(id, language) {
  if (id === 'frases') return '';
  const { blocks } = parsePage(readFileSync(join(source, `guides/${id}.txt`), 'utf8'))[language], t = words[language];
  // El último apartado con una lista son los consejos; en dos guías lo que ayuda es una tabla.
  const sections = blocks.reduce((all, block) => (block.type === 'heading' ? all.push([]) : all.at(-1)?.push(block), all), []);
  const best = sections[{ 'espectro-7': 1, 'bite-party': 3 }[id]] ?? sections.findLast(section => section.some(block => block.type === 'list' && block.items.length > 2));
  // Sin enlaces: tocar uno sin querer sacaría a la persona de la sala.
  return `<section class="hab-tips" data-tips="${id}" lang="${language}"><h2>${escape(t.tips(nameOf(id, language)))}</h2>${render(best, language).replace(/<\/?a\b[^>]*>/g, '')}</section>`;
}

export function buildSite(read = file => readFileSync(join(source, file), 'utf8')) {
  const pages = new Map(), ordered = [];
  const add = (path, page) => { pages.set(path, page); ordered.push(path); };
  const each = fn => { for (const language of seoLanguages) fn(language, words[language]); };
  const pathsFor = fn => Object.fromEntries(seoLanguages.map(language => [language, fn(language)]));

  const guides = Object.fromEntries(gameIds.map(id => [id, parsePage(read(`guides/${id}.txt`))]));
  const posts = Object.fromEntries(Object.keys(articles).map(id => [id, parsePage(read(`pages/${id}.txt`))]));

  each((language, t) => {
    const [title, description, intro] = t.hub, paths = roots;
    add(paths[language], { ads: false, html: layout({ language, paths, title, description, image: '/previews/lobby.png', kind: 'page', ads: false,
      data: [publisher, crumbs(language, [t.guides, paths[language]]), { '@type': 'CollectionPage', name: title, description, inLanguage: language, url: absolute(paths[language]) }],
      body: `<div class="hub"><h1>${escape(title)}</h1><p class="lead">${escape(intro)}</p>
${groups.map(([names, ids]) => `<section><h2>${escape(names[seoLanguages.indexOf(language)])}</h2><ul class="rows">${ids.map(id => gameRow(id, language)).join('')}</ul></section>`).join('\n')}
<section><h2>${escape(t.read)}</h2><ul class="reads">${Object.keys(articles).map(id => `<li><a href="${sitePath(id, language)}"><b>${escape(posts[id][language].title)}</b><span>${escape(posts[id][language].description)}</span></a></li>`).join('')}</ul></section></div>` }) });
  });

  for (const id of gameIds) {
    const seo = gameSeo[id], paths = pathsFor(language => guidePath(id, language)), ads = id !== 'frases';
    const group = groups.find(([, ids]) => ids.includes(id))[1];
    const near = [...group.filter(other => other !== id), ...groups.flatMap(([, ids]) => ids).filter(other => !group.includes(other) && other !== 'frases' && Math.abs(gameSeo[other].max - seo.max) < 2)].slice(0, 4);
    each((language, t) => {
      const page = guides[id][language], path = paths[language], title = nameOf(id, language), image = `/previews/${id}.png`;
      const [intro, ...rest] = page.blocks, [light, shade] = gameColors(id);
      add(path, { ads, html: layout({ language, paths, title: page.title, description: page.description, image, kind: 'article', ads,
        data: [{ ...articleData(page, path, language, image), about: { '@type': 'VideoGame', '@id': absolute(`/${id}/#game`), name: title, url: absolute(`/${id}/`) } },
          crumbs(language, [t.guides, roots[language]], [title, path]),
          { '@type': 'FAQPage', mainEntity: page.faq.map(([name, text]) => ({ '@type': 'Question', name, acceptedAnswer: { '@type': 'Answer', text } })) }],
        body: `<article>
<div class="hero">
<div class="hero-text"><p class="path"><a href="${roots[language]}">${t.guides}</a></p><div class="hero-name"><span class="icon">${gameIcon(id)}</span><h1>${escape(page.title)}</h1></div>
<p class="lead">${inline(intro.text, language)}</p>
<a class="go" href="${playPath(id, language)}">${escape(t.playName(title))}</a></div>
<figure class="shot" style="--light:${light};--shade:${shade}"><img src="/guias/a/${id}-${language}.webp" width="390" height="720" alt="${escape(t.shot(title))}"></figure>
</div>
<div class="columns"><div class="text">
<dl class="facts"><div><dt>${t.players}</dt><dd>${escape(t.range(seo.min, seo.max))}</dd></div><div><dt>${t.kind}</dt><dd>${escape(ui(language)(seo.genre))}</dd></div><div><dt>${t.price}</dt><dd>${t.free}</dd></div>${id === 'frases' ? `<div><dt>+18</dt><dd>${t.adult}</dd></div>` : ''}</dl>
${render(ads ? withAdPlace(rest) : rest, language)}
<h2 id="faq">${t.faq}</h2>
${page.faq.map(([question, answer]) => `<h3>${inline(question, language)}</h3><p>${inline(answer, language)}</p>`).join('\n')}
<p class="again"><a class="go" href="${playPath(id, language)}">${escape(t.playName(title))}</a></p>
</div>
<aside><h2>${t.more}</h2><ul class="rows small">${near.map(other => `<li><a href="${guidePath(other, language)}"><span class="icon">${gameIcon(other)}</span><span class="row-text"><b>${escape(nameOf(other, language))}</b><span>${escape(ui(language)(gameSeo[other].genre))}</span></span></a></li>`).join('')}</ul><p><a href="${roots[language]}">${t.all}</a></p></aside>
</div></article>` }) });
    });
  }

  for (const id of Object.keys(articles)) {
    const paths = pathsFor(language => sitePath(id, language));
    each((language, t) => {
      const page = posts[id][language], path = paths[language], [intro, ...rest] = page.blocks;
      add(path, { ads: true, html: layout({ language, paths, title: page.title, description: page.description, image: '/previews/lobby.png', kind: 'article', ads: true,
        data: [articleData(page, path, language, '/previews/lobby.png'), crumbs(language, [t.guides, roots[language]], [page.title, path])],
        body: `<article class="post"><p class="path"><a href="${roots[language]}">${t.guides}</a></p><h1>${escape(page.title)}</h1><p class="lead">${inline(intro.text, language)}</p>
<div class="columns"><div class="text">${render(withAdPlace(rest), language)}</div>
<aside><h2>${t.read}</h2><ul class="reads small">${Object.keys(articles).filter(other => other !== id).map(other => `<li><a href="${sitePath(other, language)}"><b>${escape(posts[other][language].title)}</b></a></li>`).join('')}</ul><p><a href="${roots[language]}">${t.all}</a></p></aside></div></article>` }) });
    });
  }

  for (const [key, paths] of Object.entries(info)) {
    const text = parsePage(read(`pages/${files[key]}.txt`));
    each((language, t) => {
      const page = text[language], path = paths[language];
      // La privacidad en castellano es la que llevan también las apps: www/privacidad.html.
      if (!page) return;
      add(path, { ads: false, html: layout({ language, paths, title: page.title, description: page.description, image: '/previews/lobby.png', kind: 'page', ads: false,
        data: [publisher, crumbs(language, [t[key], path]), { '@type': key === 'about' ? 'AboutPage' : key === 'contact' ? 'ContactPage' : 'WebPage', name: page.title, description: page.description, inLanguage: language, url: absolute(path) }],
        body: `<article class="post plain${key === 'news' ? ' news' : ''}"><h1>${escape(page.title)}</h1><div class="text">${render(page.blocks, language)}</div></article>` }) });
    });
  }

  for (const [key, paths] of Object.entries(accountPages)) {
    const text = parsePage(read(`pages/${key === 'recover' ? 'recuperar' : 'borrar-cuenta'}.txt`));
    each((language, t) => {
      const page = text[language], path = paths[language], [intro, ...rest] = page.blocks;
      const html = layout({ language, paths, title: page.title, description: page.description, image: '/previews/lobby.png', kind: 'page', ads: false, hidden: key === 'recover', script: accountScript,
        data: [publisher, crumbs(language, [page.title, path])],
        // Lo que se ve en cada momento lo decide account.js según se llegue con el enlace del correo o sin él.
        body: `<article class="post plain"><h1>${escape(page.title)}</h1><div class="text"><p>${inline(intro.text, language)}</p>
<div class="account" data-account="${key}" data-home="${playPath('lobby', language)}"><noscript><p>${inline(accountWords[language].noscript, language)}</p></noscript></div>
${render(rest, language)}</div></article>` });
      // Recuperar la contraseña no es una página que buscar: fuera del mapa del sitio.
      if (key === 'recover') pages.set(path, { ads: false, html });
      else add(path, { ads: false, html });
    });
  }

  const alternates = new Map();
  for (const path of ordered) alternates.set(path, pages.get(path).html.match(/<link rel="alternate"[^>]*>/g).map(tag => tag.replace('<link', '<xhtml:link').replace('>', '/>')));
  const sitemap = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${ordered.map(path => `  <url><loc>${absolute(path)}</loc>${alternates.get(path).join('')}</url>`).join('\n')}
</urlset>
`;
  return { pages, sitemap };
}

let site;
export const isSitePath = path => /^\/(?:guias|sobre|contacto|condiciones|novedades|recuperar|borrar-cuenta|(?:ca|en)(?:\/[a-z0-9-]+)?)(?:\/|$)/.test(path) || path === '/sitemap-guias.xml';

export function mountSite(app) {
  site ??= buildSite();
  const send = adSender();
  app.use('/guias/a', express.static(join(source, 'site'), { index: false, setHeaders: (res, file) => res.set('Cache-Control', file.endsWith('.css') ? 'no-cache, must-revalidate' : 'public, max-age=86400') }), (_req, res) => res.status(404).end());
  app.use((req, res, next) => {
    if (!isSitePath(req.path) || !['GET', 'HEAD'].includes(req.method)) return next();
    const tips = /^\/guias\/consejos\/([a-z0-9-]+)\/(es|ca|en)$/.exec(req.path);
    if (tips) return gameIds.includes(tips[1]) ? res.set({ 'Cache-Control': 'public, max-age=3600', 'X-Robots-Tag': 'noindex' }).type('html').send(gameTips(tips[1], tips[2])) : res.status(404).end();
    if (req.path === '/sitemap-guias.xml') return res.set('Cache-Control', 'public, max-age=3600').type('application/xml').send(site.sitemap);
    const page = site.pages.get(req.path);
    if (!page) {
      if (site.pages.has(req.path + '/')) return res.redirect(301, req.path + '/');
      const language = req.path.startsWith('/ca') ? 'ca' : req.path.startsWith('/en') ? 'en' : 'es';
      // «/ca» y «/en» a secas son la portada en ese idioma; lo demás, el índice de guías.
      return res.redirect(302, /^\/(?:ca|en)\/?$/.test(req.path) ? playPath('lobby', language) : roots[language]);
    }
    if (page.ads && send(req, res, page.html)) return;
    res.set('Cache-Control', 'no-cache, must-revalidate').type('html').send(page.html);
  });
}
