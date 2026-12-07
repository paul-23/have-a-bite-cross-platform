# Dobble Online — El Pozo

Adaptación no oficial con símbolos emoji, 55 cartas y 2–8 jugadores. El servidor valida cada acierto y descarta las peticiones de cartas antiguas. Se reparten 54 cartas de forma equilibrada; cuando no es divisible, algunos jugadores reciben una más. Cada acierto suma un punto y la carta del jugador pasa al centro. Gana quien vacíe su pila. Un error bloquea nuevos intentos durante 650 ms (adaptación digital). El orden de recepción en el servidor decide los aciertos simultáneos; la latencia puede influir.

## Ejecutar

Node.js 18 o superior: `npm install`, `npm start`, abrir http://localhost:3000. `npm test` comprueba la lógica. En Render: Web Service Node, build `npm install`, start `npm start`, health `/health`. El servidor escucha en 0.0.0.0 y utiliza PORT.

Salas en memoria, reconexión de 60 segundos en la misma pestaña. Reiniciar el servidor elimina las partidas. Los emojis pueden verse distintos según el sistema operativo. No se incluyen ilustraciones comerciales ni los otros minijuegos oficiales.
