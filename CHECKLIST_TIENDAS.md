# Checklist de lanzamiento: lo que tienes que hacer tú

> **Ojo.** Los apartados 0 a 4 se escribieron para la propuesta de lanzamiento, cuando el servidor estaba en Render; ahora está en Enzonic. La versión de `master` tiene privacidad, condiciones y página para borrar la cuenta, pero no pide edad mínima ni aceptar condiciones al registrarse. Los borradores y sus comprobaciones se conservan en [la rama de revisión](https://github.com/paul-23/have-a-bite-cross-platform/tree/25d63fd40466bb6804fd0a6aaa4158912afe658b/src/legal). La confirmación para juegos de mayores de edad sigue activa.

Este documento reúne los pasos **manuales** para publicar Have a Bite: cuentas, paneles, datos personales, Hacienda y tiendas. Lo que se podía resolver con código ya está en la rama `revision-lanzamiento` (el detalle, en `AUDITORIA.md`, sección «Estado tras la fase 2»).

- ⚖️ = conviene confirmarlo con un abogado o un gestor.
- VERIFICAR = depende de una política o un panel que cambia; comprueba la versión vigente antes de hacerlo.
- Los textos de las tiendas llevan los **nombres provisionales** de los juegos; cámbialos si eliges otros (decisión D-1).

---

## 0. Decisiones previas (AUDITORIA.md, apartado 4)

- [ ] **D-1. Nombres de los cuatro juegos.** Ahora: Lengua Suelta, Anticuerpos, Ojo Avizor y Sintonía, en `src/game-titles.js`. Búscalos en [TMview](https://www.tmdn.org/tmview/) (clases 9, 28 y 41) antes de quedártelos. Si cambias alguno: `git grep -n "Nombre provisional"` para actualizar las páginas, las traducciones, el README y las imágenes.
- [ ] **D-2. Contenido +18 en las apps.** Para quitarlo de las apps y dejarlo solo en la web: `window.HAB_APP_ADULT_CONTENT = false` en `src/config.js` **y** `HAB_APP_ADULT_CONTENT=0` en Render.
- [ ] **D-3. Espectro 7.** Cambiar mazo y puntuación para que no sea igual que *Flip 7*, cambiar el nombre, o consultarlo. ⚖️
- [ ] **D-4. Edad mínima.** 16 por defecto (`HAB_MIN_AGE`). Usa el mismo valor de `HAB_MIN_AGE` al compilar la web y las apps y al arrancar el servidor. ⚖️
- [ ] **D-5. Fotos de perfil:** visibles para toda la sala (como ahora) o solo para amigos.
- [ ] **D-6. Dominio propio** antes de publicar las apps (los enlaces de invitación quedan grabados en ellas).
- [ ] **D-7. Sign in with Apple:** ya está hecho; solo falta darlo de alta (apartado 4.2). La alternativa es quitar Google en iOS.
- [ ] **D-8. Persona física o sociedad.** ⚖️ Como persona física, tu dirección y teléfono saldrán publicados en las tiendas de la UE y en el aviso legal. Valora un apartado de correos, una oficina virtual o una SL.
- [ ] **D-9. Otros:** plazo de borrado de cuentas inactivas (`HAB_INACTIVE_DAYS`, desactivado), el correo para recuperar contraseñas sale por Zoho (apartado 4.4) y dónde se firman las OTA.

## 1. Datos legales en las páginas

Los documentos de `src/legal/*.html` son borradores. Revisa los datos con el titular antes de publicarlos. Tanto la web como el historial de un repositorio público son accesibles a terceros. Incluye únicamente los datos destinados a publicación y nunca claves ni documentos de identidad.

Sustituye el elemento completo `<span class="placeholder">…</span>` por el texto definitivo, excepto la edad mínima. Resuelve también las notas entre corchetes que piden una revisión jurídica. Para comprobar los documentos en local ejecuta `npm run build` y `npm start`. La compilación de producción, Render, los paquetes OTA firmados y los flujos de publicación en tiendas se detienen si quedan marcadores. Superar la comprobación técnica no acredita el cumplimiento legal.

| Marcador | Qué poner | Dónde |
| :-- | :-- | :-- |
| `[TITULAR]` | Tu nombre y apellidos, o la razón social | aviso-legal, privacidad, terminos, borrar-cuenta |
| `[NIF]` | Tu NIF | aviso-legal, privacidad, terminos |
| `[DIRECCIÓN]` | Domicilio que corresponda legalmente al titular (D-8) | aviso-legal, privacidad, terminos |
| `[EMAIL]` | Correo de contacto, privacidad y abusos (mejor uno exclusivo) | todas |
| `[FECHA]` | Fecha de publicación | todas |
| `[EDAD_MÍNIMA]` | Se genera al compilar desde `HAB_MIN_AGE` (D-4). Conserva este marcador | privacidad, terminos |
| `[REGIÓN_RENDER]` / `[REGIÓN_TURSO]` | La región de tu servicio y de tu base de datos (mejor en la UE, p. ej. Frankfurt) | privacidad |
| `[PLAZO_COPIAS]` | Retención de copias de seguridad de tu plan de Turso | privacidad, borrar-cuenta |
| `[PLAZO_LOGS]` | Retención de los registros de tu plan de Render | privacidad |
| `[VERIFICAR la garantía…]` | Si Render y Turso están adheridos al Marco de Privacidad UE-EE. UU. o usan cláusulas tipo (lo dicen sus acuerdos de tratamiento de datos, DPA) | privacidad |

- [ ] Acepta (o firma) el **acuerdo de tratamiento de datos (DPA)** de Render, Turso y Google/Firebase desde sus paneles.
- [ ] ⚖️ Que un abogado revise los términos (limitación de responsabilidad, ley aplicable) y la política de privacidad.
- [ ] Si cambias el texto de los términos o de la privacidad más adelante, actualiza la versión en `platform/legal.js` y en ambos documentos. Las cuentas tendrán que aceptarlos de nuevo.

## 2. Hacienda y Seguridad Social ⚖️ (gestor)

Con anuncios hay ingresos, así que es una actividad económica. Puntos para hablar con el gestor:

- [ ] **Alta censal** (modelo 036/037) con el epígrafe del IAE adecuado para desarrollo y explotación de apps/servicios en línea.
- [ ] **Alta como autónomo** en la Seguridad Social (RETA) y si te corresponde la tarifa reducida de inicio.
- [ ] **IVA de los ingresos de Google** (AdSense/AdMob los paga Google Ireland): son servicios a una empresa de otro país de la UE, con inversión del sujeto pasivo. Normalmente requiere darse de alta en el **ROI** (Registro de Operadores Intracomunitarios, en el 036) y presentar el **modelo 349**, además del 303.
- [ ] **IRPF**: pagos fraccionados (modelo 130) y la declaración anual.
- [ ] **Formularios fiscales de EE. UU.** (W-8BEN) en AdSense/AdMob, App Store Connect y Google Payments, para aplicar el convenio España–EE. UU. y que no te retengan de más.
- [ ] Guarda las facturas de lo que pagues (Render, Turso, dominio, cuotas de desarrollador de Apple y Google): suelen ser gasto deducible.

## 3. Servidor (Render y Turso)

- [ ] **Plan de pago** en Render (Starter o superior) antes de enviar a revisión: el gratuito se duerme y el revisor vería la app rota (la app ya avisa con «Despertando el servidor…», pero no basta).
- [ ] **Una sola instancia**, sin autoescalado (AUDITORIA.md M-04).
- [ ] **Variables de entorno**: usa `.env.example` como guía. Imprescindibles: `HAB_PUBLIC_ORIGIN`, `HAB_TRUST_PROXY=1`, `TURSO_DATABASE_URL`, `TURSO_AUTH_TOKEN` y `HAB_ADMIN_PROFILES` (tu id de perfil, para revisar reportes).
- [ ] **Comando de build** en Render: `npm ci && npm run links:prepare && npm run build` (con `APPLE_TEAM_ID` y `ANDROID_SHA256` definidos, para que se generen los archivos de enlaces de las apps). Health check: `/health`.
- [ ] **Dominio propio** (D-6): verifica `HAB_PUBLIC_ORIGIN=https://haveabiteplay.com`, los callbacks de acceso y la compatibilidad con los enlaces de Render.
- [ ] **Turso**: base de datos en una región de la UE y copias de seguridad activadas.
- [ ] **Borra los servicios antiguos de Render** que llevaban la marca en el nombre: `hdp-online`, `virus-online-3hni`, `dobble-online-wb3s`, `the-mind-9y2n` y `alto-el-lapiz` (si siguen existiendo).
- [ ] Actualiza la descripción del repositorio de GitHub si menciona los nombres antiguos.

## 4. Claves de los servicios

### 4.1 Google (acceso y notificaciones)
- [ ] Google Cloud Console → Pantalla de consentimiento OAuth: nombre, logotipo, correo de soporte, **URL de la política de privacidad y de los términos**, dominio autorizado. Publicar en producción (con los permisos `openid email profile` no suele hacer falta verificación; VERIFICAR).
- [ ] ID de cliente OAuth «Aplicación web» con la URI de redirección `<tu origen>/auth/google/callback` → `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET`.
- [ ] Firebase: proyecto con la app Android `com.haveabite.games` → `google-services.json` como secreto `ANDROID_GOOGLE_SERVICES_JSON` en GitHub; cuenta de servicio con permiso de Firebase Messaging → `FCM_SERVICE_ACCOUNT_JSON` en Render.

### 4.2 Apple (cuenta de desarrollador: 99 €/año aprox.)
- [ ] Identifiers → App ID `com.haveabite.games` con **Push Notifications**, **Associated Domains** y **Sign in with Apple**.
- [ ] Identifiers → **Services ID** (p. ej. `com.haveabite.games.web`) con Sign in with Apple activado; dominio y *Return URL* `<tu origen>/auth/apple/callback` → `APPLE_SIGNIN_SERVICE_ID`.
- [ ] Keys → clave de **Sign in with Apple** → `APPLE_SIGNIN_KEY_ID` y el contenido del `.p8` en `APPLE_SIGNIN_KEY`.
- [ ] Keys → clave de **APNs** → `APNS_KEY`, `APNS_KEY_ID`; tu Team ID en `APPLE_TEAM_ID`.
- [ ] App Store Connect → Usuarios y acceso → Integraciones → **clave de la API** (rol App Manager) → secretos `APP_STORE_CONNECT_KEY_ID`, `APP_STORE_CONNECT_ISSUER_ID` y `APP_STORE_CONNECT_API_KEY` en GitHub (los usa `ios-release.yml`).

### 4.3 Web Push y actualizaciones OTA
- [ ] `npx web-push generate-vapid-keys` → `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT=mailto:[EMAIL]`.
- [ ] **Firma estable del APK de la web.** Crea en GitHub un único secreto, `ANDROID_APP_PASSWORD`, con una contraseña larga (20 caracteres o más) y guárdala. Al publicar la siguiente versión, la firma se crea sola y queda cifrada en `config/android-key.json`. Desde entonces cada APK se instala encima del anterior. Si se pierde la contraseña, borra ese archivo y pon otra: habrá que desinstalar una vez más.
- [ ] La clave privada de las OTA (`HAB_OTA_PRIVATE_KEY`): mejor guardarla como secreto de GitHub y firmar allí que tenerla en Render (AUDITORIA.md O-01). Si alguna vez se filtra, genera un par nuevo y publica una versión nativa con la clave pública nueva (`config/ota-public.pem`).

### 4.4 Correo (recuperar la contraseña y borrar la cuenta)
- [ ] [api-console.zoho.com](https://api-console.zoho.com) → *Server-based Applications*, con la URI de redirección `https://haveabiteplay.com/auth/zoho/callback`.
- [ ] Copiar el *Client ID* y el *Client Secret* en Enzonic como `HAB_ZOHO_CLIENT_ID` y `HAB_ZOHO_CLIENT_SECRET`.
- [ ] En la app: Administración → Sistema → Correo → «Conectar con Zoho», aceptar el permiso y pulsar «Enviar una prueba». Hasta entonces no aparece «¿Has olvidado la contraseña?».

## 5. Google Play Console

- [ ] **Cuenta de desarrollador** (25 USD, pago único). Personal u organización (la de organización necesita número D-U-N-S). Verificación de identidad.
- [ ] **Declaración de comerciante (*trader*) de la DSA** y datos de contacto: como hay anuncios, probablemente eres comerciante y se publicarán (D-8). ⚖️ VERIFICAR el formulario vigente.
- [ ] **Crear la app**: nombre «Have a Bite», idioma predeterminado español (España), «Juego», gratuita.
- [ ] **Play App Signing** activado. Crea la **clave de subida** y guárdala en un lugar seguro (si la pierdes, hay que pedir a Google que la cambie):
  ```
  keytool -genkeypair -v -keystore upload.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
  base64 -w0 upload.jks   # → secreto ANDROID_KEYSTORE_BASE64
  ```
  Secretos en GitHub: `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`.
- [ ] Copia la **huella SHA-256 de la clave de firma de la app** (Play Console → Prueba y publica → Configuración → Integridad de la app) en `ANDROID_SHA256` de Render. Sin ella, los enlaces de invitación no abren la app instalada desde Play.
- [ ] Ejecuta el workflow **«Compilar AAB firmado para Google Play»** (Actions → Run workflow) con versión `1.0.0` y número `3` o superior (ahora es 2), y sube el `.aab` a una **prueba cerrada**.
- [ ] **Prueba cerrada de 14 días con al menos 12 testers** si la cuenta es personal y nueva ([Play Console Help](https://support.google.com/googleplay/android-developer/answer/14151465)). Consejos:
  - Busca 15-20 personas, por si alguien se sale (si baja de 12, el contador vuelve a empezar).
  - Comparte el enlace de *opt-in* y pide que jueguen varios días, y que dejen comentarios en la prueba.
  - Pasados los 14 días, pide acceso a producción respondiendo el cuestionario sobre la prueba.
- [ ] **Contenido de la app**:
  - Política de privacidad: `https://haveabiteplay.com/privacidad.html`.
  - Anuncios: **«Sí»** (AdMob). Declara también el uso del identificador de publicidad, para publicidad.
  - Acceso a la app: facilita una **cuenta de demostración** (correo y contraseña) para el revisor.
  - Público objetivo: 16+ (o la edad de D-4). No marques menores de 13, para no entrar en el programa Familias.
  - **Seguridad de los datos**: respuestas en el apartado 9.1.
  - **Borrado de cuenta**: URL `https://haveabiteplay.com/borrar-cuenta/` y «se puede borrar desde la app».
  - **Clasificación de contenido (IARC)**: guía en el apartado 9.3.
- [ ] **Ficha de Play Store**: textos e imágenes del apartado 8.

## 6. App Store Connect

- [ ] **Apple Developer Program**. Firma los acuerdos y rellena impuestos (W-8BEN) y banco (aunque la app sea gratuita, para cobrar en el futuro).
- [ ] **Estado de comerciante de la DSA** (Business → Acuerdos → Cumplimiento). Si eres comerciante, Apple publica tu dirección, teléfono y correo en la UE (D-8). ⚖️
- [ ] **Crear la app** con el bundle ID `com.haveabite.games`, SKU `have-a-bite`, idioma principal español (España).
- [ ] Ejecuta el workflow **«Subir compilación de iOS a App Store Connect»** con versión `1.0.0` y número `3` o superior. Pruébala en **TestFlight** en un iPhone real antes de enviarla (y prueba elegir «Hacer foto» al subir la foto de perfil).
- [ ] **Privacidad de la app**: URL de la política y etiquetas de privacidad (apartado 9.2).
- [ ] **Clasificación por edad**: responde el cuestionario nuevo, incluidos los descriptores que Apple exige antes del **12/01/2027** (apartado 9.4).
- [ ] **Información para la revisión**: cuenta de demostración y las notas del apartado 10.
- [ ] Capturas y textos del apartado 8 (el icono de 1024 px ya está en el proyecto), URL de soporte y de marketing.

## 7. Anuncios (cuando decidas activarlos)

**Web (AdSense)** · activa en `haveabiteplay.com`
- [x] Sitio verificado, `ads.txt` publicado y dos bloques de display: lobby (`7549199714`) y portada de juego (`7017203907`).
- [x] Anuncios automáticos **desactivados**: con ellos Google podría poner anuncios en plena partida. No los actives.
- [x] Mensaje de consentimiento europeo publicado para el dominio, con «No consentir» en la primera capa.
- [x] Código: `platform/ads.js` añade la etiqueta al lobby, las guías y los artículos (`platform/site.js`), y a la entrada y la sala de espera de cada juego (con sus consejos), con una CSP de nonce. `src/ads.js` coloca los huecos: portada (bajo los botones y entre los juegos), guías, entrada de cada juego y sala de espera. Los retira al empezar la partida. Lengua Suelta (+18) y las páginas de información no llevan anuncios.
- [ ] Revisión rechazada el 29-12-2026 por «Contenido de poco valor». Publicadas las guías (`src/guides`), los artículos y las páginas de información (`src/pages`); cuando Google las haya indexado, pedir otra revisión en AdSense > Sitios.
- [ ] Al cambiar un juego, actualizar su guía en los tres idiomas y apuntarlo en `src/pages/novedades.txt`.
- [x] Privacidad y cookies en `src/legal/privacidad.html`. Si cambian el responsable, el correo o los proveedores, actualízala.
- [ ] ⚖️ Que un abogado revise esa página y qué datos del titular deben figurar.

**Apps (AdMob)**
- [x] Cuenta de AdMob (misma que AdSense), apps de iOS y Android registradas y dos bloques nativos en cada una: Portada y Juegos.
- [x] `app-ads.txt` en el dominio y mensaje de consentimiento europeo publicado para las dos apps.
- [x] Código: `src/app-ads.js` pone los anuncios en los mismos sitios que la web (`src/ad-places.js`), con `@capacitor-community/admob`. Se retiran cuando algo tapa el hueco. En iOS nunca se personalizan, así que no hace falta el aviso de rastreo de Apple.
- [ ] Publicar las apps en las tiendas y, en AdMob, añadir la tienda a cada app. Hasta entonces Google limita los anuncios y puede no servir ninguno.
- [ ] Declarar «Contiene anuncios» en Play, el uso del identificador de publicidad y las etiquetas de privacidad de Apple (datos de publicidad, no vinculados).
- [ ] Para probar sin riesgo, compilar con `HAB_ADS_TEST=1`: salen anuncios de ejemplo de Google. No pulses nunca los de verdad.

## 8. Textos e imágenes para las tiendas

- [x] Nombre, subtítulo, descripciones, palabras clave y novedades en castellano, catalán e inglés: [`docs/tiendas/textos.md`](docs/tiendas/textos.md). Una prueba comprueba que caben y que el número de juegos es el real.
- [x] Ocho capturas por idioma para iPhone de 6,9" (1320×2868), iPad de 13" (2064×2752), móvil Android (1080×1920) y tableta Android (1440×2560), gráfico destacado (1024×500) e icono (512×512). Están en `imagenes-tiendas.zip`, fuera del repositorio porque pesan demasiado.
- [ ] Si cambia mucho el diseño o el número de juegos, repetir las capturas.

## 9. Respuestas para los formularios

### 9.1 Google Play: seguridad de los datos (VERIFICAR con el formulario vigente)

- ¿Recoge o comparte datos? **Sí, las dos cosas.** Se comparten con Google los de publicidad (AdMob); los proveedores que tratan datos por tu cuenta no cuentan como «compartir».
- ¿Cifrados en tránsito? **Sí.** ¿Se pueden borrar? **Sí**, desde la app y con la URL de borrado.

| Tipo de dato | Recogido | Obligatorio | Finalidad |
| :-- | :-- | :-- | :-- |
| Información personal → Nombre | Sí | Sí, para crear perfil | Funcionalidad de la app, gestión de la cuenta |
| Información personal → Dirección de correo | Sí | No (solo con acceso por correo, Google o Apple) | Gestión de la cuenta |
| Información personal → ID de usuario | Sí | Sí | Funcionalidad, gestión de la cuenta |
| Fotos y vídeos → Fotos | Sí | No | Funcionalidad de la app |
| Actividad en la app → Interacciones con la app (historial de partidas) | Sí | Sí | Funcionalidad de la app |
| Actividad en la app → Otro contenido generado por el usuario (textos de partida, reportes) | Sí | Sí | Funcionalidad, prevención de fraude/seguridad |
| ID de dispositivo u otros → token de notificaciones | Sí | No | Funcionalidad (notificaciones) |
| ID de dispositivo u otros → identificador de publicidad (AdMob) | Sí, y se comparte | No | Publicidad o marketing |
| Información y rendimiento de la app → Registros de fallos | Sí | Sí | Estadísticas (arreglar fallos). No se asocian a la persona |
| ID de dispositivo u otros → identificador aleatorio de la app | Sí | Sí | Prevención de fraude, seguridad y cumplimiento (bloqueos de moderación) |

### 9.2 Apple: etiquetas de privacidad

Datos de publicidad (AdMob) y otros datos de diagnóstico (fallos): **no vinculados** y sin seguimiento. El resto, **vinculados al usuario**, **sin seguimiento**, con la finalidad **«Funcionalidad de la app»**: Información de contacto (nombre, correo), Contenido del usuario (fotos, contenido de juego, otro contenido del usuario), Identificadores (ID de usuario, ID del dispositivo) y Uso (interacción con el producto). Coincide con `ios/App/App/PrivacyInfo.xcprivacy`.

### 9.3 Google Play: cuestionario IARC (orientativo)

- Categoría: **juego**.
- Violencia: no.
- Miedo: humor negro sobre la muerte en Lengua Suelta, en tono de broma, sin imágenes.
- Sexualidad: **referencias sexuales leves / insinuaciones** (Lengua Suelta y el tono picante de Bite Party); sin desnudos ni contenido explícito.
- Lenguaje: **humor grosero y palabrotas ocasionales** (las cartas personalizadas de Lengua Suelta pueden llevarlas; en el resto de juegos se filtran).
- Drogas: menciones al alcohol en algunas cartas de fiesta. VERIFICA el mazo.
- Apuestas: no (Codicia usa monedas ficticias sin valor real).
- **Interacción entre usuarios: sí** (los jugadores escriben textos que ven los demás), con moderación, reportes y bloqueo.
- Compra digital: no. Ubicación: no.

Si mantienes Lengua Suelta en la app (D-2), espera una clasificación de 16 o 18. Sin ella y sin el tono picante, probablemente 12 (VERIFICAR).

### 9.4 Apple: clasificación por edad (orientativo)

Mismas respuestas que en el IARC. Además:
- Marca **contenido generado por usuarios** (con las medidas de moderación).
- En «Citas y relaciones», **no** (Bite Party no es una app de citas).
- Con Lengua Suelta en la app, lo esperable es 16+ o 18+; sin ella, 13+ (VERIFICAR con el cuestionario).

## 10. Notas para la revisión de Apple (copiar en App Review Information)

> Have a Bite is a collection of 22 real-time multiplayer party games. Each player uses their own device in a shared room.
>
> **Demo account:** [correo] / [contraseña]. To test multiplayer, open a game on two devices (or one device and a browser at <tu origen>) and join with the room code.
>
> **Native functionality (4.2):** push notifications (APNs) for turns, invitations and friend requests; Universal Links that open a shared room directly; native share sheet; haptic feedback; device linking by QR code; offline-tolerant reconnection to games in progress.
>
> **Sign in with Apple (4.8)** is offered alongside Google and email.
>
> **Account deletion (5.1.1(v)):** Profile → Account → "Eliminar cuenta", or https://haveabiteplay.com/en/delete-account/. It deletes all data and revokes the Sign in with Apple token.
>
> **User-generated content (1.2):** profanity/hate filter on names and in-game text; every room has a "Players" menu to report or block a player, and the host can remove players; reports are reviewed by the developer within 24 hours at an internal moderation page; blocked users cannot send requests, invite or join the blocker's rooms.
>
> **Live updates:** web assets are updated over the air (signed bundles) only for bug fixes and adjustments to existing games, in line with 2.5.2 and 4.7. New features ship through App Store updates.
>
> Adult content (if kept, D-2): the fill-in-the-blank game and the "spicy" mode require confirming the user is 18+.

## 11. En el día a día

- [ ] **Mira los fallos** en Administración → Juegos, al final. Llegan solos y agrupados; márcalos como resueltos cuando se arreglen.
- [ ] **Revisa los reportes** en `<tu origen>/admin/reportes` (te llega un aviso push si tu perfil está en `HAB_ADMIN_PROFILES`). Objetivo: menos de 24 h.
- [ ] Responde a los correos de privacidad y borrado en menos de un mes (RGPD).
- [ ] **Antes de cada versión**: `npm test`, prueba en un Android y un iPhone reales, sube el número de compilación y, si el código web necesita un plugin nativo nuevo, sube también `HAB_OTA_MIN_NATIVE_BUILD`.
- [ ] Por OTA, solo correcciones y ajustes de juegos existentes. Un juego nuevo va en una versión que pase revisión.
- [ ] Cada año: el nivel de API de Android que exige Play sube (en agosto de 2027, la API 37) y Apple exige compilar con el SDK nuevo.
