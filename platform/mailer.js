// Correo del servicio (recuperar la contraseña, borrar la cuenta). Sale por la API de Zoho Mail desde el buzón de
// contacto: el dominio lo firma Zoho y no hace falta otro proveedor. La administración lo conecta una vez desde Sistema.
import { createCipheriv, createDecipheriv, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { contactEmail } from '../src/origins.js';

// Las direcciones son fijas: la vuelta de Zoho trae la suya en la consulta y seguirla permitiría robar la clave.
const accountsUrl = 'https://accounts.zoho.com', mailUrl = 'https://mail.zoho.com';
const scope = 'ZohoMail.messages.CREATE,ZohoMail.accounts.READ';

export class MailError extends Error {}

export function createMailer(store, {
  clientId = process.env.HAB_ZOHO_CLIENT_ID, clientSecret = process.env.HAB_ZOHO_CLIENT_SECRET,
  publicOrigin = process.env.HAB_PUBLIC_ORIGIN, request = globalThis.fetch, hourlyLimit = 40
} = {}) {
  const configured = !!(clientId && clientSecret && publicOrigin);
  const redirect = configured && new URL('/auth/zoho/callback', publicOrigin).href;
  // El permiso de Zoho se guarda cifrado con la clave del servidor: una copia de la base de datos no sirve para enviar.
  const key = configured && createHash('sha256').update('hab-mail:' + clientSecret).digest();
  const seal = text => {
    const iv = randomBytes(12), cipher = createCipheriv('aes-256-gcm', key, iv);
    return Buffer.concat([iv, cipher.update(text, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64');
  };
  const unseal = text => {
    const data = Buffer.from(text, 'base64'), decipher = createDecipheriv('aes-256-gcm', key, data.subarray(0, 12));
    decipher.setAuthTag(data.subarray(-16));
    return decipher.update(data.subarray(12, -16), undefined, 'utf8') + decipher.final('utf8');
  };
  let link = null, access = null, pending = null, failure = null, sent = [];

  async function call(url, options) {
    let response, body;
    try {
      response = await request(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(10_000) });
      body = await response.json();
    } catch { throw new MailError('Zoho no responde.'); }
    // Zoho devuelve algunos errores de acceso con un 200.
    if (!response.ok || body?.error) {
      throw Object.assign(new MailError('Zoho ha rechazado la petición (' + String(body?.error || body?.data?.errorCode || response.status).slice(0, 60) + ').'), { status: response.status });
    }
    return body;
  }
  const token = fields => call(accountsUrl + '/oauth/v2/token', { method: 'POST', body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...fields }) });
  async function accessToken(fresh = false) {
    if (!fresh && access && access.until > Date.now()) return access.token;
    const { access_token: value, expires_in: seconds } = await token({ grant_type: 'refresh_token', refresh_token: link.refresh });
    if (typeof value !== 'string' || !value) throw new MailError('Zoho no ha dado permiso para enviar.');
    access = { token: value, until: Date.now() + Math.max(60, (Number(seconds) || 3600) - 120) * 1000 };
    return value;
  }
  const headers = value => ({ Authorization: 'Zoho-oauthtoken ' + value, Accept: 'application/json', 'Content-Type': 'application/json' });

  return {
    async load() {
      if (!configured) return;
      try {
        const saved = await store.setting('mail');
        if (saved) link = { account: saved.account, refresh: unseal(saved.refresh) };
      } catch { failure = 'Hay que volver a conectar el correo.'; }
    },
    get ready() { return !!link; },
    status: () => ({ configured, connected: !!link, from: contactEmail, failure, lastHour: sent.filter(at => at > Date.now() - 3_600_000).length }),
    // Solo puede volver con este permiso quien lo ha pedido desde el panel, en los diez minutos siguientes.
    connect() {
      if (!configured) throw Error('Faltan HAB_ZOHO_CLIENT_ID y HAB_ZOHO_CLIENT_SECRET en el servidor.');
      pending = { state: randomBytes(32).toString('base64url'), until: Date.now() + 600_000 };
      const url = new URL(accountsUrl + '/oauth/v2/auth');
      url.search = new URLSearchParams({ response_type: 'code', client_id: clientId, scope, redirect_uri: redirect, access_type: 'offline', prompt: 'consent', state: pending.state });
      return url.href;
    },
    async callback({ state, code } = {}) {
      const expected = pending;
      if (!expected || expected.until < Date.now() || typeof state !== 'string' || state.length !== expected.state.length
        || !timingSafeEqual(Buffer.from(state), Buffer.from(expected.state))) return false;
      pending = null;
      try {
        if (typeof code !== 'string' || !code || code.length > 2048) throw new MailError('No se ha dado permiso en Zoho.');
        const { access_token: value, refresh_token: refresh } = await token({ grant_type: 'authorization_code', code, redirect_uri: redirect });
        if (!value || !refresh) throw new MailError('Zoho no ha dado permiso para enviar.');
        const { data } = await call(mailUrl + '/api/accounts', { headers: headers(value) });
        const owns = item => [item.primaryEmailAddress, item.mailboxAddress, ...(item.sendMailDetails ?? []).map(sender => sender.fromAddress), ...(item.emailAddress ?? []).map(sender => sender.mailId)]
          .some(address => String(address).toLowerCase() === contactEmail);
        const account = (Array.isArray(data) ? data : []).find(owns);
        if (!account) throw new MailError('Esa cuenta de Zoho no es la de ' + contactEmail + '.');
        const id = String(account.accountId);
        if (!/^\d{1,32}$/.test(id)) throw new MailError('Zoho no ha devuelto el buzón.');
        await store.saveSetting('mail', { account: id, refresh: seal(refresh) });
        link = { account: id, refresh };
        access = failure = null;
        return true;
      } catch (error) {
        failure = error instanceof MailError ? error.message : 'No se pudo guardar la conexión con Zoho.';
        return false;
      }
    },
    async send({ to, subject, html }) {
      if (!link) throw new MailError('El correo no está conectado.');
      // Tope global: aunque alguien reparta las peticiones entre muchas direcciones, el buzón no se convierte en una fuente de spam.
      sent = sent.filter(at => at > Date.now() - 3_600_000);
      if (sent.length >= hourlyLimit) throw new MailError('Se ha alcanzado el límite de correos de esta hora.');
      sent.push(Date.now());
      const deliver = async fresh => call(mailUrl + '/api/accounts/' + link.account + '/messages', {
        method: 'POST', headers: headers(await accessToken(fresh)),
        body: JSON.stringify({ fromAddress: 'Have a Bite <' + contactEmail + '>', toAddress: to, subject, content: html, mailFormat: 'html', encoding: 'UTF-8' })
      });
      try {
        await deliver(false).catch(error => { if (error.status === 401) return deliver(true); throw error; });
        failure = null;
      } catch (error) {
        failure = error.message;
        throw error;
      }
    }
  };
}
