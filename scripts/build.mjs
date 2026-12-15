import sharp from 'sharp';
import { readLegalPages } from './legal-pages.mjs';
import { tableIds } from '../src/table/catalog.js';
import { partyCatalog, partyIds } from '../src/party/catalog.js';
import { gameShareDetails } from '../src/mobile-utils.js';
import { partyArt } from './party-art.mjs';
import { buildMobileUpdate } from './mobile-update.mjs';
import { build, transform } from 'esbuild';
import { createHash } from 'node:crypto';
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const at=(...parts)=>path.join(root,...parts);
const legalPages = await readLegalPages();
await rm(at('www'),{recursive:true,force:true});
await mkdir(at('www'),{recursive:true});
await cp(at('src','lobby'),at('www'),{recursive:true});
const games=['frases','organos','simbolos','secuencia','stop'];
for(const game of games)await cp(at('src',game),at('www',game),{recursive:true});
// El formato de cartas lo comparten el motor del servidor y el cliente: una sola copia.
await cp(at('platform','engines','frases','card-format.js'),at('www','frases','card-format.js'));
await cp(at('src','brand.svg'),at('www','brand.svg'));
// Páginas legales (aviso legal, privacidad, términos, cookies y borrado de cuenta). Ver AUDITORIA.md, L-10.
await mkdir(at('www', 'legal'));
await cp(at('src', 'legal', 'legal.css'), at('www', 'legal', 'legal.css'));
await Promise.all(legalPages.map(({ name, html }) => writeFile(at('www', 'legal', name + '.html'), html)));
// Fuentes alojadas en local (AUDITORIA.md L-31).
await cp(at('src','fonts'),at('www','fonts'),{recursive:true});
const winterLogo = await readFile(at('src', 'brand-winter.svg'));
await writeFile(at('www', 'favicon.svg'), winterLogo);
await sharp(winterLogo).resize(156, 156).extend({
  top: 18, bottom: 18, left: 18, right: 18, background: '#101016'
}).flatten({ background: '#101016' }).png().toFile(at('www', 'app-icon.png'));
await cp(at('src','mobile.css'),at('www','mobile.css'));
const sourceConfig=await readFile(at('src','config.js'),'utf8');
const defaultOrigin=sourceConfig.match(/window\.HAB_SERVER_ORIGIN\s*=\s*['"]([^'"]+)['"]/)
 ?? sourceConfig.match(/window\.HAB_INVITE_ORIGIN\s*=\s*['"]([^'"]+)['"]/);
const origin=new URL(process.env.HAB_PUBLIC_ORIGIN || defaultOrigin?.[1]);
if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash){
 throw Error('HAB_PUBLIC_ORIGIN debe ser un origen HTTPS, sin rutas ni credenciales.');
}
let config=sourceConfig;
if(process.env.HAB_PUBLIC_ORIGIN){
 config=sourceConfig.replaceAll(defaultOrigin[1],origin.origin);
}
await writeFile(at('www','config.js'),config);
await cp(at('src','sw.js'),at('www','sw.js'));
const partyDir = at('www', 'party');
await mkdir(partyDir);
const standalonePartyApps = ['bite-party', 'bite-chaos', 'michi-club'];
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
const lobbyShareDescription = 'Reúne a tus amigos y juega en línea, desde los clásicos hasta los 14 minijuegos de Bite Party.';
const previewVersions = Object.fromEntries(await Promise.all(['lobby', ...games, ...partyIds].map(async id => {
  const asset = await readFile(at('link-site', 'previews', `${id}.png`));
  return [id, createHash('sha256').update(asset).digest('hex').slice(0, 12)];
})));

function shareMetadata(id, title, description) {
  const image = escape(new URL(`/previews/${id}.png?v=${previewVersions[id]}`, origin).href);
  const canonical = escape(new URL(id === 'lobby' ? '/' : `/${id}/`, origin).href);
  const alt = escape(id === 'lobby' ? 'Icono de Have a Bite' : `Ilustración de ${title}`);
  const name = escape(id === 'lobby' ? title : `${title} · Have a Bite`);
  const summary = escape(description);
  return `<link rel="canonical" href="${canonical}">
<meta name="description" content="${summary}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Have a Bite">
<meta property="og:title" content="${name}">
<meta property="og:description" content="${summary}">
<meta property="og:image" content="${image}">
<meta property="og:image:type" content="image/png">
<meta property="og:image:width" content="${previewWidth}">
<meta property="og:image:height" content="${previewHeight}">
<meta property="og:image:alt" content="${alt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="twitter:title" content="${name}">
<meta name="twitter:description" content="${summary}">
<meta name="twitter:image" content="${image}">
<meta name="twitter:image:alt" content="${alt}">`;
}

