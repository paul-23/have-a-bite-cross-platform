import { randomUUID } from 'node:crypto';
import { setTimeout as sleep } from 'node:timers/promises';
import { openDatabase } from './store.js';

// El turno de mando sobre las salas. Solo un proceso lo tiene; los demás lo
// vigilan y le pasan su tráfico. El titular sube `beat` mientras está vivo y lo
// deja en -1 al irse, de modo que no hace falta comparar relojes entre máquinas.
// Un relevo pide el turno sumando esta marca al latido. Un titular anterior a este
// cambio la ignora y sigue latiendo.
const yieldMark = 1e9;

export async function openLease(filename, options) {
  const { client } = openDatabase(filename, options);
  const owner = randomUUID();
  const run = async (sql, ...args) => (await client.execute({ sql, args })).rows;
  try {
    await run(`CREATE TABLE IF NOT EXISTS room_lease (
      slot INTEGER PRIMARY KEY CHECK (slot = 1), owner TEXT NOT NULL, beat INTEGER NOT NULL, contact TEXT NOT NULL)`);
  } catch (error) {
    client.close();
    throw error;
  }
  return {
    owner,
    async read() {
      const [row] = await run('SELECT owner, beat, contact FROM room_lease WHERE slot = 1');
      return row ? { owner: row.owner, beat: Number(row.beat), contact: JSON.parse(row.contact) } : null;
    },
    // Solo se ocupa el turno que se ha visto libre: dos aspirantes no pueden ganar a la vez.
    async claim(seen, contact) {
      const data = JSON.stringify(contact);
      const rows = seen
        ? await run('UPDATE room_lease SET owner = ?, beat = 1, contact = ? WHERE slot = 1 AND owner = ? AND beat = ? RETURNING owner', owner, data, seen.owner, seen.beat)
        : await run('INSERT INTO room_lease VALUES (1, ?, 1, ?) ON CONFLICT(slot) DO NOTHING RETURNING owner', owner, data);
      return rows.length === 1;
    },
    // Devuelve false si el turno ya es de otro y 'yield' si otro lo ha pedido.
    async renew() {
      const [row] = await run('UPDATE room_lease SET beat = beat + 1 WHERE slot = 1 AND owner = ? AND beat > 0 RETURNING beat', owner);
      return row ? Number(row.beat) > yieldMark ? 'yield' : true : false;
    },
    askToYield: holder => run('UPDATE room_lease SET beat = beat + ? WHERE slot = 1 AND owner = ? AND beat > 0 AND beat < ? RETURNING beat', yieldMark, holder, yieldMark),
    release: () => run('UPDATE room_lease SET beat = -1 WHERE slot = 1 AND owner = ? RETURNING beat', owner),
    close: () => client.close()
  };
}

