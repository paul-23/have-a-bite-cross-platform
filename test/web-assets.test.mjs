import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { mkdtemp, mkdir, writeFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixture } from './support/platform-fixture.mjs';
import { versionPages } from '../scripts/web-assets.mjs';

test('La huella es reproducible y solo cambia la URL de los recursos modificados',async t=>{
  const root=await mkdtemp(join(tmpdir(),'hab-version-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  await mkdir(join(root,'game'));
  async function build(script) {
    await rm(join(root,'web-version.json'),{force:true});
    await writeFile(join(root,'game/index.html'),'<head><link href="theme.css"><script src="../bridge.js"></script></head>');
    await writeFile(join(root,'game/theme.css'),'body{}');
    await writeFile(join(root,'bridge.js'),script);
    await versionPages(root,['game/index.html']);
    const html=await readFile(join(root,'game/index.html'),'utf8');
    const {version}=JSON.parse(await readFile(join(root,'web-version.json'),'utf8'));
    assert.ok(html.includes('name="hab-build" content="'+version+'"'));
    const [style,js]=[...html.matchAll(/\?v=([a-f0-9]{16})"/g)].map(m=>m[1]);
    return {style,js,version};
  }
  const first=await build('v1');
  assert.deepEqual(await build('v1'),first);
  const second=await build('v2');
  assert.equal(first.style,second.style);
  assert.notEqual(first.js,second.js);
  assert.notEqual(first.version,second.version);
});

test('El lobby y los juegos anuncian la versión de la API sin cachear sus documentos',async t=>{
  if (!existsSync(new URL('../www/index.html',import.meta.url))) return t.skip('Requiere npm run build');
  const f=await fixture(t);
  const response=await f.page('/api/web-version');
  assert.match(response.headers.get('cache-control'),/no-store/);
  const {version}=await response.json();
  for (const id of ['',...(await f.health()).games]) {
    const page=await f.page(id?'/'+id+'/':'/');
    assert.match(page.headers.get('cache-control'),/no-store/);
    const html=await page.text();
    assert.ok(html.includes('name="hab-build" content="'+version+'"'));
    assert.match(html,/bridge\.js\?v=[a-f0-9]+"/);
    assert.match(html,/mobile\.css\?v=[a-f0-9]+"/);
    assert.doesNotMatch(html,/(?:src|href)="[./a-z0-9_-]+\.(?:js|css)"/i);
  }
});

test('Cada marco que se puede ganar tiene su dibujo, enlazado en la hoja común',async()=>{
  const { milestones, gifts } = await import('../src/rewards.js');
  const ids=[...milestones().map(m=>m.frame).filter(Boolean),...Object.values(gifts).map(g=>g.style)];
  const css=await readFile(new URL('../www/mobile.css',import.meta.url),'utf8');
  for(const id of ids) {
    assert.ok(existsSync(new URL(`../www/frames/${id}.webp`,import.meta.url)),id);
    assert.match(css,new RegExp(`\\.hab-avatar\\[data-rim=${id}\\]::after[^}]*url\\(frames/${id}\\.webp\\?v=[a-f0-9]{16}\\)`),id);
  }
});
