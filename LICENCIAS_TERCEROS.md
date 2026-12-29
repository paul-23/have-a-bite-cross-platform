# Licencias de terceros

Inventario de las dependencias, fuentes y recursos que usa Have a Bite, con su licencia y si permiten uso comercial (AUDITORIA.md L-04). Generado a partir de `npm ls --omit=dev` el 14/12/2026; si se actualizan dependencias, conviene regenerarlo.

**Resumen:** todas las licencias encontradas permiten el uso comercial. Hay 139 paquetes de producción: MIT (113), ISC (12), Apache-2.0 (6), BSD-3-Clause (3), LGPL-3.0-or-later (2), Apache-2.0 AND LGPL-3.0-or-later AND MIT (1), 0BSD (1), MPL-2.0 (1). Las dos con *copyleft* (LGPL-3.0 de `libvips` dentro de `sharp`, y MPL-2.0 de `web-push`) solo se ejecutan en el servidor y no se distribuyen a los usuarios, así que no obligan a publicar código. ⚖️ Si en el futuro se distribuyera el servidor (por ejemplo, vendiéndolo como software), habría que revisarlo.

## 1. Código que llega al usuario (web y apps)

Estas bibliotecas se empaquetan en la web y en las apps. Las licencias MIT exigen conservar el aviso de copyright: el build ya lo hace (`legalComments: 'eof'` en `scripts/build.mjs` deja los avisos al final de cada archivo). Recomendación: añadir en Ajustes un enlace «Licencias de código abierto» a este documento.

| Paquete | Versión | Licencia |
| :-- | :-- | :-- |
| `@capacitor/core` | 8.6.3 | MIT |
| `@capacitor-community/admob` | 8.5.1 | MIT |
| `@capacitor/app` | 8.1.2 | MIT |
| `@capacitor/browser` | 8.0.5 | MIT |
| `@capacitor/clipboard` | 8.0.1 | MIT |
| `@capacitor/haptics` | 8.0.2 | MIT |
| `@capacitor/push-notifications` | 8.1.3 | MIT |
| `@capacitor/share` | 8.0.3 | MIT |
| `@capacitor/splash-screen` | 8.0.2 | MIT |
| `@capawesome/capacitor-live-update` | 8.10.0 | MIT |
| `socket.io-client` | 4.8.4 | MIT |
| `qrcode` | 1.5.4 | MIT |

## 2. Apps nativas

| Paquete | Versión | Licencia |
| :-- | :-- | :-- |
| `@capacitor/android` | 8.6.3 | MIT |
| `@capacitor/ios` | 8.6.3 | MIT |

Además, las apps incluyen al compilarse:

| Componente | Licencia | Uso comercial |
| :-- | :-- | :-- |
| Capacitor (Android e iOS) y plugins oficiales | MIT | Sí |
| AndroidX (AppCompat, CoordinatorLayout, Core SplashScreen, WebKit) | Apache-2.0 | Sí |
| Firebase Cloud Messaging (si se configura `google-services.json`) | Términos de las API de Google / Firebase | Sí (sujeto a esos términos) |
| capacitor-swift-pm | MIT | Sí |

## 3. Servidor (no se distribuye)

| Paquete | Versión | Licencia |
| :-- | :-- | :-- |
| `@libsql/client` | 0.17.4 | MIT |
| `express` | 4.22.3 | MIT |
| `fflate` | 0.8.4 | MIT |
| `sharp` | 0.35.6 | Apache-2.0 |
| `socket.io` | 4.8.4 | MIT |
| `web-push` | 3.6.7 | MPL-2.0 |

## 4. Fuentes, imágenes, sonidos y contenido

