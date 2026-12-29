import { createHash } from 'node:crypto';
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { join, posix } from 'node:path';

// Los HTML son el punto de entrada. Las URL de sus dependencias cambian solo
// al cambiar su contenido. Capacitor resuelve la misma ruta sin la consulta.
export async function versionPages(root, pages) {
  const digest = createHash('sha256');
  const hashes = new Map();
  for (const name of (await readdir(root, {recursive:true,withFileTypes:true}))
    .filter(f=>f.isFile()).map(f=>posix.join(f.parentPath.slice(root.length).replaceAll('\\','/'),f.name).replace(/^\//,'')).sort()) {
    const hash = createHash('sha256').update(await readFile(join(root,name))).digest('hex');
    hashes.set(name, hash.slice(0,16));
    digest.update(name+'\0'+hash);
  }
  const version = digest.digest('hex').slice(0,20);
  // config.js también contiene el identificador de todo el paquete móvil.
  hashes.set('config.js',version);
  await Promise.all(pages.map(async page => {
    const path = join(root,page);
    const html = (await readFile(path,'utf8')).replace(/\b(src|href|data-(?:es|ca|en))="([./\w-]+\.(?:css|js|webp|svg|png))"/gi, (original,attr,url) => {
      const file = url.startsWith('/') ? url.slice(1) : posix.join(posix.dirname(page),url);
      const hash = hashes.get(file);
      return hash ? attr+'="'+url+'?v='+hash+'"' : original;
    });
    await writeFile(path,html.replace('</head>','<meta name="hab-build" content="'+version+'"></head>'));
  }));
  await writeFile(join(root,'web-version.json'),JSON.stringify({ version }));
}
