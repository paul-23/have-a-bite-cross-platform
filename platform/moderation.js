// Filtro básico de palabras (AUDITORIA.md L-40). No sustituye a la revisión humana de los reportes:
// solo frena lo más evidente en nombres y textos de partida. Las listas se pueden ampliar sin tocar el código.

// Discurso de odio, apología y contenido sexual con menores o violento: siempre se rechaza o se tapa.
const severe = [
  // es / ca
  'maricon', 'mariconazo', 'marica', 'bollera', 'tortillera', 'sudaca', 'negrata', 'panchito', 'moraco', 'moromierda',
  'retrasado', 'retrasada', 'subnormal', 'mongolo', 'mongola', 'pederasta', 'pedofilo', 'pedofila', 'violador', 'maricó',
  'sieg heil', 'heil hitler', 'white power', 'poder blanco',
  // en
  'nigger', 'nigga', 'faggot', 'fag', 'retard', 'tranny', 'kike', 'chink', 'spic', 'wetback', 'paki', 'pedophile', 'rapist'
];

// Palabrotas e insultos: se rechazan en nombres y se tapan en los textos de partida (salvo en juegos +18).
const profanity = [
  // es
  'puta', 'puto', 'putas', 'putos', 'gilipollas', 'gilipolla', 'cabron', 'cabrona', 'cabrones', 'coño', 'polla', 'pollas',
  'joder', 'jodete', 'follar', 'mierda', 'zorra', 'zorras', 'hijoputa', 'hijo de puta', 'hija de puta', 'capullo', 'pendejo',
  'verga', 'mamon', 'mamona', 'cojones', 'chupapollas', 'putero', 'malparido', 'imbecil',
  // ca
  'merda', 'collons', 'fill de puta', 'filla de puta', 'cony',
  // en
  'fuck', 'fucker', 'fucking', 'motherfucker', 'shit', 'bitch', 'cunt', 'dick', 'cock', 'pussy', 'asshole', 'bastard',
  'whore', 'slut'
];

// Términos que se buscan también dentro de otras palabras (para nicks como «putoamo» o «xx_nigger_xx»).
// Solo incluye palabras largas e inequívocas para no bloquear «computadora» o «pollastre».
const embedded = [
  'gilipollas', 'hijoputa', 'hijodeputa', 'maricon', 'nigger', 'nigga', 'faggot', 'motherfucker', 'chupapollas', 'fuck',
  'sudaca', 'negrata', 'pederasta', 'pedofil', 'heilhitler', 'siegheil', 'subnormal', 'retrasad', 'putoamo', 'follar',
  'mierda', 'cabron', 'cojon'
];

const leet = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', '@': 'a', $: 's', '€': 'e', '!': 'i' };

// Minúsculas, sin tildes, sin «leet» y sin letras repetidas: «PÜÜÜT4» → «puta».
export function normalize(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/ñ/g, '\u0000')
    .normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/\u0000/g, 'ñ')
    .replace(/[01345678@$€!]/g, char => leet[char] ?? char)
    .replace(/(\p{L})\1{2,}/gu, '$1');
}

const words = text => normalize(text).split(/[^\p{L}]+/u).filter(Boolean);
const phrase = list => list.map(item => words(item));
const severePhrases = phrase(severe), profanityPhrases = phrase(profanity);

function matches(tokens, phrases) {
  for (let i = 0; i < tokens.length; i++) {
    for (const phrase of phrases) {
      if (phrase.every((word, offset) => tokens[i + offset] === word)) return { start: i, length: phrase.length };
    }
  }
  return null;
}

// ¿Contiene el texto algo prohibido? `strict` añade la búsqueda dentro de palabras y las palabrotas.
export function offensive(text, { strict = false, profanity: includeProfanity = true } = {}) {
  const tokens = words(text);
  if (matches(tokens, severePhrases)) return true;
  if (includeProfanity && matches(tokens, profanityPhrases)) return true;
  if (strict) {
    const joined = tokens.join('');
    if (embedded.some(term => joined.includes(term))) return true;
  }
  return false;
}

// Nombres visibles, @usuarios, apodos de sala y nombres de torneo: se rechazan si son ofensivos.
export function requireCleanName(text, message = 'Ese nombre no está permitido. Elige otro.') {
  if (typeof text === 'string' && offensive(text, { strict: true })) throw Error(message);
  return text;
}

// Textos de partida: tapa con asteriscos las palabras ofensivas y conserva el resto.
// En los juegos +18 (`adult`) se permiten las palabrotas, pero no el discurso de odio.
export function maskText(text, { adult = false } = {}) {
  if (typeof text !== 'string' || !text) return text;
  const phrases = adult ? severePhrases : [...severePhrases, ...profanityPhrases];
  // Recorre las palabras del texto original para conservar mayúsculas, tildes y puntuación.
  const parts = [...text.matchAll(/[\p{L}\p{N}@$€!]+/gu)];
  const tokens = parts.map(part => normalize(part[0]).replace(/[^\p{L}]/gu, ''));
  let result = '', cursor = 0, changed = false;
  for (let i = 0; i < parts.length;) {
    const found = phrases.find(phrase => phrase.every((word, offset) => tokens[i + offset] === word));
    if (!found) { i++; continue; }
    const first = parts[i], last = parts[i + found.length - 1];
    const end = last.index + last[0].length;
    const original = text.slice(first.index, end);
    result += text.slice(cursor, first.index) + original[0] + original.slice(1).replace(/[^\s]/gu, '*');
    cursor = end;
    changed = true;
    i += found.length;
  }
  return changed ? result + text.slice(cursor) : text;
}

// Recorre los datos de una acción de juego y tapa los textos libres (también dentro de listas).
export function maskPayload(data, options) {
  if (typeof data === 'string') return maskText(data, options);
  if (Array.isArray(data)) return data.map(item => maskPayload(item, options));
  if (data && typeof data === 'object') {
    const copy = {};
    for (const [key, value] of Object.entries(data)) copy[key] = maskPayload(value, options);
    return copy;
  }
  return data;
}

// Campos de las acciones de juego que contienen texto libre escrito por los jugadores.
// Los identificadores (códigos de sala, ids, tokens…) nunca se tocan.
const freeTextKeys = new Set(['text', 'lie', 'value', 'categories', 'answer', 'clue', 'caption', 'question']);
export function maskFields(data, options) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return data;
  let copy;
  for (const key of Object.keys(data)) {
    if (freeTextKeys.has(key)) (copy ??= { ...data })[key] = maskPayload(data[key], options);
  }
  return copy ?? data;
}

// Códigos de sala: son aleatorios, así que se busca cualquier palabra ofensiva dentro del código
// (por ejemplo, «PU7A42» se lee «puta»). Se descartan y se genera otro.
const codeWords = [...new Set([...severe, ...profanity].filter(word => !word.includes(' ')).map(word => normalize(word)))]
  .filter(word => word.length >= 3);
export function offensiveCode(code) {
  const letters = normalize(code).replace(/[^\p{L}]/gu, '');
  return codeWords.some(word => letters.includes(word));
}

// Lo que lee quien intenta entrar con la cuenta suspendida.
export const suspensionText = ({ until } = {}) => until
  ? 'Tu cuenta está suspendida unos días por incumplir las normas.' : 'Tu cuenta está suspendida por incumplir las normas.';
