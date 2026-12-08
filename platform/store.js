import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serialize, deserialize } from 'node:v8';
import { createClient } from '@libsql/client';
import { roomCode } from './games.js';

const hash = secret => createHash('sha256').update(secret).digest('hex');
const day = 86_400_000;
export const avatars = ['initials', 'person', '🍋', '🐙', '🌵', '🦊', '🎲', '🦋', '🌙', '🍉'];

const schema = `
    CREATE TABLE IF NOT EXISTS rooms (
      game TEXT, code TEXT, payload BLOB NOT NULL, PRIMARY KEY (game, code)
    );
    CREATE TABLE IF NOT EXISTS room_writer (
      slot INTEGER PRIMARY KEY CHECK (slot = 1), owner TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY, secret TEXT UNIQUE NOT NULL, name TEXT NOT NULL, avatar TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profile_handles (
      profile TEXT PRIMARY KEY REFERENCES profiles(id), username TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS google_accounts (
      subject TEXT PRIMARY KEY NOT NULL, profile TEXT UNIQUE NOT NULL REFERENCES profiles(id)
    );
    CREATE TABLE IF NOT EXISTS google_flows (
      state TEXT PRIMARY KEY, ticket TEXT UNIQUE NOT NULL, verifier TEXT NOT NULL, profile TEXT REFERENCES profiles(id),
      expires INTEGER NOT NULL, callback INTEGER NOT NULL DEFAULT 0, subject TEXT, name TEXT, error TEXT
    );
    CREATE TABLE IF NOT EXISTS profile_credentials (
      profile TEXT PRIMARY KEY REFERENCES profiles(id), email TEXT UNIQUE NOT NULL, password TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profile_photos (
      profile TEXT PRIMARY KEY REFERENCES profiles(id), contents BLOB NOT NULL, version TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profile_devices (
      secret TEXT PRIMARY KEY, profile TEXT NOT NULL REFERENCES profiles(id)
    );
    CREATE TABLE IF NOT EXISTS profile_links (
      code TEXT PRIMARY KEY, profile TEXT UNIQUE NOT NULL REFERENCES profiles(id), expires INTEGER NOT NULL
    );
    CREATE TABLE IF NOT EXISTS friends (
      profile TEXT REFERENCES profiles(id), friend TEXT REFERENCES profiles(id),
      PRIMARY KEY (profile, friend)
    );
    CREATE TABLE IF NOT EXISTS tournaments (
      code TEXT PRIMARY KEY, name TEXT NOT NULL, owner TEXT REFERENCES profiles(id), ended INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS members (
      code TEXT REFERENCES tournaments(code), profile TEXT REFERENCES profiles(id),
      PRIMARY KEY (code, profile)
    );
    CREATE TABLE IF NOT EXISTS matches (
      id TEXT PRIMARY KEY, game TEXT NOT NULL, tournament TEXT REFERENCES tournaments(code)
    );
    CREATE TABLE IF NOT EXISTS results (
      match TEXT REFERENCES matches(id), profile TEXT REFERENCES profiles(id), won INTEGER NOT NULL, eligible INTEGER NOT NULL,
      PRIMARY KEY (match, profile)
    );
    CREATE TABLE IF NOT EXISTS closed_results (
      match TEXT, profile TEXT, PRIMARY KEY (match, profile),
      FOREIGN KEY (match, profile) REFERENCES results(match, profile) DEFERRABLE INITIALLY DEFERRED
    );
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY, profile TEXT REFERENCES profiles(id), key TEXT NOT NULL,
      type TEXT NOT NULL, text TEXT NOT NULL, game TEXT NOT NULL, room TEXT NOT NULL,
      created INTEGER NOT NULL, read INTEGER NOT NULL DEFAULT 0, UNIQUE (profile, key)
    );
    CREATE INDEX IF NOT EXISTS notifications_inbox ON notifications(profile, created DESC);
    CREATE INDEX IF NOT EXISTS matches_tournament ON matches(tournament);
    CREATE INDEX IF NOT EXISTS results_profile ON results(profile);
    CREATE TABLE IF NOT EXISTS subscriptions (
      kind TEXT, endpoint TEXT, profile TEXT REFERENCES profiles(id), data TEXT NOT NULL,
      PRIMARY KEY (kind, endpoint)
    );
    CREATE INDEX IF NOT EXISTS subscriptions_profile ON subscriptions(profile);
`;

