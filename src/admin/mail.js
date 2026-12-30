// Correo del servicio: si está conectado a Zoho, desde qué dirección sale y una prueba.
import { h, tr, count, fill, action } from './kit.js';

export function mailCard({ api, mobile, toast }) {
  const node = h('section.adm-card');
  const attempt = run => async () => { try { await run(); } catch (error) { toast(error.message, 'error'); } };
  function paint(mail) {
    if (!mail) return node.replaceChildren();
    const connect = action(mail.connected ? tr('Volver a conectar') : tr('Conectar con Zoho'), attempt(async () => {
      const { url } = await api('/mail/connect', 'POST', {});
      if (mobile.isNative) await mobile.open(url);
      else location.assign(url);
    }), { kind: mail.connected ? '' : 'is-primary', glyph: 'mail' });
    const test = action(tr('Enviar una prueba'), attempt(async () => {
      await api('/mail/test', 'POST', {});
      toast(fill('Enviado. Míralo en {email}.', { email: mail.from }));
    }));
    node.replaceChildren(h('div.adm-card-head', h('h3', tr('Correo')),
      h('span.adm-chip' + (mail.connected ? '.is-live' : ''), mail.connected && h('i'), mail.connected ? tr('Conectado') : tr('Sin configurar'))),
    h('p.adm-help', mail.connected ? fill('Los enlaces para recuperar la contraseña o borrar la cuenta salen de {email}. En la última hora: {n}.', { email: mail.from, n: count(mail.lastHour) })
      : mail.configured ? fill('Entra en Zoho con la cuenta de {email} y acepta el permiso para enviar.', { email: mail.from })
        : tr('Faltan HAB_ZOHO_CLIENT_ID y HAB_ZOHO_CLIENT_SECRET en el servidor.')),
    ...(mail.failure ? [h('p.adm-help.is-alert', { role: 'alert' }, tr(mail.failure))] : []),
    ...(mail.configured ? [h('div.adm-actions', connect, mail.connected && test)] : []));
  }
  return { node, paint };
}
