// El aspecto de los correos: un cartel como el de la portada y debajo el texto, siempre legible aunque no se carguen las imágenes.
// Tablas y estilos en línea, que es lo que entienden todos los programas de correo.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { contactEmail, siteOrigin } from '../src/origins.js';
import { posters } from './mail/posters.js';

const files = Object.fromEntries(Object.entries(posters).flatMap(([id, { words }]) => Object.keys(words).map(language => {
  const name = `${id}-${language}.png`, contents = readFileSync(new URL('mail/' + name, import.meta.url));
  return [name, { contents, version: createHash('sha256').update(contents).digest('hex').slice(0, 16) }];
})));

// Los correos guardados siguen pidiendo su cartel mucho después; la versión permite cambiarlo sin tocar los que ya se enviaron.
export function mountMailArt(app) {
  app.get('/mail/:name', (req, res, next) => {
    const file = Object.hasOwn(files, req.params.name) && files[req.params.name];
    if (!file) return next();
    res.set({ 'Cache-Control': 'public, max-age=31536000, immutable', 'Cross-Origin-Resource-Policy': 'cross-origin' }).type('png').send(file.contents);
  });
}

const escape = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);
const font = "-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export function letter(t, language, { poster, greeting, lines, button, href, foot }) {
  const { paper, pen, words } = posters[poster], shown = words[language] ? language : 'es', name = `${poster}-${shown}.png`;
  const cell = (style, html) => `<tr><td style="${style}">${html}</td></tr>`;
  const text = 'font-family:' + font + ';font-size:17px;line-height:26px;color:#17171f;';
  return `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${escape(lines[0])}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#eeeef3" style="background:#eeeef3"><tr><td align="center" style="padding:24px 12px 32px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="#ffffff" style="max-width:560px;background:#ffffff;border-radius:26px;overflow:hidden">
${cell(`background:${paper.split(',')[1]};border-radius:26px 26px 0 0;overflow:hidden`, `<img src="${siteOrigin}/mail/${name}?v=${files[name].version}" width="560" alt="${escape(words[shown])}" style="display:block;width:100%;max-width:560px;height:auto;border:0;font-family:${font};font-size:30px;line-height:60px;font-weight:800;text-align:center;color:${pen}">`)}
${cell(text + 'padding:30px 28px 0;font-size:20px;font-weight:700', escape(greeting))}
${lines.map(line => cell(text + 'padding:10px 28px 0', escape(line))).join('\n')}
${href ? cell('padding:26px 28px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" bgcolor="#d8fa65" style="border-radius:99px;background:#d8fa65"><a href="${escape(href)}" style="display:block;padding:17px 22px;border-radius:99px;font-family:${font};font-size:18px;line-height:22px;font-weight:800;color:#17171f;text-decoration:none">${escape(button)}</a></td></tr></table>`) : ''}
${cell('padding:24px 28px 0', `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#f3f2f7" style="padding:16px 18px;border-radius:18px;background:#f3f2f7;font-family:${font};font-size:15px;line-height:22px;color:#4b4959">${escape(foot)}</td></tr></table>`)}
${href ? cell(`padding:20px 28px 0;font-family:${font};font-size:13px;line-height:19px;color:#6b6879`, `${escape(t('Si el botón no funciona, copia esta dirección en el navegador:'))}<br><span style="word-break:break-all">${escape(href)}</span>`) : ''}
${cell('padding:0 0 30px;font-size:0;line-height:0', '&nbsp;')}
</table>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">${cell(`padding:18px 28px 0;text-align:center;font-family:${font};font-size:13px;line-height:20px;color:#6b6879`, `<a href="${siteOrigin}/" style="color:#4b4959;font-weight:700;text-decoration:none">haveabiteplay.com</a><br>${escape(t('¿Dudas? Responde a este correo o escríbenos a {email}.').replace('{email}', contactEmail))}`)}</table>
</td></tr></table>`;
}
