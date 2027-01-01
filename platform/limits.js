import { createHash } from 'node:crypto';
import ipaddr from 'ipaddr.js';
// Límites de peticiones en memoria (AUDITORIA.md S-10, S-11, M-01).
// Bastan con una sola instancia del servidor (ver M-04): se reinician con cada despliegue.

export function createLimiter({ windowMs, max }) {
  const hits = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (now >= entry.until) hits.delete(key);
  }, Math.min(windowMs, 60_000)).unref();
  return {
    // Cuenta un intento y devuelve false si se ha superado el límite.
    take(key) {
      const now = Date.now();
      let entry = hits.get(key);
      if (!entry || now >= entry.until) {
        entry = { count: 0, until: now + windowMs };
        hits.set(key, entry);
      }
      return ++entry.count <= max;
    },
    blocked(key) {
      const entry = hits.get(key);
      return !!entry && Date.now() < entry.until && entry.count >= max;
    },
    stop: () => clearInterval(cleanup)
  };
}

// Fallos de inicio de sesión por correo: espera creciente a partir del quinto fallo (1, 2, 4… hasta 60 minutos).
export function createLoginGuard({ freeAttempts = 5, maxLockMs = 3_600_000 } = {}) {
  const failures = new Map();
  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of failures) if (now - entry.last > maxLockMs) failures.delete(key);
  }, 60_000).unref();
  return {
    lockedFor(key) {
      const entry = failures.get(key);
      return entry && entry.until > Date.now() ? entry.until - Date.now() : 0;
    },
    fail(key) {
      const now = Date.now();
      const entry = failures.get(key) ?? { count: 0, until: 0, last: now };
      entry.count++;
      entry.last = now;
      if (entry.count >= freeAttempts) entry.until = now + Math.min(60_000 * 2 ** (entry.count - freeAttempts), maxLockMs);
      failures.set(key, entry);
    },
    succeed: key => failures.delete(key),
    stop: () => clearInterval(cleanup)
  };
}

// Same one-hop trust policy as Express. Do not trust a client-supplied leftmost address.
export function networkKey(address) {
  try {
    const ip = ipaddr.process(address);
    if (ip.kind() === 'ipv4') return ip.toString();
    return ip.parts.slice(0, 4).map(n => n.toString(16)).join(':') + '::/64';
  } catch { return 'unknown'; }
}

// El hosting pone su dominio detrás de Cloudflare: el último salto es entonces uno de sus servidores, que comparten miles de
// personas, y quien se conecta de verdad viene en su propia cabecera. Solo se cree si el salto es suyo (cloudflare.com/ips).
const edge = ['173.245.48.0/20', '103.21.244.0/22', '103.22.200.0/22', '103.31.4.0/22', '141.101.64.0/18', '108.162.192.0/18', '190.93.240.0/20', '188.114.96.0/20',
  '197.234.240.0/22', '198.41.128.0/17', '162.158.0.0/15', '104.16.0.0/13', '104.24.0.0/14', '172.64.0.0/13', '131.0.72.0/22',
  '2400:cb00::/32', '2606:4700::/32', '2803:f800::/32', '2405:b500::/32', '2405:8100::/32', '2a06:98c0::/29', '2c0f:f248::/32'].map(range => ipaddr.parseCIDR(range));
export function realClient(hop, headers) {
  const visitor = headers['cf-connecting-ip'];
  try {
    const ip = ipaddr.process(hop);
    if (typeof visitor === 'string' && ipaddr.isValid(visitor) && edge.some(range => range[0].kind() === ip.kind() && ip.match(range))) return visitor;
  } catch { /* Una dirección ilegible se trata como venga. */ }
  return hop;
}

export function clientNetwork(headers, address, env = process.env) {
  const forwarded = env.HAB_TRUST_PROXY === '1' ? headers['x-forwarded-for'] : undefined;
  const last = typeof forwarded === 'string' && forwarded.split(',').at(-1).trim();
  return networkKey(last || address);
}

export function socketAddress(socket, env = process.env) {
  return clientNetwork(socket.handshake.headers, socket.handshake.address, env);
}

// Quien juega sin cuenta solo se distingue por un identificador al azar que guarda su navegador o su app.
// Aquí se usa un resumen: sirve para reconocer el dispositivo, pero no revela el identificador.
export function deviceKey(id) {
  return typeof id === 'string' && /^[\da-f-]{36}$/.test(id)
    ? createHash('sha256').update('hab-device:' + id).digest('hex').slice(0, 16).toUpperCase() : null;
}

// Contraseñas demasiado comunes aunque tengan 10 caracteres o más.
const common = new Set([
  '1234567890', '0123456789', '12345678910', '123456789a', 'qwertyuiop', 'asdfghjkl1', 'contraseña', 'contrasena',
  'contraseña1', 'contrasena1', 'password12', 'password123', 'password1!', 'iloveyou12', 'qwerty1234', '1q2w3e4r5t',
  'abcdefghij', 'aaaaaaaaaa', '1111111111', 'holahola12', 'teamo12345', 'barcelona1', 'realmadrid', 'superman12'
]);
export function commonPassword(value, email = '') {
  const normalized = String(value).toLowerCase();
  const local = String(email).split('@')[0].toLowerCase();
  return common.has(normalized) || new Set(normalized).size < 4 || (local.length >= 4 && normalized.includes(local));
}
