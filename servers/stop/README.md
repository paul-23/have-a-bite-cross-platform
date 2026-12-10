# ¡Alto el Lápiz! Online

Juego multijugador de 2 a 12 personas para Have a Bite. Node.js 20+.

## Ejecutar

```sh
npm install
npm start
```

Abre http://localhost:3000. Comparte el código o el enlace de invitación. En Render: Web Service, runtime Node, build `npm install`, start `npm start`, health check `/health`. El servidor escucha en `0.0.0.0` y utiliza `PORT`.

## Reglas

El anfitrión elige entre 3 y 12 categorías (40 propuestas o propias), 1–15 rondas y rondas de 20–180 segundos o sin límite de tiempo. Cada ronda utiliza una letra aleatoria no repetida. Las respuestas son privadas mientras se escribe. El primero que completa todas las categorías con palabras que empiezan por la letra puede cerrar la ronda; en una ronda cronometrada también se cierra al terminar el tiempo. Todos pueden impugnar respuestas ajenas y la revisión termina cuando todos confirman. Una mayoría estricta de los demás participantes invalida una respuesta; abstenciones no cuentan como impugnaciones. La validación automática comprueba formato y letra, no significado. Respuestas válidas únicas: 10; repetidas: 5; vacías o invalidadas: 0. Bonus opcional de 20 si solo un participante tiene respuesta válida. Gana quien acumula más puntos. Empates comparten puntuación.

## Arquitectura

`game.js` contiene las reglas; `server.js` gestiona HTTP, Socket.IO, sesiones y temporizadores; `public/` contiene la interfaz. Las partidas viven en memoria, no sobreviven a un reinicio. Reconexión durante 90 segundos mediante token de sesión. Si quedan menos de dos jugadores durante una partida, se vuelve al lobby. No hay diccionario automático: el grupo decide si una palabra encaja. Las respuestas se sincronizan mientras se escribe; una desconexión o latencia justo antes del cierre puede impedir que se registre la última edición.

## Pruebas

`npm test` ejecuta pruebas de lógica sin dependencias externas. Las pruebas de integración entre navegadores requieren instalar Express y Socket.IO.

Reglas de referencia: https://www.orientacionandujar.es/wp-content/uploads/2017/01/ALTO-EL-L%C3%81PIZ-Reglas.pdf
