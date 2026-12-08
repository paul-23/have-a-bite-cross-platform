# HDP Online 4.0

Juego no oficial de completar frases para 3–12 jugadores. Mazo original de 261 consignas y 656 respuestas, cinco categorías y cartas personalizadas. No incluye cartas del juego comercial.

## Inicio

Requiere Node.js 18 o posterior. Desde esta carpeta:

```bash
npm install
npm start
```

Abre http://localhost:3000. Comparte la IP local y el puerto 3000 con otros jugadores de la misma red. Para jugar por internet, despliega el servidor Node.js en un alojamiento compatible con Socket.IO/WebSocket y HTTPS. El puerto se configura mediante PORT.

## Reglas

El anfitrión elige categorías, cartas personalizadas y objetivo de 1–20 puntos. Se requieren diez cartas blancas disponibles por jugador. Todos reciben diez cartas y eligen una respuesta por hueco. En las consignas con dos huecos, el orden de selección determina cómo se completa la frase y se vota la combinación entera. Antes de enviar la respuesta, cada jugador puede cambiar hasta dos cartas blancas por ronda mientras queden cartas de recambio. Los votos son anónimos y cada jugador vota por una respuesta ajena. Los empatados en primera posición reciben un punto cada uno. Se reponen las cartas al final de la ronda. El anfitrión inicia la siguiente ronda o una revancha. Las cartas descartadas se reciclan cuando se agota el mazo.

Una desconexión reserva la sesión durante 60 segundos. Recargar la misma pestaña permite recuperar la sesión mientras siga vigente. Si alguien abandona definitivamente, se reasigna el anfitrión y se eliminan votos afectados; si quedan menos de tres participantes, termina la partida. Las salas caducan tras una hora de inactividad. Los datos viven en memoria y se pierden al reiniciar el servidor. No hay cuentas ni persistencia. Para exposición pública a gran escala se recomienda añadir controles de abuso a nivel de proxy y almacenamiento compartido.

## Comprobaciones

```bash
npm test
node --check server.js
node --check public/app.js
```

Las pruebas unitarias no requieren dependencias externas. En el entorno de creación no fue posible instalar Express y Socket.IO por falta de acceso al registro npm; por ello no se ha verificado una partida real de navegador a navegador. Las pruebas del motor sí se ejecutaron.

## Versión 3
Comparte el enlace de invitación desde la sala. El invitado solo necesita escribir su nombre. Las cartas personalizadas admiten de 5 a 180 caracteres. La respuesta propia se conserva en privado durante la ronda y aparece destacada en la consigna. Los límites de puntuación son de 1 a 20.

Validación: pruebas unitarias de lógica y comprobación de sintaxis JavaScript. No se ha realizado una prueba real entre navegadores.

## Versión 4

Selección visual de categorías al crear la sala y en el vestíbulo. Cartas personalizadas por categoría, etiquetas en consignas y respuestas, y mazos fusionados sin duplicados normalizados. Para Render: Web Service, build `npm install`, start `npm start`, health check `/health`; el servidor escucha en `0.0.0.0` y utiliza `PORT`.

## Versión 5
Las categorías y los puntos se sincronizan automáticamente en la sala. Las cartas negras añaden un hueco si no terminan en interrogación y no tienen ya un hueco. La vista previa muestra el texto definitivo, limitado a 180 caracteres.
