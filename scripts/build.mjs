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
await build({entryPoints:[at('src','bridge.js')],outfile:at('www','bridge.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
await build({entryPoints:[at('src','lobby','app.js')],outfile:at('www','app.js'),bundle:true,minify:true,legalComments:'eof',target:'es2020',format:'iife'});
for(const file of [...games.map(g=>`${g}/app.js`),'hdp/card-format.js','stop/categories.js']){const target=at('www',file);const result=await transform(await readFile(target,'utf8'),{minify:true,target:'es2020',loader:'js'});await writeFile(target,result.code);}
