import { partyCatalog, partyIds } from '../src/party/catalog.js';
import { partyArt } from './party-art.mjs';
import { build, transform } from 'esbuild';
import { cp, mkdir, rm, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
const root=fileURLToPath(new URL('../',import.meta.url));
const at=(...parts)=>path.join(root,...parts);
await rm(at('www'),{recursive:true,force:true});
await mkdir(at('www'),{recursive:true});
await cp(at('src','lobby'),at('www'),{recursive:true});
const games=['hdp','virus','dobble','mind','stop'];
for(const game of games)await cp(at('src',game),at('www',game),{recursive:true});
await cp(at('src','brand.svg'),at('www','brand.svg'));
await cp(at('src','favicon.svg'),at('www','favicon.svg'));
await cp(at('src','mobile.css'),at('www','mobile.css'));
const sourceConfig=await readFile(at('src','config.js'),'utf8');
let config=sourceConfig;
if(process.env.HAB_PUBLIC_ORIGIN){
 const origin=new URL(process.env.HAB_PUBLIC_ORIGIN);
 if(origin.protocol!=='https:'||origin.username||origin.password||origin.pathname!=='/'||origin.search||origin.hash){
  throw Error('HAB_PUBLIC_ORIGIN debe ser un origen HTTPS, sin rutas ni credenciales.');
 }
 config=sourceConfig.replace(/window.HAB_SERVER_ORIGIN = '[^']+';/,'window.HAB_SERVER_ORIGIN = '+JSON.stringify(origin.origin)+';');
}
await writeFile(at('www','config.js'),config);
await cp(at('src','sw.js'),at('www','sw.js'));
const partyDir = at('www', 'party');
await mkdir(partyDir);
await Promise.all(['style.css','art.css','cards.svg'].map(file => cp(at('src','party',file), at('www','party',file))));
const shell = await readFile(at('src', 'party', 'shell.html'), 'utf8');
const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' };
const escape = value => String(value).replace(/[&<>"]/g, char => entities[char]);
const textFields = fields => Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, escape(value)]));
for (const id of partyIds) {
  const entry = partyCatalog[id];
  await mkdir(at('www', id));
  const titleEnd = entry.title.lastIndexOf(' ');
  const title = titleEnd >= 0
    ? escape(entry.title.slice(0, titleEnd)) + ' <em>' + escape(entry.title.slice(titleEnd + 1)) + '</em>'
    : '<em>' + escape(entry.title) + '</em>';
  const values = { id, ...textFields(entry), heroTitle: title, heroArt: partyArt(id, '../party/') };
  await writeFile(at('www', id, 'index.html'), shell.replace(/\{\{(\w+)\}\}/g, (_mark, name) => values[name]));
  await writeFile(at('www', 'invite-' + id + '.html'), `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${values.title} · Have a Bite</title><meta name="description" content="${values.description}">
<meta property="og:title" content="${values.title} · Have a Bite"><meta property="og:description" content="${values.description}">
<link rel="stylesheet" href="invite.css"><script defer src="invite-config.js"></script><script defer src="invite.js"></script>
</head><body data-game="${id}"><main><h1>${values.title}</h1><p id="status" role="status">Abriendo tu invitación…</p>
<a id="join" hidden>Jugar en el navegador</a><noscript>Activa JavaScript para abrir la sala.</noscript></main></body></html>`);
}
const lobbyIndex = at('www', 'index.html');
const cards = partyIds.map(id => {
  const game = textFields(partyCatalog[id]);
  return `<article class="game party-preview ${id}">
    <div class="art">${partyArt(id, 'party/')}</div>
    <div class="content">
      <div class="tags"><span>${game.players}</span><span>${game.genre}</span></div>
      <h3>${game.title}</h3><p>${game.description}</p>
      <a class="play" data-game="${id}" href="./${id}/index.html">Jugar ahora <span>↗</span></a>
    </div>
  </article>`;
}).join('\n');
await writeFile(lobbyIndex, (await readFile(lobbyIndex, 'utf8')).replace('<!-- party-games -->', cards));
await build({entryPoints:[at('src','party','app.js')],outfile:at('www','party','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','bridge.js')],outfile:at('www','bridge.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','lobby','app.js')],outfile:at('www','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
for(const file of [...games.map(g=>`${g}/app.js`),'hdp/card-format.js','stop/categories.js']){const target=at('www',file);const result=await transform(await readFile(target,'utf8'),{minify:true,target:'es2020',loader:'js'});await writeFile(target,result.code);}
