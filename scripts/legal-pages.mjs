import { readFile } from 'node:fs/promises';
import { minimumAge, termsVersion } from '../platform/legal.js';

const names = ['aviso-legal', 'privacidad', 'terminos', 'cookies', 'borrar-cuenta'];

export function prepareLegalPage(name, template, env = process.env) {
  const age = minimumAge(env);
  const html = template.replaceAll('<span class="placeholder">[EDAD_MÍNIMA]</span>', String(age));
  const pending = /class="placeholder"|\[[^\]\n]+\]/u.test(html);
  if (['privacidad', 'terminos'].includes(name) && !html.includes('Versión ' + termsVersion)) {
    throw Error('La versión de ' + name + ' no coincide con la que acepta el usuario.');
  }
  if (!pending) return { html, draft: false };
  if (env.RENDER || env.NODE_ENV === 'production' || env.HAB_OTA_PRIVATE_KEY ||
      /\/(ios|android)-release\.yml@/.test(env.GITHUB_WORKFLOW_REF || '')) {
    throw Error('Hay campos legales pendientes en src/legal/' + name + '.html. Revisa los textos antes de publicar.');
  }
  return {
    html: html.replace('</head>', '<meta name="robots" content="noindex"></head>')
      .replace('<main>', '<main><p class="box"><strong>Borrador para pruebas. Hay datos pendientes de revisión.</strong></p>'),
    draft: true
  };
}

export async function readLegalPages() {
  return Promise.all(names.map(async name => {
    const file = new URL('../src/legal/' + name + '.html', import.meta.url);
    return { name, ...prepareLegalPage(name, await readFile(file, 'utf8')) };
  }));
}
