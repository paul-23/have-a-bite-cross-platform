import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const scryptAsync = promisify(scrypt);
// Lo que cuesta probar cada contraseña, según las recomendaciones de OWASP. Las antiguas no llevan número delante y usaban
// el coste de serie de Node; se renuevan solas la siguiente vez que su dueño entra.
const cost = { N: 2 ** 15, r: 8, p: 3, maxmem: 2 ** 26 }, version = '2';
// Cada cálculo ocupa 32 MB: se hacen de dos en dos para que una avalancha de accesos no agote la memoria del servidor.
const queue = [];
let running = 0;
async function derive(...args) {
  if (running >= 2) await new Promise(resolve => queue.push(resolve));
  else running++;
  try { return await scryptAsync(...args); }
  finally { if (queue.length) queue.shift()(); else running--; }
}
export const outdatedPassword = stored => !stored.startsWith(version + ':');

export function emailAddress(value) {
  const email = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw Error('Escribe un correo válido.');
  return email;
}

export async function makePassword(value) {
  if (typeof value !== 'string' || value.length < 10 || value.length > 128) {
    throw Error('Usa una contraseña de entre 10 y 128 caracteres.');
  }
  const salt = randomBytes(16).toString('hex');
  const key = await derive(value, salt, 64, cost);
  return version + ':' + salt + ':' + key.toString('hex');
}

export async function checkPassword(value, stored) {
  if (typeof value !== 'string' || value.length > 128) return false;
  // Sin cuenta se calcula igual: la respuesta tarda lo mismo y no revela qué correos existen.
  const current = stored || version + ':' + '0'.repeat(32) + ':' + '0'.repeat(128), old = outdatedPassword(current);
  const [salt, expected] = (old ? current : current.slice(version.length + 1)).split(':');
  const key = await derive(value, salt, 64, old ? {} : cost);
  return timingSafeEqual(key, Buffer.from(expected, 'hex')) && !!stored;
}
