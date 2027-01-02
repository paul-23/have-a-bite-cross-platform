window.GAME_URLS = Object.freeze({
  frases: 'https://haveabiteplay.com/frases/',
  organos: 'https://haveabiteplay.com/organos/',
  simbolos: 'https://haveabiteplay.com/simbolos/',
  secuencia: 'https://haveabiteplay.com/secuencia/',
  stop: 'https://haveabiteplay.com/stop/',
  spark: 'https://haveabiteplay.com/spark/',
  clue: 'https://haveabiteplay.com/clue/',
  orbit: 'https://haveabiteplay.com/orbit/',
  'bite-chaos': 'https://haveabiteplay.com/bite-chaos/',
  codicia: 'https://haveabiteplay.com/codicia/',
  'bite-party': 'https://haveabiteplay.com/bite-party/',
  'fake-news': 'https://haveabiteplay.com/fake-news/',
  'motitas': 'https://haveabiteplay.com/motitas/',
  'totem-relampago': 'https://haveabiteplay.com/totem-relampago/',
  'espectro-7': 'https://haveabiteplay.com/espectro-7/',
  'bite-escape': 'https://haveabiteplay.com/bite-escape/',
  ultima: 'https://haveabiteplay.com/ultima/',
  guindilla: 'https://haveabiteplay.com/guindilla/',
  madriguera: 'https://haveabiteplay.com/madriguera/',
  ahorcado: 'https://haveabiteplay.com/ahorcado/',
  duermevela: 'https://haveabiteplay.com/duermevela/',
  'alter-ego': 'https://haveabiteplay.com/alter-ego/',
  'michi-club': 'https://haveabiteplay.com/michi-club/'
});

window.HAB_INVITE_ORIGIN = 'https://haveabiteplay.com';

window.HAB_NATIVE_INVITES = false;

// Contenido +18 (el juego de frases y el tono picante de Bite Party) dentro de las apps de Android e iOS.
// Decisión D-2 de AUDITORIA.md: pon false para ocultarlo en las apps y dejarlo solo en la web.
// Si lo cambias, pon también HAB_APP_ADULT_CONTENT=0 en el servidor para que lo rechace.
window.HAB_APP_ADULT_CONTENT = true;

// El navegador usa su propio origen. Capacitor usa el servidor HTTPS configurado.
window.HAB_SERVER_ORIGIN = 'https://haveabiteplay.com';
