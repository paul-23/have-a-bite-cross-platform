// Qué cuenta como respuesta en Alto el Lápiz. La pantalla y el servidor usan esta misma copia.
(function (root) {
  // Las letras de un texto, en orden y sin tilde. La ñ es otra letra; los signos, números y emojis no cuentan.
  function letters(text) {
    const found = String(text).normalize('NFC').toLowerCase().match(/\p{L}/gu) || [];
    return found.flatMap(letter => letter === 'ñ' ? letter : letter.normalize('NFKD').match(/\p{L}/gu) || []);
  }
  // null si vale. Se mira la primera letra, aunque delante haya un signo: «¡Avatar!» empieza por A.
  // Sin ninguna letra aún no hay palabra que juzgar: «¡» o «3» cuentan como vacío.
  function problem(text, letter) {
    const found = letters(text);
    if (!found.length) return 'empty';
    if (found[0] !== String(letter).toLowerCase()) return 'letter';
    return new Set(found).size < 2 ? 'short' : null;
  }
  // «¡Coca-Cola!» y «coca cola» son la misma respuesta. Los números sí distinguen: «Alien» y «Alien 3».
  function same(text) {
    return letters(text).join('') + '|' + (String(text).match(/\p{N}+/gu) || []).join('|');
  }
  const words = { problem, same, valid: (text, letter) => problem(text, letter) === null };
  if (typeof module === 'object' && module.exports) module.exports = words;
  else root.StopWords = words;
})(typeof window === 'undefined' ? globalThis : window);
