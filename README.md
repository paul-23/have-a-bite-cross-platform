# Have a Bite

Lobby y ocho juegos multijugador para navegador, Android e iOS. Los tres clientes usan las mismas interfaces en `src/`, el mismo servidor Socket.IO y las mismas salas. El portal ofrece HDP, Virus!, Dobble, The Mind, Alto el Lápiz, Tripulación Chispa, Clave Cero y Órbita.

## Ejecutar en local

Requiere Node.js 22.13 o posterior.

```bash
npm ci
npm test
npm run build
npm start
```

La web se abre en `http://localhost:3000`. La comprobación de salud está en `/health`. SQLite guarda perfiles, amigos, partidas y avisos en `data/have-a-bite.sqlite` por defecto.

En una partida, **Guardar y volver** reserva la plaza. Desde el lobby se puede reanudar después de cerrar la app o el navegador. La reserva dura hasta 48 horas de inactividad. Si alguien no regresa, el anfitrión puede liberar su plaza después de 90 segundos. Cuando el anfitrión está desconectado durante ese plazo, puede hacerlo el primer jugador conectado. En Alto el Lápiz el reloj se pausa si todo el grupo se desconecta.

Para sincronizar un perfil entre web y móvil, genera un código en **Perfil → Vincular otro dispositivo**. Introdúcelo en el otro cliente antes de crear un perfil allí. El código caduca en diez minutos y admite un solo uso.

Puedes crear un perfil local con tu nombre o añadir un correo y contraseña para iniciar sesión desde otro dispositivo. El perfil admite una foto o un avatar de iniciales o silueta. En el engranaje de **Ajustes** puedes cambiar sonidos y vibración como invitado y consultar avisos cuando accedas con tu perfil.

En The Mind, la partida se reanuda automáticamente tras una estrella o la pérdida de una vida. La preparación se mantiene al empezar un nivel o después de una pausa manual.

## Juegos originales

- **Tripulación Chispa**. Exploración de riesgo para 2–6 jugadores. Cada expedición pone en juego la energía del turno, que se puede guardar para alcanzar siete puntos. Con ilustraciones vectoriales propias para el mazo.
- **Clave Cero**. Cinco rondas cooperativas para 3–8 jugadores. Da hasta tres pistas por carta desde el formulario de la mesa y evita la palabra clave y los términos prohibidos.
- **Órbita**. Cinco rondas cooperativas para 2–8 jugadores. Arrastra la aguja o usa el teclado. El resultado usa la mediana de las posiciones confirmadas y se revela al final de cada ronda.

## Despliegue único

En Render u otro proveedor ejecuta un servicio Node con la raíz de este repositorio y un volumen persistente. El mismo dominio sirve el lobby, los ocho juegos, la API, los enlaces y los espacios de nombres de Socket.IO.

| Ajuste | Valor |
| --- | --- |
| Comando de compilación | `npm ci && npm run build` |
| Comando de inicio | `npm start` |
| Ruta de salud | `/health` |
| Base de datos | `HAB_DB=/var/data/have-a-bite.sqlite` si el volumen se monta en `/var/data` |
| Origen público | `HAB_PUBLIC_ORIGIN=https://tu-dominio` durante la compilación, incluidos los builds móviles |
| Proxy HTTP | `HAB_TRUST_PROXY=1` cuando el proveedor coloca un único proxy de confianza delante de Node |

Usa una sola instancia de Node. En local puedes seguir usando SQLite y en Render Free puedes usar Turso para conservar los datos. Los clientes móviles apuntan por defecto a `https://have-a-bite-cross-platform.onrender.com`. Los navegadores usan el origen desde el que se sirve la página.

### Render Free con Turso

