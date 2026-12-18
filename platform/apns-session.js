import { connect } from 'node:http2';

// Share one HTTP/2 session per APNs environment. GOAWAY retires the
// connection for new streams without interrupting deliveries in flight.
export function apnsSession(host, open = connect) {
  const sessions = new Set();
  let current, stopped = false;
  function connection() {
    if (stopped) throw Error('APNs cerrado.');
    if (current && !current.closed && !current.destroyed) return current;
    const client = current = open(host);
    sessions.add(client);
    const detach = () => { if (current === client) current = null; };
    client.once('connect', () => client.unref());
    client.once('goaway', () => { detach(); client.close(); });
    client.on('error', () => { detach(); client.destroy(); });
    client.once('close', () => { detach(); sessions.delete(client); });
    return client;
  }
  return {
    close() {
      stopped = true;
      for (const client of sessions) client.destroy();
    },
    post(headers, body) {
      return new Promise((resolve, reject) => {
        const client = connection();
        const stream = client.request(headers);
        let status, ended = false;
        const timer = setTimeout(() => {
          reject(Error('APNs sin respuesta.'));
          stream.close();
          if (client.connecting) client.destroy();
        }, 10_000);
        stream.on('response', headers => { status = headers[':status']; });
        stream.once('error', reject);
        stream.once('close', () => {
          clearTimeout(timer);
          if (!ended) reject(Error('APNs cerró la conexión antes de responder.'));
        });
        stream.once('end', () => {
          ended = true;
          clearTimeout(timer);
          if (status === 410) resolve(true);
          else if (status >= 200 && status < 300) resolve(false);
          else reject(Error('Apple rechazó el envío.'));
        });
        stream.resume();
        stream.end(body);
      });
    }
  };
}