| Recurso | Dónde | Licencia | Uso comercial | Notas |
| :-- | :-- | :-- | :-- | :-- |
| DM Sans | `src/fonts/` | SIL Open Font License 1.1 | Sí | Texto de la licencia en `src/fonts/OFL.txt`. Se sirve desde el propio servidor. |
| Space Grotesk | `src/fonts/` | SIL Open Font License 1.1 | Sí | Ídem. |
| Anybody | `src/fonts/` | SIL Open Font License 1.1 | Sí | Ídem. Recortada a los pesos de 600 a 900. |
| Emojis de la vista previa de Ojo Avizor (`link-site/previews/simbolos.png`) | Imagen generada | Noto Color Emoji (SIL OFL 1.1) | Sí | Generada durante esta revisión con Chromium, que usa Noto Color Emoji. VERIFICAR con qué fuente se generaron las vistas previas antiguas de los demás juegos (`lobby.png` y las de los juegos nuevos); si fueran los emojis de Apple, habría que regenerarlas. |
| Emojis dentro de los juegos | Texto Unicode | Fuente de emojis del dispositivo | Sí | Los dibuja el sistema de cada usuario; no se distribuye ninguna imagen. |
| Logotipo, iconos, ilustraciones de cartas y vistas previas | `src/**/*.svg`, CSS, `docs/readme/`, `link-site/previews/` | Propios del proyecto | Sí | Dibujados en SVG/CSS o generados por los scripts de `scripts/`. |
| Sonidos | `src/feedback.js` | Propios | Sí | Se sintetizan con Web Audio; no hay archivos de audio de terceros. |
| Textos de cartas, preguntas y titulares | `platform/engines/frases/cards.json`, `platform/bite-party/`, `platform/party/` | Propios | Sí | 👤 VERIFICAR que ningún texto se haya copiado de juegos comerciales (AUDITORIA.md L-02). Los titulares de Fake News citan su fuente (Wikipedia, NASA, Guinness) y están redactados con palabras propias. |
| Nombres en «¿Quién soy?» | `platform/bite-party/challenge-cards.js` | — | ⚖️ | Solo nombres de personas y personajes, sin imágenes. Riesgo bajo; no añadir imágenes de esos personajes. |

## 5. Herramientas de desarrollo (no se distribuyen)

`@capacitor/cli` (MIT) y `esbuild` (MIT) solo se usan para compilar. `npm audit` marca una vulnerabilidad en `tar`, dependencia de `@capacitor/cli`: solo afecta al ordenador o al CI que ejecuta la CLI con archivos no fiables, no a los usuarios.

## 6. Tabla completa de dependencias de producción

<details>
<summary>139 paquetes</summary>

