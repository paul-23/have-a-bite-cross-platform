// Aspecto elegido en Ajustes. Se carga antes de pintar para que no haya un fogonazo del otro tema.
try {
  const look = localStorage.getItem('hab:look');
  if (look === 'light' || look === 'dark') document.documentElement.dataset.look = look;
} catch { /* Sin almacenamiento manda el sistema. */ }
