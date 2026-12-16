import { partyIds } from '../src/party/catalog.js';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
const root = new URL('../', import.meta.url);
const at = name => new URL(name, root);
const app = JSON.parse(await readFile(at('capacitor.config.json'), 'utf8'));
const team = process.env.APPLE_TEAM_ID || '';
const fingerprints = (process.env.ANDROID_SHA256 || '').split(',').map(value => value.trim().toUpperCase()).filter(Boolean);
// Las rutas antiguas se mantienen para que las invitaciones ya enviadas sigan abriendo la app.
const games = ['frases', 'organos', 'simbolos', 'secuencia', 'stop', ...partyIds, 'hdp', 'virus', 'dobble', 'mind'];

if (!team && !fingerprints.length) throw Error('Define APPLE_TEAM_ID, ANDROID_SHA256 o ambos.');
if (team && !/^[A-Z0-9]{10}$/.test(team)) throw Error('APPLE_TEAM_ID debe tener 10 caracteres alfanuméricos.');
if (fingerprints.some(value => !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(value))) {
  throw Error('ANDROID_SHA256 debe contener huellas SHA-256 separadas por comas.');
}
await mkdir(at('link-site/.well-known/'), { recursive: true });

if (fingerprints.length) {
  const links = [{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: app.appId, sha256_cert_fingerprints: fingerprints }
  }];
  await writeFile(at('link-site/.well-known/assetlinks.json'), JSON.stringify(links, null, 2));
}
if (team) {
  const association = { applinks: { apps: [], details: [{
    appID: team + '.' + app.appId, paths: ['/invite.html', '/link-device.html', '/add-friend.html', ...games.map(game => '/invite-' + game + '.html')]
  }] } };
  await writeFile(at('link-site/.well-known/apple-app-site-association'), JSON.stringify(association, null, 2));
}
console.log('Archivos de asociación generados en link-site/.well-known.');