| Paquete | Versión | Licencia | Repositorio |
| :-- | :-- | :-- | :-- |
| `@capacitor/android` | 8.6.3 | MIT | https://github.com/ionic-team/capacitor |
| `@capacitor/app` | 8.1.2 | MIT | https://github.com/ionic-team/capacitor-plugins |
| `@capacitor/browser` | 8.0.5 | MIT | https://github.com/ionic-team/capacitor-plugins |
| `@capacitor/clipboard` | 8.0.1 | MIT | https://github.com/ionic-team/capacitor-plugins |
| `@capacitor/core` | 8.6.3 | MIT | https://github.com/ionic-team/capacitor |
| `@capacitor/haptics` | 8.0.2 | MIT | https://github.com/ionic-team/capacitor-haptics |
| `@capacitor/ios` | 8.6.3 | MIT | https://github.com/ionic-team/capacitor |
| `@capacitor/push-notifications` | 8.1.3 | MIT | https://github.com/ionic-team/capacitor-plugins |
| `@capacitor/share` | 8.0.3 | MIT | https://github.com/ionic-team/capacitor-plugins |
| `@capacitor/splash-screen` | 8.0.2 | MIT | https://github.com/ionic-team/capacitor-plugins |
| `@capawesome/capacitor-live-update` | 8.10.0 | MIT | https://github.com/capawesome-team/capacitor-plugins |
| `@capawesome/electron-live-update` | 0.3.1 | MIT | https://github.com/capawesome-team/electron-live-update |
| `@emnapi/runtime` | 1.11.3 | MIT | https://github.com/toyobayashi/emnapi |
| `@img/colour` | 1.1.0 | MIT | https://github.com/lovell/colour |
| `@img/sharp-libvips-linux-x64` | 1.3.5 | LGPL-3.0-or-later | https://github.com/lovell/sharp-libvips |
| `@img/sharp-libvips-linuxmusl-x64` | 1.3.5 | LGPL-3.0-or-later | https://github.com/lovell/sharp-libvips |
| `@img/sharp-linux-x64` | 0.35.6 | Apache-2.0 | https://github.com/lovell/sharp |
| `@img/sharp-linuxmusl-x64` | 0.35.6 | Apache-2.0 | https://github.com/lovell/sharp |
| `@img/sharp-wasm32` | 0.35.6 | Apache-2.0 AND LGPL-3.0-or-later AND MIT | https://github.com/lovell/sharp |
| `@libsql/client` | 0.17.4 | MIT | https://github.com/tursodatabase/libsql-client-ts |
| `@libsql/core` | 0.17.4 | MIT | https://github.com/tursodatabase/libsql-client-ts |
| `@libsql/hrana-client` | 0.10.0 | MIT | https://github.com/libsql/hrana-client-ts |
| `@libsql/isomorphic-ws` | 0.1.5 | MIT | https://github.com/libsql/isomorphic-ts |
| `@libsql/linux-x64-gnu` | 0.5.29 | MIT | https://github.com/tursodatabase/libsql-js |
| `@libsql/linux-x64-musl` | 0.5.29 | MIT | https://github.com/tursodatabase/libsql-js |
| `@neon-rs/load` | 0.0.4 | MIT | https://github.com/dherman/neon-rs |
| `@socket.io/component-emitter` | 3.1.2 | MIT | https://github.com/socketio/emitter |
| `@types/cors` | 2.8.19 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/node` | 26.6.11 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `@types/ws` | 8.18.2 | MIT | https://github.com/DefinitelyTyped/DefinitelyTyped |
| `accepts` | 1.3.8 | MIT | https://github.com/jshttp/accepts |
| `agent-base` | 7.1.4 | MIT | https://github.com/TooTallNate/proxy-agents |
| `ansi-regex` | 5.0.1 | MIT | https://github.com/chalk/ansi-regex |
| `ansi-styles` | 4.3.0 | MIT | https://github.com/chalk/ansi-styles |
| `array-flatten` | 1.1.1 | MIT | https://github.com/blakeembrey/array-flatten |
| `asn1.js` | 5.4.1 | MIT | https://github.com/git@github.com:indutny/asn1.js |
| `bn.js` | 4.12.5 | MIT | https://github.com/git@github.com:indutny/bn.js |
| `body-parser` | 1.20.9 | MIT | https://github.com/expressjs/body-parser |
| `buffer-equal-constant-time` | 1.0.1 | BSD-3-Clause | https://github.com/git@github.com:goinstant/buffer-equal-constant-time |
| `bytes` | 3.1.2 | MIT | https://github.com/visionmedia/bytes.js |
| `camelcase` | 5.3.1 | MIT | https://github.com/sindresorhus/camelcase |
| `cliui` | 6.0.0 | ISC | http://github.com/yargs/cliui |
| `color-convert` | 2.0.1 | MIT | https://github.com/Qix-/color-convert |
| `color-name` | 1.1.4 | MIT | https://github.com/git@github.com:colorjs/color-name |
| `content-disposition` | 0.5.4 | MIT | https://github.com/jshttp/content-disposition |
| `content-type` | 1.0.5 | MIT | https://github.com/jshttp/content-type |
| `cookie` | 0.7.2 | MIT | https://github.com/jshttp/cookie |
| `cookie-signature` | 1.0.7 | MIT | https://github.com/visionmedia/node-cookie-signature |
| `cors` | 2.8.6 | MIT | https://github.com/expressjs/cors |
| `debug` | 2.6.9 | MIT | https://github.com/debug-js/debug |
| `debug` | 4.4.3 | MIT | https://github.com/debug-js/debug |
| `decamelize` | 1.2.0 | MIT | https://github.com/sindresorhus/decamelize |
| `depd` | 2.0.0 | MIT | https://github.com/dougwilson/nodejs-depd |
| `destroy` | 1.2.0 | MIT | https://github.com/stream-utils/destroy |
| `detect-libc` | 2.0.2 | Apache-2.0 | https://github.com/lovell/detect-libc |
| `detect-libc` | 2.1.2 | Apache-2.0 | https://github.com/lovell/detect-libc |
| `dijkstrajs` | 1.0.3 | MIT | https://github.com/tcort/dijkstrajs |
| `ecdsa-sig-formatter` | 1.0.11 | Apache-2.0 | https://github.com/ssh://git@github.com/Brightspace/node-ecdsa-sig-formatter |
| `encodeurl` | 2.0.3 | MIT | https://github.com/pillarjs/encodeurl |
| `engine.io` | 6.6.13 | MIT | https://github.com/socketio/socket.io |
| `engine.io-client` | 6.6.8 | MIT | https://github.com/socketio/socket.io |
| `engine.io-parser` | 5.2.3 | MIT | https://github.com/socketio/socket.io |
| `escape-html` | 1.0.3 | MIT | https://github.com/component/escape-html |
| `etag` | 1.8.1 | MIT | https://github.com/jshttp/etag |
| `express` | 4.22.3 | MIT | https://github.com/expressjs/express |
| `fflate` | 0.8.4 | MIT | https://github.com/101arrowz/fflate |
| `finalhandler` | 1.3.2 | MIT | https://github.com/pillarjs/finalhandler |
| `find-up` | 4.1.0 | MIT | https://github.com/sindresorhus/find-up |
| `forwarded` | 0.2.0 | MIT | https://github.com/jshttp/forwarded |
| `fresh` | 0.5.2 | MIT | https://github.com/jshttp/fresh |
| `get-caller-file` | 2.0.5 | ISC | https://github.com/stefanpenner/get-caller-file |
| `http_ece` | 1.2.0 | MIT | https://github.com/martinthomson/encrypted-content-encoding |
| `http-errors` | 2.0.1 | MIT | https://github.com/jshttp/http-errors |
| `https-proxy-agent` | 7.0.6 | MIT | https://github.com/TooTallNate/proxy-agents |
| `iconv-lite` | 0.4.24 | MIT | https://github.com/ashtuchkin/iconv-lite |
| `inherits` | 2.0.4 | ISC | https://github.com/isaacs/inherits |
| `ipaddr.js` | 1.9.1 | MIT | https://github.com/whitequark/ipaddr.js |
| `js-base64` | 3.9.8 | BSD-3-Clause | https://github.com/dankogai/js-base64 |
| `jwa` | 2.0.1 | MIT | https://github.com/brianloveswords/node-jwa |
| `jws` | 4.0.1 | MIT | https://github.com/brianloveswords/node-jws |
| `libsql` | 0.5.29 | MIT | https://github.com/tursodatabase/libsql-js |
| `locate-path` | 5.0.0 | MIT | https://github.com/sindresorhus/locate-path |
| `merge-descriptors` | 1.0.3 | MIT | https://github.com/sindresorhus/merge-descriptors |
| `methods` | 1.1.2 | MIT | https://github.com/jshttp/methods |
| `mime` | 1.6.0 | MIT | https://github.com/broofa/node-mime |
| `mime-db` | 1.52.0 | MIT | https://github.com/jshttp/mime-db |
| `mime-types` | 2.1.35 | MIT | https://github.com/jshttp/mime-types |
| `minimalistic-assert` | 1.0.1 | ISC | https://github.com/calvinmetcalf/minimalistic-assert |
| `minimist` | 1.2.8 | MIT | https://github.com/minimistjs/minimist |
| `ms` | 2.0.0 | MIT | https://github.com/vercel/ms |
| `ms` | 2.1.3 | MIT | https://github.com/vercel/ms |
| `negotiator` | 0.6.3 | MIT | https://github.com/jshttp/negotiator |
| `object-assign` | 4.1.1 | MIT | https://github.com/sindresorhus/object-assign |
| `on-finished` | 2.4.2 | MIT | https://github.com/jshttp/on-finished |
| `p-limit` | 2.3.0 | MIT | https://github.com/sindresorhus/p-limit |
| `p-locate` | 4.1.0 | MIT | https://github.com/sindresorhus/p-locate |
| `p-try` | 2.2.0 | MIT | https://github.com/sindresorhus/p-try |
| `parseurl` | 1.3.3 | MIT | https://github.com/pillarjs/parseurl |
| `path-exists` | 4.0.0 | MIT | https://github.com/sindresorhus/path-exists |
| `path-to-regexp` | 0.1.13 | MIT | https://github.com/pillarjs/path-to-regexp |
| `pend` | 1.2.0 | MIT | https://github.com/andrewrk/node-pend |
| `pngjs` | 5.0.0 | MIT | https://github.com/lukeapage/pngjs |
| `promise-limit` | 2.7.0 | ISC | https://github.com/featurist/promise-limit |
| `proxy-addr` | 2.0.8 | MIT | https://github.com/jshttp/proxy-addr |
| `qrcode` | 1.5.4 | MIT | https://github.com/soldair/node-qrcode |
| `qs` | 6.16.2 | BSD-3-Clause | https://github.com/ljharb/qs |
| `range-parser` | 1.2.1 | MIT | https://github.com/jshttp/range-parser |
| `raw-body` | 2.5.3 | MIT | https://github.com/stream-utils/raw-body |
| `require-directory` | 2.1.1 | MIT | https://github.com/troygoode/node-require-directory |
| `require-main-filename` | 2.0.0 | ISC | https://github.com/ssh://git@github.com/yargs/require-main-filename |
| `safe-buffer` | 5.2.1 | MIT | https://github.com/feross/safe-buffer |
| `safer-buffer` | 2.1.2 | MIT | https://github.com/ChALkeR/safer-buffer |
| `semver` | 7.8.6 | ISC | https://github.com/npm/node-semver |
| `send` | 0.19.2 | MIT | https://github.com/pillarjs/send |
| `serve-static` | 1.16.3 | MIT | https://github.com/expressjs/serve-static |
| `set-blocking` | 2.0.0 | ISC | https://github.com/yargs/set-blocking |
| `setprototypeof` | 1.2.0 | ISC | https://github.com/wesleytodd/setprototypeof |
| `sharp` | 0.35.6 | Apache-2.0 | https://github.com/lovell/sharp |
| `socket.io` | 4.8.4 | MIT | https://github.com/socketio/socket.io |
| `socket.io-adapter` | 2.5.9 | MIT | https://github.com/socketio/socket.io |
| `socket.io-client` | 4.8.4 | MIT | https://github.com/socketio/socket.io |
| `socket.io-parser` | 4.2.7 | MIT | https://github.com/socketio/socket.io |
| `statuses` | 2.0.2 | MIT | https://github.com/jshttp/statuses |
| `string-width` | 4.2.3 | MIT | https://github.com/sindresorhus/string-width |
| `strip-ansi` | 6.0.1 | MIT | https://github.com/chalk/strip-ansi |
| `tslib` | 2.9.1 | 0BSD | https://github.com/Microsoft/tslib |
| `type-is` | 1.6.18 | MIT | https://github.com/jshttp/type-is |
| `unpipe` | 1.0.0 | MIT | https://github.com/stream-utils/unpipe |
| `utils-merge` | 1.0.1 | MIT | https://github.com/jaredhanson/utils-merge |
| `vary` | 1.1.2 | MIT | https://github.com/jshttp/vary |
| `web-push` | 3.6.7 | MPL-2.0 | https://github.com/web-push-libs/web-push |
| `which-module` | 2.0.1 | ISC | https://github.com/nexdrew/which-module |
| `wrap-ansi` | 6.2.0 | MIT | https://github.com/chalk/wrap-ansi |
| `ws` | 8.23.1 | MIT | https://github.com/websockets/ws |
| `xmlhttprequest-ssl` | 2.1.2 | MIT | https://github.com/mjwwit/node-XMLHttpRequest |
| `y18n` | 4.0.3 | ISC | https://github.com/git@github.com:yargs/y18n |
| `yargs` | 15.4.1 | MIT | https://github.com/yargs/yargs |
| `yargs-parser` | 18.1.3 | ISC | https://github.com/yargs/yargs-parser |
| `yauzl` | 3.4.0 | MIT | https://github.com/thejoshwolfe/yauzl |

</details>
