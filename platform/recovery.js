// Recuperar la contraseña y borrar la cuenta desde la web. Las dos cosas empiezan igual: un correo a la dirección de la
// cuenta con un enlace de un solo uso. Quien no puede leer ese buzón no puede hacer nada.
import { emailAddress, makePassword } from './credentials.js';
import { commonPassword, createLimiter, networkKey } from './limits.js';
import { ui } from './language.js';
import { contactEmail, siteOrigin } from '../src/origins.js';
import { accountPages } from '../src/site-links.js';

export const linkMinutes = 30;
const validToken = value => typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value);
const escape = text => String(text).replace(/[&<>"']/g, char => `&#${char.charCodeAt(0)};`);

export function mountRecovery(api, { store, mailer, asynchronous, deleteAccount, onReset }) {
  const limiters = {
    // Peticiones por conexión, correos a una misma dirección y códigos probados.
    ask: createLimiter({ windowMs: 3_600_000, max: 10 }), address: createLimiter({ windowMs: 3_600_000, max: 3 }), use: createLimiter({ windowMs: 900_000, max: 30 })
  };
  const languageOf = body => ['es', 'ca', 'en'].includes(body?.lang) ? body.lang : 'es';
  // Estas páginas van sin sesión: los avisos salen ya en el idioma de quien las usa.
  const refuse = (res, status, text, body) => res.status(status).json({ error: ui(languageOf(body))(text).replace('{email}', contactEmail) });
  const expired = 'Este enlace ha caducado o ya se ha usado. Pide otro.';
  const handle = name => name.username ? '@' + name.username : name.name;

  function letter(t, { greeting, lines, button, href, foot }) {
    return `<div style="max-width:480px;margin:0 auto;padding:28px 20px;font:16px/1.55 -apple-system,'Segoe UI',Roboto,Arial,sans-serif;color:#17171f">
<p style="margin:0 0 24px;font-size:22px;font-weight:800;letter-spacing:-.5px">have a bite.</p>
<p style="margin:0 0 14px">${escape(greeting)}</p>${lines.map(line => `<p style="margin:0 0 14px">${escape(line)}</p>`).join('')}
${href ? `<p style="margin:26px 0"><a href="${escape(href)}" style="display:inline-block;padding:14px 24px;border-radius:99px;background:#17171f;color:#ffffff;font-weight:700;text-decoration:none">${escape(button)}</a></p>
<p style="margin:0 0 14px;font-size:14px;color:#5d5a6b">${escape(t('Si el botón no funciona, copia esta dirección en el navegador:'))}<br><span style="word-break:break-all">${escape(href)}</span></p>` : ''}
<p style="margin:0;font-size:14px;color:#5d5a6b">${escape(foot)}</p></div>`;
  }
  // El código viaja detrás de «#»: el navegador no lo envía al servidor, así que no queda en registros ni en otras webs.
  const linkTo = (page, language, token) => siteOrigin + accountPages[page][language] + '#' + token;

  async function sendReset(email, language) {
    const t = ui(language), accounts = await store.accountsByEmail(email), own = accounts.find(account => account.kind === 'password');
    if (own) {
      const token = await store.createAccountLink({ profile: own.profile, kind: 'reset', email, minutes: linkMinutes });
      await mailer.send({ to: email, subject: t('Cambia tu contraseña de Have a Bite'), html: letter(t, {
        greeting: t('Hola, {name}:').replace('{name}', handle(own)),
        lines: [t('Nos han pedido cambiar la contraseña de tu cuenta. Elige una nueva con este botón. Funciona una sola vez y caduca en 30 minutos.')],
        button: t('Elegir otra contraseña'), href: linkTo('recover', language, token),
        foot: t('Si no lo has pedido tú, no hagas nada: tu contraseña sigue siendo la misma. No reenvíes este correo a nadie.')
      }) });
    } else if (accounts.length) {
      const provider = accounts[0].kind === 'google' ? 'Google' : 'Apple';
      await mailer.send({ to: email, subject: t('Cómo entrar en tu cuenta de Have a Bite'), html: letter(t, {
        greeting: t('Hola, {name}:').replace('{name}', handle(accounts[0])),
        lines: [t('Tu cuenta no tiene contraseña porque entras con {provider}. Pulsa «Continuar con {provider}» al iniciar sesión.').replaceAll('{provider}', provider)],
        foot: t('Si no lo has pedido tú, puedes ignorar este correo.')
      }) });
    }
  }
  async function sendDeletion(email, language) {
    const t = ui(language), accounts = new Map((await store.accountsByEmail(email)).map(account => [account.profile, account]));
    for (const account of [...accounts.values()].slice(0, 3)) {
      const token = await store.createAccountLink({ profile: account.profile, kind: 'delete', email, minutes: linkMinutes });
      await mailer.send({ to: email, subject: t('Borrar tu cuenta de Have a Bite'), html: letter(t, {
        greeting: t('Hola, {name}:').replace('{name}', handle(account)),
        lines: [t('Nos han pedido borrar tu cuenta. Con este botón verás qué se borra y podrás confirmarlo. Abrirlo no borra nada. Funciona una sola vez y caduca en 30 minutos.')],
        button: t('Revisar y borrar'), href: linkTo('erase', language, token),
        foot: t('Si no lo has pedido tú, no hagas nada: tu cuenta sigue igual. No reenvíes este correo a nadie.')
      }) });
    }
  }
  function ask(send) {
    return (req, res) => {
      if (!mailer.ready) return refuse(res, 503, 'Ahora mismo no podemos enviar correos. Escríbenos a {email} y te ayudamos.', req.body);
      if (!limiters.ask.take(networkKey(req.ip))) return refuse(res, 429, 'Has hecho demasiadas solicitudes. Inténtalo más tarde.', req.body);
      let email;
      try { email = emailAddress(req.body?.email); } catch (error) { return refuse(res, 400, error.message, req.body); }
      // La respuesta es la misma, y tarda lo mismo, haya cuenta o no: así nadie puede averiguar qué correos están registrados.
      res.json({ ok: true });
      if (limiters.address.take(email)) void send(email, languageOf(req.body)).catch(error => console.warn('No se pudo enviar un correo de cuenta.', error.message));
    };
  }
  const attempt = (req, res, next) => limiters.use.take(networkKey(req.ip)) ? next() : refuse(res, 429, 'Demasiados intentos. Prueba en unos minutos.', req.body);
  const link = (kind, action) => [attempt, asynchronous(async (req, res) => {
    const token = req.body?.token, found = validToken(token) ? await store.accountLink(token, kind) : null;
    if (!found) return refuse(res, 410, expired, req.body);
    return action(req, res, token, found);
  })];

  api.post('/recover', ask(sendReset));
  api.post('/recover/check', link('reset', (_req, res, _token, found) => res.json({ account: handle(found) })));
  api.post('/recover/password', link('reset', async (req, res, token, found) => {
    const password = req.body?.password;
    if (typeof password === 'string' && commonPassword(password, found.email)) return refuse(res, 400, 'Esa contraseña es demasiado fácil de adivinar. Elige otra.', req.body);
    let hashed;
    try { hashed = await makePassword(password); } catch (error) { return refuse(res, 400, error.message, req.body); }
    const done = await store.resetPassword(token, hashed);
    if (!done) return refuse(res, 410, expired, req.body);
    // Se cierran todas las sesiones: si alguien había entrado, se queda fuera.
    onReset(done);
    const t = ui(languageOf(req.body));
    void mailer.send({ to: done.email, subject: t('Tu contraseña de Have a Bite ha cambiado'), html: letter(t, {
      greeting: t('Hola, {name}:').replace('{name}', handle(found)),
      lines: [t('La contraseña de tu cuenta se acaba de cambiar y hemos cerrado la sesión en todos tus dispositivos. Ya puedes entrar con la nueva.')],
      foot: t('Si no has sido tú, escríbenos cuanto antes a {email}.').replace('{email}', contactEmail)
    }) }).catch(() => {});
    res.json({ ok: true });
  }));
  api.post('/erase', ask(sendDeletion));
  api.post('/erase/check', link('delete', (_req, res, _token, found) => res.json({ account: handle(found), confirm: found.username || found.name })));
  api.post('/erase/confirm', link('delete', async (req, res, token, found) => {
    const typed = typeof req.body?.confirm === 'string' ? req.body.confirm.trim().replace(/^@/, '').toLowerCase() : '';
    if (!typed || typed !== String(found.username || found.name).trim().toLowerCase()) return refuse(res, 400, 'Escribe tu nombre de usuario para confirmar el borrado.', req.body);
    const profile = await store.claimDeletion(token);
    if (!profile) return refuse(res, 410, expired, req.body);
    await deleteAccount(profile);
    res.json({ ok: true });
  }));
  return { stop() { for (const limiter of Object.values(limiters)) limiter.stop(); } };
}
