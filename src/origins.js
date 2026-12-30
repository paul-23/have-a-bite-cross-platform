// Only these HTTPS origins represent the same production rooms and accounts.
export const siteOrigin = 'https://haveabiteplay.com';
export const contactEmail = 'info@haveabiteplay.com';
export const renderOrigin = 'https://have-a-bite-cross-platform.onrender.com';
export const previousOrigins = Object.freeze([
  renderOrigin, 'https://have-a-bite.enzonic.dev', 'https://have-a-bite.onrender.com'
]);

export function canonicalOrigin(origin) {
  return previousOrigins.includes(origin) ? siteOrigin : origin;
}

export function sameService(left, right) {
  return Boolean(left && right && canonicalOrigin(left) === canonicalOrigin(right));
}

// A stale Render environment variable must not put Render back into a signed update.
// Independent installations can still supply their own HTTPS origin.
export function buildOrigin(value) {
  const url = new URL(value || siteOrigin);
  if (url.protocol !== 'https:' || url.username || url.password || url.href !== url.origin + '/') {
    throw Error('HAB_PUBLIC_ORIGIN debe ser un origen HTTPS, sin rutas ni credenciales.');
  }
  return new URL(canonicalOrigin(url.origin));
}
