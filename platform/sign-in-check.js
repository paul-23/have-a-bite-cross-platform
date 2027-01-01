// Entrar con Google o Apple abre otra ventana. Quien vuelve de ella debe ser quien la abrió: si no, bastaría con mandarle a
// alguien el enlace y esperar a que eligiera su cuenta para entrar en ella. En la web lo demuestra una cookie de diez minutos.
// La app abre el navegador del móvil, que no la comparte: ahí lo demuestra un código que viaja solo en el enlace que la abre.
import { createHash, randomBytes, randomInt } from 'node:crypto';

export const signInTries = 5;
export const proof = () => randomBytes(32).toString('base64url');
export const digest = value => createHash('sha256').update(value).digest('hex');
export const newCode = () => String(randomInt(1_000_000)).padStart(6, '0');
const name = provider => 'hab_' + provider;

export function giveCookie(res, provider, value) {
  // Apple vuelve con un formulario desde su dominio y las cookies «Lax» no viajan en él.
  res.append('Set-Cookie', `${name(provider)}=${value}; Max-Age=600; Path=/auth/${provider}; HttpOnly; Secure; SameSite=${provider === 'apple' ? 'None' : 'Lax'}`);
}
export function readCookie(req, provider) {
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const [key, value] = part.trim().split('=');
    if (key === name(provider) && /^[\w-]{43}$/.test(value ?? '')) return value;
  }
  return null;
}

// Lo que falta para terminar: nada, esperar a que la app reciba su enlace o decir que no es.
export async function checkCode(flow, code, { wrong, right }) {
  if (!flow.code) return null;
  if (!flow.modern) throw Error('Cierra Have a Bite y vuelve a abrirlo para actualizarlo. Después, inténtalo de nuevo.');
  if (code === undefined) return { status: 'pending' };
  if (typeof code !== 'string' || !/^\d{6}$/.test(code) || digest(code) !== flow.code) {
    await wrong();
    throw Error('No se pudo completar el acceso. Vuelve a intentarlo.');
  }
  await right();
  return null;
}
