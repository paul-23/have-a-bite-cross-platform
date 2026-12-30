// Manda al servidor los fallos del código, sin nada de quien juega: el mensaje, dónde ha sido, el juego, la versión y el
// tipo de aparato. El servidor los agrupa y la administración los ve al final de «Juegos».
const perPage = 6;
// Cortes de red, permisos y cosas del navegador o de sus extensiones: no son fallos de la app.
const noise = /ResizeObserver loop|Load failed|Failed to fetch|NetworkError|network connection was lost|The operation was aborted|AbortError|NotAllowedError|play\(\) request|Importing a module script failed|^Script error\.?$|Java object is gone|webkit\.messageHandlers/i;
const foreign = /(?:chrome|moz|safari-web|webkit-masked-url)[\w-]*:\/\/|googlesyndication|doubleclick|googletagservices|fundingchoices|cloudflareinsights/i;

function agentName(ua) {
  const system = /(?:iPhone|CPU) OS (\d+)[_.](\d+)/.exec(ua) ? 'iOS ' + RegExp.$1 + '.' + RegExp.$2
    : /Android (\d+)/.exec(ua) ? 'Android ' + RegExp.$1 : /Windows NT/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '';
  const browser = /(Edg|SamsungBrowser|OPR|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/.exec(ua);
  const names = { Edg: 'Edge', SamsungBrowser: 'Samsung', OPR: 'Opera', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' };
  return [browser && (names[browser[1]] ?? browser[1]) + ' ' + browser[2], system].filter(Boolean).join(' · ');
}

export function watchErrors({ endpoint, game, platform, target = window, request = (...args) => fetch(...args) }) {
  const seen = new Set();
  function report(error, message, place) {
    const text = String(message ?? error?.message ?? error ?? '').replace(/^Uncaught (?:\(in promise\) )?/, ''), stack = String(error?.stack ?? place ?? '');
    const name = error?.name && error.name !== 'Error' && !text.startsWith(error.name) ? error.name + ': ' : '';
    // Los avisos para quien juega («Esa sala está llena») son Error simples creados a propósito y sin código detrás.
    if (!text || error?.unreachable || noise.test(name + text) || foreign.test(stack) || seen.has(text) || seen.size >= perPage) return;
    seen.add(text);
    const build = target.document.querySelector('meta[name="hab-build"]')?.content;
    void Promise.resolve(request(endpoint + '/api/errors', { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'omit', keepalive: true,
      body: JSON.stringify({ message: (name + text).slice(0, 400), stack: stack.slice(0, 3000), game: game ?? 'lobby', platform, build, agent: agentName(target.navigator.userAgent) }) })).catch(() => {});
  }
  target.addEventListener('error', event => {
    // Una imagen o un anuncio que no carga también dispara «error», pero sin mensaje.
    if (!event.message || event.filename && foreign.test(event.filename)) return;
    report(event.error, event.message, event.filename && event.filename + ':' + event.lineno + ':' + event.colno);
  });
  target.addEventListener('unhandledrejection', ({ reason }) => { if (reason instanceof target.Error || typeof reason === 'string') report(reason); });
  return report;
}
