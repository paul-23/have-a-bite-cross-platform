// La frase, el fondo y el color de la letra de cada correo. Al cambiar algo hay que volver a dibujarlos: scripts/mail-art.mjs.
const cream = '#fff2dc', ink = '#1d1742';
export const posters = {
  reset: { paper: '#3b70ff,#2350e6', pen: cream, words: { es: 'Elige otra contraseña.', ca: 'Tria una altra contrasenya.', en: 'Pick a new password.' } },
  changed: { paper: '#129457,#04713f', pen: cream, words: { es: 'Contraseña cambiada.', ca: 'Contrasenya canviada.', en: 'Password changed.' } },
  provider: { paper: '#6b41ff,#4f22dd', pen: cream, words: { es: 'Tú entras por otra puerta.', ca: 'Tu entres per una altra porta.', en: 'You use a different door.' } },
  erase: { paper: '#f7503b,#df3326', pen: cream, words: { es: '¿Seguro que te vas?', ca: "Segur que te'n vas?", en: "Sure you're leaving?" } },
  test: { paper: '#ffd345,#ffb920', pen: ink, words: { es: 'El correo funciona.' } }
};
