// Direcciones de las guías y de las páginas de información en cada idioma. Las usan el servidor, que las publica,
// y la web, que lleva a cada persona a las de su idioma. En las apps no se enlazan.
export const roots = { es: '/guias/', ca: '/ca/guies/', en: '/en/guides/' };
export const info = {
  about: { es: '/sobre/', ca: '/ca/sobre/', en: '/en/about/' },
  contact: { es: '/contacto/', ca: '/ca/contacte/', en: '/en/contact/' },
  terms: { es: '/condiciones/', ca: '/ca/condicions/', en: '/en/terms/' },
  news: { es: '/novedades/', ca: '/ca/novetats/', en: '/en/news/' },
  privacy: { es: '/privacidad.html', ca: '/ca/privacitat/', en: '/en/privacy/' }
};
// Con formulario. Se llega desde un correo, desde el inicio de sesión o desde la ficha de las tiendas.
export const accountPages = {
  recover: { es: '/recuperar/', ca: '/ca/recuperar/', en: '/en/recover/' },
  erase: { es: '/borrar-cuenta/', ca: '/ca/esborrar-compte/', en: '/en/delete-account/' }
};
export const articles = {
  'cuantos-sois': { es: 'que-jugar-segun-cuantos-sois', ca: 'a-que-jugar-segons-quants-sou', en: 'what-to-play-by-group-size' },
  'a-distancia': { es: 'noche-de-juegos-a-distancia', ca: 'nit-de-jocs-a-distancia', en: 'remote-game-night' },
  'romper-el-hielo': { es: 'juegos-para-romper-el-hielo', ca: 'jocs-per-trencar-el-gel', en: 'icebreaker-games' },
  'por-dentro': { es: 'como-funciona-por-dentro', ca: 'com-funciona-per-dins', en: 'how-it-works-inside' }
};
export const slugOf = title => title.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// «guides», una página de información, un artículo o el nombre de un juego ya convertido en dirección.
export function sitePath(key, language) {
  if (info[key] || accountPages[key]) return (info[key] ?? accountPages[key])[language];
  return roots[language] + (key === 'guides' ? '' : (articles[key]?.[language] ?? key) + '/');
}