1. Crea una base de datos **libSQL** en [Turso Cloud](https://app.turso.tech/). La aplicación crea las tablas al arrancar. Si usas la CLI, `turso db create have-a-bite` crea una base libSQL. Copia la URL con `turso db show have-a-bite --url`.
2. Genera un token de lectura y escritura para esa base, por ejemplo con `turso db tokens create have-a-bite`.
3. Sube el código al repositorio que usa el servidor web de Render. En su página **Environment**, configura `TURSO_DATABASE_URL` con la URL de la base y `TURSO_AUTH_TOKEN` con el token. Guárdalos como valores del servidor. El frontend y los builds móviles siguen usando su URL pública de Have a Bite.
4. Selecciona **Save, rebuild, and deploy**. Conserva los comandos de la tabla y mantén una instancia. Con las dos variables de Turso, el servidor usa la base remota. Sin ellas usa SQLite en la ruta de `HAB_DB` o en `data/have-a-bite.sqlite`.
5. Abre `/health` en la URL de tu aplicación. Comprueba que devuelve `"ok": true` y `"storage": "turso"`. Crea un perfil y una sala, reinicia el servicio y comprueba que puedes recuperar ambos desde el mismo dispositivo.

Una base vacía empezará con cuentas y salas nuevas. Si tienes una copia válida del archivo SQLite y quieres conservar esos datos, [impórtala en Turso](https://docs.turso.tech/cloud/migrate-to-turso) antes de configurar su URL en Render. En Render Free, el sistema de archivos local se pierde al reiniciar, desplegar o suspender el servicio.

Para migrar, valida primero un despliegue de prueba y usa ese origen en un build móvil de prueba. En producción, actualiza el lobby y publica los nuevos clientes cuando el servidor central esté disponible. Conserva los servicios anteriores durante el plazo que necesiten las partidas y los clientes que aún utilicen las URL antiguas. Los servidores antiguos mantienen sus salas en memoria, de modo que las partidas que ya estén en curso deben terminar en su servidor de origen. Se conservan las entradas independientes en `server/` y `servers/` para ese periodo.

## Perfiles y acceso con Google

El nombre de usuario es único, usa entre 3 y 24 letras sin tildes, números o guiones bajos y se puede buscar con el prefijo `@`. Los perfiles anteriores pueden elegirlo en **Perfil → Cuenta**. Desde **Amigos** puedes buscar un usuario o compartir un enlace de amistad. La otra persona recibe una solicitud en **Notificaciones** y decide si la acepta. Las solicitudes pendientes siguen disponibles al limpiar los avisos. En **Cuenta → Vincular otro dispositivo por QR** puedes abrir el mismo perfil en otra pantalla. El QR caduca a los 10 minutos y se utiliza una vez. Cerrar sesión revoca el acceso de ese dispositivo.

1. Abre [Google Auth Platform](https://console.cloud.google.com/auth/overview), selecciona tu proyecto y configura el nombre de la aplicación y el público. Para una aplicación externa en modo de prueba, añade las cuentas con las que vayas a probar.
2. En **Clientes**, crea un cliente OAuth de tipo **Aplicación web**. Añade `https://have-a-bite-cross-platform.onrender.com/auth/google/callback` a **URIs de redirección autorizados**. Si despliegas en otro dominio, usa ese origen en toda la configuración.
3. En **Environment** del servicio de Render, añade `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` con los datos del cliente. Define `HAB_PUBLIC_ORIGIN=https://have-a-bite-cross-platform.onrender.com` y despliega. El secreto permanece en el servidor.
4. Abre **Perfil → Continuar con Google** para comprobar el acceso. El primer registro solicita un nombre de usuario. Para añadir acceso por contraseña a un perfil creado con Google, entra con Google y abre **Cuenta → Añadir contraseña**. Para conservar un perfil anterior, entra en él y usa **Cuenta → Vincular Google**. Cuando quieras abrir el acceso al público de tu proyecto, revisa su estado de publicación en Google Auth Platform.

## Android e iOS

El identificador de ambas apps sigue siendo `com.haveabite.games`. Usa un Android SDK compatible con la versión de Capacitor del proyecto y Xcode en macOS para iOS. Conserva el identificador y la firma de la app que ya distribuyes.

```bash
npm run android:sync
npm run android:open
npm run ios:sync
npm run ios:open
```

Para los enlaces verificados, configura `HAB_PUBLIC_ORIGIN` con el dominio definitivo, ejecuta la sincronización de la plataforma correspondiente y añade `npm run links:prepare` a la compilación del servidor. Define `ANDROID_SHA256` con las huellas SHA-256 de los certificados de firma de Android o `APPLE_TEAM_ID` con el identificador del equipo de Apple. Para distribuir en Google Play usa la huella de **Play App Signing**. El servidor sirve los archivos de asociación generados bajo `/.well-known/`. Cuando el sistema ha verificado el dominio, una invitación de sala, un QR de dispositivo y un enlace de amistad pueden abrir la app instalada. En el navegador las mismas URL abren la vista correspondiente.

### Avisos push

Los avisos dentro de Have a Bite funcionan con el servidor central. Para recibirlos también fuera de la app, activa las notificaciones desde **Perfil → Ajustes** después de configurar el proveedor correspondiente.

| Plataforma | Configuración |
| --- | --- |
| Android | Registra `com.haveabite.games` en Firebase. Coloca `google-services.json` en `android/app/` antes de sincronizar. Define `FCM_SERVICE_ACCOUNT_JSON` como secreto del servidor con permiso para enviar mensajes mediante FCM HTTP v1. |
| iOS | Habilita Push Notifications para el identificador y el perfil de aprovisionamiento y ejecuta `HAB_IOS_PUSH=1 npm run ios:sync`. Define `APPLE_TEAM_ID`, `APNS_KEY_ID` y `APNS_KEY` en el servidor. Usa `APNS_SANDBOX=true` con una app firmada para desarrollo. `APNS_TOPIC` usa `com.haveabite.games` por defecto. |
| Web | Genera un par de claves con `npx web-push generate-vapid-keys`. Configura `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` y `VAPID_SUBJECT` en el servidor. El navegador necesita HTTPS y un contexto compatible con Web Push. |

## Código

- `src/` contiene las interfaces compartidas y el puente de Capacitor. `npm run build` genera `www/`.
- `platform/` contiene la API, el servidor Socket.IO común y la persistencia.
- `server/` y `servers/` contienen las reglas de los ocho juegos y las entradas de compatibilidad.
- `npm test` ejecuta las pruebas de reglas, enlaces, navegación nativa, recuperación tras reiniciar el servidor, estadísticas y compatibilidad con los datos anteriores.
