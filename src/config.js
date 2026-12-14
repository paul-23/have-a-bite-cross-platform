window.GAME_URLS = Object.freeze({
  hdp: 'https://have-a-bite-cross-platform.onrender.com/hdp/',
  virus: 'https://have-a-bite-cross-platform.onrender.com/virus/',
  dobble: 'https://have-a-bite-cross-platform.onrender.com/dobble/',
  mind: 'https://have-a-bite-cross-platform.onrender.com/mind/',
  stop: 'https://have-a-bite-cross-platform.onrender.com/stop/',
  spark: 'https://have-a-bite-cross-platform.onrender.com/spark/',
  clue: 'https://have-a-bite-cross-platform.onrender.com/clue/',
  orbit: 'https://have-a-bite-cross-platform.onrender.com/orbit/',
  'bite-chaos': 'https://have-a-bite-cross-platform.onrender.com/bite-chaos/',
  codicia: 'https://have-a-bite-cross-platform.onrender.com/codicia/',
  'bite-party': 'https://have-a-bite-cross-platform.onrender.com/bite-party/',
  'fake-news': 'https://have-a-bite-cross-platform.onrender.com/fake-news/',
  'motitas': 'https://have-a-bite-cross-platform.onrender.com/motitas/',
  'totem-relampago': 'https://have-a-bite-cross-platform.onrender.com/totem-relampago/',
  'espectro-7': 'https://have-a-bite-cross-platform.onrender.com/espectro-7/'
});

window.HAB_INVITE_ORIGIN = 'https://have-a-bite-cross-platform.onrender.com';

window.HAB_NATIVE_INVITES = false;

// Contenido +18 (HDP y el tono picante de Bite Party) dentro de las apps de Android e iOS.
// Decisión D-2 de AUDITORIA.md: pon false para ocultarlo en las apps y dejarlo solo en la web.
// Si lo cambias, pon también HAB_APP_ADULT_CONTENT=0 en el servidor para que lo rechace.
window.HAB_APP_ADULT_CONTENT = true;

// El navegador usa su propio origen. Capacitor usa el servidor HTTPS configurado.
window.HAB_SERVER_ORIGIN = 'https://have-a-bite-cross-platform.onrender.com';