function invitePage(id, title, description) {
  const name = escape(title);
  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${id ? `${name} · Have a Bite` : 'Invitación · Have a Bite'}</title>
${shareMetadata(id || 'lobby', title, description)}
<link rel="stylesheet" href="invite.css"><script defer src="config.js"></script><script defer src="invite.js"></script>
</head><body${id ? ` data-game="${id}"` : ''}><main>
<img src="previews/${id || 'lobby'}.png" alt="" width="${previewWidth}" height="${previewHeight}">
<h1>${name}</h1><p id="status" role="status">Abriendo tu invitación…</p>
<a id="join" hidden>Jugar en el navegador</a><noscript>Activa JavaScript para abrir la sala.</noscript></main></body></html>`;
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
      : standalone ? '<link rel="stylesheet" href="style.css">' : '',
    homeExtra: id === 'bite-party' ? '<section id="party-catalog" aria-labelledby="party-catalog-title"></section>' : ''
  };
  await writeFile(at('www', id, 'index.html'), shell.replace(/\{\{(\w+)\}\}/g, (_mark, name) => values[name]));
}
await Promise.all(standalonePartyApps.map(id => cp(at('src', id, 'style.css'), at('www', id, 'style.css'))));
await mkdir(at('www', 'table'));
await cp(at('src', 'table', 'style.css'), at('www', 'table', 'style.css'));
await cp(at('src', 'bite-party', 'meme-art.svg'), at('www', 'bite-party', 'meme-art.svg'));
await Promise.all([...games, ...partyIds].map(async id => {
  const { title, description } = gameShareDetails(id);
  const page = at('www', id, 'index.html');
  const html = await readFile(page, 'utf8');
  await Promise.all([
    writeFile(page, html.replace('</head>', `${shareMetadata(id, title, description)}\n</head>`)),
    writeFile(at('www', `invite-${id}.html`), invitePage(id, title, description))
  ]);
}));
await writeFile(at('www', 'invite.html'), invitePage(null, lobbyShareTitle, lobbyShareDescription));
const lobbyIndex = at('www', 'index.html');
const cards = ids => ids.map(id => {
  const game = textFields(partyCatalog[id]);
  return `<article class="game party-preview ${id}">
    <div class="art">${partyArt(id, 'party/')}</div>
    <div class="content">
      <div class="tags"><span>${game.players}</span><span>${game.genre}</span></div>
      <h3>${gameTitleMarkup(partyCatalog[id].title)}</h3><p>${game.description}</p>
      <a class="play" data-game="${id}" href="./${id}/index.html">Jugar ahora <span aria-hidden="true"></span></a>
    </div>
  </article>`;
}).join('\n');
const lobbyHtml = await readFile(lobbyIndex, 'utf8');
await writeFile(lobbyIndex, lobbyHtml.replace('<!-- table-games -->', cards(tableIds))
  .replace('<!-- party-games -->', cards(partyIds.filter(id => !tableIds.includes(id))))
  .replace('</head>', `${shareMetadata('lobby', lobbyShareTitle, lobbyShareDescription)}\n</head>`));
await build({entryPoints:[at('src','table','app.js')],outfile:at('www','table','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','party','app.js')],outfile:at('www','party','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await Promise.all(standalonePartyApps.map(id => build({entryPoints:[at('src',id,'app.js')],outfile:at('www',id,'app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'})));
await build({entryPoints:[at('src','bridge.js')],outfile:at('www','bridge.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','lobby','app.js')],outfile:at('www','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
for(const file of [...games.map(g=>`${g}/app.js`),'frases/card-format.js','stop/categories.js']){const target=at('www',file);const result=await transform(await readFile(target,'utf8'),{minify:true,target:'es2020',loader:'js'});await writeFile(target,result.code);}

// Run after the static markup is parsed and before the first application script.
await build({ entryPoints: [at('src', 'i18n', 'client.js')], outfile: at('www', 'language.js'),
  bundle: true, minify: true, target: 'es2020', format: 'iife' });
const pages = ['index.html', 'invite.html', ...[...games, ...partyIds].flatMap(id => [id + '/index.html', 'invite-' + id + '.html'])];
await Promise.all(pages.map(async page => {
  const file = at('www', page);
  const html = await readFile(file, 'utf8');
  const src = page.includes('/') ? '../language.js' : 'language.js';
  const insert = html.indexOf('<script');
  if (insert === -1) throw Error('Missing entry script in ' + page);
  const defer = insert < html.indexOf('<body') ? ' defer' : '';
  await writeFile(file, html.slice(0, insert) + `<script${defer} src="${src}"></script>` + html.slice(insert));
}));

// SEO básico (AUDITORIA.md Q-02): robots.txt y sitemap.xml con el origen público.
const sitemapPaths = ['/', ...[...games, ...partyIds].map(id => `/${id}/`),
  ...legalPages.filter(page => !page.draft).map(page => `/legal/${page.name}.html`)];
await writeFile(at('www', 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${sitemapPaths.map(path => `  <url><loc>${escape(new URL(path, origin).href)}</loc></url>`).join('\n')}
</urlset>
`);
await writeFile(at('www', 'robots.txt'), `User-agent: *
Allow: /
Disallow: /api/
Disallow: /admin/
Disallow: /mobile-updates/
Sitemap: ${new URL('/sitemap.xml', origin).href}
`);

const update = await buildMobileUpdate(at('www'), at('mobile-updates'));
if (update) console.log('Actualización móvil firmada: ' + update.bundleId.slice(0, 12));
