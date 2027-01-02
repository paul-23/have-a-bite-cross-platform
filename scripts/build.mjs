import { versionPages } from './web-assets.mjs';
import { buildOrigin, siteOrigin } from '../src/origins.js';
import { names as languageNames, wordsFor } from '../src/i18n/language.js';
import { buildAppIcons } from './app-icons.mjs';
import { tableIds } from '../src/table/catalog.js';
import { partyCatalog, partyIds } from '../src/party/catalog.js';
import { gameShareDetails } from '../src/mobile-utils.js';
import { gameSeo, lobbySeo, lobbyFaq, seoLanguages, seoLocales } from '../src/seo.js';
import { articles, sitePath, slugOf } from '../src/site-links.js';
import { partyArt } from './party-art.mjs';
import { classicCards } from './classic-cards.mjs';
import { organPage } from './organ-art.mjs';
import { buildMobileUpdate } from './mobile-update.mjs';
import { build as bundle, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, readdir, rm, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const at=(...parts)=>path.join(root,...parts);
// Los mapas dicen en qué archivo y línea estaba un fallo (platform/app-errors.js). Se quedan en el servidor: ni se publican ni van en las apps.
const keepMap = async (file, map) => {
  const { sourcesContent, ...rest } = JSON.parse(map), target = at('maps', path.relative(at('www'), file) + '.map');
  await mkdir(path.dirname(target), { recursive: true });
  await writeFile(target, JSON.stringify({ ...rest, sources: rest.sources.map(source => path.relative(root, path.resolve(path.dirname(file), source)).replaceAll('\\', '/').replace(/^www\//, 'src/')) }));
};
async function build(options) {
  const { outputFiles } = await bundle({ ...options, sourcemap: 'external', write: false });
  for (const { path: file, text, contents } of outputFiles) {
    if (file.endsWith('.map')) await keepMap(file.slice(0, -4), text);
    else {
      await mkdir(path.dirname(file), { recursive: true });
      await writeFile(file, contents);
    }
  }
}
await rm(at('maps'), { recursive: true, force: true });
await rm(at('www'),{recursive:true,force:true});
await mkdir(at('www'),{recursive:true});
// De los módulos del lobby solo se publica app.js, que ya los lleva dentro.
await cp(at('src','lobby'),at('www'),{recursive:true,filter:file=>!file.endsWith('.js')});
const games=['frases','organos','simbolos','secuencia','stop'],plain=games.filter(id=>id!=='organos');
for(const game of plain)await cp(at('src',game),at('www',game),{recursive:true});
// Anticuerpos se empaqueta aparte y sus dibujos salen de un único sitio, también los de la puerta y la guía.
await mkdir(at('www','organos'));
await cp(at('src','organos','style.css'),at('www','organos','style.css'));
await writeFile(at('www','organos','index.html'),organPage(await readFile(at('src','organos','index.html'),'utf8')));
// El formato de cartas lo comparten el motor del servidor y el cliente: una sola copia.
await cp(at('platform','engines','frases','card-format.js'),at('www','frases','card-format.js'));
// Igual con las palabras válidas de Alto el Lápiz.
await cp(at('platform','engines','stop','words.js'),at('www','stop','words.js'));
await cp(at('src','brand.svg'),at('www','brand.svg'));
// Fuentes alojadas en local (AUDITORIA.md L-31).
await cp(at('src','fonts'),at('www','fonts'),{recursive:true});
await Promise.all(['privacidad.html', 'legal.css'].map(file => cp(at('src', 'legal', file), at('www', file))));
await cp(at('src', 'ads.css'), at('www', 'ads.css'));
await buildAppIcons(at('src'), at('www'));
const frames=(await readdir(at('src','frames'))).filter(file=>file.endsWith('.webp')).sort();
await cp(at('src','frames'),at('www','frames'),{recursive:true});
await writeFile(at('www','mobile.css'),[await readFile(at('src','mobile.css'),'utf8'),...await Promise.all(frames.map(async file=>{
  const id=file.slice(0,-5),version=createHash('sha256').update(await readFile(at('src','frames',file))).digest('hex').slice(0,16);
  return `.hab-avatar[data-rim=${id}]::after,.style-swatches [data-rim=${id}]::before{background-image:url(frames/${file}?v=${version})}`;
}))].join('\n'));
await cp(at('src','rooms.css'),at('www','rooms.css'));
await cp(at('src','look.js'),at('www','look.js'));
// El panel de administración se abre dentro del lobby, en la web y en las apps.
await cp(at('src','admin','admin.css'),at('www','admin.css'));
// Las fuentes van dentro de cada hoja: con @import el navegador las descubre tarde y retrasa lo primero que se ve.
const fontFaces = (await readFile(at('src', 'fonts', 'fonts.css'), 'utf8')).replaceAll('url(./', 'url(fonts/');
await Promise.all(['styles.css', 'rooms.css', 'admin.css'].map(async file => {
  const css = await readFile(at('www', file), 'utf8'), link = '@import url("fonts/fonts.css");';
  if (!css.includes(link)) throw Error('Faltan las fuentes en ' + file);
  await writeFile(at('www', file), css.replace(link, () => fontFaces));
}));
const sourceConfig=await readFile(at('src','config.js'),'utf8');
const origin = buildOrigin(process.env.HAB_PUBLIC_ORIGIN);
const config = sourceConfig.replaceAll(siteOrigin, origin.origin);
await import('./links.mjs');
// Con HAB_ADS_TEST=1 las apps piden los anuncios de ejemplo de Google. Nunca en una versión que se reparta.
await writeFile(at('www','config.js'),config+(process.env.HAB_ADS_TEST==='1'?'\nwindow.HAB_ADS_TEST = true;\n':''));
await cp(at('src','sw.js'),at('www','sw.js'));
const partyDir = at('www', 'party');
await mkdir(partyDir);
const standalonePartyApps = ['ultima', 'guindilla', 'madriguera', 'spark', 'bite-party', 'bite-chaos', 'michi-club'];
// Juegos de la aplicación común con su propia hoja de estilo.
const styled = ['ahorcado', 'bite-escape', 'alter-ego', 'duermevela', 'orbit'];
await Promise.all(['style.css','art.css','cards.svg'].map(file => cp(at('src','party',file), at('www','party',file))));
const shell = await readFile(at('src', 'party', 'shell.html'), 'utf8');
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = value => String(value).replace(/[&<>"]/g, char => entities[char]);
const textFields = fields => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, escape(value)]));
function gameTitleMarkup(title) {
  const split = title.lastIndexOf(' ');
  return split < 0
    ? escape(title) + `<span aria-hidden="true">.</span>`
    : escape(title.slice(0, split + 1)) + `<span>${escape(title.slice(split + 1))}</span>`;
}
const previewWidth = 1200, previewHeight = 630;
const lobbyShareTitle = 'Have a Bite';
const lobbyShareDescription = 'Reúne a tus amigos y juega en línea, desde los clásicos hasta los 16 minijuegos de Bite Party.';
const previewVersions = Object.fromEntries(await Promise.all(['lobby', ...games, ...partyIds].map(async id => {
  const asset = await readFile(at('link-site', 'previews', `${id}.png`));
  return [id, createHash('sha256').update(asset).digest('hex').slice(0, 12)];
})));
// Cambiar de página sin corte. Va dentro del HTML: desde una hoja aparte el navegador llega tarde a leerlo y lo descarta.
const travel = depth => `<script src="${depth}look.js"></script>` + '<style>@media (prefers-reduced-motion: no-preference) { @view-transition { navigation: auto; } }</style>';

// El primer fotograma espera a que la aplicación haya montado la página (donde el navegador lo permite): sin saltos ni destellos.
const settled = html => /<script(?=[^>]*\sdefer\b)[^>]*app\.js"/.test(html)
  ? html.replace(/<script(?=[^>]*app\.js")/, '<script blocking="render"')
  : html.replace('</head>', '<link rel="expect" href="#hab-end" blocking="render"></head>').replace('</body>', '<i id="hab-end" hidden></i></body>');

// Cada página existe en castellano, catalán e inglés con ?lang= (el servidor traduce la cabecera y el cliente el
// resto). La dirección sin parámetro detecta el idioma del dispositivo: es la versión x-default.
const pagePath = id => id === 'lobby' ? '/' : `/${id}/`;
const localizedUrl = (path, language) => new URL(path + (language ? '?lang=' + language : ''), origin).href;
const alternates = path => [...seoLanguages.map(language => [language, localizedUrl(path, language)]), ['x-default', localizedUrl(path)]];
const jsonLd = data => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
const platforms = ['Web', 'Android', 'iOS'];
const brand = { '@type': 'Organization', '@id': new URL('/#organization', origin).href, name: 'Have a Bite',
  url: new URL('/', origin).href, logo: new URL('/app-icon.png', origin).href };
function videoGame(id) {
  const seo = gameSeo[id], { title } = gameShareDetails(id);
  return { '@type': 'VideoGame', '@id': new URL(pagePath(id) + '#game', origin).href, name: title, url: new URL(pagePath(id), origin).href,
    description: seo.description, genre: seo.genre, image: new URL(`/previews/${id}.${previewVersions[id]}.png`, origin).href,
    numberOfPlayers: { '@type': 'QuantitativeValue', minValue: seo.min, maxValue: seo.max },
    playMode: seo.max > 1 ? (seo.min === 1 ? ['SinglePlayer', 'MultiPlayer'] : 'MultiPlayer') : 'SinglePlayer',
    gamePlatform: platforms, operatingSystem: platforms.join(', '), applicationCategory: 'GameApplication',
    inLanguage: seoLanguages, isAccessibleForFree: true, ...(id === 'frases' ? { contentRating: '18+' } : {}),
    offers: { '@type': 'Offer', price: 0, priceCurrency: 'EUR' }, publisher: { '@id': brand['@id'] } };
}
function structuredData(id) {
  const site = { '@type': 'WebSite', '@id': new URL('/#website', origin).href, name: 'Have a Bite', alternateName: ['HaveABite', 'Have a Bite Play'],
    url: new URL('/', origin).href, inLanguage: seoLanguages, publisher: { '@id': brand['@id'] } };
  if (id === 'lobby') return jsonLd({ '@context': 'https://schema.org', '@graph': [site, brand,
    { '@type': 'ItemList', name: 'Juegos de Have a Bite', itemListElement: Object.keys(gameSeo).map((game, index) =>
      ({ '@type': 'ListItem', position: index + 1, item: videoGame(game) })) },
    { '@type': 'FAQPage', mainEntity: lobbyFaq.map(([question, answer]) =>
      ({ '@type': 'Question', name: question, acceptedAnswer: { '@type': 'Answer', text: answer } })) }] });
  return jsonLd({ '@context': 'https://schema.org', '@graph': [videoGame(id),
    { '@type': 'BreadcrumbList', itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Have a Bite', item: new URL('/', origin).href },
      { '@type': 'ListItem', position: 2, name: gameShareDetails(id).title, item: new URL(pagePath(id), origin).href }] }] });
}

function shareMetadata(id, title, description, invitation = false) {
  const image = escape(new URL(`/previews/${id}.${previewVersions[id]}.png`, origin).href);
  const canonical = escape(new URL(pagePath(id), origin).href);
  const alt = escape(id === 'lobby' ? 'Juegos de Have a Bite' : `Ilustración de ${title}`);
  const name = escape(id === 'lobby' ? title : `${title} · Have a Bite`);
  const seo = id === 'lobby' ? lobbySeo : gameSeo[id];
  const summary = escape(invitation ? description : seo.description);
  // Las invitaciones redirigen a una sala concreta: se comparten, pero no se indexan.
  const indexing = invitation ? '<meta name="robots" content="noindex, follow">'
    : `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
<meta name="keywords" content="${escape(seo.keywords ?? [title, seo.genre, 'juego online', 'juego con amigos', 'gratis', 'Have a Bite'].join(', '))}">
${alternates(pagePath(id)).map(([language, href]) => `<link rel="alternate" hreflang="${language}" href="${escape(href)}">`).join('\n')}`;
  // La imagen va al principio: algunos lectores de enlaces solo leen el primer kilobyte.
  return `<link rel="canonical" href="${canonical}">
<meta name="description" content="${summary}">
<meta property="og:type" content="website">${invitation ? '' : `
<meta property="og:url" content="${canonical}">`}
<meta property="og:site_name" content="Have a Bite">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${summary}">
<meta property="og:image" content="${image}">
<meta property="og:image:secure_url" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${previewWidth}">
<meta property="og:image:height" content="${previewHeight}">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${name}">
<meta name="twitter:description" content="${summary}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">
<link rel="image_src" href="${image}">
<meta property="og:locale" content="${seoLocales.es}">
${seoLanguages.filter(language => language !== 'es').map(language => `<meta property="og:locale:alternate" content="${seoLocales[language]}">`).join('\n')}
${indexing}
<meta name="application-name" content="Have a Bite">
<meta name="apple-mobile-web-app-title" content="Have a Bite">${invitation ? '' : '\n' + structuredData(id)}`;
}
// El título que ve el buscador: nombre del juego, qué es y la marca.
const withSeoTitle = (html, id) => html.replace(/<title>[^<]*<\/title>/, `<title>${escape((id === 'lobby' ? lobbySeo : gameSeo[id]).title)}</title>`);

// Algunos lectores de enlaces solo inspeccionan los primeros bytes del HTML.
function withShareMetadata(html, metadata) {
  return html.replace(/<meta charset="utf-8"\s*\/?>/i, tag => tag + '\n' + metadata);
}

function invitePage(id, title, description) {
  const name = escape(title);
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${id ? `${name} · Have a Bite` : 'Invitación · Have a Bite'}</title>
${shareMetadata(id || 'lobby', title, description, true)}
<link rel="stylesheet" href="invite.css"><script defer src="config.js"></script><script defer src="invite.js"></script>
</head><body${id ? ` data-game="${id}"` : ''}><main>
<div id="invalid" hidden><h1>${name}</h1><p role="alert">La invitación no es válida.</p></div>
<noscript>Activa JavaScript para abrir la sala.</noscript></main></body></html>`;
}

for (const asset of ['invite.css', 'invite.js']) await cp(at('link-site', asset), at('www', asset));
await cp(at('link-site', 'previews'), at('www', 'previews'), { recursive: true });
for (const id of partyIds) {
  const entry = partyCatalog[id];
  await mkdir(at('www', id));
  const titleEnd = entry.title.lastIndexOf(' ');
  const title = titleEnd >= 0
    ? escape(entry.title.slice(0, titleEnd)) + ' <em>' + escape(entry.title.slice(titleEnd + 1)) + '</em>'
    : '<em>' + escape(entry.title) + '</em>';
  const standalone = standalonePartyApps.includes(id);
  const table = tableIds.includes(id);
  const values = {
    id, ...textFields(entry),
    rulesHtml: Array.isArray(entry.rules)
      ? entry.rules.map(([title, detail]) => '<p><strong>' + escape(title) + '</strong>' + escape(detail) + '</p>').join('')
      : '<p>' + escape(entry.rules) + '</p>',
    navTitle: gameTitleMarkup(entry.title), heroTitle: title, heroArt: partyArt(id, '../party/', 'home'),
    waitingArt: partyArt(id, '../party/', 'waiting'),
    appPath: table ? 'table' : standalone ? id : 'party',
    extraStyle: table ? '<link rel="stylesheet" href="../table/style.css">'
      : standalone || styled.includes(id) ? '<link rel="stylesheet" href="style.css">' : '',
    homeExtra: id === 'bite-party' ? '<section id="party-catalog" aria-labelledby="party-catalog-title"></section>' : ''
  };
  await writeFile(at('www', id, 'index.html'), shell.replace(/\{\{(\w+)\}\}/g, (_mark, name) => values[name]));
}
await Promise.all([...standalonePartyApps, ...styled].map(id => cp(at('src', id, 'style.css'), at('www', id, 'style.css'))));
// Las cartas de Duermevela llevan en su dirección la huella de la baraja: se guardan en caché para siempre.
await cp(at('src', 'duermevela', 'cards'), at('www', 'duermevela'), { recursive: true });
const deckHash = createHash('sha256');
for (const file of (await readdir(at('src', 'duermevela', 'cards'))).sort()) deckHash.update(file).update(await readFile(at('src', 'duermevela', 'cards', file)));
const define = { DREAM_DECK: JSON.stringify(deckHash.digest('hex').slice(0, 16)) };
await mkdir(at('www', 'table'));
await cp(at('src', 'table', 'style.css'), at('www', 'table', 'style.css'));
await cp(at('src', 'bite-party', 'meme-art.svg'), at('www', 'bite-party', 'meme-art.svg'));
await Promise.all([...games, ...partyIds].map(async id => {
  const { title, description } = gameShareDetails(id);
  const page = at('www', id, 'index.html');
  const html = await readFile(page, 'utf8');
  await Promise.all([
    writeFile(page, withSeoTitle(withShareMetadata(settled(html), shareMetadata(id, title, description)), id)
      .replace('<link rel="stylesheet"', travel('../') + '<link rel="stylesheet"').replace('</head>', '<link rel="stylesheet" href="../rooms.css"></head>').replace('<body ', `<body data-min="${gameSeo[id].min}" data-max="${gameSeo[id].max}" `)),
    writeFile(at('www', `invite-${id}.html`), invitePage(id, title, description))
  ]);
}));
await writeFile(at('www', 'invite.html'), invitePage(null, lobbyShareTitle, lobbyShareDescription));
const lobbyIndex = at('www', 'index.html');
const lobbyCard = id => {
  const { title, genre, description, art = partyArt(id, 'party/') } = classicCards[id] ?? partyCatalog[id];
  const { min, max } = gameSeo[id], seats = min === max ? String(min) : `${min}–${max}`;
  return `<article class="game ${id}${classicCards[id] ? '' : ' party-preview'}" data-min="${min}" data-max="${max}">
    <div class="game-face">
      <div class="art" aria-hidden="true">${art}</div>
      <p class="game-tags"><span class="game-seats">${seats}</span>${id === 'frases' ? '<span class="game-adult">+18</span>' : ''}</p>
      <div class="content">
        <h3 id="game-${id}">${escape(title)}</h3>
        <p class="game-genre">${escape(genre)}</p>
        <p class="game-line">${escape(description)}</p>
      </div>
      <a class="play" data-game="${id}" href="./${id}/index.html" aria-labelledby="play-${id} game-${id}"><span id="play-${id}">Jugar</span></a>
    </div>
  </article>`;
};
const articleNames = { 'cuantos-sois': 'Qué jugar según cuántos sois', 'a-distancia': 'Una noche de juegos a distancia',
  'romper-el-hielo': 'Juegos para romper el hielo', 'por-dentro': 'Quién baraja y por qué nadie ve tus cartas' };
// Orden de partida. La administración puede cambiarlo desde su panel.
const lobbyOrder = ['frases', 'organos', 'simbolos', 'secuencia', 'ultima', ...tableIds, 'stop', ...partyIds.filter(id => id !== 'ultima' && !tableIds.includes(id))];
const lobbyHtml = settled(await readFile(lobbyIndex, 'utf8')).replace('<link rel="stylesheet"', travel('') + '<link rel="stylesheet"');
await writeFile(lobbyIndex, withSeoTitle(withShareMetadata(lobbyHtml, shareMetadata('lobby', lobbyShareTitle, lobbyShareDescription)), 'lobby')
  .replace('<!-- seo-about -->', `<section class="lobby-about" aria-labelledby="about-title">
        <h2 id="about-title">Juegos de mesa online para jugar con amigos</h2>
        <p>Have a Bite reúne juegos de cartas, de palabras, de reflejos y de fiesta para jugar gratis desde el navegador. Crea una sala, comparte el enlace o el QR y cada persona juega desde su móvil.</p>
        <div class="lobby-faq">${lobbyFaq.map(([question, answer]) => `<details><summary>${escape(question)}</summary><p>${escape(answer)}</p></details>`).join('')}</div>
        <h3>Guías y consejos</h3>
        <ul class="lobby-reads">${[['guides', 'Reglas y trucos de cada juego'], ...Object.keys(articles).map(id => [id, articleNames[id]])]
          .map(([key, name]) => `<li><a data-site="${key}" href="${escape(sitePath(key, 'es'))}">${escape(name)}</a></li>`).join('')}</ul>
      </section>`)
  .replace('<!-- lobby-games -->', () => lobbyOrder.map(lobbyCard).join('\n')));
await build({entryPoints:[at('src','table','app.js')],outfile:at('www','table','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','party','app.js')],outfile:at('www','party','app.js'),define,bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await Promise.all(['organos', ...standalonePartyApps].map(id => build({entryPoints:[at('src',id,'app.js')],outfile:at('www',id,'app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'})));
await build({entryPoints:[at('src','bridge.js')],outfile:at('www','bridge.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','lobby','app.js')],outfile:at('www','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({ entryPoints: [at('src', 'app-ads.js')], outfile: at('www', 'app-ads.js'), bundle: true, minify: true, legalComments: 'eof', target: 'es2020', format: 'iife' });
await build({ entryPoints: [at('src', 'ads.js')], outfile: at('www', 'ads.js'), bundle: true, minify: true, target: 'es2020', format: 'iife' });
for(const file of [...plain.map(g=>`${g}/app.js`),'frases/card-format.js','stop/categories.js','stop/words.js']){const target=at('www',file);const result=await transform(await readFile(target,'utf8'),{minify:true,target:'es2020',loader:'js',sourcemap:'external',sourcefile:target});await writeFile(target,result.code);await keepMap(target,result.map);}

// Run after the static markup is parsed and before the first application script.
// Un archivo por idioma y un cargador mínimo que pide solo el del jugador.
const phrases = JSON.parse(await readFile(at('src', 'i18n', 'ui.json'), 'utf8'));
await build({ entryPoints: [at('src', 'i18n', 'loader.js')], outfile: at('www', 'language.js'), bundle: true, minify: true, target: 'es2020', format: 'iife' });
await Promise.all(Object.keys(languageNames).map(locale => build({
  stdin: { contents: `import { start } from './client.js';\nstart('${locale}', ${JSON.stringify(wordsFor(locale, phrases))});`, resolveDir: at('src', 'i18n') },
  outfile: at('www', `language-${locale}.js`), bundle: true, minify: true, charset: 'utf8', target: 'es2020', format: 'iife' })));
const pages = ['index.html', 'invite.html', ...[...games, ...partyIds].flatMap(id => [id + '/index.html', 'invite-' + id + '.html'])];
await Promise.all(pages.map(async page => {
  const file = at('www', page);
  // Cada juego enlaza con su guía. Solo en la web y mientras se ve su portada (mobile.css).
  const id = page.endsWith('/index.html') && page.split('/')[0];
  const slug = id && slugOf(gameShareDetails(id).title);
  const source = await readFile(file, 'utf8'), end = source.lastIndexOf('</main>');
  if (id && end < 0) throw Error('Falta <main> en ' + page);
  const html = id ? source.slice(0, end) + `<p class="hab-guide"><a data-site="${slug}" href="${sitePath(slug, 'es')}">Guía del juego: reglas, trucos y dudas</a></p>` + source.slice(end) : source;
  const from = page.includes('/') ? '../' : '';
  // Antes del primer script ejecutable: los datos estructurados (ld+json) y el tema (look.js) no cuentan.
  const insert = html.search(/<script(?![^>]*(?:application\/ld\+json|look\.js))/);
  if (insert === -1) throw Error('Missing entry script in ' + page);
  // Donde los demás scripts esperan al final de la página, los textos también.
  const late = insert < html.indexOf('<body') ? ' data-late' : '';
  const files = Object.keys(languageNames).map(locale => ` data-${locale}="${from}language-${locale}.js"`).join('');
  // Sin data-cfasync, Rocket Loader de Cloudflare aplaza los scripts y la página se ve un momento a medio montar.
  await writeFile(file, (html.slice(0, insert) + `<script src="${from}language.js"${late}${files}></script>` + html.slice(insert)).replace(/<script(?! type="application\/ld)/g, '<script data-cfasync="false"'));
}));

// SEO (AUDITORIA.md Q-02): sitemap con las tres versiones de idioma de cada página y robots.txt.
const missingSeo = [...games, ...partyIds].filter(id => !gameSeo[id]);
if (missingSeo.length) throw Error('Faltan datos de buscadores (src/seo.js) para: ' + missingSeo.join(', '));
// Google pide que cada versión aparezca como entrada propia con el grupo completo de alternativas.
// Sin lastmod: la fecha del build cambiaría el paquete de las apps en cada despliegue sin cambios reales.
const sitemapEntry = (path, priority, links = true) => [undefined, ...(links ? seoLanguages : [])].map(language =>
  `  <url><loc>${escape(localizedUrl(path, language))}</loc><priority>${priority}</priority>${links
    ? alternates(path).map(([hreflang, href]) => `\n    <xhtml:link rel="alternate" hreflang="${hreflang}" href="${escape(href)}"/>`).join('') + '\n  ' : ''}</url>`).join('\n');
await writeFile(at('www', 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[sitemapEntry('/', '1.0'), ...[...games, ...partyIds].map(id => sitemapEntry(pagePath(id), '0.8')), sitemapEntry('/privacidad.html', '0.2', false)].join('\n')}
</urlset>
`);
await writeFile(at('www', 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /mobile-updates/
Sitemap: ${new URL('/sitemap.xml', origin).href}
Sitemap: ${new URL('/sitemap-guias.xml', origin).href}
`);

await versionPages(at('www'), [...pages, 'privacidad.html']);
// Al compilar un instalador, su versión es la de la etiqueta (HAB_VERSION_NAME) y la ficha aún es la de la app anterior.
const appRelease = JSON.parse(await readFile(at('config', 'app-release.json'), 'utf8'));
const update = await buildMobileUpdate(at('www'), at('mobile-updates'), { app: { ...appRelease, version: process.env.HAB_VERSION_NAME || appRelease.version } });
if (update) console.log('Actualización móvil firmada: ' + update.bundleId.slice(0, 12));
