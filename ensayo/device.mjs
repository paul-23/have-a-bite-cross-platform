import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
const adb = (...a) => execFileSync('adb', a, { encoding: 'utf8', maxBuffer: 1e8, timeout: 90000 }), say = (...a) => console.log('ENSAYO', ...a), wait = ms => new Promise(r => setTimeout(r, ms));
setTimeout(() => { say('TIEMPO AGOTADO'); process.exit(1); }, 420000).unref();
const pkg = 'com.haveabite.games', shot = name => writeFileSync(`ensayo/${name}.png`, execFileSync('adb', ['exec-out', 'screencap', '-p'], { maxBuffer: 1e8, timeout: 60000 }));
say('instalar', adb('install', 'release/AndroidHaveABite.apk').trim().split('\n').at(-1));
try { adb('shell', 'pm', 'grant', pkg, 'android.permission.POST_NOTIFICATIONS'); } catch {}
adb('shell', 'am', 'start', '-n', pkg + '/.MainActivity');
let socket; for (let i = 0; i < 40 && !socket; i++) { await wait(1500); socket = /webview_devtools_remote_\d+/.exec(adb('shell', 'cat', '/proc/net/unix'))?.[0]; }
say('webview', socket); adb('forward', 'tcp:9333', 'localabstract:' + socket);
let target; for (let i = 0; i < 20 && !target; i++) { target = (await (await fetch('http://127.0.0.1:9333/json')).json()).find(x => x.type === 'page' && /localhost/.test(x.url)); await wait(1000); }
const ws = new WebSocket(target.webSocketDebuggerUrl); await new Promise((r, e) => { ws.onopen = r; ws.onerror = e; });
let id = 0; const wanted = new Map(); ws.onmessage = ({ data }) => { const m = JSON.parse(data); wanted.get(m.id)?.(m); };
const js = async code => { const n = ++id, m = await Promise.race([new Promise(r => { wanted.set(n, r); ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true } })); }), wait(120000).then(() => ({ result: { result: { value: 'sin respuesta' } } }))]); return m.result?.exceptionDetails ? 'ERROR ' + JSON.stringify(m.result.exceptionDetails.exception?.description) : m.result?.result?.value; };
for (let i = 0; i < 30 && !await js('return !!window.mobile?.version'); i++) await wait(1500);
await wait(9000); shot('1-inicio');
say('plugins', await js("return Capacitor.PluginHeaders.map(x=>x.name).join(',')"), await js('return location.href'));
await js("document.querySelector('#open-profile').click()"); await wait(2000);
await js("[...document.querySelectorAll('[role=tab]')].find(x=>/Ajustes|Settings/.test(x.textContent)).click()"); await wait(1000);
await js("document.querySelector('.app-version').scrollIntoView()");
for (let i = 0; i < 15; i++) { await wait(2000); const s = await js('return mobile.version.info()'); say('pie', JSON.stringify(s)); if (!/checking|downloading/.test(s.state)) break; }
say('texto', JSON.stringify(await js("return document.querySelector('.app-version').innerText"))); shot('2-ajustes');
adb('shell', 'appops', 'set', pkg, 'REQUEST_INSTALL_PACKAGES', 'allow');
const { url, sha256 } = JSON.parse(readFileSync('config/app-release.json')).android;
await js("window.__p=[];await mobile.registerTest?.();Capacitor.nativeCallback('AppUpdater','addListener',{eventName:'progress'},x=>__p.push(x.done))");
const run = d => js(`__p.length=0;try{await Capacitor.nativePromise('AppUpdater','install',${JSON.stringify(d)});return 'ok, '+__p.length+' avisos de progreso, último '+__p.at(-1)}catch(e){return 'rechazado: '+e.message}`);
say('otra dirección →', await run({ url: 'https://example.com/a.apk', sha256 }));
say('huella mala →', await run({ url, sha256: '0'.repeat(64) }));
say('buena →', await run({ url, sha256 }));
await wait(5000); shot('3-instalador');
say('delante', adb('shell', 'dumpsys', 'activity', 'activities').split('\n').filter(x => /ResumedActivity/.test(x)).join(' ').trim());
process.exit(0);
