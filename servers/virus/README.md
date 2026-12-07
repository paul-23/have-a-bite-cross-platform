# Virus! Online
Adaptación no oficial del juego base, con diseño propio y sin ilustraciones comerciales. No incluye expansiones.

Node.js 18+: `npm install` y `npm start`. Abre http://localhost:3000. En Render: Web Service, build `npm install`, start `npm start`, health `/health`. El servidor escucha en 0.0.0.0 y utiliza PORT.

Crea una sala de 2 a 6 jugadores, comparte el enlace y empieza. Selecciona una carta y el objetivo permitido; selecciona varias para descartarlas. Reconexión durante 90 segundos. Las salas son volátiles y caducan tras una hora sin actividad.

Reglas de referencia: https://www.lavidaesalgomas.com/img/cms/Tranjis%20games/Reglamento%20Virus.pdf y https://tiendas.tranjisgames.com/blog/nuestros-juegos-7/virus-preguntas-frecuentes-9 . Si varios cuerpos alcanzan simultáneamente cuatro órganos sanos, se declara empate (decisión de implementación). Al abandonar una partida y quedar un único jugador, gana por abandono.
