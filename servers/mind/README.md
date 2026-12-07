# The Mind Online · La Mesa

Adaptación no oficial del juego de Wolfgang Warsch, con diseño original. Reglamento: https://www.nsv.de/wp-content/uploads/2024/04/TheMind_GB.pdf

## Ejecutar
Node.js 18 o superior. `npm install`, `npm start`. Abrir http://localhost:3000. Pruebas: `npm test` (sin dependencias externas).

## Render
Web Service, runtime Node, build `npm install`, start `npm start`, health check `/health`. El servidor escucha en `0.0.0.0` y utiliza `PORT`. Instancia única: salas en memoria, no se conservan al reiniciar. En La Mesa configura el enlace público del servicio.

## Juego
2–4 jugadores, 12/10/8 niveles, vidas iniciales iguales al número de jugadores y una estrella. Cada nivel baraja 100 números y reparte tantas cartas como el nivel. Todos deben estar preparados. Sin turnos: solo se puede jugar la menor carta propia. Los errores cuestan una vida y descartan números inferiores. Estrella por unanimidad, descarta una carta por mano. Recompensas: estrellas en 2/5/8; vidas en 3/6/9, límites 3 y 5. Modo ciego opcional tras ganar; pierde una vida si la secuencia del nivel es incorrecta. No hay chat ni temporizador.

Adaptaciones online: el servidor decide el orden de llegada de jugadas; pausa y reconexión de 90 segundos; si alguien abandona definitivamente se vuelve al lobby para preservar el tamaño original del equipo. Las salas caducan tras una hora sin actividad. El anfitrión avanza niveles. La sesión se guarda en sessionStorage. Las manos ajenas nunca se envían al navegador.

Verificación: pruebas unitarias del motor y sintaxis JS. No se ha realizado prueba de navegador ni conexión real Socket.IO porque las dependencias no estaban disponibles localmente.