// Ejecuta `lead` mientras este proceso tiene el turno y `follow` mientras lo tiene otro.
export function keepTurn(lease, {
  contact, lead, follow, reachable = async () => false, findable = async () => true, log = console,
  beatMs = 3000, watchMs = 1000, idleMs = 11_000, handoverMs = 3000, patienceMs = 60_000,
  probeMs = 5000, strandedProbes = 3, forceMs = 20_000
}) {
  const wake = new AbortController();
  let stopping = false, leading = null;
  // El estado público solo describe la fase y los tiempos, nunca contactos ni claves.
  let stage = 'checking', unchangedSince;
  let hasLed = false, asideUntil = 0;
  let nextWarning = 0;
  function storageIssue(phase, error) {
    stage = phase;
    if (performance.now() < nextWarning) return;
    nextWarning = performance.now() + 30000;
    log.warn('No se pudo consultar o solicitar el turno de salas.', phase, error?.code || '');
  }
  const pause = ms => sleep(ms, undefined, { signal: wake.signal }).catch(() => {});

  async function waitTurn() {
    let last, since = performance.now();
    let missed = 0, probing = false, askedAt = null, nextProbe = performance.now() + probeMs;
    while (!stopping) {
      let seen;
      try { seen = await lease.read(); }
      catch (error) {
        storageIssue('read-error', error);
        // Si no se ve la base de datos tampoco se puede saber si el titular sigue vivo.
        since = performance.now();
        await pause(watchMs);
        continue;
      }
      const same = last && seen && last.owner === seen.owner && last.beat === seen.beat;
      if (!same) since = performance.now();
      if (last?.owner !== seen?.owner) {
        missed = 0;
        askedAt = null;
      }
      last = seen;
      const quiet = performance.now() - since;
      // Quien acaba de ceder el turno deja sitio a quien se lo pidió.
      const vacant = !seen || seen.beat < 0 || seen.owner === lease.owner;
      let free = vacant && performance.now() >= asideUntil;
      if (!vacant) {
        stage = 'following';
        unchangedSince = since;
        follow(seen);
        free = quiet >= idleMs && (quiet >= patienceMs || !await reachable(seen).catch(() => false));
        // Al desplegar, el hosting puede dejar vivo al titular pero sin tráfico:
        // sigue latiendo y nadie llega a sus salas. El relevo le pide el turno y él
        // guarda las partidas antes de soltarlo. Quien ya ha dirigido no lo pide,
        // para que dos copias aisladas entre sí no se lo quiten sin fin.
        if (!free && !hasLed && !probing && performance.now() >= nextProbe) {
          // En segundo plano: un relevo normal no espera a esta comprobación.
          probing = true;
          void findable(seen).catch(() => true).then(found => {
            missed = found || last?.owner !== seen.owner ? 0 : missed + 1;
            probing = false;
            nextProbe = performance.now() + probeMs;
          });
        }
        if (missed >= strandedProbes) {
          if (askedAt === null) {
            askedAt = performance.now();
            await lease.askToYield(seen.owner).catch(() => { askedAt = null; });
          } else if (performance.now() - askedAt >= forceMs) free = true; // No atiende: está colgado o es una versión anterior.
        }
      }
      if (free && !stopping) {
        stage = 'claiming';
        try {
          if (await lease.claim(seen, contact)) return;
        } catch (error) { storageIssue('claim-error', error); }
      }
      await pause(free ? 200 : watchMs);
    }
  }

  async function hold() {
    const turn = Promise.withResolvers();
    leading = turn;
    hasLed = true;
    let session;
    try {
      const beat = (async () => {
        let next = beatMs;
        for (;;) {
          await pause(next);
          if (stopping || leading !== turn) return;
          // Un fallo de red no quita el turno; que lo tenga otro, sí.
          const renewed = await lease.renew().catch(() => null);
          if (renewed === false) return turn.resolve('lost');
          if (renewed === 'yield') return turn.resolve('yield');
          next = renewed ? beatMs : Math.min(500, beatMs);
        }
      })();
      session = await lead(() => turn.resolve('lost'));
      const reason = await turn.promise;
      leading = null;
      if (reason === 'lost') log.warn('Otro servidor dirige ahora las salas. Este le pasa su tráfico.');
      if (reason === 'yield') log.log('El relevo ha pedido el turno. Se guardan las salas y se cede.');
      await Promise.all([session.close(), beat]);
      if (reason === 'yield') asideUntil = performance.now() + idleMs;
    } catch (error) {
      leading = null;
      throw error;
    } finally {
      await lease.release().catch(() => {});
    }
  }

  const finished = (async () => {
    for (let failures = 0; !stopping;) {
      await waitTurn();
      if (stopping) break;
      try {
        stage = 'loading';
        await hold();
        failures = 0;
      } catch (error) {
        stage = 'load-error';
        if (++failures >= 6) throw error;
        log.error('No se pudieron abrir las salas. Se vuelve a intentar.', error);
        await pause(Math.min(8000, 500 * 2 ** failures));
      }
    }
  })();

  return {
    finished,
    status() {
      return stage === 'following' ? { stage, unchangedSeconds: Math.floor((performance.now() - unchangedSince) / 1000) } : { stage };
    },
    async stop() {
      stopping = true;
      leading?.resolve('stop');
      const led = !!leading;
      wake.abort();
      await finished.catch(() => {});
      // Si el relevo ya espera, acompañarle las últimas peticiones antes de salir.
      for (const until = performance.now() + handoverMs; led && performance.now() < until;) {
        const seen = await lease.read().catch(() => null);
        if (seen && seen.owner !== lease.owner && seen.beat > 0) {
          follow(seen);
          await sleep(Math.min(1000, handoverMs));
          break;
        }
        await sleep(100);
      }
      lease.close();
    }
  };
}
