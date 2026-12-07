import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';

const derive = promisify(scrypt);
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
  const key = await derive(value, salt, 64);
  return salt + ':' + key.toString('hex');
}

export async function checkPassword(value, stored) {
  if (typeof value !== 'string' || value.length > 128) return false;
  const [salt, expected] = (stored || '0'.repeat(32) + ':' + '0'.repeat(128)).split(':');
  const key = await derive(value, salt, 64);
  return timingSafeEqual(key, Buffer.from(expected, 'hex')) && !!stored;
}
