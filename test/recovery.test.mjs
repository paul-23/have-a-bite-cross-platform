import test from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { pathToFileURL } from 'node:url';
import { fixture, state } from './support/platform-fixture.mjs';
import { createMailer } from '../platform/mailer.js';
import { siteOrigin } from '../src/origins.js';

const old = 'una frase larga de antes', fresh = 'otra frase larga nueva', email = 'ana@example.test';
const reply = (body, status = 200) => new Response(JSON.stringify(body), { status });

// Un Zoho de mentira: da permisos, enseña el buzón y guarda lo que se envía.
function zoho({ mailbox = 'info@haveabiteplay.com' } = {}) {
  const mails = [], calls = [];
  return {
    mails, calls, mailOptions: {
      clientId: 'cliente', clientSecret: 'clave-de-prueba', publicOrigin: 'https://haveabiteplay.com',
      async request(url, options) {
        calls.push([String(url), options]);
        assert.match(String(url), /^https:\/\/(accounts|mail)\.zoho\.com\//);
        if (String(url).endsWith('/oauth/v2/token')) return reply({ access_token: 'acceso', refresh_token: 'permiso-secreto', expires_in: 3600 });
        if (String(url).endsWith('/api/accounts')) return reply({ data: [{ accountId: '77', primaryEmailAddress: mailbox }] });
        mails.push(JSON.parse(options.body));
        return reply({ status: { code: 200 } });
      }
    }
  };
}
async function connected(t, options = {}) {
  const provider = zoho(options), f = await fixture(t, { mailOptions: provider.mailOptions, adminProfiles: '', ...options.platform });
  const admin = await f.api('/profile', 'POST', { name: 'Jefa' });
  await f.restartWith({ adminProfiles: admin.id });
  const { url } = await f.api('/admin/mail/connect', 'POST', {}, admin.token);
  const response = await f.page('/auth/zoho/callback?code=codigo&accounts-server=https://malo.example&state=' + new URL(url).searchParams.get('state'));
  return { f, admin, provider, response };
}
const arrived = async (provider, count) => {
  for (let i = 0; i < 100 && provider.mails.length < count; i++) await new Promise(resolve => setTimeout(resolve, 10));
  return provider.mails;
};
const tokenIn = mail => /href="(https:&#47;[^"]+|https:[^"]+)"/.exec(mail.content)[1].replace(/&#(\d+);/g, (_, code) => String.fromCharCode(code));
const signUp = (f, more = {}) => f.api('/profile', 'POST', { name: 'Ana', username: 'ana_1', email, password: old, ...more });

test('sin correo conectado no se ofrece recuperar la contraseña y la página explica qué hacer', async t => {
  const f = await fixture(t);
  assert.equal((await f.api('/config')).mail, false);
  assert.match((await f.api('/recover', 'POST', { email, lang: 'en' }, undefined, 503)).error, /write to us at info@haveabiteplay\.com/i);
});

test('el correo solo lo conecta la administración, con el buzón correcto y sin seguir direcciones ajenas', async t => {
  const { f, admin, provider, response } = await connected(t);
  assert.equal(response.status, 200);
  assert.equal((await f.api('/config')).mail, true);
  const guest = await f.api('/profile', 'POST', { name: 'Otra' });
  for (const route of ['/admin/mail/connect', '/admin/mail/test']) await f.api(route, 'POST', {}, guest.token, 403);
  await f.api('/admin/mail/test', 'POST', {}, admin.token, 204);
  assert.equal(provider.mails[0].toAddress, 'info@haveabiteplay.com');
  // El estado es de un solo uso y nadie más lo conoce.
  assert.equal((await f.page('/auth/zoho/callback?code=x&state=' + 'a'.repeat(43))).status, 400);
  // El permiso de Zoho no se lee en la base de datos, y sigue valiendo después de reiniciar.
  const db = createClient({ url: pathToFileURL(f.filename).href });
  const saved = (await db.execute("SELECT value FROM app_settings WHERE key = 'mail'")).rows[0].value;
  db.close();
  assert.doesNotMatch(saved, /permiso-secreto/);
  await f.restart();
  assert.equal((await f.api('/config')).mail, true);

  const wrong = zoho({ mailbox: 'otra@example.test' }), settings = new Map();
  const mailer = createMailer({ setting: async key => settings.get(key), saveSetting: async (key, value) => settings.set(key, value) }, wrong.mailOptions);
  const state = new URL(mailer.connect()).searchParams.get('state');
  assert.equal(await mailer.callback({ state, code: 'x' }), false);
  assert.equal(settings.size, 0);
  assert.match(mailer.status().failure, /no es la de info@/);
});

test('recuperar la contraseña: enlace de un solo uso, cierra las sesiones y avisa', async t => {
  const { f, provider } = await connected(t), ana = await signUp(f);
  assert.deepEqual(await f.api('/recover', 'POST', { email: ' ANA@example.test ', lang: 'ca' }), { ok: true });
  const [mail] = await arrived(provider, 1);
  assert.equal(mail.toAddress, email);
  assert.equal(mail.fromAddress, 'Have a Bite <info@haveabiteplay.com>');
  assert.match(mail.subject, /Canvia la teva contrasenya/);
  const url = new URL(tokenIn(mail)), token = url.hash.slice(1);
  // El código va detrás de «#» y la dirección es siempre la nuestra, no la de la petición.
  assert.equal(url.origin + url.pathname + url.search, siteOrigin + '/ca/recuperar/');
  assert.match(token, /^[\w-]{43}$/);
  const db = createClient({ url: pathToFileURL(f.filename).href });
  const [row] = (await db.execute('SELECT token, expires FROM account_links')).rows;
  assert.notEqual(row.token, token);
  assert.ok(row.expires - Date.now() <= 30 * 60_000 && row.expires - Date.now() > 29 * 60_000);

  assert.deepEqual(await f.api('/recover/check', 'POST', { token }), { account: '@ana_1' });
  // Una contraseña floja no gasta el enlace, y el de recuperar no sirve para borrar.
  assert.match((await f.api('/recover/password', 'POST', { token, password: 'qwertyuiop' }, undefined, 400)).error, /fácil/);
  assert.match((await f.api('/recover/password', 'POST', { token, password: 'corta' }, undefined, 400)).error, /10 y 128/);
  await f.api('/erase/check', 'POST', { token }, undefined, 410);
  await f.api('/erase/confirm', 'POST', { token, confirm: 'ana_1' }, undefined, 410);
  // Dos a la vez: solo una entra.
  const both = await Promise.all([fresh, fresh + ' b'].map(password => f.page('/api/recover/password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) })));
  assert.deepEqual(both.map(response => response.status).sort(), [200, 410]);
  await f.api('/recover/check', 'POST', { token }, undefined, 410);
  assert.equal((await db.execute('SELECT count(*) AS n FROM account_links')).rows[0].n, 0);
  db.close();
  // La sesión anterior ya no vale, la contraseña vieja tampoco y llega un aviso.
  await f.api('/profile', 'GET', undefined, ana.token, 401);
  await f.api('/profile/login', 'POST', { email, password: old }, undefined, 401);
  const winner = both[0].status === 200 ? fresh : fresh + ' b';
  assert.equal((await f.api('/profile/login', 'POST', { email, password: winner })).id, ana.id);
  assert.match((await arrived(provider, 2))[1].subject, /ha cambiado/);
});

test('nadie puede averiguar qué correos tienen cuenta ni llenar un buzón', async t => {
  const { f, provider } = await connected(t);
  await signUp(f);
  assert.deepEqual(await f.api('/recover', 'POST', { email: 'nadie@example.test' }), await f.api('/recover', 'POST', { email }));
  await arrived(provider, 1);
  for (let i = 0; i < 6; i++) await f.api('/recover', 'POST', { email });
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal(provider.mails.length, 3);
  assert.ok(provider.mails.every(mail => mail.toAddress === email));
  // Pedir otro enlace anula el anterior.
  await f.api('/recover/check', 'POST', { token: new URL(tokenIn(provider.mails[0])).hash.slice(1) }, undefined, 410);
  await f.api('/recover/check', 'POST', { token: new URL(tokenIn(provider.mails[2])).hash.slice(1) });
  await f.api('/recover', 'POST', { email: 'otra@example.test' });
  await f.api('/recover', 'POST', { email: 'otra@example.test' });
  await f.api('/recover', 'POST', { email: 'otra@example.test' }, undefined, 429);
});

test('los enlaces caducan y no se pueden adivinar', async t => {
  const { f, provider } = await connected(t);
  await signUp(f);
  await f.api('/recover', 'POST', { email });
  const token = new URL(tokenIn((await arrived(provider, 1))[0])).hash.slice(1);
  const db = createClient({ url: pathToFileURL(f.filename).href });
  await db.execute('UPDATE account_links SET expires = ' + (Date.now() - 1));
  db.close();
  await f.api('/recover/check', 'POST', { token }, undefined, 410);
  await f.api('/recover/password', 'POST', { token, password: fresh }, undefined, 410);
  for (const guess of ['', 'a'.repeat(43), null, ['x'], { $ne: 1 }]) await f.api('/recover/password', 'POST', { token: guess, password: fresh }, undefined, 410);
  for (let i = 0; i < 40; i++) await f.page('/api/recover/check', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: 'b'.repeat(43) }) });
  await f.api('/recover/check', 'POST', { token }, undefined, 429);
});

test('borrar la cuenta desde la web exige el correo de esa cuenta y confirmarlo', async t => {
  const { f, provider } = await connected(t), ana = await signUp(f), bea = await signUp(f, { name: 'Bea', username: 'bea_1', email: 'bea@example.test' });
  await f.api('/erase', 'POST', { email, lang: 'es' });
  const token = new URL(tokenIn((await arrived(provider, 1))[0])).hash.slice(1);
  assert.equal(provider.mails[0].toAddress, email);
  assert.deepEqual(await f.api('/erase/check', 'POST', { token }), { account: '@ana_1', confirm: 'ana_1' });
  await f.api('/recover/password', 'POST', { token, password: fresh }, undefined, 410);
  // El enlace lleva la cuenta: escribir el nombre de otra persona no borra nada.
  await f.api('/erase/confirm', 'POST', { token, confirm: 'bea_1', profile: bea.id }, undefined, 400);
  await f.api('/profile', 'GET', undefined, ana.token);
  assert.deepEqual(await f.api('/erase/confirm', 'POST', { token, confirm: '@Ana_1' }), { ok: true });
  await f.api('/profile', 'GET', undefined, ana.token, 401);
  await f.api('/profile', 'GET', undefined, bea.token);
  await f.api('/erase/confirm', 'POST', { token, confirm: 'ana_1' }, undefined, 410);
});

test('las páginas de recuperar y borrar existen en los tres idiomas, sin anuncios ni permisos de más', async t => {
  const f = await fixture(t);
  for (const path of ['/recuperar/', '/ca/recuperar/', '/en/recover/', '/borrar-cuenta/', '/ca/esborrar-compte/', '/en/delete-account/']) {
    const response = await f.page(path), html = await response.text();
    assert.equal(response.status, 200, path);
    assert.match(html, /data-account="(recover|erase)"/);
    assert.match(html, /\/guias\/a\/account\.js/);
    assert.doesNotMatch(html, /adsbygoogle|ads\.js/);
    assert.match(response.headers.get('content-security-policy'), /script-src 'self'(;|$)/);
    assert.equal(/name="robots" content="noindex"/.test(html), /recu|recover/.test(path));
  }
  const sitemap = await (await f.page('/sitemap-guias.xml')).text();
  assert.match(sitemap, /borrar-cuenta/);
  assert.doesNotMatch(sitemap, /recuperar/);
});

test('cada correo lleva su cartel en el idioma de quien lo recibe, y el servidor lo sirve', async t => {
  const { f, admin, provider } = await connected(t);
  await signUp(f);
  await f.api('/admin/mail/test', 'POST', {}, admin.token, 204);
  await f.api('/recover', 'POST', { email, lang: 'ca' });
  await arrived(provider, 2);
  await f.api('/erase', 'POST', { email, lang: 'en' });
  const mails = await arrived(provider, 3), posters = mails.map(mail => /<img src="https:\/\/haveabiteplay\.com(\/mail\/[^"]+)"[^>]*alt="([^"]+)"/.exec(mail.content));
  assert.deepEqual(posters.map(([, path]) => path.replace(/\?v=[a-f0-9]{16}$/, '')), ['/mail/test-es.png', '/mail/reset-ca.png', '/mail/erase-en.png']);
  assert.equal(posters[1][2], 'Tria una altra contrasenya.');
  for (const [, path] of posters) {
    const response = await f.page(path);
    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type'), /image\/png/);
    // Los correos se abren en otras webs: la imagen tiene que poder verse allí.
    assert.equal(response.headers.get('cross-origin-resource-policy'), 'cross-origin');
  }
  for (const [id, { words }] of Object.entries((await import('../platform/mail/posters.js')).posters)) {
    for (const language of id === 'test' ? ['es'] : ['es', 'ca', 'en']) assert.ok(words[language], id + ' ' + language);
  }
  // Un nombre con código no se cuela en el correo.
  await f.api('/profile', 'POST', { name: '<b>Eva</b>', email: 'eva@example.test', password: old });
  await f.api('/recover', 'POST', { email: 'eva@example.test' });
  const last = (await arrived(provider, 4))[3];
  assert.doesNotMatch(last.content, /<b>Eva/);
});