export function usernameOf(value) {
  const name = typeof value === 'string' ? value.trim().replace(/^@/, '').toLowerCase() : '';
  if (!/^[a-z0-9_]{3,24}$/.test(name)) {
    throw Error('Usa de 3 a 24 letras sin tildes, números o guiones bajos.');
  }
  return name;
}

export class StorageError extends Error {
  constructor(cause) {
    super('La base de datos no está disponible.', { cause });
    this.code = cause?.code;
  }
}

async function databaseRequest(action) {
  try {
    return await action();
  } catch (error) {
    throw new StorageError(error);
  }
}

function databaseAddress(value) {
  const url = new URL(value.replace(/^libsql:\/\//i, 'https://'));
  const local = ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
  if (!(url.protocol === 'https:' || local && url.protocol === 'http:')
    || url.username || url.password || url.search || url.hash) {
    throw Error('TURSO_DATABASE_URL debe ser una URL libsql:// o https:// válida.');
  }
  return url.href;
}

export async function openStore(filename, { databaseUrl, databaseToken } = {}) {
  const remote = !!(databaseUrl || databaseToken);
  if (remote && !(databaseUrl && databaseToken)) {
    throw Error('Configura TURSO_DATABASE_URL y TURSO_AUTH_TOKEN juntos.');
  }

  let url;
  if (remote) {
    try {
      url = databaseAddress(databaseUrl);
    } catch {
      throw Error('TURSO_DATABASE_URL debe ser una URL libsql:// o https:// válida.');
    }
  } else if (filename === ':memory:') {
    url = ':memory:';
  } else {
    const path = resolve(filename);
    mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
    url = pathToFileURL(path).href;
  }

  const client = createClient({
    url,
    authToken: databaseToken,
    fetch(input, options) {
      const timeout = AbortSignal.timeout(4_000);
      const signal = options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout;
      return fetch(input, { ...options, signal });
    }
  });
  const sql = (query, ...args) => ({ sql: query, args });
  const exec = (query, ...args) => databaseRequest(() => client.execute(sql(query, ...args)));
  const batch = statements => databaseRequest(() => client.batch(statements, 'write'));
  const all = async (query, ...args) => (await exec(query, ...args)).rows;
  const get = async (query, ...args) => (await all(query, ...args))[0];

  try {
    if (!remote) {
      await exec('PRAGMA journal_mode = WAL');
      await exec('PRAGMA synchronous = FULL');
      await exec('PRAGMA foreign_keys = ON');
    }
    await databaseRequest(() => client.executeMultiple(schema));
  } catch (error) {
    client.close();
    throw error;
  }

  const profileSelect = `SELECT p.id, p.name, p.avatar, f.version AS photo, h.username FROM profiles p
    LEFT JOIN profile_photos f ON f.profile = p.id LEFT JOIN profile_handles h ON h.profile = p.id`;
  const profileWhere = profileSelect + ' WHERE p.id = ?';
  const noticeInsert = `INSERT OR IGNORE INTO notifications VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`;
  const newNotice = notice => ({ ...notice, id: randomUUID(), created: Date.now(), read: 0 });
  const noticeStatement = notice => sql(noticeInsert, notice.id, notice.profile, notice.key,
    notice.type, notice.text, notice.game, notice.room, notice.created);
  const credentialsInsert = 'INSERT INTO profile_credentials VALUES (?, ?, ?)';

  const friendCode = value => String(value || '').trim();
  function findFriend(value) {
    const code = friendCode(value);
    return /^[a-f0-9]{12}$/i.test(code)
      ? get(profileWhere, code.toUpperCase())
      : get(profileSelect + ' WHERE h.username = ?', usernameOf(code));
  }

  let writer;
  function roomBatch(statements) {
    if (!writer) throw Error('La instancia todavía no ha reclamado la escritura de salas.');
    // An older Render process must roll back the whole write once the new process owns the rooms.
    const guard = sql('UPDATE room_writer SET owner = CASE WHEN owner = ? THEN owner ELSE NULL END WHERE slot = 1', writer);
    return batch([guard, ...statements]);
  }

  async function saveAccount(statements, profileId, credentials, username) {
    try {
      return await batch(statements);
    } catch (error) {
      if (error.code?.startsWith('SQLITE_CONSTRAINT') && username) {
        if (await get('SELECT 1 FROM profile_handles WHERE username = ? AND profile <> ?', username, profileId)) {
          throw Error('Ese nombre de usuario ya está en uso.');
        }
      }
      if (error.code?.startsWith('SQLITE_CONSTRAINT') && credentials) {
        if (await get('SELECT 1 FROM profile_credentials WHERE profile = ?', profileId)) {
          throw Error('Este perfil ya tiene un correo vinculado.');
        }
        if (await get('SELECT 1 FROM profile_credentials WHERE email = ?', credentials.email)) {
          throw Error('Ese correo ya tiene una cuenta. Puedes iniciar sesión.');
        }
      }
      throw error;
    }
  }

  return {
    backend: remote ? 'turso' : 'sqlite',
    close: () => client.close(),
    async claimRoomWriter() {
      const owner = randomUUID();
      await exec('INSERT OR REPLACE INTO room_writer VALUES (1, ?)', owner);
      writer = owner;
    },
    async loadRooms() {
      const rooms = [];
      let cursor = 0;
      for (;;) {
        const rows = await all('SELECT rowid, game, payload FROM rooms WHERE rowid > ? ORDER BY rowid LIMIT 20', cursor);
        for (const row of rows) rooms.push([row.game, deserialize(Buffer.from(row.payload))]);
        if (rows.length < 20) return rooms;
        cursor = rows.at(-1).rowid;
      }
    },
    deleteRooms(rooms) {
      return roomBatch(rooms.map(([game, code]) => sql('DELETE FROM rooms WHERE game = ? AND code = ?', game, code)));
    },
    async commitRoom(game, room, { deleted = false, finish, notices = [] } = {}) {
      const statements = [deleted
        ? sql('DELETE FROM rooms WHERE game = ? AND code = ?', game, room.code)
        : sql('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?)', game, room.code, serialize(room))];
      if (finish) {
        statements.push(sql(`INSERT OR IGNORE INTO matches VALUES (?, ?,
          (SELECT code FROM tournaments WHERE code = ? AND ended = 0))`, finish.id, game, finish.tournament ?? null));
        for (const [profile, won] of finish.results) {
          if (won === null) {
            statements.push(sql(`INSERT OR IGNORE INTO closed_results (match, profile)
              SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM results WHERE match = ? AND profile = ?)`,
            finish.id, profile, finish.id, profile));
          }
          statements.push(sql('INSERT OR IGNORE INTO results VALUES (?, ?, ?, ?)',
            finish.id, profile, Number(won), Number(finish.eligible?.includes(profile) ?? false)));
        }
      }

      const prepared = notices.map(newNotice);
      const results = await roomBatch([...statements, ...prepared.map(noticeStatement)]);
      return prepared.filter((_notice, index) => results[statements.length + 1 + index].rowsAffected);
    },
    authenticate(secret) {
      if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) return null;
      const hashed = hash(secret);
      return get(profileSelect + ` WHERE p.id = COALESCE(
        (SELECT id FROM profiles WHERE secret = ?),
        (SELECT profile FROM profile_devices WHERE secret = ?))`, hashed, hashed);
    },
    profile: id => get(profileWhere, id),
    profiles(ids) {
      if (!ids.length) return [];
      return all(profileSelect + ' WHERE p.id IN (' + ids.map(() => '?').join(',') + ')', ...ids);
    },
    async saveProfile(id, { name, avatar = 'initials', username }, credentials, googleSubject, flowTicket) {
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || name.length > 36 || !avatars.includes(avatar)) throw Error('Escribe un nombre de hasta 36 caracteres.');
      if (username !== undefined) username = usernameOf(username);
      const existing = !!id;
      id ||= randomBytes(6).toString('hex').toUpperCase();
      const token = existing ? undefined : randomBytes(32).toString('hex');
      const statements = [existing
        ? sql('UPDATE profiles SET name = ?, avatar = ? WHERE id = ?', name, avatar, id)
        : sql('INSERT INTO profiles VALUES (?, ?, ?, ?)', id, hash(token), name, avatar)];
      if (username) statements.push(sql(`INSERT INTO profile_handles VALUES (?, ?)
        ON CONFLICT(profile) DO UPDATE SET username = excluded.username`, id, username));
      if (credentials) statements.push(sql(credentialsInsert, id, credentials.email, credentials.password));
      if (googleSubject) statements.push(
        sql(`INSERT INTO google_accounts VALUES ((SELECT subject FROM google_flows
          WHERE ticket = ? AND subject = ? AND profile IS NULL AND expires > ?), ?)`,
        hash(flowTicket), googleSubject, Date.now(), id),
        sql('DELETE FROM google_flows WHERE ticket = ?', hash(flowTicket))
      );
      const result = await saveAccount([...statements, sql(profileWhere, id)], id, credentials, username);
      return { ...result.at(-1).rows[0], ...(token ? { token } : {}) };
    },
    googleAccount: subject => get('SELECT profile FROM google_accounts WHERE subject = ?', subject),
    hasGoogle: async id => !!await get('SELECT 1 FROM google_accounts WHERE profile = ?', id),
    startGoogle: ({ state, ticket, verifier, profile, expires }) => exec(`
      INSERT INTO google_flows (state, ticket, verifier, profile, expires) VALUES (?, ?, ?, ?, ?)`,
      hash(state), hash(ticket), verifier, profile ?? null, expires),
    async claimGoogleCallback(state) {
      return (await exec(`UPDATE google_flows SET callback = 1
        WHERE state = ? AND callback = 0 AND expires > ? RETURNING verifier`, hash(state), Date.now())).rows[0];
    },
    finishGoogleCallback: (state, { subject = null, name = null, error = null }) => exec(
      'UPDATE google_flows SET subject = ?, name = ?, error = ? WHERE state = ?', subject, name, error, hash(state)),
    googleFlow: ticket => get('SELECT profile, subject, name, error FROM google_flows WHERE ticket = ? AND expires > ?',
      hash(ticket), Date.now()),
    async completeGoogle(ticket, profile, subject, linking) {
      const secret = randomBytes(32).toString('hex');
      const filter = 'ticket = ? AND subject = ? AND expires > ?';
      const params = [hash(ticket), subject, Date.now()];
      const create = linking
        ? sql(`INSERT INTO google_accounts (subject, profile)
            SELECT subject, profile FROM google_flows WHERE ${filter}
            ON CONFLICT(subject) DO UPDATE SET profile = CASE
              WHEN google_accounts.profile = excluded.profile THEN google_accounts.profile ELSE NULL END`, ...params)
        : sql(`INSERT INTO profile_devices (secret, profile)
            SELECT ?, ? FROM google_flows WHERE ${filter}`, hash(secret), profile, ...params);
      const result = await batch([create, sql('DELETE FROM google_flows WHERE ' + filter, ...params), sql(profileWhere, profile)]);
      if (!result[0].rowsAffected) throw Error('La solicitud de Google ya se ha usado o ha caducado.');
      return linking ? result.at(-1).rows[0] : { ...result.at(-1).rows[0], token: secret };
    },
    saveCredentials(id, credentials) {
      return saveAccount([sql(credentialsInsert, id, credentials.email, credentials.password)], id, credentials);
    },
    async profileEmail(id) {
      return (await get('SELECT email FROM profile_credentials WHERE profile = ?', id))?.email ?? null;
    },
    credentials: email => get('SELECT profile, password FROM profile_credentials WHERE email = ?', email),
    async issueDevice(id) {
      const token = randomBytes(32).toString('hex');
      const [, result] = await batch([
        sql('INSERT INTO profile_devices VALUES (?, ?)', hash(token), id),
        sql(profileWhere, id)
      ]);
      return { ...result.rows[0], token };
    },
    revokeDevice(id, token) {
      const secret = hash(token);
      return batch([
        sql('DELETE FROM profile_devices WHERE profile = ? AND secret = ?', id, secret),
        sql('UPDATE profiles SET secret = ? WHERE id = ? AND secret = ?', hash(randomBytes(32)), id, secret)
      ]);
    },
    photo: id => get('SELECT contents, version FROM profile_photos WHERE profile = ?', id),
    async savePhoto(id, contents) {
      const [, result] = await batch([
        contents
          ? sql('INSERT OR REPLACE INTO profile_photos VALUES (?, ?, ?)', id, contents, randomUUID())
          : sql('DELETE FROM profile_photos WHERE profile = ?', id),
        sql(profileWhere, id)
      ]);
      return result.rows[0];
    },
    async makeProfileLink(id) {
      const code = randomBytes(12).toString('hex').toUpperCase();
      await exec('INSERT OR REPLACE INTO profile_links VALUES (?, ?, ?)', hash(code), id, Date.now() + 600_000);
      return { code };
    },
    async claimProfileLink(code) {
      code = typeof code === 'string' ? code.replace(/[\s-]/g, '').toUpperCase() : '';
      if (!/^[A-F0-9]{24}$/.test(code)) throw Error('Código de vinculación no válido.');
      const lookup = hash(code), token = randomBytes(32).toString('hex'), secret = hash(token);
      const [created, profile] = await batch([
        sql(`INSERT INTO profile_devices (secret, profile)
          SELECT ?, profile FROM profile_links WHERE code = ? AND expires > ?`, secret, lookup, Date.now()),
        sql(profileSelect + ' WHERE p.id = (SELECT profile FROM profile_devices WHERE secret = ?)', secret),
        sql('DELETE FROM profile_links WHERE code = ? AND EXISTS (SELECT 1 FROM profile_devices WHERE secret = ?)', lookup, secret)
      ]);
      if (!created.rowsAffected) throw Error('El código de vinculación ha caducado o ya se ha usado.');
      return { ...profile.rows[0], token };
    },
    stats: id => all(`SELECT game, count(*) AS played, sum(won) AS wins,
      sum(c.profile IS NULL AND won = 0) AS losses, count(c.profile) AS closed FROM results r
      JOIN matches ON matches.id = r.match
      LEFT JOIN closed_results c ON c.match = r.match AND c.profile = r.profile
      WHERE r.profile = ? GROUP BY game`, id),
    friends: id => all(profileSelect + ` JOIN friends friends ON friends.friend = p.id
      WHERE friends.profile = ? ORDER BY p.name COLLATE NOCASE`, id),
    findFriend,
    async areFriends(id, friend) {
      return !!await get('SELECT 1 FROM friends WHERE profile = ? AND friend = ?', id, friend);
    },
    async addFriend(id, friend) {
      friend = (await findFriend(friend))?.id;
      if (!friend || id === friend) throw Error('Elige el perfil de otra persona.');
      const [capacity] = await batch([
        sql(`SELECT (SELECT count(*) FROM friends WHERE profile = ?) < 100
          AND (SELECT count(*) FROM friends WHERE profile = ?) < 100 AS available`, id, friend),
        sql(`WITH allowed AS MATERIALIZED (
          SELECT (SELECT count(*) FROM friends WHERE profile = ?) < 100
            AND (SELECT count(*) FROM friends WHERE profile = ?) < 100 AS available
        )
        INSERT OR IGNORE INTO friends (profile, friend)
          SELECT ?, ? FROM allowed WHERE available
          UNION ALL SELECT ?, ? FROM allowed WHERE available`, id, friend, id, friend, friend, id)
      ]);
      if (!capacity.rows[0].available) throw Error('La lista de amigos está llena.');
    },
    removeFriend: (id, friend) =>
      exec('DELETE FROM friends WHERE (profile = ? AND friend = ?) OR (profile = ? AND friend = ?)', id, friend, friend, id),
    tournaments: id => all(`SELECT t.* FROM tournaments t JOIN members m ON t.code = m.code WHERE m.profile = ?
      ORDER BY t.ended, t.rowid DESC`, id),
    async createTournament(id, name) {
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || name.length > 48) throw Error('Escribe un nombre de hasta 48 caracteres.');
      for (let attempt = 0; attempt < 5; attempt++) {
        const code = roomCode(() => false);
        try {
          await batch([
            sql('INSERT INTO tournaments (code, name, owner) VALUES (?, ?, ?)', code, name, id),
            sql('INSERT INTO members VALUES (?, ?)', code, id)
          ]);
          return { code, name, owner: id, ended: 0 };
        } catch (error) {
          if (!['SQLITE_CONSTRAINT_PRIMARYKEY', 'SQLITE_CONSTRAINT_UNIQUE'].includes(error.code)) throw error;
        }
      }
      throw Error('No se pudo asignar un código al torneo.');
    },
    async joinTournament(id, code) {
      code = String(code || '').trim().toUpperCase();
      const [read, , member] = await batch([
        sql('SELECT * FROM tournaments WHERE code = ? AND ended = 0', code),
        sql(`INSERT OR IGNORE INTO members (code, profile)
          SELECT code, ? FROM tournaments WHERE code = ? AND ended = 0
            AND (SELECT count(*) FROM members WHERE code = ?) < 100`, id, code, code),
        sql('SELECT 1 FROM members WHERE code = ? AND profile = ?', code, id)
      ]);
      if (!read.rows.length) throw Error('Torneo no disponible.');
      if (!member.rows.length) throw Error('El torneo está lleno.');
      return read.rows[0];
    },
    async finishTournament(id, code) {
      if (!(await exec('UPDATE tournaments SET ended = 1 WHERE code = ? AND owner = ?', code, id)).rowsAffected) {
        throw Error('Solo el organizador puede cerrar el torneo.');
      }
    },
    async activeMember(id, code) {
      return !!(id && code && await get(`SELECT 1 FROM members m JOIN tournaments t ON t.code = m.code
        WHERE m.profile = ? AND m.code = ? AND t.ended = 0`, id, code));
    },
    async tournamentBoard(id, code) {
      if (!await get('SELECT 1 FROM members WHERE code = ? AND profile = ?', code, id)) {
        throw Error('No participas en este torneo.');
      }
      return all(`SELECT p.id, p.name, p.avatar, count(m.id) AS played,
          coalesce(sum(CASE WHEN m.id IS NOT NULL THEN 1 + 2 * r.won END), 0) AS points
        FROM members u JOIN profiles p ON p.id = u.profile
        LEFT JOIN results r ON r.profile = p.id AND r.eligible = 1
          AND NOT EXISTS (SELECT 1 FROM closed_results c WHERE c.match = r.match AND c.profile = r.profile)
        LEFT JOIN matches m ON m.id = r.match AND m.tournament = u.code
        WHERE u.code = ? GROUP BY p.id ORDER BY points DESC, p.name COLLATE NOCASE, p.id`, code);
    },
    inbox: id => all(`SELECT id, type, text, game, room, created, read FROM notifications
      WHERE profile = ? ORDER BY created DESC LIMIT 50`, id),
    readNotice: (id, notice) => exec('UPDATE notifications SET read = 1 WHERE id = ? AND profile = ?', notice, id),
    readAll: id => exec('UPDATE notifications SET read = 1 WHERE profile = ? AND read = 0', id),
    deleteNotice: (id, notice) => exec('DELETE FROM notifications WHERE profile = ? AND id = ?', id, notice),
    clearInbox: id => exec('DELETE FROM notifications WHERE profile = ?', id),
    subscribe: (id, kind, endpoint, data) =>
      exec('INSERT OR REPLACE INTO subscriptions VALUES (?, ?, ?, ?)', kind, endpoint, id, JSON.stringify(data)),
    subscriptions: id => all('SELECT kind, endpoint, data FROM subscriptions WHERE profile = ?', id),
    unsubscribe: (kind, endpoint, id) =>
      exec('DELETE FROM subscriptions WHERE kind = ? AND endpoint = ? AND profile = ?', kind, endpoint, id),
    prune: now => batch([
      sql('DELETE FROM notifications WHERE created < ?', now - 30 * day),
      sql('DELETE FROM profile_links WHERE expires <= ?', now),
      sql('DELETE FROM google_flows WHERE expires <= ?', now)
    ])
  };
}
