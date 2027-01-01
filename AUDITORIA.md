# Auditoría de lanzamiento de Have a Bite

> **Pendiente de revisión.** Esta guía se refiere a la propuesta de lanzamiento. La versión integrada en `master` omite las páginas legales, la edad mínima de registro y la aceptación de condiciones. Los borradores y sus comprobaciones se conservan en [la rama de revisión](https://github.com/paul-23/have-a-bite-cross-platform/tree/25d63fd40466bb6804fd0a6aaa4158912afe658b/src/legal). La confirmación para juegos de mayores de edad sigue activa.

**Fecha:** 14 de diciembre de 2026 · **Rama:** `revision-lanzamiento` · **Commit auditado:** `4cef448` (master)

Este documento recoge lo que he encontrado al revisar el repositorio antes de publicar Have a Bite en la web, Google Play y App Store, con anuncios y para el público de España y la UE. En esta fase no he cambiado nada del código: solo he leído, ejecutado los tests y hecho pruebas en local.

Las decisiones son tuyas. Cuando un arreglo implica elegir algo de producto (nombres, qué juegos salen en las tiendas, edad mínima…), te propongo opciones en el apartado [4. Decisiones que tienes que tomar](#4-decisiones-que-tienes-que-tomar).

---

## Cómo leer este documento

| Marca | Significado |
| :-- | :-- |
| 🔴 | **Bloqueante.** Sin esto no se puede publicar en las tiendas, o hay un riesgo legal serio. |
| 🟠 | **Importante.** Conviene resolverlo antes del lanzamiento o justo después. |
| 🟡 | **Mejora.** Calidad, mantenimiento o experiencia de usuario. |
| ⚖️ | Lo tiene que confirmar un abogado o un gestor. Yo no lo soy; lo que pongo es una orientación. |
| **VERIFICAR** | Depende de una política externa o de algo que no he podido comprobar desde aquí. |
| 🤖 | Lo puede hacer Claude o resolverse con código. |
| 👤 | Lo tienes que hacer tú a mano (cuentas, paneles, datos personales, Hacienda, tiendas). |

Cada problema tiene un identificador (por ejemplo, `L-03`) para poder referirse a él en los commits y en el PR.

---

## Resumen

### Lo más urgente (bloqueantes)

1. **Marcas de terceros** (`L-01` a `L-03`). Virus!, Dobble, The Mind y HDP son juegos comerciales con dueño. Aparecen en nombres, rutas, carpetas, imágenes, textos para compartir y notificaciones. El clon de Virus! copia además los nombres exactos de las cinco cartas de tratamiento. Hay que renombrarlos antes de publicar.
2. **No hay páginas legales** (`L-10`): ni aviso legal, ni privacidad, ni términos, ni cookies, y nada que aceptar al registrarse (`L-11`).
3. **No se puede borrar la cuenta ni descargar los datos** (`L-20`, `L-21`). Es un derecho del RGPD y lo exigen Google Play y App Store.
4. **No hay moderación** (`L-40`): no se puede reportar ni bloquear a nadie, ni expulsar a un jugador conectado, ni hay filtro de palabras. Apple y Google lo exigen en apps con contenido de usuarios.
5. **Falta Sign in with Apple** (`T-10`) si se mantiene el acceso con Google en iOS.
6. **Las builds de las tiendas no existen todavía** (`T-01`, `T-12`). Los workflows generan un APK de depuración y un IPA sin firmar; las tiendas piden un AAB firmado y un archivo firmado y subido a App Store Connect.

### Lo que ya está bien

Vale la pena decirlo, porque hay mucho trabajo serio detrás:

- **Tests:** `npm test` pasa entero: 175 tests (128 de la raíz, 14 de HDP, 6 de Virus, 3 de Dobble, 12 de The Mind y 12 de Alto el Lápiz).
- **Validación en servidor:** he lanzado unos 560 000 mensajes malformados contra las 79 acciones de los 15 juegos (fuzzing). Ninguno rompe el servidor ni deja una partida a medias. El único hallazgo es la penalización intencionada de Dobble al fallar.
- **Sin XSS evidente:** los nicks, las cartas personalizadas y las respuestas se escapan antes de pintarlas (`src/hdp/app.js:313`, `src/stop/app.js:2`), y no hay scripts inline ni `eval`.
- **Sin secretos en el historial:** he buscado claves privadas, tokens de Google/GitHub/Turso, JWT y archivos sensibles en los 71 commits. Solo aparecen nombres de variables y claves de prueba generadas en los tests.
- **Contraseñas** con scrypt y sal aleatoria, comparación en tiempo constante y un hash señuelo si el correo no existe (`platform/credentials.js`).
- **Google OAuth** con PKCE, `state` de un solo uso y caducidad de 10 minutos (`platform/google-auth.js`).
- **Fotos:** se comprueba la firma del archivo, se limita a 4 MP y se recodifica con sharp a WebP de 192 px, lo que elimina los metadatos EXIF (incluido el GPS) (`platform/server.js:24-28`, `176-191`).
- **Actualizaciones OTA firmadas** con RSA 2048, con retirada automática si un paquete no arranca en 15 s (`scripts/mobile-update.mjs:20-30`).
- **Multijugador robusto:** cola por juego, plaza reservada 90 s al desconectarse, persistencia de salas, caducidad a las 48 h y relevo del anfitrión.
- **Móvil:** sin desbordes horizontales a 320 px, sin errores de consola, zonas seguras (`safe-area-inset`) y botón atrás de Android gestionados, y respeto a `prefers-reduced-motion`.

### Qué he hecho y qué no he podido hacer

- **Hecho:** lectura completa del backend y de los puntos sensibles del cliente, `npm test`, `npm audit` en la raíz y en los 5 subpaquetes, fuzzing de acciones de juego, búsqueda de secretos en todo el historial, build y arranque en local, capturas a 320 × 568 y 390 × 844, inventario de marcas y licencias, y verificación de políticas en la documentación oficial (fuentes al final).
- **No he podido:**
  - Acceder al despliegue de Render: la red de este entorno bloquea `onrender.com`.
  - Compilar las apps nativas: aquí no hay Xcode ni Android SDK.
  - Consultar los registros de marcas de la OEPM y la EUIPO.

  Lo que depende de eso va marcado como **VERIFICAR**.

---

## Estado tras la fase 2

La fase 2 está hecha en la rama `revision-lanzamiento`, con un commit por tema. Después se ha integrado la versión más reciente de `master` (con Michi Club), cuyos datos nuevos (`michi_scores`, el ranking mundial) ya cubren el borrado, la exportación y la política de privacidad. `npm test` pasa entero: **215 tests** (antes de la revisión había 175, y los de Michi Club se suman a los nuevos).

**Leyenda:** ✅ resuelto en el código · 🟡 resuelto en parte · 👤 te toca a ti (los pasos están en `CHECKLIST_TIENDAS.md`) · ⏳ queda para más adelante.

| ID | Estado | Qué se ha hecho / qué queda |
| :-- | :-- | :-- |
| L-01 | ✅ 👤 | Juegos renombrados con ids descriptivos y nombres **provisionales** en `src/game-titles.js` (Lengua Suelta, Anticuerpos, Ojo Avizor, Sintonía). 👤 Te toca elegir los nombres definitivos (D-1), borrar los servicios antiguos de Render y retocar la descripción de GitHub. |
| L-02 | ✅ 👤 | Tratamientos con nombres propios, cartas sin «THE MIND», «¿Cuánto cuesta?» en lugar de «Precio justo» y fuera el enlace al reglamento oficial. 👤 Pendiente: confirmar que los textos de las cartas son propios y decidir qué hacer con Espectro 7 (D-3). |
| L-03 | ✅ | Redirecciones 301, alias de socket, migración de la base de datos y de `localStorage`, enlaces profundos y service worker. Todo con tests (`test/rename.test.mjs`). |
| L-04 | ✅ | `LICENCIAS_TERCEROS.md`. |
| L-10 | ✅ 👤 | `src/legal/` (aviso legal, privacidad, términos, cookies y borrado de cuenta), enlazadas desde el pie, el registro y los Ajustes. 👤 Falta rellenar los marcadores y que lo revise un abogado ⚖️. |
| L-11 / L-42 | ✅ 👤 | Casillas de edad y de términos en los tres tipos de alta (y en Apple). El servidor las exige y guarda la versión aceptada; si cambian los términos, se piden otra vez. La edad mínima es configurable (`HAB_MIN_AGE`, 16 por defecto). 👤 Decidir la edad (D-4). |
| L-20 / L-21 | ✅ | Borrado completo (`DELETE /api/profile`) y exportación en JSON desde *Perfil → Cuenta*. Un test comprueba tabla por tabla que no queda nada (`test/account.test.mjs`). |
| L-22 | ✅ 👤 | Fecha de alta y de última actividad, caducidad de las solicitudes de amistad a los 90 días y purga opcional de cuentas inactivas (`HAB_INACTIVE_DAYS`, desactivada). 👤 Decidir el plazo. |
| L-23 | 🟡 | Ya se puede cerrar la sesión en todos los dispositivos. Falta que las sesiones caduquen solas. |
| L-24 | ⏳ | Recuperar la contraseña: necesita un proveedor de correo (D-9). |
| L-30 / L-31 | ✅ | Política de cookies con cada clave de almacenamiento. Fuentes servidas desde el propio servidor. |
| L-32 / T-20 | ✅ ⏳ | Anuncios en la web con AdSense y consentimiento (`platform/ads.js`, `src/ads.js`). En las apps falta AdMob; los pasos están en `CHECKLIST_TIENDAS.md`, apartado 7. |
| L-40 / M-02 | ✅ 👤 | Filtro de palabras, bloqueos, reportes (también desde las salas y sin cuenta), panel `/admin/reportes`, suspensión de cuentas y expulsión por el anfitrión (`test/moderation.test.mjs`). 👤 Configurar `HAB_ADMIN_PROFILES` y revisar los reportes en menos de 24 h. |
| L-41 | ✅ 👤 | Confirmación de mayoría de edad para Lengua Suelta y el tono picante, exigida también por el servidor. Interruptor preparado para la decisión D-2. |
| L-43 | 🟡 | Ya se puede ampliar con dos dedos. Falta pasar una herramienta automática de contraste y revisar la navegación con teclado dentro de los juegos. |
| S-02 | 🟡 | fflate actualizado y eliminado `servers/stop` (con sus dependencias vulnerables). Queda `tar`, que solo usa la CLI de Capacitor en desarrollo. |
| S-10 … S-14, M-01, M-03 | ✅ 👤 | Cabeceras y CSP estricta (comprobada en 19 páginas), límites por perfil o IP, espera creciente en el login, contraseñas comunes rechazadas, mensajes de error limpios y cierre ordenado ante fallos (`test/security.test.mjs`). 👤 Poner `HAB_TRUST_PROXY=1` en Render. |
| M-04 | 👤 | Mantener una sola instancia (está documentado en `.env.example`). |
| M-05, S-15, R-03, Q-04 | ⏳ | Mejoras no urgentes: cola por sala, comprobación extra de imágenes, compresión (VERIFICAR si Render ya comprime) y repaso ortográfico completo. |
| O-01 / O-03 | 👤 | Mover la clave privada de las OTA a CI y aplicar la regla de usar las OTA solo para correcciones. |
| O-02 | ✅ | Las OTA pueden exigir una versión nativa mínima (`HAB_OTA_MIN_NATIVE_BUILD`). |
| R-01 | ✅ 👤 | La app reintenta las lecturas y muestra «Despertando el servidor…». 👤 Pasar a un plan de pago antes de la revisión. |
| R-02 | ✅ | `.env.example` con todas las variables. |
| MV-01 … MV-04 | ✅ 👤 | Permisos de cámara y fotos en iOS, manifiesto de privacidad, cifrado exento, arm64 y `allowBackup=false`. 👤 Probar «Hacer foto» en un iPhone real y revisar el informe de privacidad de Xcode. |
| MV-05 | 👤 | Dominio propio (D-6). |
| Q-01 / Q-02 | ✅ | Servidores antiguos eliminados y motores agrupados en `platform/engines/`. `robots.txt`, `sitemap.xml` y enlaces canónicos. |
| Q-03 | 🟡 | Las versiones se pasan como entradas de los workflows de release. 👤 Decidir la numeración de la primera versión pública. |
| T-01 / T-12 | ✅ 👤 | Firma de release y workflows `android-release.yml` (AAB) e `ios-release.yml` (subida a App Store Connect). 👤 Crear las claves y los secretos, y comprobar la versión de Xcode del runner (VERIFICAR). |
| T-10 / T-11 | ✅ 👤 | Sign in with Apple, con revocación del acceso al borrar la cuenta (`test/apple.test.mjs`). 👤 Darlo de alta en Apple Developer. |
| T-03, T-04, T-13 … T-15, T-30 | 👤 | Formularios de las tiendas, prueba cerrada, clasificación por edad, notas para la revisión, estado de comerciante y material gráfico. Respuestas y textos de borrador en `CHECKLIST_TIENDAS.md`. |

### Al desplegar esta rama

- **Migración automática:** al arrancar, el servidor pasa las salas, partidas y avisos guardados con los ids antiguos (`hdp`, `virus`, `dobble`, `mind`) a los nuevos. No hay que hacer nada a mano.
- **Compatibilidad:** las invitaciones y los enlaces antiguos redirigen, y las apps instaladas que aún no se han actualizado siguen conectándose por los namespaces antiguos.
- **Variables nuevas** (todas opcionales, con valores por defecto seguros):
  - `HAB_MIN_AGE`, `HAB_ADMIN_PROFILES`, `HAB_INACTIVE_DAYS` y `HAB_APP_ADULT_CONTENT`.
  - Las de Sign in with Apple: `APPLE_SIGNIN_SERVICE_ID`, `APPLE_SIGNIN_KEY_ID` y `APPLE_SIGNIN_KEY`.
  - `HAB_OTA_MIN_NATIVE_BUILD`.
- **Comando de build en Render:** sin cambios (`npm ci && npm run build`). Si quieres generar los archivos de enlaces de las apps, añade `npm run links:prepare`.

---

## 1. Legal (España/UE)

### 1.1 Marcas y propiedad intelectual

#### L-01 🔴 Nombres de juegos comerciales en todo el producto · 🤖 + 👤 ⚖️

**Qué pasa.** Cuatro juegos usan el nombre de un juego comercial existente:

| Nombre en la app | Juego original (editor, VERIFICAR) | Ruta / id interno |
| :-- | :-- | :-- |
| HDP | Juego de cartas de humor adulto «HDP» (editor: VERIFICAR) | `/hdp`, id `hdp` |
| Virus! | Virus! (Tranjis Games, España) | `/virus`, id `virus` |
| Dobble | Dobble / Spot It! (Asmodee/Zygomatic) | `/dobble`, id `dobble` |
| The Mind | The Mind (Nürnberger-Spielkarten-Verlag) | `/mind`, id `mind` |

**Dónde aparece** (inventario completo de nombres visibles):

- **Lobby:**
  - `src/lobby/index.html:58`, `61`, `69` (HDP); `96` (Virus!); `122` (Dobble); `134-135` («THE MIND» dibujado en las cartas); `142` (The Mind).
  - `src/lobby/app.js:52-53` (títulos y símbolos).
- **Títulos del servidor y de las notificaciones push:** `platform/games.js:20`.
  - Estos títulos acaban en textos guardados en la tabla `notifications`, del tipo «Ha empezado tu partida de Virus!».
- **Puente móvil:** `src/bridge.js:79` (títulos), `src/bridge.js:26` (expresión regular de rutas) y `src/bridge.js:53` (claves `hdp-session`, `virus-session`…).
- **Textos para compartir:** `src/mobile-utils.js:49-52`.
- **Páginas de cada juego:** `src/hdp/index.html:7` (título), `src/virus/index.html`, `src/dobble/index.html` y `src/mind/index.html` (línea 1, minificadas).
- **Traducciones** (`src/i18n/ui.json`, en es/ca/en):
  - Títulos de página: líneas `95`, `161` y `240`.
  - Textos para compartir: líneas `1179-1185`.
- **Service worker:** `src/sw.js:1` (rutas de invitación).
- **Invitaciones:**
  - `link-site/invite-hdp.html`, `invite-virus.html`, `invite-dobble.html` e `invite-mind.html`. Son copias antiguas: hoy se sirven las que genera `scripts/build.mjs:129`.
  - `link-site/invite-config.js` y `src/config.js:1-17`.
- **Imágenes de vista previa:** `link-site/previews/{hdp,virus,dobble,mind}.png` (el nombre va dibujado en la imagen).
- **README e ilustraciones:**
  - `README.md` (tabla de juegos y enlaces) y `docs/readme/{hdp,virus,dobble,the-mind}.svg`.
  - Los READMEs de `server/` y `servers/*`.
- **Carpetas:** `server/` (HDP), `servers/virus`, `servers/dobble`, `servers/mind`, `src/hdp`, `src/virus`, `src/dobble` y `src/mind`.
- **Nombres de paquete:** `server/package.json` (`hdp-online`), `servers/*/package.json` (`virus-online`, `dobble-online`, `the-mind-online`).
- **Despliegues antiguos en Render** con la marca en el dominio:
  - `hdp-online`, `virus-online-3hni`, `dobble-online-wb3s` y `the-mind-9y2n` (`.onrender.com`).
  - Están referenciados en `src/config.js:2-5` y se usan con `?legacy=1` (`src/bridge.js:29-31`).
- **Fuera del repo** (👤): la descripción de las tiendas cuando se redacte, el repositorio público de GitHub y esos servicios antiguos de Render.

**Por qué importa.** Usar la marca de otro para identificar un producto que compite con él, y encima con anuncios, puede ser una infracción de marca (Ley 17/2001 de Marcas y Reglamento de la Marca de la UE). Los avisos tipo «adaptación no oficial» no la evitan. Además, Apple (guideline 5.2) y Google (política de propiedad intelectual) retiran apps por esto, y el titular puede pedir la retirada directamente a la tienda. ⚖️

**Solución.**

- 🤖 Renombrar con el plan de `L-03`.
- 👤 Elegir los nombres nuevos (ver [Decisión D-1](#d-1-nombres-nuevos-para-los-cuatro-juegos)) y comprobar en [TMview](https://www.tmdn.org/tmview/) que no estén registrados en las clases 9, 28 y 41.
- 👤 Borrar los servicios antiguos de Render y retocar la descripción del repositorio de GitHub.

#### L-02 🔴 Contenido copiado, no solo el nombre · 🤖 + 👤 ⚖️

Las mecánicas de un juego no están protegidas por derechos de autor, pero los textos, las ilustraciones y la «imagen» concreta sí pueden estarlo. He revisado juego a juego:

- **Virus!** 🔴. Las cinco cartas de tratamiento usan los nombres exactos del juego comercial: «Trasplante», «Ladrón de órganos», «Contagio», «Guante de látex» y «Error médico» (`src/virus/app.js:4-7`, ids en `servers/virus/game.js` y símbolos en `src/virus/organs.svg`). También coinciden los cuatro colores de órgano más el comodín. Y `servers/virus/README.md:8` enlaza al reglamento oficial de Tranjis.
  - Solución: 🤖 renombrar los tratamientos (propuestas en D-1) y quitar el enlace al reglamento oficial.
  - Los dibujos de los órganos parecen propios: iconos sencillos hechos en SVG.
- **The Mind** 🟠. Las cartas dibujan el texto «THE MIND» (`src/lobby/index.html:134-135` y `link-site/previews/mind.png`).
  - Las reglas (niveles, vidas, «estrellas») son la mecánica del original. El arte es propio.
  - Solución: 🤖 quitar el nombre del dibujo al renombrar.
- **Dobble** 🟡. Los símbolos son emojis del sistema y la carta redonda es genérica; no veo arte copiado.
  - VERIFICAR con qué fuente de emojis se generaron las vistas previas `link-site/previews/dobble.png` y `lobby.png`. Parecen Noto Color Emoji (licencia OFL/Apache, uso comercial permitido); si fueran los emojis de Apple, no se podrían usar en imágenes de marketing.
- **HDP** 🟠. He leído una muestra de 65 de las 917 cartas y parecen originales: no son traducciones evidentes de Cards Against Humanity ni de HDP. El formato de cartas blancas y negras es común al género.
  - 👤 VERIFICAR que ninguna carta de `server/cards.json` se haya copiado del juego comercial. Solo tú sabes de dónde salieron.
- **Espectro 7** 🟠 ⚖️. El mazo de 96 cartas es el de **Flip 7** (The Op, 2024) más dos «Ecos», con las mismas reglas (`src/table/catalog.js:15-28`):
  - Un 0 y n copias de cada número n del 1 al 12.
  - Tres cartas de cada una de las tres acciones (congelar, robar tres, segunda oportunidad).
  - Modificadores del +2 al +10 y ×2.
  - 15 puntos extra por siete números distintos y partida a 200.

  Las mecánicas son libres, pero un clon casi exacto con un nombre parecido («… 7») puede verse como imitación desleal (art. 11 de la Ley de Competencia Desleal). Propuesta en D-3.
- **Tótem Relámpago** 🟡 (mecánica tipo Jungle Speed), **Tripulación Chispa** 🟡 (mezcla de Diamant y Exploding Kittens), **Clave Cero** (tipo Just One/Tabú), **Órbita** (tipo Wavelength), **Motitas**, **Codicia**, **Fake News** (tipo Balderdash/Fibbage) y **Alto el Lápiz** (Stop/Scattergories, genérico).
  - Nombres y textos propios, y arte propio (SVG y CSS). No veo problema.
  - Solo un matiz: «Tripulación» recuerda a *La Tripulación*, el nombre en España de *The Crew* (Devir), aunque es un juego distinto. Riesgo bajo. ⚖️
- **Fake News.** Los titulares están redactados con palabras propias y citan la fuente (Wikipedia, NASA, Guinness). Correcto.
- **Bite Party** 🟡 ⚖️:
  - «Precio justo» recuerda al formato de TV *El Precio Justo*, que es una marca. Conviene llamarlo, por ejemplo, «¿Cuánto cuesta?».
  - «5 segundos» se parece a *5 Second Rule*. Es una expresión genérica, pero VERIFICAR.
  - En «¿Quién soy?» (`platform/bite-party/challenge-cards.js:269`) se usan nombres de personas reales vivas (Shakira, Messi, Rosalía…) y de personajes con dueño (Darth Vader, Harry Potter, Mario Bros, Bob Esponja, Marge Simpson…). Usar solo el nombre en un juego de adivinar es habitual y de bajo riesgo, pero no hay que añadir imágenes de esos personajes.

#### L-03 🔴 Plan de renombrado sin romper nada · 🤖

Renombrar no es solo cambiar textos. Los ids `hdp`, `virus`, `dobble` y `mind` están grabados en sitios que ya tienen datos de usuarios. Propongo usar **ids nuevos** y mantener los antiguos como alias durante una temporada:

1. **Un único mapa `legacyGameIds`** (por ejemplo, `{ virus: 'nuevo-id', … }`), compartido por el servidor y el cliente.
2. **Servidor** (`platform/server.js`):
   - Redirecciones 301 de `/virus/*`, `/invite-virus.html` (conservando `?room=`) y `/hdp/categories` a las rutas nuevas.
   - Alias de los namespaces de Socket.IO antiguos (`/virus`…) hacia el juego nuevo, para que las apps instaladas que aún no se han actualizado por OTA sigan funcionando.
3. **Base de datos:** una migración idempotente al arrancar.
   - Actualiza `rooms.game` (salas guardadas), `matches.game` (estadísticas del perfil), `notifications.game` y los textos de `notifications`, que contienen el nombre viejo.
   - Como la escritura de salas está protegida por `room_writer`, la migración debe ejecutarse justo después de `claimRoomWriter()`.
4. **Navegador:** al cargar, se migran las claves de `localStorage`:
   - `hab:<origen>:rooms:virus` → `rooms:<nuevo>`.
   - `virus-session` → `<nuevo>-session` (`src/bridge.js:53`).
   - La de Alto el Lápiz se llama `altoSession`; si no cambia, no hay que tocarla.
5. **Enlaces profundos.** Mientras haya apps instaladas con la versión antigua, las rutas viejas se quedan además de las nuevas en:
   - El `intent-filter` (`scripts/native.mjs:36` lo genera).
   - `apple-app-site-association` (`scripts/links.mjs:7`).
   - `parseDeepLink`.

   Si una ruta solo redirige, Android/iOS no abren la app, porque la verificación se hace sobre la ruta original.
6. **Service worker** (`src/sw.js:1`): aceptar las rutas viejas y nuevas en la expresión regular.
7. **Carpetas:** `git mv` de `src/<id>` y de los motores de juego. Aprovechando, se pueden sacar `servers/*/game.js` y `server/game.js` a `platform/games/` y borrar los servidores independientes antiguos (`Q-01`).
8. **Recursos:** regenerar `link-site/previews/*.png` con `scripts/showcase-art.mjs` y los SVG del README.
9. **Tests:** comprobar las redirecciones, la migración de la base de datos (una sala guardada con el id viejo sigue funcionando) y los alias de socket.

#### L-04 🟠 Inventario de licencias de dependencias y recursos · 🤖

- **Dependencias de producción** (169 paquetes en la raíz):
  - 112 MIT, 12 ISC, 6 Apache-2.0, 3 BSD-3-Clause y 1 0BSD.
  - `web-push`: MPL-2.0.
  - `libvips`, dentro de sharp: LGPL-3.0.

  Todas permiten uso comercial. Las dos con copyleft (MPL y LGPL) solo se ejecutan en el servidor y no se distribuyen a los usuarios, así que no imponen obligaciones extra. `@capawesome/capacitor-live-update` es MIT.
- **Fuentes:**
  - DM Sans y Space Grotesk: SIL OFL 1.1, uso comercial permitido. Ahora se cargan desde Google (`L-31`).
  - Las demás páginas piden «Space Grotesk» pero no la cargan, así que se ven con la fuente del sistema. 🟡
- **Sonidos:** se generan con Web Audio (`src/feedback.js`). No hay archivos de audio de terceros.
- **Imágenes e iconos:** SVG y CSS hechos a mano, más las vistas previas PNG generadas por `scripts/showcase-art.mjs` (VERIFICAR la fuente de emojis, ver `L-02`).
- **Solución:** 🤖 generar `LICENCIAS_TERCEROS.md` en la fase 2 (es uno de los entregables).

### 1.2 Páginas legales y aceptación

#### L-10 🔴 No existe ninguna página legal · 🤖 + 👤 ⚖️

**Qué pasa.** No hay aviso legal, política de privacidad, términos ni política de cookies. El lobby ni siquiera tiene pie de página (`src/lobby/index.html` tiene 200 líneas y ningún `<footer>`). `/privacidad.html`, `/legal.html`, `robots.txt` y `sitemap.xml` devuelven 404 (comprobado en local).

**Por qué importa:**

- La LSSI-CE (art. 10) obliga a identificar al titular: nombre, NIF, domicilio y correo.
- El RGPD (arts. 13 y 14) obliga a informar antes de recoger datos.
- Google Play y App Store exigen una URL de privacidad.
- Google Play exige además que los usuarios acepten unos términos antes de publicar contenido.

**Solución:**

- 🤖 Crear `aviso-legal.html`, `privacidad.html`, `terminos.html`, `cookies.html` y `borrar-cuenta.html` en la web.
  - Se empaquetan también en la app y se enlazan desde el lobby (pie de página), el registro (email, Google y perfil sin correo) y Ajustes.
  - Los datos personales irán con marcadores: `[TITULAR]`, `[NIF]`, `[DIRECCIÓN]`, `[EMAIL]`.
  - La política de privacidad se redactará a partir de lo que guarda de verdad la base de datos (inventario en `L-20`).
- 👤 Rellenar los marcadores. ⚖️ Que lo revise un abogado, sobre todo la limitación de responsabilidad, la ley aplicable, la edad mínima y los plazos de conservación.

#### L-11 🔴 El registro no pide aceptar nada · 🤖

**Qué pasa.** Hay tres formas de crear cuenta y ninguna enseña los términos ni la privacidad:

- Con correo: `src/lobby/app.js:364-365` → `POST /api/profile`.
- Perfil sin correo: `src/lobby/app.js:366-367`, que también crea una cuenta en el servidor con nombre y @usuario.
- Con Google: paso `username`, `platform/google-auth.js:90`.

**Solución:**

- 🤖 Añadir una casilla obligatoria, sin marcar por defecto, en los tres flujos.
- 🤖 El servidor rechaza el alta sin ella y guarda la versión de los términos aceptada y la fecha en una tabla `consents`.
- 🤖 Si cambian los términos, se vuelve a pedir la aceptación al entrar.
- 🤖 Tests.

### 1.3 Protección de datos (RGPD/LOPDGDD)

#### L-20 🔴 No se puede borrar la cuenta · 🤖

**Qué pasa.** No hay ningún endpoint ni botón para borrar la cuenta (`platform/server.js:146-321`; `platform/store.js` no tiene ninguna función de borrado). Lo único que hay es «Cerrar sesión» (`src/lobby/app.js:523-540`).

**Por qué importa:**

- Es el derecho de supresión del art. 17 del RGPD.
- Google Play exige borrado dentro de la app y también una página web para pedirlo.
- Apple (5.1.1(v)) exige poder iniciar el borrado desde la app y no acepta una simple desactivación.

**Qué guarda el servidor por persona** (19 tablas, `platform/store.js:13-87`), con el plazo que propongo para la política:

| Tabla | Qué contiene | Plazo propuesto (👤 decide ⚖️) |
| :-- | :-- | :-- |
| `profiles` | id, hash del token, nombre visible, avatar | Mientras exista la cuenta; perfiles inactivos: ver `L-22` |
| `profile_handles` | @usuario | Igual |
| `profile_credentials` | correo y hash scrypt de la contraseña | Igual |
| `google_accounts` | identificador de Google (`sub`) y correo | Igual |
| `google_flows` | estado temporal de OAuth | 10 min (ya se purga) |
| `profile_photos` | foto WebP de 192 px | Mientras exista la cuenta |
| `profile_devices` | hash del token de cada dispositivo | **Nunca caduca** (`L-23`) |
| `profile_links` | código para vincular dispositivo | 10 min (ya se purga) |
| `friends` | amistades (en las dos direcciones) | Mientras exista la cuenta |
| `friend_requests` | solicitudes enviadas y recibidas | **Nunca caducan**; propuesta: 90 días |
| `tournaments` y `members` | torneos y participantes (desactivados en producción, `platform/server.js:33`) | Mientras exista la cuenta |
| `matches`, `results` y `closed_results` | historial de partidas y estadísticas | Mientras exista la cuenta; al borrarla, eliminar sus filas |
| `notifications` | avisos (con nombres de otras personas en el texto) | 30 días (ya se purga); las invitaciones, hasta que caduca la sala |
| `subscriptions` | token push (FCM/APNs) o suscripción Web Push, más el idioma | Hasta darse de baja o que el servicio lo invalide |
| `rooms` | estado de cada sala: nicks, respuestas, cartas personalizadas, id de perfil | 48 h sin actividad (ya se purga) |
| `room_writer` | dato técnico, sin datos personales | — |

A eso se suma:

- **IP:** solo en memoria, para el límite de peticiones; no se guarda. Render conserva sus propios registros (VERIFICAR el plazo).
- **Navegador:** `localStorage` y `sessionStorage` (ver `L-30`).

**Solución:**

- 🤖 `DELETE /api/profile` con confirmación (volver a escribir el @usuario o la contraseña). En un solo lote se borra todo lo de la tabla anterior:
  - Amistades y solicitudes en los dos sentidos.
  - Invitaciones que esa persona envió a otras: el `key` de la notificación contiene su id (`platform/rooms.js:312`).
  - Membresías de torneos; los torneos que organizaba se borran o se cierran.
  - Resultados, foto, dispositivos, cuenta de Google, credenciales y suscripciones push.
- 🤖 En memoria: sacar a esa persona de sus salas activas y desconectar sus sockets.
- 🤖 Las partidas (`matches`) se conservan sin sus filas de resultados, así que quedan anónimas.
- 🤖 Botón en Perfil → Cuenta y página web `borrar-cuenta.html`, que lleva a la app o a la web con sesión iniciada; para quien ya no la tenga, explica cómo pedirlo por correo a `[EMAIL]`.
- 🤖 Tests que comprueben, tabla por tabla, que no queda nada.
- **Ojo:** en local SQLite activa las claves foráneas (`platform/store.js:162`), pero con Turso no se ejecuta ese `PRAGMA`, así que en producción probablemente no se aplican (VERIFICAR). El borrado tiene que limpiar cada tabla de forma explícita, sin depender de `ON DELETE CASCADE`.

#### L-21 🔴 No se pueden descargar los datos · 🤖

Faltan el derecho de acceso y el de portabilidad (arts. 15 y 20 del RGPD).

- 🤖 `GET /api/profile/export` devuelve un JSON descargable con todo lo de `L-20` (sin hashes ni tokens), más un botón «Descargar mis datos» en Ajustes.
- 🤖 Tests.

#### L-22 🟠 No se registra la última actividad, así que no se pueden aplicar plazos · 🤖 ⚖️

`profiles` no guarda la fecha de alta ni la de última actividad (`platform/store.js:20-22`). Sin eso no se puede cumplir un plazo como «borramos los perfiles sin correo inactivos durante 12 meses» (principio de limitación del plazo de conservación, art. 5.1.e).

- 🤖 Añadir `created` y `last_seen` y una purga periódica.
- 👤 Decidir el plazo ⚖️.

#### L-23 🟡 Las sesiones de los dispositivos no caducan · 🤖

Los tokens de `profile_devices` no caducan nunca, no se ven en ninguna lista y no hay «cerrar sesión en todos los dispositivos».

- 🤖 Guardar la fecha de último uso, caducar a los N meses y añadir un botón para cerrar todas las sesiones.

#### L-24 🟠 No hay forma de recuperar la contraseña · 🤖 + 👤

No hay «¿Olvidaste tu contraseña?» ni opción de cambiarla, y el proyecto no tiene forma de enviar correos. Quien olvide la contraseña pierde la cuenta, salvo que tenga otro dispositivo vinculado.

- 👤 Elegir un proveedor de correo (Resend, Brevo, SES…; ojo: sería otro encargado del tratamiento que añadir a la política).
- 🤖 Implementar el flujo con enlace de un solo uso.

### 1.4 Cookies, almacenamiento local y anuncios

#### L-30 🟡 Almacenamiento local · 🤖 ⚖️

**Qué se guarda en el navegador:**

- `hab:<origen>:profile`: token de sesión y datos del perfil.
- `hab:<origen>:rooms:<juego>`: hasta 15 salas guardadas (`src/platform-client.js:7-12`, `40-48`).
- `<juego>-session`: `src/bridge.js:53`.
- `hab:language`: idioma.
- Estado de los avisos push.
- En `sessionStorage`, `hab-started`, `hab-launch-url` y `hab:reopen-settings`.

**Por qué importa.** Todo esto es técnico y necesario para el servicio que pide el usuario, así que no necesita consentimiento (art. 22.2 LSSI). Aun así hay que explicarlo en la política de cookies. ⚖️

**Solución:**

- 🤖 Política de cookies con esta tabla. No hace falta banner mientras no haya anuncios ni analítica.

#### L-31 🟠 Google Fonts se carga desde los servidores de Google · 🤖

- `src/hdp/index.html:8-10`.
- `server/public/index.html:8-10`: código antiguo, ver `Q-01`.

Cada visita envía la IP del usuario a Google sin consentimiento. Un tribunal de Múnich multó por ello en 2022 (LG München, 3 O 17493/20).

- 🤖 Descargar DM Sans y Space Grotesk (OFL), servirlas en local con `@font-face` y quitar los `preconnect`.
- 🤖 Aprovechar para cargar Space Grotesk también en las páginas que ya la piden sin cargarla.

#### L-32 🟠 Anuncios en la web: AdSense y consentimiento · 🤖 + 👤

**Qué pasa.** Hoy solo están la meta de verificación (`src/lobby/index.html:7`) y `ads.txt` (`src/lobby/ads.txt`). No se carga ningún script de anuncios, así que **ahora mismo no hay problema**.

**Cuando se añadan anuncios:**

- **CMP certificada.** Para anuncios personalizados en el EEE, Reino Unido y Suiza, Google exige una CMP certificada que integre el TCF de IAB. El mensaje «Normativa europea» de *Privacidad y mensajes* de AdSense lo está ([AdSense Help 13554116](https://support.google.com/adsense/answer/13554116?hl=en)).
- **Rechazar igual de fácil que aceptar.** La guía de cookies de la AEPD exige un botón de rechazar al mismo nivel que el de aceptar en la primera capa. 👤 En el panel de AdSense hay que activar el botón «No consentir».
- 🤖 El script `adsbygoogle.js` no se carga hasta que la CMP comunica la decisión del usuario.
- 🤖 Enlace «Preferencias de privacidad» en el pie de página para cambiar la elección cuando se quiera.
- **Menores.** La DSA (art. 28) prohíbe los anuncios basados en perfiles a menores cuando la plataforma sabe que lo son. Si se admiten usuarios de 14 a 17 años (ver D-4), a esas cuentas hay que servirles anuncios no personalizados. ⚖️
- Las páginas legales y la política se actualizarán entonces para incluir a Google como responsable de los anuncios.

### 1.5 Edad y contenido

#### L-40 🔴 No hay moderación · 🤖 + 👤

**Qué pasa:**

- **No se puede reportar** ni a un jugador ni un contenido.
- **No se puede bloquear.** Hoy, cualquiera que tenga tu @usuario o tu código puede mandarte solicitudes de amistad (`platform/store.js:439-459`); y cualquier amigo te puede invitar (`platform/rooms.js:302-320`).
- **El anfitrión solo puede liberar la plaza de alguien desconectado** tras 90 s (`platform/rooms.js:327-338`); no puede expulsar a alguien conectado.
- **No hay filtro de palabras.** Los nicks de sala solo se recortan (`platform/games.js:57-60`) y el nombre de perfil, a 36 caracteres (`platform/store.js:311-312`).
- **Textos libres que se ven por otras personas:**
  - Nicks, nombre de perfil y @usuario.
  - Nombres de torneo (`store.js:483-485`, desactivados en producción).
  - Cartas personalizadas de HDP (`server/game.js:36`).
  - Categorías propias de Alto el Lápiz.
  - Respuestas de Alto el Lápiz y de Fake News, pistas escritas de Clave Cero y Órbita.
  - En Bite Party: confesiones, pies de meme, «Dos verdades y una mentira» y preguntas de «¿Quién soy?».
- **Fotos de perfil:** las ven amigos y jugadores de la sala sin ninguna revisión. Además son públicas para quien conozca el id y la versión (`platform/server.js:101-106`; la versión es un UUID, así que no se pueden adivinar).

**Por qué importa:**

- Apple (guideline 1.2) exige un filtro, un mecanismo de reporte con respuesta rápida y bloqueo de usuarios abusivos. Su actualización de diciembre de 2026 incluye expresamente las imágenes íntimas no consentidas, también las generadas con IA: una foto de perfil es justo ese riesgo.
- Google Play exige reportar y bloquear, y que los usuarios acepten unos términos antes de publicar.

**Solución (🤖):**

- **Reportes:**
  - Tabla `reports`: quién reporta, a quién, contexto (juego, sala, tipo), copia del texto o de la foto en el momento del reporte, fecha y estado.
  - Botón «Reportar» en la lista de jugadores de cada sala, en los perfiles de amigos y en las solicitudes.
- **Bloqueo:**
  - Tabla `blocks`. Bloquear corta la amistad, impide solicitudes e invitaciones en los dos sentidos y oculta a esa persona en la búsqueda.
  - Al unirse a una sala donde está alguien bloqueado se avisa o se impide la entrada.
  - Solo se puede aplicar entre perfiles: con jugadores sin perfil no hay forma de saber quién es quién.
- **Expulsar:** nueva acción del anfitrión para todos los juegos (`kick`), con lista de expulsados por sala para que no puedan volver con el mismo perfil o token.
- **Filtro:**
  - Módulo común `platform/moderation.js` que normaliza el texto (minúsculas, sin tildes, sin trucos tipo `h0l4`) y aplica listas en es, ca y en.
  - **Rechaza** insultos y discurso de odio en nicks, @usuario, nombres de perfil y de torneo.
  - **Enmascara** (`***`) en los textos de partida.
  - En HDP se permite el lenguaje malsonante, pero no el discurso de odio.
- **Fotos:**
  - Se pueden reportar. El administrador las elimina y puede impedir que esa cuenta suba más.
  - Opcional (D-5): que solo se vean las fotos de los amigos.
- **Revisión:**
  - Página `/admin/reportes` protegida (perfiles administradores en la variable `HAB_ADMIN_PROFILES`) para ver los reportes y actuar: descartar, quitar foto, reiniciar nombre o suspender cuenta (`profiles.suspended`).
  - Aviso push al administrador cuando llega un reporte.
- **Tests** de cada pieza.

**👤 Lo que te toca a ti:** comprometerte a revisar los reportes en menos de 24 h (lo que suelen pedir los revisores de Apple) y poner un correo de contacto para abusos.

#### L-41 🔴 HDP y el modo picante solo llevan la etiqueta +18 · 🤖

**Qué pasa.** Las únicas señales son textos: `src/lobby/index.html:67`, `src/hdp/index.html:46` y la opción «Picante +18» en `src/bite-party/app.js:178`. Nadie confirma su edad.

**Contenido real** (muestra leída): humor negro sobre muerte y funerales y humor de ligoteo. No hay nada sexualmente explícito; el modo picante de Bite Party es coqueteo suave.

**Solución:**

- 🤖 Pantalla de confirmación de edad la primera vez que se entra en HDP o se activa el modo picante.
  - Se guarda en el perfil (servidor) y, si no hay perfil, en `localStorage`.
  - El servidor rechaza crear una sala de HDP o activar el modo picante sin esa confirmación.
- 🤖 En la versión de tienda, lo que se decida en D-2.

#### L-42 🔴 No hay edad mínima al registrarse · 🤖 ⚖️

**Qué pasa.** Ningún flujo de registro pregunta la edad.

**Por qué importa.** En España, los menores de 14 años necesitan el consentimiento de sus padres (art. 7 LOPDGDD). El Proyecto de Ley Orgánica de protección de menores en entornos digitales lo sube a 16; estaba en el Congreso en 2025. VERIFICAR si ya está en vigor.

**Solución:**

- 🤖 Pregunta de edad en el registro: «Tengo 16 años o más» o, si decides 14, un selector de rango (ver D-4).
- 🤖 Si no se cumple la edad, no se crea la cuenta y se explica por qué.
- 🤖 Se guarda junto al consentimiento.
- 🤖 Los términos dirán que la edad mínima es esa.

#### L-43 🟡 Accesibilidad · 🤖

**Lo que hay que mejorar:**

- Zoom bloqueado (`maximum-scale=1, user-scalable=no`) en 6 páginas: `src/lobby/index.html:5`, `src/hdp/index.html`, `src/virus/index.html`, `src/dobble/index.html`, `src/mind/index.html` y `src/stop/index.html`. Incumple el criterio WCAG 1.4.4.
- 🤖 Quitarlo. Para evitar el zoom accidental en iOS al tocar un campo, basta con que los campos tengan 16 px de letra.

**Lo que ya está bien:**

- Las etiquetas `aria-label`.
- El foco visible (`:focus-visible` en 12 hojas de estilo).
- El respeto a `prefers-reduced-motion` (17 archivos).
- El atributo `alt` en todas las `<img>`.

**Pendiente de revisar en la fase 2:** el contraste de los textos pequeños sobre fondo oscuro, con una herramienta automática (axe-core en Playwright), y la navegación con teclado dentro de las partidas.

---

## 2. Bugs, seguridad y calidad

### 2.1 Tests y dependencias

#### S-01 ✅ `npm test`

Pasa entero: 175/175. No hay nada que arreglar. En la fase 2 se añadirán tests de borrado, exportación, reportes, bloqueo, consentimiento y renombrado.

#### S-02 🟡 `npm audit` · 🤖

**Resultados por paquete:**

- **Raíz:**
  - `tar` (alta), que llega a través de `@capacitor/cli`, una herramienta de desarrollo.
  - `fflate ≤ 0.8.2` (moderada), que solo se usa en `scripts/mobile-update.mjs` y en un test.

  Ninguna de las dos se ejecuta en el servidor ni en la app.
- **`servers/stop`:** fija `express 4.21.2` y `socket.io 4.8.1` (3 altas y 1 moderada: body-parser, path-to-regexp y qs). Pero ese servidor no se despliega: la plataforma usa el Express de la raíz.
- **`server/`, `servers/virus`, `servers/dobble` y `servers/mind`:** 0 vulnerabilidades. Ninguno de estos subpaquetes tiene `package-lock.json`, así que los he auditado generando uno temporal fuera del repositorio.

**Solución:**

- 🤖 Actualizar `@capacitor/cli` y `fflate`.
- 🤖 Eliminar los servidores antiguos (`Q-01`), con lo que desaparecen sus `package.json`.

#### S-03 ✅ Secretos

No hay ninguno versionado ni en el historial. `.gitignore` excluye `google-services.json`, los keystores y `data/`.

### 2.2 Multijugador

#### M-01 🟠 Se puede llenar el servidor creando salas · 🤖

**Qué pasa.** El límite de acciones es por socket (`platform/rooms.js:224-237`) y hay un tope global de 1 000 salas por juego (`platform/rooms.js:254`). Quien abra muchos sockets puede crear 1 000 salas de un juego en segundos. A partir de ahí nadie puede crear salas («Servidor ocupado») hasta que caduquen, a las 48 h. Las salas vacías no caducan antes.

**Solución:**

- 🤖 Limitar la creación de salas por IP y por perfil (por ejemplo, 10 cada 10 min).
- 🤖 Limitar las conexiones de socket por IP.
- 🤖 Caducar mucho antes (por ejemplo, 30 min) las salas en el lobby que nunca han empezado y no tienen a nadie conectado.

#### M-02 🟡 El anfitrión no puede expulsar · 🤖

Se cubre en `L-40`.

#### M-03 🟡 Virus! empieza con jugadores desconectados · 🤖

Su acción `start` (`platform/games.js:255-258`) no exige que todos estén conectados, a diferencia del resto de juegos.

- 🤖 Añadir la misma comprobación que en los demás.

#### M-04 🟠 Solo puede haber una instancia del servidor · 👤 + 🤖

**Actualización (19/12/2026).** Resuelto en el código. `platform/lease.js` da el turno de dirigir las salas a un solo proceso y `platform/front.js` hace que los demás le reenvíen todo su tráfico (por la red interna o, si el hosting los aísla, por `HAB_PUBLIC_ORIGIN`). En un despliegue el servidor nuevo espera, el antiguo guarda y cede el turno, y las partidas continúan. `/health` responde `standby: true` en los que esperan.

**Qué pasa.** El candado `room_writer` (`platform/store.js:204-210`, `239-243`) está bien pensado para los despliegues de Render: la instancia nueva reclama la escritura, la antigua falla en su siguiente guardado y se apaga. Pero si se escala a **dos instancias**, cada una tumbaría a la otra en bucle. Además, las salas viven en la memoria de cada proceso.

**Solución:**

- 👤 Mantener Render con **una sola instancia** (sin autoescalado).
- 🤖 Documentarlo en el README y registrar un aviso claro si se detecta el «ping-pong».

#### M-05 🟡 Rendimiento: una cola por juego · 🤖

Cada acción espera a que se escriba en Turso antes de procesar la siguiente **de cualquier sala del mismo juego** (`platform/rooms.js:29-33`, `290`, `352`). Con unos 30-60 ms por escritura en remoto, todas las salas de Dobble juntas rondan las 20-30 acciones por segundo. Ahora sobra; con muchas salas simultáneas se notaría.

- 🤖 A medio plazo, una cola por sala en lugar de por juego. No es urgente.

**Actualización (19/12/2026).** Las jugadas ya no esperan a la base de datos: la partida avanza en memoria y `platform/room-writer.js` guarda cada sala en segundo plano, en orden y con reintentos. Un fallo de Turso solo aplaza el guardado de esa sala; el proceso se cierra únicamente si otro servidor reclama las salas (M-04). A cambio, una caída brusca del proceso puede perder como máximo el último medio segundo de juego más lo que la base de datos llevara sin responder. `/health` muestra `delayedSaves` con las salas pendientes de guardar.

#### M-06 ✅ Reconexión, salida del anfitrión, salas huérfanas, códigos duplicados

Todo está resuelto:

- **Reconexión y salida:** plaza reservada 90 s y relevo del anfitrión. En The Mind se pausa la partida si alguien se desconecta.
- **Salas huérfanas:** caducan a las 48 h.
- **Códigos:** 32⁶ ≈ 1 070 millones, con comprobación de duplicados (`platform/games.js:24-30`).
- **Número de jugadores:** límites aplicados en cada juego.

### 2.3 Seguridad

#### S-10 🟠 Límites de peticiones: existen, pero tienen huecos · 🤖 + 👤

**Hay más límites de los que parece.** En la petición de revisión se daba por hecho que no había ninguno, pero existen:

- Un límite general de 180 peticiones por minuto e IP en `/api` (`platform/server.js:79-97`).
- Otro de 16 intentos cada 15 min e IP (`platform/server.js:118-127`) para registro, login, vinculación y el inicio de Google.

**Los huecos:**

1. **Proxy de Render.** Solo se lee la IP real del usuario si existe la variable `HAB_TRUST_PROXY=1` (`platform/server.js:41`). Si no está puesta en Render, todos los usuarios comparten la IP del proxy y, por tanto, el mismo cupo.
   - Eso puede bloquear a gente legítima en horas punta y no frena a un atacante concreto.
   - 👤 VERIFICAR en Render → Environment.
2. **Rutas sin límite propio:** subir foto (`server.js:176`), solicitudes de amistad (`215`), búsqueda de @usuarios (`210`), `auth/google/complete` (`132`), suscripciones push y la creación de salas por socket (`M-01`).
3. **Contadores en memoria:** se reinician con cada despliegue y no se comparten (aceptable con una sola instancia).

**Solución:**

- 🤖 Límites específicos: fotos (5/h), solicitudes de amistad (20/h), búsquedas (60/h), salas (`M-01`), por IP **y** por perfil.
- 🤖 Avisar en el log al arrancar si `HAB_TRUST_PROXY` no está puesta y el servidor detecta que está en Render.

#### S-11 🟠 Fuerza bruta en el login con email · 🤖

**Qué pasa.** El login solo está limitado por IP (16 cada 15 min). Un ataque desde muchas IP contra una misma cuenta no se frena. Y la contraseña mínima es de 10 caracteres (`platform/credentials.js:12`), algo que está bien.

**Además, se puede saber si un correo está registrado.** Los mensajes de alta lo revelan: «Ese correo ya tiene una cuenta…» (`platform/store.js:225-230`) y «Ese correo ya tiene un perfil con contraseña» (`platform/google-auth.js:77`). Es un riesgo bajo y la usabilidad lo justifica, pero conviene saberlo.

**Solución:**

- 🤖 Contador por correo con espera creciente (por ejemplo, a partir de 5 fallos).
- 🤖 Rechazar las contraseñas más comunes.

#### S-12 🟠 Sin cabeceras de seguridad · 🤖

**Qué pasa.** La web y la API responden sin CSP, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy`, `Permissions-Policy` ni HSTS (comprobado con `curl` en local). La única CSP es la de la página de vuelta de Google (`platform/server.js:139-140`).

**Por qué importa.** El token de sesión vive en `localStorage` (`src/platform-client.js:9-11`). Si algún día entra un XSS, nada impediría que se lo llevaran. Sin `frame-ancestors`, la web se puede incrustar en otra para hacer *clickjacking*.

**Solución (🤖):**

- CSP estricta: el código no tiene scripts inline ni `eval`, así que es viable.
  ```
  default-src 'self'
  script-src 'self'
  connect-src 'self' wss:
  img-src 'self' data: blob:
  style-src 'self'
  frame-ancestors 'self'
  ```
  Cuando haya anuncios, se ampliará con los dominios de Google.
- El resto de cabeceras.
- HSTS en producción.
- Un test que compruebe las cabeceras.

#### S-13 🟡 El manejador de errores devuelve el mensaje interno · 🤖

`platform/server.js:323-329` envía `error.message` al cliente en cualquier error. Si salta un error inesperado (un `TypeError`), el usuario verá un mensaje técnico en inglés.

- 🤖 Distinguir los errores «de usuario» (una clase propia) del resto, que dan un mensaje genérico y se registran en el log.

#### S-14 🟡 Errores no capturados · 🤖

No hay `process.on('unhandledRejection' | 'uncaughtException')` (`platform/server.js:380-404`). El código revisado captura bien sus promesas, pero un fallo inesperado en una dependencia tumbaría el proceso sin dejar rastro útil.

- 🤖 Registrar el error y cerrar ordenadamente con `close()`, que ya existe, para que Render reinicie el servidor.

#### S-15 ✅ XSS, validación de imágenes, CORS

- **XSS:** ver «Lo que ya está bien».
- **Imágenes:** la validación con sharp es real.
- **CORS:**
  - La API solo responde a los orígenes de Capacitor (`platform/server.js:71-86`).
  - Socket.IO usa solo websocket (`src/bridge.js:54`), así que no necesita CORS.
- 🟡 **Mejora opcional en fotos:** rechazar imágenes de menos de 64 px de lado y añadir `failOn: 'warning'`.

### 2.4 Actualizaciones OTA

#### O-01 🟠 La clave de firma está en el mismo servidor que sirve las actualizaciones · 👤 + 🤖

**Qué pasa.** `scripts/build.mjs:170` firma el paquete OTA durante el build si existe `HAB_OTA_PRIVATE_KEY`. Si el build se hace en Render, la clave privada vive en el mismo sitio que sirve `/mobile-updates/`. Quien entrara en Render podría distribuir código firmado a todas las apps.

**Solución:**

- 🤖 Firmar en GitHub Actions (como secreto del repositorio) y subir a Render solo el zip y el manifest ya firmados, o como mínimo dejar documentada la decisión.
- 👤 Decidir y mover la clave.

#### O-02 🟡 No se comprueba la versión nativa · 🤖

**Qué pasa.** Todos los binarios reciben el mismo paquete (`src/mobile-update.js:2`, `mobileUpdateVersion = 1`). Si una actualización web usa un plugin nativo nuevo, las apps antiguas la descargan, fallan y vuelven atrás a los 15 s. El rollback funciona, pero la experiencia es mala.

**Solución:**

- 🤖 Añadir al manifest la versión nativa mínima y comprobarla en el cliente antes de descargar.

#### O-03 🟠 Las OTA no pueden cambiar el propósito de la app (Apple) · 👤

La guideline 2.5.2 prohíbe descargar código que añada o cambie funciones. La 4.7 permite minijuegos HTML5/JS, y el desarrollador responde de que cumplan las normas.

- 👤 Regla de equipo: por OTA solo se corrigen errores y se ajustan juegos existentes. **Un juego nuevo, como uno que cambie de nombre por el renombrado, va en una versión nueva de la app que pasa revisión.** VERIFICAR la redacción actual de las guidelines antes de cada envío.

### 2.5 Render

#### R-01 🟠 Arranque en frío del plan gratuito · 👤 + 🤖

**Qué pasa.** El plan gratuito duerme el servicio tras 15 min sin tráfico y tarda en torno a un minuto en despertar. Las llamadas a la API caducan a los 12 s (`src/platform-client.js:25`). El usuario solo ve «Conectando…» o un error.

**Por qué importa.** Si el revisor de Apple o de Google abre la app con el servidor dormido, la verá rota (Apple, guideline 2.1).

**Solución:**

- 👤 Plan de pago (Starter) antes de enviar a revisión.
- 🤖 Pantalla de carga clara («Despertando el servidor…», con reintentos automáticos) y un tiempo de espera mayor solo en la primera petición.

#### R-02 🟡 Variables de entorno sin documentar · 🤖

Hay 21 variables repartidas por el código y no existe `.env.example`:

- **Servidor:** `PORT`, `HAB_DB`, `HAB_TRUST_PROXY`, `HAB_PUBLIC_ORIGIN`, `RENDER_EXTERNAL_URL`.
- **Base de datos:** `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN`.
- **Google:** `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
- **Web Push:** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- **Push nativo:** `FCM_SERVICE_ACCOUNT_JSON`, `APNS_KEY`, `APNS_KEY_ID`, `APPLE_TEAM_ID`, `APNS_TOPIC`, `APNS_SANDBOX`.
- **OTA, build e iOS:** `HAB_OTA_PUBLIC_KEY`, `HAB_OTA_PRIVATE_KEY`, `HAB_IOS_PUSH`.
- **Enlaces profundos:** `ANDROID_SHA256`.

**Solución:**

- 🤖 `.env.example` comentado y una sección en el README.

#### R-03 🟡 Sin compresión · 🤖

Express no comprime las respuestas (el lobby pesa unos 44 KB sin comprimir, más los paquetes JS). VERIFICAR si el proxy de Render ya lo hace.

- 🤖 Si no, añadir `compression`.

### 2.6 Móvil

#### MV-01 🟠 iOS: falta el texto de permiso de cámara · 🤖

**Qué pasa.** La foto de perfil se elige con un `<input type="file">` (`src/lobby/app.js:457-458`). En iOS, ese selector ofrece «Hacer foto». `Info.plist` no tiene `NSCameraUsageDescription` y, sin él, iOS cierra la app al elegir la cámara. VERIFICAR en un dispositivo.

**Solución:**

- 🤖 Añadir `NSCameraUsageDescription` y `NSPhotoLibraryUsageDescription` con un texto claro.

#### MV-02 🟠 iOS: el manifiesto de privacidad está incompleto · 🤖 + 👤

**Qué pasa.** `ios/App/App/PrivacyInfo.xcprivacy` solo declara el uso de `UserDefaults`. Faltan:

- `NSPrivacyTracking` = `false` (mientras no haya anuncios personalizados).
- `NSPrivacyCollectedDataTypes`:
  - Nombre.
  - Correo.
  - Identificador de usuario.
  - Fotos.
  - Otro contenido del usuario.
  - Interacción con el producto (estadísticas).
  - Identificador de dispositivo (token push).

  Todos vinculados a la identidad, ninguno para seguimiento.

**Solución:**

- 🤖 Completarlo.
- 👤 Comprobar en Xcode (*Generate Privacy Report*) que los plugins traen sus propios manifiestos.

#### MV-03 🟡 iOS: más ajustes de `Info.plist` · 🤖

- `UIRequiredDeviceCapabilities = armv7` (línea 58), heredado de la plantilla: debería ser `arm64`.
- Falta `ITSAppUsesNonExemptEncryption = false`. Sin él, App Store Connect pregunta lo del cifrado en cada subida; la app solo usa HTTPS.

#### MV-04 🟡 Android: copia de seguridad automática · 🤖 + 👤

`android:allowBackup="true"` (`android/app/src/main/AndroidManifest.xml:5`) copia el WebView, con el token de sesión, a Google Drive.

- 👤 Decidir. Lo práctico es desactivarlo, porque el perfil ya se recupera con correo o QR.
- 🤖 Aplicarlo.

#### MV-05 🟠 Enlaces profundos atados a `onrender.com` · 👤 + 🤖

**Qué pasa.** Los App Links y Universal Links usan `have-a-bite-cross-platform.onrender.com`:

- `android/app/src/main/AndroidManifest.xml:41-58`.
- `ios/App/App/App.entitlements`.
- `src/config.js:19-24`.

Si más adelante se cambia a un dominio propio, todas las apps instaladas necesitarán actualizarse, y los enlaces ya compartidos dejarán de abrir la app.

**Solución:**

- 👤 Comprar el dominio **antes** de publicar (ver D-6).
- 🤖 Cambiar la configuración y mantener `onrender.com` con redirecciones 301.

#### MV-06 ✅ Diseño responsive, botón atrás, zonas seguras

**Comprobado en local:**

- **Diseño responsive:** sin desbordes a 320 px.
- **Consola:** sin errores en el lobby ni en las páginas de HDP, Virus, Bite Party y Espectro 7.
- **Botón atrás de Android:** gestionado (`src/bridge.js:378`).
- **Orientación:** vertical y horizontal permitidas en iOS.

**Pendiente:** el rendimiento en un móvil de gama baja hay que probarlo en un dispositivo real (👤).

### 2.7 Calidad

#### Q-01 🟡 Código muerto: servidores independientes antiguos · 🤖

**Qué sobra.** Cada juego clásico tenía su propio servidor y su propia web; hoy todo lo sirve `platform/`, y `scripts/build.mjs` construye desde `src/`:

- `server/server.js`, `server/public/*`, `servers/*/server.js` y `servers/*/public/*`.
- El modo `?legacy=1` del puente, con `GAME_URLS` (`src/config.js:1-17`, `src/bridge.js:27-31`).
- `link-site/invite-{hdp,virus,dobble,mind,stop}.html`: el servidor sirve antes las de `www/`.
- `server/translations.json` y `platform/translations.json` se solapan; las usan `server/game.js:12` y `platform/language.js:3`.

**Solución:**

- 🤖 Mover los motores (`game.js` y `cards.json`) a `platform/games/`.
- 🤖 Unificar las traducciones.
- 🤖 Borrar lo demás. Se hace junto con el renombrado (`L-03`).

#### Q-02 🟡 SEO básico · 🤖

- **Ya está bien:**
  - Open Graph y Twitter Cards generadas (`scripts/build.mjs:61-81`).
  - Favicon, manifest y `lang="es"`.
- **Falta:**
  - `robots.txt` y `sitemap.xml`.
  - `<link rel="canonical">`.
  - Escribir «Have a bite» con la misma mayúscula que la marca en el título del lobby.

#### Q-03 🟡 Versiones desalineadas · 🤖 + 👤

`package.json` dice 5.2.0, mientras que Android tiene `versionCode 2` / `versionName "1.0"` (`android/app/build.gradle:10-11`) e iOS, `MARKETING_VERSION 1.0` / `CURRENT_PROJECT_VERSION 2`.

- 👤 Decidir la numeración de la primera versión pública.
- 🤖 Un script que suba las versiones de forma coherente.

#### Q-04 🟡 Ortografía y textos

No he encontrado faltas en lo leído (lobby, catálogos, reglas y una muestra de cartas). Revisaré el resto de `src/i18n/ui.json` en la fase 2 con un corrector.

---

## 3. Tiendas

### 3.1 Google Play

#### T-01 🔴 No hay build de release firmada · 🤖 + 👤

**Qué pasa:**

- `android/app/build.gradle:19-24` no tiene `signingConfig` de release.
- El workflow compila `assembleDebug` y publica un APK de depuración (`.github/workflows/android-apk.yml:58-63`).

Play exige un **AAB firmado con la clave de subida**.

**Solución:**

- 🤖 Configuración de firma leída de variables de entorno.
- 🤖 Workflow `android-release.yml` con `bundleRelease`, con el keystore como secreto en base64.
- 👤 Crear el keystore de subida y guardarlo en un lugar seguro, activar *Play App Signing* y añadir la huella SHA-256 **de la clave de firma de Play** a `ANDROID_SHA256`. Sin esa huella, los App Links no se verifican.

#### T-02 ✅ Nivel de API de destino

API 36 (`android/variables.gradle`): es justo lo que Google exige desde el 31 de agosto de 2026 para apps nuevas y actualizaciones. El siguiente salto, a la API 37, será en agosto de 2027 ([Android Developers](https://developer.android.com/google/play/requirements/target-sdk)).

#### T-03 🔴 Formulario de seguridad de los datos, URL de privacidad y URL de borrado · 👤 (con borrador 🤖)

- **Borrado:** Play exige borrado en la app **y** una URL web para pedirlo. No vale una desactivación; un formulario web es suficiente ([Play Console Help 13327111](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)).
- **Formulario y clasificación:** prepararé las respuestas en `CHECKLIST_TIENDAS.md`, a partir de lo recogido en `L-20`. También el cuestionario IARC (contenido de HDP y del modo picante, contenido de usuarios e interacción entre usuarios) y la declaración de anuncios.

#### T-04 🟠 Prueba cerrada obligatoria si la cuenta es personal y nueva · 👤

Para las cuentas personales creadas después del 13/11/2023 hacen falta **12 testers** dentro de una prueba cerrada durante **14 días seguidos** antes de pedir acceso a producción. Si alguien se sale, la cuenta se reinicia ([Play Console Help 14151465](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)). Hay que planificarlo con tiempo; el checklist incluirá los pasos.

### 3.2 App Store

#### T-10 🔴 Sign in with Apple · 🤖 + 👤

**Qué pasa.** La guideline 4.8 exige ofrecer una opción de acceso equivalente con protecciones de privacidad si se usa un login de terceros (Google) para la cuenta principal. Sign in with Apple la cumple. El login propio con correo no cuenta como esa alternativa. VERIFICAR la redacción vigente.

**Opciones** (ver D-7):

- (a) Añadir Sign in with Apple. Es lo recomendable.
- (b) Ocultar Google en iOS.

**Solución:**

- 🤖 Implementarlo en el servidor (verificación del token de Apple) y en el cliente.
- 👤 Darlo de alta en la cuenta de Apple Developer (App ID, Services ID y clave) y configurar las variables.

#### T-11 🔴 Borrado en la app y contenido de usuarios

Se cubre en `L-20` y `L-40`. Apple exige borrar también el contenido que el usuario compartió con otros (guideline 5.1.1(v)).

#### T-12 🔴 No hay build firmada para App Store · 🤖 + 👤

**Qué pasa.** `.github/workflows/ios-ipa.yml` archiva sin firmar, para AltStore (líneas 24-34).

**Solución:**

- 🤖 Workflow con `xcodebuild -exportArchive` y subida con la API de App Store Connect, más un `ExportOptions.plist`.
- 🤖 Aprovechar para añadir `permissions: contents: read` y `persist-credentials: false`, que faltan en ese workflow.
- 👤 Certificados, perfil de aprovisionamiento y clave de la API de App Store Connect como secretos.
- 🟡 Opcional: el workflow `mobile-release.yml` publica el APK y el IPA en Releases de GitHub, algo que conviene dejar solo para betas.

#### T-13 🟠 Clasificación por edad

**Qué cambia.** Apple tiene ahora las categorías 4+, 9+, 13+, 16+ y 18+. Además, hay nuevos descriptores (por ejemplo, «Citas y relaciones») que se deben declarar antes del **12 de enero de 2027** ([Apple Developer News](https://developer.apple.com/news/?id=ks775ehf)).

**Qué pesa en la nota:** HDP (humor negro y adulto), el modo picante (coqueteo) y el contenido generado por usuarios. Bite Party no es una app de citas, pero hay que responder con cuidado.

Las opciones, en D-2.

#### T-14 🟠 Guideline 4.2 (funcionalidad mínima): qué aporta la app frente a la web

Para defenderlo en las notas de revisión, la app aporta sobre la web:

- Avisos push nativos (APNs/FCM) de turno, invitaciones y amistad.
- Vibración háptica.
- Hoja nativa para compartir.
- Enlaces universales que abren la sala directamente.
- Vinculación de dispositivos por QR.
- Copiar al portapapeles.
- Pantalla de inicio.
- Un modo de práctica en solitario (Bite Chaos, 1 jugador).

Y 15 juegos optimizados para móvil con salas en tiempo real.

- 🤖 Redactaré el texto en el checklist.
- 👤 Grabar un vídeo corto de una partida con dos dispositivos para el revisor y preparar una cuenta de demostración.

#### T-15 🟠 Estado de comerciante (*trader*) de la DSA · 👤 ⚖️

Si se distribuye en la UE con fines comerciales, como con anuncios, hay que declararse *trader*. **Apple publica entonces la dirección, el teléfono y el correo** de la persona física en la ficha de la app ([App Store Connect Help](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)). Google Play tiene una declaración equivalente (VERIFICAR). Opciones en D-8.

### 3.3 Anuncios en la app

#### T-20 🟠 AdMob, no AdSense, dentro de la app · 🤖 + 👤

**Qué pasa.** Dentro de una app nativa no se puede usar AdSense; hay que usar AdMob.

**Solución:**

- 🤖 Plugin de AdMob para Capacitor, más el SDK UMP de Google para el consentimiento.
- 🤖 En iOS, App Tracking Transparency si se personalizan anuncios, y actualizar `PrivacyInfo.xcprivacy` (`NSPrivacyTracking` y dominios de seguimiento).
- 🤖 Las cuentas de 14 a 17 años con la marca de menor de edad (`L-32`).
- 👤 Cuenta de AdMob, mensajes UMP en *Privacidad y mensajes*, `app-ads.txt` en el dominio y declarar «Contiene anuncios» en Play.

### 3.4 Material para las tiendas

#### T-30 🟡 Iconos y splash

- **Ya lo genera `scripts/native.mjs`:**
  - Iconos de Android en todas las densidades y adaptativos.
  - Icono de iOS de 1024 px.
  - Splash.
- **Falta:**
  - El icono de 512 px y el gráfico destacado de 1024 × 500 de Play.
  - Las capturas: teléfono y tableta, con 7 y 13 pulgadas en Play; 6,9" y 13" en iOS.
  - Los textos (descripción corta y larga y palabras clave) y la URL de soporte.
- 🤖 Borradores de texto en el checklist.
- 👤 Capturas en dispositivos reales.

---

## 4. Decisiones que tienes que tomar

Mientras no decidas, en la fase 2 dejaré cada punto preparado sin elegir por ti (por ejemplo, un mapa de nombres con marcadores).

### D-1 Nombres nuevos para los cuatro juegos

Son propuestas de partida; **todas** hay que comprobarlas en TMview (clases 9, 28 y 41) y en Google antes de elegir.

| Actual | Propuestas |
| :-- | :-- |
| HDP | **Lengua Suelta** · **Mala Uva** · **Sin Vergüenza** |
| Virus! | **Anticuerpos** · **Inmunes** · **Microbios** |
| Dobble | **Ojo Avizor** · **Al Vuelo** · **Par Exprés** |
| The Mind | **Sintonía** · **Al Unísono** · **Sin Palabras** |

Tratamientos de Virus!:

| Actual | Propuesta |
| :-- | :-- |
| Trasplante | Intercambio |
| Ladrón de órganos | Saqueo |
| Contagio | Propagación |
| Guante de látex | Desinfección |
| Error médico | Diagnóstico cruzado |

Y en Bite Party: «Precio justo» → «¿Cuánto cuesta?».

También hay que elegir los **ids técnicos** (por ejemplo, `lengua-suelta`). Una vez publicados, cambiarlos otra vez cuesta otra migración.

### D-2 HDP y el modo picante en la versión de tienda

| Opción | Qué implica |
| :-- | :-- |
| **A.** Quitarlos de la app de tienda y dejarlos en la web con verificación de edad | La app tendría una nota más baja (VERIFICAR; probablemente 12+/13+). Hay que ocultarlos cuando se ejecuta en nativo, también tras una OTA, porque el paquete web es el mismo. |
| **B.** Dejarlos en la app con verificación de edad | La app entera sube a 16+/18+ en Apple y probablemente a PEGI 16 en Play. Menos público y anuncios más restringidos. |
| **C.** Versión «suave» en tienda | Sin las categorías «Humor negro» y «Picante» de HDP ni el modo picante, y el resto igual. Es un punto intermedio con más trabajo de contenido. |
| **D.** Eliminar HDP | Es lo más simple, pero se pierde un juego. |

Mi recomendación técnica es **A** o **C**, pero depende de qué público quieras.

### D-3 Espectro 7

Opciones:

- (a) Cambiar la composición del mazo y la puntuación para que no sea idéntica a Flip 7 (otro objetivo, otro bonus y acciones distintas).
- (b) Cambiar también el nombre.
- (c) Dejarlo y consultarlo con un abogado.

⚖️

### D-4 Edad mínima

| Opción | Qué implica |
| :-- | :-- |
| 16 años | Más simple: sin consentimiento parental y a prueba de que suba el límite legal. |
| 14 años | Es el límite actual en España, pero obliga a tratar a los de 14 a 17 como menores en los anuncios (sin personalización) y en HDP y el modo picante. |
| 18 años | Lo más restrictivo; solo tiene sentido si HDP es el centro de la app. |

⚖️

### D-5 Visibilidad de las fotos de perfil

- (a) Las ven todos los jugadores de la sala, como ahora.
- (b) Solo las ven los amigos; el resto ve iniciales o avatar.

La (b) reduce el riesgo de abuso y facilita la revisión de Apple.

### D-6 Dominio propio

Recomendado antes de publicar (`MV-05`): por ejemplo, `haveabite.app` o `.es`, si están libres (VERIFICAR). Cuesta unos 10-20 € al año y evita romper los enlaces más adelante.

### D-7 Login con Google en iOS

- (a) Añadir Sign in with Apple. Es lo recomendado.
- (b) Quitar Google solo en iOS.

### D-8 Persona física frente a sociedad · ⚖️

Como persona física, tu domicilio y teléfono saldrán publicados en las tiendas de la UE (`T-15`) y en el aviso legal (LSSI). Alternativas, a valorar con un gestor:

- Un apartado de correos o una oficina virtual.
- Constituir una SL.

### D-9 Otros puntos menores

- La copia de seguridad de Android (`MV-04`).
- Los plazos de conservación (`L-22`).
- El proveedor de correo (`L-24`).
- Plan de pago en Render (`R-01`).
- Dónde se firma la OTA (`O-01`).

---

## 5. Plan por fases

**Fase 1: auditoría.** ✅ Hecha.

**Fase 2: arreglos en la rama `revision-lanzamiento`** ✅ Hecha (ver «Estado tras la fase 2»), en orden de gravedad. Un commit por tema, `npm test` tras cada bloque y tests nuevos para lo que se añada.

| Bloque | Contenido | IDs | Depende de |
| :-- | :-- | :-- | :-- |
| **2.1 Legal y RGPD** 🔴 | Páginas legales con marcadores y pie de página; casilla de aceptación y edad en los tres registros (tabla `consents`); borrado de cuenta (API, UI y página web); exportación de datos; `created`/`last_seen` | L-10, L-11, L-20, L-21, L-22, L-42 | D-4 (edad; hasta entonces dejo 16 configurable) |
| **2.2 Moderación** 🔴 | Reportes, bloqueo, expulsión, filtro de palabras, revisión de fotos, página de administración | L-40, M-02 | D-5 (opcional) |
| **2.3 Edad y contenido** 🔴 | Confirmación de edad para HDP y el modo picante; interruptor «versión de tienda» | L-41 | D-2 |
| **2.4 Renombrado** 🔴 | Ids nuevos, redirecciones, alias de socket, migraciones de base de datos y `localStorage`, enlaces profundos, SW, recursos; limpieza de servidores antiguos | L-01, L-02, L-03, Q-01 | **D-1** (sin nombres no se puede hacer) |
| **2.5 Seguridad** 🟠 | Cabeceras/CSP, límites nuevos (salas, fotos, amistad, por correo), aviso de `HAB_TRUST_PROXY`, errores no capturados, manejador de errores | S-10 a S-14, M-01, M-03 | — |
| **2.6 Fuentes y web** 🟠 | Google Fonts en local, `robots.txt`/`sitemap.xml`, zoom, pantalla de arranque en frío | L-31, Q-02, L-43, R-01 | — |
| **2.7 Nativo y CI** 🟠/🔴 | `Info.plist` (cámara, cifrado, arm64), `PrivacyInfo.xcprivacy`, `allowBackup`, firma de release de Android y workflow AAB, workflow iOS firmado (esqueleto), `.env.example` | MV-01 a MV-04, T-01, T-12, R-02 | D-9 |
| **2.8 Sign in with Apple** 🔴 | Servidor y cliente, desactivado hasta que haya claves | T-10 | D-7 |
| **2.9 Entregables** | `LICENCIAS_TERCEROS.md`, `CHECKLIST_TIENDAS.md` (Play Console, App Store Connect, AdSense/AdMob, Hacienda), resumen final | L-04, T-03, T-04, T-13 a T-30 | — |

Fuera de la fase 2, para más adelante: AdMob y CMP (`L-32`, `T-20`), cuando decidas activar anuncios; recuperación de contraseña (`L-24`), cuando haya proveedor de correo; y cola por sala (`M-05`).

**Fase 3 (👤, con el checklist):** dar de alta las cuentas y rellenar los formularios de las tiendas, configurar Render y el dominio, revisión legal ⚖️, alta en Hacienda ⚖️, prueba cerrada de 14 días y envío a revisión.

### Lo que se necesitaba para la fase 2 (ya resuelto)

1. **Tu OK** a este plan (o los cambios que quieras).
2. **Las decisiones D-1 y D-2.** Lo demás puede esperar: los bloques 2.1, 2.2, 2.5, 2.6 y 2.7 no dependen de ellas.
3. **Un fork con permiso de escritura** para subir la rama y abrir el PR. Ahora mismo trabajo sobre un clon de solo lectura del repo original, y no voy a subir nada ahí.

---

## Fuentes consultadas (14/12/2026)

- [Google Play: requisitos de nivel de API de destino](https://developer.android.com/google/play/requirements/target-sdk) · [Play Console Help 11926878](https://support.google.com/googleplay/android-developer/answer/11926878?hl=en)
- [Google Play: prueba cerrada de las cuentas personales nuevas (12 testers, 14 días)](https://support.google.com/googleplay/android-developer/answer/14151465?hl=en)
- [Google Play: requisitos de borrado de cuenta](https://support.google.com/googleplay/android-developer/answer/13327111?hl=en)
- [Google Play: política de contenido generado por usuarios](https://support.google.com/googleplay/android-developer/answer/9876937?hl=en)
- [Apple: App Review Guidelines (1.2, 2.5.2, 4.7, 4.8, 5.1.1)](https://developer.apple.com/app-store/review/guidelines/) · [5.1.1(v) borrado de cuenta](https://developer.apple.com/help/app-review/guideline-reference/5-1-1-account-deletion/) · [Actualización de diciembre de 2026 (imágenes íntimas no consentidas)](https://developer.apple.com/news?id=vvzx6cul)
- [Apple: nuevas clasificaciones por edad y descriptores](https://developer.apple.com/news/?id=ks775ehf)
- [Apple: requisitos de *trader* de la DSA](https://developer.apple.com/help/app-store-connect/manage-compliance-information/manage-european-union-digital-services-act-trader-requirements/)
- [Google AdSense: requisitos de consentimiento en el EEE, Reino Unido y Suiza (CMP certificada con TCF)](https://support.google.com/adsense/answer/13554116?hl=en)
- [Proyecto de Ley Orgánica de protección de menores en entornos digitales (BOCG, abril de 2025)](https://www.congreso.es/public_oficiales/L15/CONG/BOCG/A/BOCG-15-A-52-1.PDF)

## Revisión de seguridad del 1 de enero de 2027

Se han leído todos los puntos de la API, las cuentas, las salas y el correo, y se han atacado en local con datos inválidos y con cuentas ajenas.

- **Acceso con Google y Apple (grave, corregido).** Quien empezaba un acceso podía mandar el enlace a otra persona y entrar en su cuenta si ella elegía la suya. Ahora quien vuelve debe ser quien empezó: en la web lo prueba una cookie y en la app un código que viaja solo en el enlace que la abre. No se enseña ni se pide ningún código.
- **`ws` con cuatro avisos de denegación de servicio (corregido).** Actualizada a 8.23.4.
- **Contraseñas.** scrypt pasa a N=2^15, r=8, p=3. Las antiguas se renuevan solas al entrar.
- **Límites por conexión detrás de Cloudflare.** Si el último salto es de Cloudflare se usa la IP de la persona, no la del servidor que comparte con otras (`realClient`).
- **Comprobado y correcto:** permisos de administración, datos de otras cuentas, inyección SQL, tokens y códigos guardados como resumen, CSP, HTTPS obligatorio, avisos push solo a servicios conocidos, y que ninguna pantalla recibe la llave de la plaza de otra persona en los 22 juegos.
- **Pendiente, a decidir:** verificación en dos pasos para administradores, caducidad de sesiones sin uso, política DMARC propia y DNSSEC.
