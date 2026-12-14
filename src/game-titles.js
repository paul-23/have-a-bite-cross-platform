// Nombres visibles de los cuatro juegos clásicos (sustituyen a nombres de juegos comerciales con marca).
// SON PROVISIONALES: es la decisión D-1 de AUDITORIA.md. Antes de elegir, comprueba en TMview
// (https://www.tmdn.org/tmview/) que el nombre no esté registrado en las clases 9, 28 y 41.
// Para cambiar un nombre: edítalo aquí y busca el anterior con `git grep -n "<nombre>"` para actualizar las
// páginas HTML, las traducciones (src/i18n/ui.json), el README, docs/readme/*.svg y las vistas previas.
export const classicTitles = Object.freeze({
  frases: 'Lengua Suelta',
  organos: 'Anticuerpos',
  simbolos: 'Ojo Avizor',
  secuencia: 'Sintonía'
});
