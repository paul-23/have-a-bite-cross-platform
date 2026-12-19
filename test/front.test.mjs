import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createServer, request } from 'node:http';
import { setTimeout as delay } from 'node:timers/promises';
import { contactOf, createFront } from '../platform/front.js';

async function relay(t, handler, holdMs = 7000) {
  const warnings = [];
  const upstream = createServer(handler);
  const front = createFront({
    contact: contactOf(0, null, false), holdMs,
    log: { warn: (...args) => warnings.push(args) }
  });
  t.after(async () => {
    await front.close();
    upstream.closeAllConnections();
    await new Promise(resolve => upstream.close(resolve));
  });
  async function listen(server) {
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    return 'http://127.0.0.1:' + server.address().port;
  }
  const publicUrl = await listen(upstream);
  front.follow({ owner: 'other', contact: contactOf(0, publicUrl, false) });
  const url = await listen(front.server);
  return { front, publicUrl, url: url + '/api/config', warnings };
}

test('Los reintentos por 421 no acumulan listeners en la respuesta del cliente', async t => {
  let count = 0, peak = 0;
  const { front, url, warnings } = await relay(t, (req, res) => {
    if (++count <= 12) return res.writeHead(421).end();
    res.end('ok');
  });
  front.server.prependOnceListener('request', (req, res) => {
    res.on('newListener', name => {
      if (name === 'close') peak = Math.max(peak, res.listenerCount(name) + 1);
    });
  });
  const result = await fetch(url);
  assert.equal(await result.text(), 'ok');
  assert.equal(count, 13);
  t.diagnostic('Máximo de listeners de cierre simultáneos: ' + peak);
  assert.ok(peak <= 3, 'Máximo de listeners de cierre simultáneos: ' + peak);
  assert.deepEqual(warnings, []);
});

test('El cierre del cliente cancela el reenvío en curso sin registrar un fallo de red', async t => {
  const started = Promise.withResolvers(), stopped = Promise.withResolvers();
  let count = 0;
  const { url, warnings } = await relay(t, (req, res) => {
    count++;
    res.on('close', stopped.resolve);
    started.resolve();
  });
  const client = request(url, { method: 'POST' });
  client.on('error', () => {});
  client.end('{}');
  await started.promise;
  client.destroy();
  await stopped.promise;
  await delay(50);
  assert.equal(count, 1);
  assert.deepEqual(warnings, []);
});

test('Si se corta la conexión tras enviar una escritura, no se repite el POST', async t => {
  let count = 0;
  const { url, warnings } = await relay(t, (req, res) => {
    count++;
    req.resume();
    req.on('end', () => res.destroy());
  });
  const result = await fetch(url, { method: 'POST', body: 'una vez' });
  assert.equal(result.status, 503);
  assert.equal(count, 1);
  assert.equal(warnings.length, 1);
});

test('Un corte transitorio antes de las cabeceras permite recuperar una lectura', async t => {
  let count = 0;
  const { url } = await relay(t, (req, res) => {
    if (++count === 1) return res.destroy();
    res.end('recuperada');
  });
  assert.equal(await (await fetch(url)).text(), 'recuperada');
  assert.equal(count, 2);
});

test('Las peticiones concurrentes comparten la comprobación de la ruta interna', async t => {
  let probes = 0;
  const { front, url, publicUrl } = await relay(t, async (req, res) => {
    if (req.url !== '/hab-turn') return res.end('ok');
    probes++;
    await delay(100);
    res.writeHead(204).end();
  });
  front.follow({ owner: 'new', contact: { key: 'local', urls: [publicUrl] } });
  const replies = await Promise.all(Array.from({ length: 20 }, async () => (await fetch(url)).text()));
  assert.ok(replies.every(body => body === 'ok'));
  assert.equal(probes, 1);
});

test('El plazo de espera corta los reintentos y limita los avisos durante una caída', async t => {
  let attempts = 0;
  const { url, warnings } = await relay(t, (req, res) => {
    attempts++;
    res.writeHead(421).end();
  }, 300);
  const replies = await Promise.all([fetch(url), fetch(url)]);
  assert.ok(replies.every(response => response.status === 503));
  assert.ok(attempts > 0 && attempts < 20);
  assert.equal(warnings.length, 1);
});

test('Si se corta una descarga ya iniciada, el reenvío se cierra sin volver a pedirla', { timeout: 5000 }, async t => {
  let count = 0;
  const stopped = Promise.withResolvers();
  const { url, warnings } = await relay(t, (req, res) => {
    count++;
    res.on('close', stopped.resolve);
    res.write('primera parte');
  });
  const result = await fetch(url);
  assert.equal(result.status, 200);
  await result.body.cancel();
  await stopped.promise;
  assert.equal(count, 1);
  assert.deepEqual(warnings, []);
});
