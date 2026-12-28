// Aspecto elegido en Ajustes. Se carga antes de pintar para que no haya un fogonazo del otro tema.
try {
  const look = localStorage.getItem('hab:look');
  if (look === 'light' || look === 'dark') document.documentElement.dataset.look = look;
} catch { /* Sin almacenamiento manda el sistema. */ }
// Lo que depende del perfil o de la sala espera a estar listo (bridge.js lo destapa): así no se ve la página a medio montar.
document.documentElement.classList.add('hab-wait');
setTimeout(() => document.documentElement.classList.remove('hab-wait'), 1500);
