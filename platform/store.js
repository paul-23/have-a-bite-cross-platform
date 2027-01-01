import { isConstraint, retrySnapshot, transient } from './storage-resilience.js';
import { backgrounds, milestones, defaultSeasons, seasonAt, editionAt, challengeProgress, gifts } from '../src/rewards.js';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { serialize, deserialize } from 'node:v8';
import { createClient } from '@libsql/client';
import { roomCode } from './games.js';
import { requireCleanName } from './moderation.js';
import { signInTries } from './sign-in-check.js';

const hash = secret => createHash('sha256').update(secret).digest('hex');
const day = 86_400_000;
// «photo» enseña la foto subida; con cualquier otro, la foto sigue guardada pero no la ve nadie más.
export const avatars = ['photo', 'initials', 'person', '🍋', '🐙', '🌵', '🦊', '🎲', '🦋', '🌙', '🍉', '🐱', '🤖', '👾'];

const schema = `
    CREATE TABLE IF NOT EXISTS traffic_daily (
      day TEXT NOT NULL, game TEXT NOT NULL, dimension TEXT NOT NULL, label TEXT NOT NULL, total INTEGER NOT NULL,
      PRIMARY KEY(day,game,dimension,label)
    ) WITHOUT ROWID;
    CREATE TABLE IF NOT EXISTS traffic_batches (id TEXT PRIMARY KEY, created INTEGER NOT NULL);
    CREATE INDEX IF NOT EXISTS traffic_age ON traffic_batches(created);
    CREATE TABLE IF NOT EXISTS rooms (
      game TEXT, code TEXT, payload BLOB NOT NULL, PRIMARY KEY (game, code)
    );
    CREATE TABLE IF NOT EXISTS room_writer (
      slot INTEGER PRIMARY KEY CHECK (slot = 1), owner TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY, secret TEXT UNIQUE NOT NULL, name TEXT NOT NULL, avatar TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS michi_scores (
      profile TEXT NOT NULL REFERENCES profiles(id), level INTEGER NOT NULL, day TEXT NOT NULL,
      attempts INTEGER NOT NULL, points INTEGER, misses INTEGER,
      PRIMARY KEY (profile, level, day)
    );
    CREATE INDEX IF NOT EXISTS michi_stage ON michi_scores(day, level);
    CREATE TABLE IF NOT EXISTS profile_handles (
      profile TEXT PRIMARY KEY REFERENCES profiles(id), username TEXT UNIQUE NOT NULL
    );
    CREATE TABLE IF NOT EXISTS google_accounts (
      subject TEXT PRIMARY KEY NOT NULL, profile TEXT UNIQUE NOT NULL REFERENCES profiles(id), email TEXT
    );
    CREATE TABLE IF NOT EXISTS google_flows (
      state TEXT PRIMARY KEY, ticket TEXT UNIQUE NOT NULL, verifier TEXT NOT NULL, profile TEXT REFERENCES profiles(id),
      expires INTEGER NOT NULL, callback INTEGER NOT NULL DEFAULT 0, subject TEXT, name TEXT, error TEXT, email TEXT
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
    CREATE TABLE IF NOT EXISTS account_links (
      token TEXT PRIMARY KEY NOT NULL, profile TEXT NOT NULL REFERENCES profiles(id), kind TEXT NOT NULL, email TEXT NOT NULL, expires INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS account_links_profile ON account_links(profile);
    CREATE TABLE IF NOT EXISTS app_errors (
      id TEXT PRIMARY KEY NOT NULL, message TEXT NOT NULL, place TEXT, game TEXT, stack TEXT, platforms TEXT NOT NULL, build TEXT, agent TEXT,
      first INTEGER NOT NULL, last INTEGER NOT NULL, total INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open'
    );
    CREATE TABLE IF NOT EXISTS friends (
      profile TEXT REFERENCES profiles(id), friend TEXT REFERENCES profiles(id),
      PRIMARY KEY (profile, friend)
    );
    CREATE TABLE IF NOT EXISTS friend_requests (
      id TEXT PRIMARY KEY NOT NULL, sender TEXT NOT NULL REFERENCES profiles(id),
      recipient TEXT NOT NULL REFERENCES profiles(id), created INTEGER NOT NULL,
      read INTEGER NOT NULL DEFAULT 0, UNIQUE (sender, recipient)
    );
    CREATE INDEX IF NOT EXISTS friend_requests_recipient ON friend_requests(recipient, created);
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
    CREATE TABLE IF NOT EXISTS festival_games (
      profile TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
      event TEXT NOT NULL, edition INTEGER NOT NULL, game TEXT NOT NULL,
      PRIMARY KEY (profile, event, edition, game)
    );
    CREATE INDEX IF NOT EXISTS festival_edition ON festival_games(event, edition);
    CREATE TABLE IF NOT EXISTS brand_images (version TEXT PRIMARY KEY, contents BLOB NOT NULL);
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
    CREATE INDEX IF NOT EXISTS invitations_room ON notifications(game, room) WHERE type = 'invite';
    CREATE INDEX IF NOT EXISTS matches_tournament ON matches(tournament);
    CREATE INDEX IF NOT EXISTS results_profile ON results(profile);
    CREATE TABLE IF NOT EXISTS subscriptions (
      kind TEXT, endpoint TEXT, profile TEXT REFERENCES profiles(id), data TEXT NOT NULL,
      PRIMARY KEY (kind, endpoint)
    );
    CREATE INDEX IF NOT EXISTS subscriptions_profile ON subscriptions(profile);
    CREATE TABLE IF NOT EXISTS blocks (
      profile TEXT NOT NULL REFERENCES profiles(id), blocked TEXT NOT NULL REFERENCES profiles(id),
      created INTEGER NOT NULL, PRIMARY KEY (profile, blocked)
    );
    CREATE INDEX IF NOT EXISTS blocks_blocked ON blocks(blocked);
    CREATE TABLE IF NOT EXISTS reports (
      id TEXT PRIMARY KEY, reporter TEXT, target TEXT, game TEXT, room TEXT, kind TEXT NOT NULL, reason TEXT NOT NULL,
      details TEXT, content TEXT, created INTEGER NOT NULL, status TEXT NOT NULL DEFAULT 'open', note TEXT, resolved INTEGER
    );
    CREATE INDEX IF NOT EXISTS reports_by_author ON reports(reporter, created);
    CREATE INDEX IF NOT EXISTS reports_status ON reports(status, created);
    CREATE TABLE IF NOT EXISTS device_bans (
      device TEXT PRIMARY KEY NOT NULL, name TEXT, reason TEXT, created INTEGER NOT NULL, until INTEGER
    );
    CREATE TABLE IF NOT EXISTS app_settings (key TEXT PRIMARY KEY, value TEXT NOT NULL, updated INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS admin_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, admin TEXT NOT NULL, action TEXT NOT NULL, target TEXT, detail TEXT
    );
    CREATE INDEX IF NOT EXISTS admin_log_at ON admin_log(at);
    CREATE TABLE IF NOT EXISTS apple_accounts (
      subject TEXT PRIMARY KEY NOT NULL, profile TEXT UNIQUE NOT NULL REFERENCES profiles(id), email TEXT, refresh_token TEXT
    );
    CREATE TABLE IF NOT EXISTS apple_flows (
      state TEXT PRIMARY KEY, ticket TEXT UNIQUE NOT NULL, nonce TEXT NOT NULL, profile TEXT REFERENCES profiles(id),
      expires INTEGER NOT NULL, callback INTEGER NOT NULL DEFAULT 0, subject TEXT, name TEXT, email TEXT,
      refresh_token TEXT, error TEXT
    );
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

// Otro servidor ha reclamado las salas de esta misma base de datos.
export class WriterLostError extends StorageError {
  constructor(cause) {
    super(cause);
    this.code = 'ROOM_WRITER_LOST';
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

export function openDatabase(filename, { databaseUrl, databaseToken } = {}) {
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
  return { client, remote };
}

export async function openStore(filename, options) {
  const { client, remote } = openDatabase(filename, options);
  const sql = (query, ...args) => ({ sql: query, args });
  const exec = (query, ...args) => databaseRequest(() => client.execute(sql(query, ...args)));
  const batch = statements => databaseRequest(() => client.batch(statements, 'write'));
  // Repetir una lectura no cambia nada: un tropiezo de la red no debe llegar a quien juega.
  const all = async (query, ...args) => {
    const read = () => exec(query, ...args);
    if (!/^\s*(SELECT|WITH|PRAGMA)\b/i.test(query)) return (await read()).rows;
    return (await read().catch(error => {
      if (!transient(error)) throw error;
      return read();
    })).rows;
  };
  const get = async (query, ...args) => (await all(query, ...args))[0];

  try {
    if (!remote) {
      await exec('PRAGMA journal_mode = WAL');
      await exec('PRAGMA synchronous = FULL');
      await exec('PRAGMA foreign_keys = ON');
    }
    await databaseRequest(() => client.executeMultiple(schema));
    // Columnas añadidas después de la primera versión. ALTER TABLE es idempotente gracias a la comprobación previa.
    for (const [table, column, type] of [
      ['google_accounts', 'email', 'TEXT'], ['google_flows', 'email', 'TEXT'],
      ['profiles', 'created', 'INTEGER'], ['profiles', 'last_seen', 'INTEGER'], ['profiles', 'suspended', 'INTEGER'],
      ['profiles', 'adult_confirmed', 'INTEGER'], ['profiles', 'frame', 'TEXT'], ['profiles', 'backdrop', 'TEXT'],
      ['profiles', 'suspended_until', 'INTEGER'], ['profiles', 'suspended_reason', 'TEXT'],
      ['festival_games', 'played', 'INTEGER NOT NULL DEFAULT 1'], ['festival_games', 'won', 'INTEGER NOT NULL DEFAULT 0'],
      ...['google_flows', 'apple_flows'].flatMap(table => [[table, 'browser', 'TEXT'], [table, 'code', 'TEXT'], [table, 'modern', 'INTEGER NOT NULL DEFAULT 0'], [table, 'tries', 'INTEGER NOT NULL DEFAULT 0']]),
      ['reports', 'player', 'TEXT'], ['reports', 'device', 'TEXT'], ['reports', 'trail', 'TEXT']
    ]) {
      const hasColumn = async () => (await all('PRAGMA table_info(' + table + ')')).some(item => item.name === column);
      if (!await hasColumn()) {
        try {
          await exec('ALTER TABLE ' + table + ' ADD COLUMN ' + column + ' ' + type);
        } catch (error) {
          if (!await hasColumn()) throw error;
        }
      }
    }
    await exec('UPDATE profiles SET last_seen = ? WHERE last_seen IS NULL', Date.now());
    // La tabla de premios nació a la vez que los retos configurables y que el avatar «photo». Que no exista marca el único
    // momento de convertir lo anterior: tres juegos distintos daban el conjunto y tener foto era enseñarla siempre.
    if (!await get("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'festival_awards'")) {
      await databaseRequest(() => client.batch([
        sql(`CREATE TABLE IF NOT EXISTS festival_awards (
          profile TEXT NOT NULL REFERENCES profiles(id), event TEXT NOT NULL, edition INTEGER NOT NULL, gift TEXT NOT NULL, created INTEGER NOT NULL,
          PRIMARY KEY (profile, event, edition)
        )`),
        sql(`INSERT OR IGNORE INTO festival_awards SELECT profile, event, edition, event, ? FROM festival_games
          GROUP BY profile, event, edition HAVING count(*) >= 3`, Date.now()),
        sql(`UPDATE profiles SET avatar = 'photo' WHERE avatar NOT IN ('⛄', '🎃', '🌞') AND id IN (SELECT profile FROM profile_photos)`)
      ], 'write'));
    }
    await databaseRequest(() => client.executeMultiple(`
      CREATE UNIQUE INDEX IF NOT EXISTS google_accounts_email ON google_accounts(email);
      CREATE TRIGGER IF NOT EXISTS credentials_email_owner BEFORE INSERT ON profile_credentials
      WHEN EXISTS (SELECT 1 FROM google_accounts WHERE email = NEW.email AND profile <> NEW.profile)
      BEGIN SELECT RAISE(ABORT, 'email reserved by Google'); END;
    `));
  } catch (error) {
    client.close();
    throw error;
  }

  const statsQuery = `SELECT game, count(*) AS played, sum(won = 1) AS wins,
      sum(c.profile IS NULL AND won = 0) AS losses, count(c.profile) AS closed FROM results r
      JOIN matches ON matches.id = r.match
      LEFT JOIN closed_results c ON c.match = r.match AND c.profile = r.profile
      WHERE r.profile = ? GROUP BY game`;
  const stats = id => all(statsQuery, id);
  // Las temporadas viven en los ajustes y se leen en cada partida terminada: se guardan aquí para no consultarlas.
  const readSetting = async key => {
    const row = await get('SELECT value FROM app_settings WHERE key = ?', key);
    try { return row ? JSON.parse(row.value) : null; } catch { return null; }
  };
  let seasons = await readSetting('seasons').catch(() => null) ?? defaultSeasons;
  const progressQuery = 'SELECT event, edition, game, played, won FROM festival_games WHERE profile = ?';
  const awardsQuery = 'SELECT DISTINCT gift FROM festival_awards WHERE profile = ?';
  const festival = async id => summarizeSeason(...(await databaseRequest(() => client.batch([sql(progressQuery, id), sql(awardsQuery, id)], 'read'))).map(result => result.rows));
  function summarizeSeason(rows, awards) {
    const season = seasonAt(new Date(), seasons), unlocked = awards.map(row => row.gift).filter(gift => Object.hasOwn(gifts, gift));
    if (!season) return { current: null, total: 0, unlocked };
    const played = rows.filter(row => row.event === season.id && row.edition === season.year);
    const challenges = challengeProgress(season.challenges, played);
    // «id» es el premio y «total», los juegos distintos: es lo que leen las versiones anteriores de la app.
    return { current: { id: season.gift, season: season.id, name: season.name, year: season.year, to: season.to, challenges },
      total: played.length, unlocked };
  }
  // Da el premio a quien ya cumple todos los retos de una edición: a una persona al terminar su partida o a todas si cambian los retos.
  function awardStatement(season, profile) {
    const conditions = [], values = [];
    for (const { type, target, game } of season.challenges) {
      const column = type === 'win' ? 'won' : 'played';
      conditions.push(type === 'variety' ? 'count(*) >= ?' : game ? `sum(CASE WHEN game = ? THEN ${column} ELSE 0 END) >= ?` : `sum(${column}) >= ?`);
      values.push(...(type !== 'variety' && game ? [game] : []), target);
    }
    return sql(`INSERT OR IGNORE INTO festival_awards SELECT profile, event, edition, ?, ? FROM festival_games
      WHERE event = ? AND edition = ?${profile ? ' AND profile = ?' : ''} GROUP BY profile HAVING ${conditions.join(' AND ')}`,
    season.gift, Date.now(), season.id, season.year, ...(profile ? [profile] : []), ...values);
  }
  // Lo que ve el resto: la foto solo sale si la persona la ha elegido como avatar. Su propia cuenta la recibe siempre.
  const profileColumns = photo => `SELECT p.id, p.name, p.avatar, p.frame, p.backdrop, ${photo} AS photo, h.username FROM profiles p
    LEFT JOIN profile_photos f ON f.profile = p.id LEFT JOIN profile_handles h ON h.profile = p.id`;
  const profileSelect = profileColumns("CASE WHEN p.avatar = 'photo' THEN f.version END");
  const ownSelect = profileColumns('f.version'), profileWhere = ownSelect + ' WHERE p.id = ?';
  const liftSuspension = 'UPDATE profiles SET suspended = NULL, suspended_until = NULL, suspended_reason = NULL WHERE suspended_until < ?';
  const noticeInsert = `INSERT OR IGNORE INTO notifications VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)`;
  // Guarda el identificador en el propio aviso para que un reintento reconozca el que ya escribió.
  const newNotice = notice => {
    notice.id ??= randomUUID();
    notice.created ??= Date.now();
    return { ...notice, read: 0 };
  };
  const noticeStatement = notice => sql(noticeInsert, notice.id, notice.profile, notice.key,
    notice.type, notice.text, notice.game, notice.room, notice.created);
  const inviteByRoom = (game, room) => sql("DELETE FROM notifications WHERE type = 'invite' AND game = ? AND room = ? RETURNING id, profile", game, room);
  const credentialsInsert = 'INSERT INTO profile_credentials VALUES (?, ?, ?)';
  const friendCode = value => typeof value === 'string' ? value.trim() : '';
  function findFriend(value) {
    const code = friendCode(value);
    return /^[a-f0-9]{12}$/i.test(code)
      ? get(profileSelect + ' WHERE p.id = ?', code.toUpperCase())
      : get(profileSelect + ' WHERE h.username = ?', usernameOf(code));
  }

  let writer;
  async function roomBatch(statements) {
    if (!writer) throw Error('La instancia todavía no ha reclamado la escritura de salas.');
    // An older Render process must roll back the whole write once the new process owns the rooms.
    const guard = sql('UPDATE room_writer SET owner = CASE WHEN owner = ? THEN owner ELSE NULL END WHERE slot = 1', writer);
    try {
      return await batch([guard, ...statements]);
    } catch (error) {
      if (isConstraint(error)) {
        const current = await get('SELECT owner FROM room_writer WHERE slot = 1');
        if (current?.owner !== writer) throw new WriterLostError(error.cause);
      }
      throw error;
    }
  }

  async function saveAccount(statements, profileId, credentials, username) {
    try {
      return await batch(statements);
    } catch (error) {
      if (isConstraint(error) && username) {
        if (await get('SELECT 1 FROM profile_handles WHERE username = ? AND profile <> ?', username, profileId)) {
          throw Error('Ese nombre de usuario ya está en uso.');
        }
      }
      if (isConstraint(error) && credentials) {
        if (await get('SELECT 1 FROM profile_credentials WHERE profile = ?', profileId)) {
          throw Error('Este perfil ya tiene un correo vinculado.');
        }
        if (await get('SELECT 1 FROM profile_credentials WHERE email = ?', credentials.email)) {
          throw Error('Ese correo ya tiene una cuenta. Entra con correo y contraseña. Puedes vincular Google desde Perfil → Cuenta.');
        }
        if (await get('SELECT 1 FROM google_accounts WHERE email = ? AND profile <> ?', credentials.email, profileId)) {
          throw Error('Ese correo ya tiene una cuenta de Google. Entra con Google y añade una contraseña desde Perfil → Cuenta.');
        }
      }
      throw error;
    }
  }

  return {
    backend: remote ? 'turso' : 'sqlite',
    close: () => client.close(),
    // Claim and rename in one write transaction. A collision must leave
    // both rooms and the previous instance's write access intact.
    async claimRoomWriter(ids = {}, oldTitles, newTitles) {
      const owner = randomUUID();
      const statements = [sql('INSERT OR REPLACE INTO room_writer VALUES (1, ?)', owner)];
      for (const [old, id] of Object.entries(ids)) {
        statements.push(
          sql('UPDATE rooms SET game = ? WHERE game = ?', id, old),
          sql('UPDATE matches SET game = ? WHERE game = ?', id, old),
          sql('UPDATE notifications SET game = ? WHERE game = ?', id, old),
          sql('UPDATE reports SET game = ? WHERE game = ?', id, old),
          // Las visitas y partidas del nombre anterior se suman a las del actual.
          sql(`INSERT INTO traffic_daily SELECT day, ?, dimension, label, total FROM traffic_daily WHERE game = ?
            ON CONFLICT(day,game,dimension,label) DO UPDATE SET total = traffic_daily.total + excluded.total`, id, old),
          sql('DELETE FROM traffic_daily WHERE game = ?', old),
          sql(`UPDATE OR IGNORE notifications SET key = 'invite:' || ? || substr(key, length(?) + 8)
            WHERE key LIKE 'invite:' || ? || ':%'`, id, old, old),
          sql('UPDATE notifications SET text = replace(text, ?, ?) WHERE game = ?', ' ' + oldTitles[old] + '.', ' ' + newTitles[id] + '.', id)
        );
      }
      await batch(statements);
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
      return roomBatch(rooms.flatMap(([game, code]) => [sql('DELETE FROM rooms WHERE game = ? AND code = ?', game, code), inviteByRoom(game, code)]));
    },
    invitedRooms: () => all("SELECT DISTINCT game, room FROM notifications WHERE type = 'invite'"),
    expireInvitedRooms: rooms => roomBatch(rooms.map(({ game, room }) => inviteByRoom(game, room))),
    invitation: (profile, id) => get("SELECT id, profile, key, game, room FROM notifications WHERE type = 'invite' AND profile = ? AND id = ?", profile, id),
    sentInvitation: (profile, key) => get(
      "SELECT id, profile, key, type, text, game, room, created, read FROM notifications WHERE type = 'invite' AND profile = ? AND key = ?", profile, key),
    async removeInvitation(profile, id) {
      const [, result] = await roomBatch([sql("DELETE FROM notifications WHERE type = 'invite' AND profile = ? AND id = ? RETURNING id, profile", profile, id)]);
      return result.rows;
    },
    michiHistory: (id, today) => all(`SELECT level, day, attempts, points, misses FROM michi_scores
      WHERE profile = ? AND (day = '' OR day = ?) ORDER BY level`, id, today),
    async michiRanking(id, day, level) {
      // Only a completed challenge counts. An unfinished attempt at the next
      // level must not put someone behind a player who stopped playing.
      const general = !day && !level;
      const order = general
        ? 'level DESC, attempts ASC, daily DESC, misses ASC, points DESC'
        : 'attempts ASC, misses ASC, points DESC';
      return all(`WITH totals AS (
          SELECT profile, max(level) AS level, sum(level = 0) AS daily,
            sum(CASE WHEN level > 0 OR ? <> '' THEN attempts ELSE 0 END) AS attempts,
            sum(misses) AS misses, sum(points) AS points
          FROM michi_scores WHERE points IS NOT NULL ${general ? '' : 'AND day = ? AND level = ?'}
          GROUP BY profile
        ), ranked AS (
          SELECT *, rank() OVER (ORDER BY ${order}) AS place,
            row_number() OVER (ORDER BY ${order}, profile) AS position FROM totals
        )
        SELECT r.level, r.daily, r.attempts, r.misses, r.points, r.place, r.profile = ? AS mine,
          coalesce('@' || h.username, p.name) AS name
        FROM ranked r JOIN profiles p ON p.id = r.profile LEFT JOIN profile_handles h ON h.profile = p.id
        WHERE position <= 50 OR r.profile = ? ORDER BY position`,
        day, ...(general ? [] : [day, level]), id ?? '', id ?? '');
    },
    async commitRoom(game, room, { newSolo = false, deleted = false, finish, notices = [], expireInvitations = false, joinedProfile, invitation, repeated = false } = {}) {
      const statements = [deleted
        ? sql('DELETE FROM rooms WHERE game = ? AND code = ?', game, room.code)
        : sql('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?)', game, room.code, serialize(room))];
      if (game === 'michi-club' && room.solo?.ranked) {
        const { level, day } = room.solo;
        const [p] = room.players;
        if (newSolo) {
          statements.push(sql(`INSERT INTO michi_scores(profile, level, day, attempts) VALUES (?, ?, ?, 1)
            ON CONFLICT(profile,level,day) DO UPDATE SET attempts = attempts + 1 WHERE points IS NULL`,
          p.profile, level, day));
        } else if (finish && room.match?.outcome === 'completed' && p.found.length === room.size) {
          statements.push(sql(`UPDATE michi_scores SET points = ?, misses = ?
            WHERE profile = ? AND level = ? AND day = ? AND points IS NULL`,
          p.score, p.misses.length, p.profile, level, day));
        }
      }
      if (finish) {
        statements.push(sql(`INSERT OR IGNORE INTO matches VALUES (?, ?,
          (SELECT code FROM tournaments WHERE code = ? AND ended = 0))`, finish.id, game, finish.tournament ?? null));
        const season = seasonAt(new Date(), seasons);
        for (const [profile, won] of finish.results) {
          if (won === null) {
            statements.push(sql(`INSERT OR IGNORE INTO closed_results (match, profile)
              SELECT ?, ? WHERE NOT EXISTS (SELECT 1 FROM results WHERE match = ? AND profile = ?)`,
            finish.id, profile, finish.id, profile));
          }
          // A completed social session counts as played, without a win or loss.
          statements.push(sql('INSERT OR IGNORE INTO results VALUES (?, ?, ?, ?)',
            finish.id, profile, won === 'played' ? -1 : Number(won),
            Number(won !== 'played' && (finish.eligible?.includes(profile) ?? false))));
          // changes() corresponde al INSERT de results inmediatamente anterior.
          // Repetir un cierre o reintentar un resultado de otra edición no da progreso.
          if (season && won !== null) statements.push(sql(`INSERT INTO festival_games (profile, event, edition, game, played, won)
            SELECT ?, ?, ?, ?, 1, ? WHERE changes() = 1
            ON CONFLICT(profile, event, edition, game) DO UPDATE SET played = played + 1, won = won + excluded.won`,
          profile, season.id, season.year, game, Number(won === true)), awardStatement(season, profile));
        }
      }

      let removalIndex;
      if (deleted || expireInvitations || joinedProfile || invitation) {
        removalIndex = statements.length + 1;
        statements.push(deleted || expireInvitations ? inviteByRoom(game, room.code) : invitation
          ? sql("DELETE FROM notifications WHERE type = 'invite' AND profile = ? AND id = ? RETURNING id, profile", invitation.profile, invitation.id)
          : sql("DELETE FROM notifications WHERE type = 'invite' AND game = ? AND room = ? AND profile = ? RETURNING id, profile", game, room.code, joinedProfile));
      }
      const prepared = notices.map(newNotice);
      const writes = [...statements, ...prepared.map(noticeStatement)];
      // Creating a ranked attempt increments a counter and is not idempotent.
      const results = newSolo ? await roomBatch(writes) : await retrySnapshot(attempt => {
        if (!attempt && !repeated || !prepared.length) return roomBatch(writes);
        // A lost HTTP response can hide a committed INSERT. Check only IDs
        // generated for this call, never a previous notice with the same key.
        const ids = prepared.map(n => n.id);
        return roomBatch([...writes, sql(
          'SELECT id FROM notifications WHERE id IN (' + ids.map(() => '?').join(',') + ')', ...ids
        )]);
      });
      const confirmed = results.length > writes.length + 1 ? new Set(results.at(-1).rows.map(r => r.id)) : null;
      return {
        notices: prepared.filter((notice, index) => confirmed
          ? confirmed.has(notice.id) : results[statements.length + 1 + index].rowsAffected),
        removed: removalIndex === undefined ? [] : results[removalIndex].rows
      };
    },
    async authenticate(secret, { includeAdult = false } = {}) {
      if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) return null;
      const hashed = hash(secret);
      const row = await get(profileSelect.replace('SELECT p.id,', 'SELECT p.last_seen AS seen, p.adult_confirmed AS adultConfirmed, p.id,') + ` WHERE p.id = COALESCE(
        (SELECT id FROM profiles WHERE secret = ?),
        (SELECT profile FROM profile_devices WHERE secret = ?)) AND p.suspended IS NULL`, hashed, hashed);
      if (!row) return null;
      const { seen, adultConfirmed, ...profile } = row;
      const now = Date.now();
      // Basta con una precisión de horas para aplicar los plazos de conservación.
      if (!seen || now - seen > 6 * 3_600_000) {
        void exec('UPDATE profiles SET last_seen = ? WHERE id = ?', now, profile.id).catch(() => {});
      }
      return includeAdult ? { profile, adult: !!adultConfirmed } : profile;
    },
    profile: id => get(profileSelect + ' WHERE p.id = ?', id),
    profiles(ids) {
      if (!ids.length) return [];
      return all(profileSelect + ' WHERE p.id IN (' + ids.map(() => '?').join(',') + ')', ...ids);
    },
    async saveProfile(id, { name, avatar = 'initials', username, frame, backdrop }, credentials, google, linked = () => []) {
      name = typeof name === 'string' ? name.trim() : '';
      const special = Object.entries(gifts).filter(([, gift]) =>
        gift.avatar === avatar || gift.style === backdrop || gift.style === frame);
      if (special.length) {
        const earned = id ? (await festival(id)).unlocked : [];
        if (special.some(([key]) => !earned.includes(key))) throw Error('Completa el reto de temporada para desbloquearlo.');
      }
      if (avatar === 'photo' && !(id && await get('SELECT 1 FROM profile_photos WHERE profile = ?', id))) avatar = 'initials';
      if (!name || name.length > 36 || (!avatars.includes(avatar) && !special.some(([, gift]) => gift.avatar === avatar))) throw Error('Escribe un nombre de hasta 36 caracteres.');
      requireCleanName(name);
      if (username !== undefined) username = requireCleanName(usernameOf(username), 'Ese nombre de usuario no está permitido. Elige otro.');
      if (backdrop !== undefined && (typeof backdrop !== 'string' || !Object.hasOwn(backgrounds, backdrop))) {
        throw Error('Fondo no válido.');
      }
      if (frame !== undefined && frame !== 'none' && !special.some(([, gift]) => gift.style === frame)) {
        const unlocked = id && milestones(await stats(id)).some(m => m.frame === frame && m.earned);
        if (!unlocked || typeof frame !== 'string') throw Error('Ese marco aún está bloqueado.');
      }
      const existing = !!id;
      id ||= randomBytes(6).toString('hex').toUpperCase();
      const token = existing ? undefined : randomBytes(32).toString('hex');
      const statements = [existing
        ? sql('UPDATE profiles SET name = ?, avatar = ? WHERE id = ?', name, avatar, id)
        : sql('INSERT INTO profiles (id, secret, name, avatar, created, last_seen) VALUES (?, ?, ?, ?, ?, ?)',
          id, hash(token), name, avatar, Date.now(), Date.now())];
      if (backdrop !== undefined || frame !== undefined) statements.push(sql(
        'UPDATE profiles SET backdrop = coalesce(?, backdrop), frame = coalesce(?, frame) WHERE id = ?',
        backdrop ?? null, frame ?? null, id));
      if (username) statements.push(sql(`INSERT INTO profile_handles VALUES (?, ?)
        ON CONFLICT(profile) DO UPDATE SET username = excluded.username`, id, username));
      if (credentials) statements.push(sql(credentialsInsert, id, credentials.email, credentials.password));
      if (google) {
        const ticket = hash(google.ticket);
        statements.push(
          sql(`INSERT INTO google_accounts (subject, profile, email) VALUES (
            (SELECT subject FROM google_flows WHERE ticket = ? AND subject = ? AND profile IS NULL AND expires > ?
              AND NOT EXISTS (SELECT 1 FROM profile_credentials c WHERE c.email = google_flows.email)), ?, ?)`,
          ticket, google.subject, Date.now(), id, google.email),
          sql('DELETE FROM google_flows WHERE ticket = ?', ticket)
        );
      }
      statements.push(...linked(id));
      const result = await saveAccount([...statements, sql(profileWhere, id)], id, credentials, username);
      return { ...result.at(-1).rows[0], ...(token ? { token } : {}) };
    },
    googleAccount: subject => get('SELECT profile FROM google_accounts WHERE subject = ?', subject),

    // Sign in with Apple (AUDITORIA.md T-10). Mismo esquema que Google: flujo de un solo uso y caducidad de 10 minutos.
    startApple: ({ state, ticket, nonce, profile, expires, browser = null, modern = false }) => exec(`
      INSERT INTO apple_flows (state, ticket, nonce, profile, expires, browser, modern) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      hash(state), hash(ticket), nonce, profile ?? null, expires, browser, Number(modern)),
    async claimAppleCallback(state) {
      return (await exec(`UPDATE apple_flows SET callback = 1
        WHERE state = ? AND callback = 0 AND expires > ? RETURNING nonce, browser, modern`, hash(state), Date.now())).rows[0];
    },
    finishAppleCallback: (state, { subject = null, name = null, email = null, refreshToken = null, error = null, code = null }) => exec(
      'UPDATE apple_flows SET subject = ?, name = ?, email = ?, refresh_token = ?, error = ?, code = ? WHERE state = ?',
      subject, name, email, refreshToken, error, code, hash(state)),
    // Códigos de un acceso que ha vuelto por otra ventana: unos pocos intentos y se acabó.
    missCode: (provider, ticket) => batch([
      sql(`UPDATE ${provider}_flows SET tries = tries + 1 WHERE ticket = ?`, hash(ticket)),
      sql(`DELETE FROM ${provider}_flows WHERE ticket = ? AND tries >= ?`, hash(ticket), signInTries)
    ]),
    clearCode: (provider, ticket) => exec(`UPDATE ${provider}_flows SET code = NULL WHERE ticket = ?`, hash(ticket)),
    appleFlow: ticket => get('SELECT profile, subject, name, email, refresh_token AS refreshToken, error, code, modern FROM apple_flows WHERE ticket = ? AND expires > ?',
      hash(ticket), Date.now()),
    appleAccount: subject => get('SELECT profile FROM apple_accounts WHERE subject = ?', subject),
    profileApple: id => get('SELECT email, refresh_token AS refreshToken FROM apple_accounts WHERE profile = ?', id),
    // Sentencias para crear la vinculación dentro del mismo lote que el alta del perfil.
    appleLink: (ticket, { subject, email, refreshToken }) => id => [
      sql('INSERT INTO apple_accounts (subject, profile, email, refresh_token) VALUES (?, ?, ?, ?)', subject, id, email ?? null, refreshToken ?? null),
      sql('DELETE FROM apple_flows WHERE ticket = ?', hash(ticket))
    ],
    async linkApple(ticket, profile, flow) {
      const [inserted] = await batch([
        sql(`INSERT INTO apple_accounts (subject, profile, email, refresh_token)
          SELECT subject, ?, email, refresh_token FROM apple_flows WHERE ticket = ? AND subject = ? AND expires > ?
          ON CONFLICT(subject) DO NOTHING`, profile, hash(ticket), flow.subject, Date.now()),
        sql('DELETE FROM apple_flows WHERE ticket = ?', hash(ticket))
      ]);
      if (!inserted.rowsAffected) throw Error('Ese acceso de Apple ya está vinculado a otro perfil.');
    },
    async signInApple(ticket, profile, flow) {
      const secret = randomBytes(32).toString('hex');
      const [created, , , result] = await batch([
        sql(`INSERT INTO profile_devices (secret, profile)
          SELECT ?, ? FROM apple_flows WHERE ticket = ? AND subject = ? AND expires > ?`, hash(secret), profile, hash(ticket), flow.subject, Date.now()),
        sql('UPDATE apple_accounts SET refresh_token = coalesce(?, refresh_token), email = coalesce(?, email) WHERE subject = ?',
          flow.refreshToken ?? null, flow.email ?? null, flow.subject),
        sql('DELETE FROM apple_flows WHERE ticket = ?', hash(ticket)),
        sql(profileWhere, profile)
      ]);
      if (!created.rowsAffected) throw Error('La solicitud de Apple ya se ha usado o ha caducado.');
      return { ...result.rows[0], token: secret };
    },
    profileGoogle: id => get('SELECT email FROM google_accounts WHERE profile = ?', id),
    startGoogle: ({ state, ticket, verifier, profile, expires, browser = null, modern = false }) => exec(`
      INSERT INTO google_flows (state, ticket, verifier, profile, expires, browser, modern) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      hash(state), hash(ticket), verifier, profile ?? null, expires, browser, Number(modern)),
    async claimGoogleCallback(state) {
      return (await exec(`UPDATE google_flows SET callback = 1
        WHERE state = ? AND callback = 0 AND expires > ? RETURNING verifier, browser, modern`, hash(state), Date.now())).rows[0];
    },
    finishGoogleCallback: (state, { subject = null, name = null, error = null, email = null, code = null }) => exec(
      'UPDATE google_flows SET subject = ?, name = ?, error = ?, email = ?, code = ? WHERE state = ?', subject, name, error, email, code, hash(state)),
    googleFlow: ticket => get('SELECT profile, subject, name, error, email, code, modern FROM google_flows WHERE ticket = ? AND expires > ?',
      hash(ticket), Date.now()),
    async completeGoogle(ticket, profile, subject, linking) {
      const secret = randomBytes(32).toString('hex');
      const filter = 'ticket = ? AND subject = ? AND expires > ?';
      const params = [hash(ticket), subject, Date.now()];
      const create = linking
        ? sql(`INSERT INTO google_accounts (subject, profile, email)
            SELECT subject, profile, email FROM google_flows WHERE ${filter}
              AND NOT EXISTS (SELECT 1 FROM profile_credentials c WHERE c.email = google_flows.email AND c.profile <> google_flows.profile)
            ON CONFLICT(subject) DO UPDATE SET profile = CASE
              WHEN google_accounts.profile = excluded.profile THEN google_accounts.profile ELSE NULL END,
              email = coalesce(excluded.email, google_accounts.email)`, ...params)
        : sql(`INSERT INTO profile_devices (secret, profile)
            SELECT ?, ? FROM google_flows WHERE ${filter}`, hash(secret), profile, ...params);
      const statements = [create];
      if (!linking) statements.push(sql(`UPDATE OR IGNORE google_accounts SET email = coalesce(
        (SELECT email FROM google_flows WHERE ${filter}), email) WHERE profile = ?`, ...params, profile));
      statements.push(sql('DELETE FROM google_flows WHERE ' + filter, ...params), sql(profileWhere, profile));
      const result = await batch(statements);
      if (!result[0].rowsAffected) throw Error('La solicitud de Google ya se ha usado o ha caducado.');
      return linking ? result.at(-1).rows[0] : { ...result.at(-1).rows[0], token: secret };
    },
    saveCredentials(id, credentials) {
      return saveAccount([sql(credentialsInsert, id, credentials.email, credentials.password)], id, credentials);
    },
    async profileEmail(id) {
      return (await get('SELECT email FROM profile_credentials WHERE profile = ?', id))?.email ?? null;
    },
    // Enlaces que llegan por correo para recuperar la contraseña o borrar la cuenta. En la base de datos solo queda un
    // resumen del código, así que leerla no permite usarlo. Pedir otro anula el anterior.
    async accountsByEmail(email) {
      const rows = await all(`SELECT c.profile, 'password' AS kind, h.username, p.name FROM profile_credentials c JOIN profiles p ON p.id = c.profile LEFT JOIN profile_handles h ON h.profile = p.id WHERE c.email = ?1
        UNION ALL SELECT g.profile, 'google', h.username, p.name FROM google_accounts g JOIN profiles p ON p.id = g.profile LEFT JOIN profile_handles h ON h.profile = p.id WHERE g.email = ?1
        UNION ALL SELECT a.profile, 'apple', h.username, p.name FROM apple_accounts a JOIN profiles p ON p.id = a.profile LEFT JOIN profile_handles h ON h.profile = p.id WHERE a.email = ?1`, email);
      return rows.map(row => ({ ...row }));
    },
    async createAccountLink({ profile, kind, email, minutes }) {
      const token = randomBytes(32).toString('base64url'), now = Date.now();
      await batch([
        sql('DELETE FROM account_links WHERE expires < ? OR (profile = ? AND kind = ?)', now, profile, kind),
        sql('INSERT INTO account_links VALUES (?, ?, ?, ?, ?)', hash(token), profile, kind, email, now + minutes * 60_000)
      ]);
      return token;
    },
    accountLink: (token, kind) => get(`SELECT l.profile, l.email, p.name, h.username FROM account_links l JOIN profiles p ON p.id = l.profile
      LEFT JOIN profile_handles h ON h.profile = p.id WHERE l.token = ? AND l.kind = ? AND l.expires > ?`, hash(token), kind, Date.now()),
    // Todo en un lote y condicionado al mismo enlace: si dos peticiones llegan a la vez, solo una lo encuentra.
    async resetPassword(token, password) {
      const mine = `(SELECT profile FROM account_links WHERE token = ? AND kind = 'reset' AND expires > ?)`, now = Date.now(), args = [hash(token), now];
      const results = await batch([
        sql(`UPDATE profile_credentials SET password = ? WHERE profile = ${mine} AND email = (SELECT email FROM account_links WHERE token = ?) RETURNING profile, email`, password, ...args, args[0]),
        sql(`DELETE FROM profile_devices WHERE profile = ${mine}`, ...args),
        sql(`DELETE FROM profile_links WHERE profile = ${mine}`, ...args),
        sql(`UPDATE profiles SET secret = ? WHERE id = ${mine}`, hash(randomBytes(32)), ...args),
        sql(`DELETE FROM account_links WHERE profile = ${mine}`, ...args)
      ]);
      return results[0].rows[0] ? { ...results[0].rows[0] } : null;
    },
    async claimDeletion(token) {
      return (await all("DELETE FROM account_links WHERE token = ? AND kind = 'delete' AND expires > ? RETURNING profile", hash(token), Date.now()))[0]?.profile ?? null;
    },
    // Solo si nadie la ha cambiado entre medias.
    renewPassword: (profile, old, next) => exec('UPDATE profile_credentials SET password = ? WHERE profile = ? AND password = ?', next, profile, old),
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
    // Subir una foto la estrena; quitarla devuelve las iniciales solo a quien la llevaba puesta.
    async savePhoto(id, contents) {
      const [, , result] = await batch([
        contents
          ? sql('INSERT OR REPLACE INTO profile_photos VALUES (?, ?, ?)', id, contents, randomUUID())
          : sql('DELETE FROM profile_photos WHERE profile = ?', id),
        contents ? sql("UPDATE profiles SET avatar = 'photo' WHERE id = ?", id)
          : sql("UPDATE profiles SET avatar = 'initials' WHERE id = ? AND avatar = 'photo'", id),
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
        sql(ownSelect + ' WHERE p.id = (SELECT profile FROM profile_devices WHERE secret = ?)', secret),
        sql('DELETE FROM profile_links WHERE code = ? AND EXISTS (SELECT 1 FROM profile_devices WHERE secret = ?)', lookup, secret)
      ]);
      if (!created.rowsAffected) throw Error('El código de vinculación ha caducado o ya se ha usado.');
      return { ...profile.rows[0], token };
    },
    async saveTraffic({id,rows}) {
      if (!rows.length) return;
      const time = Date.now();
      await batch([
        sql(`INSERT INTO traffic_daily (day,game,dimension,label,total)
          SELECT json_extract(value,'$.day'),json_extract(value,'$.game'),json_extract(value,'$.dimension'),
            json_extract(value,'$.label'),json_extract(value,'$.total') FROM json_each(?)
          WHERE NOT EXISTS (SELECT 1 FROM traffic_batches WHERE id = ?)
          ON CONFLICT(day,game,dimension,label) DO UPDATE SET total=CASE WHEN excluded.dimension LIKE 'peak-%'
            THEN max(traffic_daily.total,excluded.total) ELSE traffic_daily.total+excluded.total END`,
          JSON.stringify(rows), id),
        sql('INSERT OR IGNORE INTO traffic_batches VALUES (?,?)', id, time),
        sql('DELETE FROM traffic_batches WHERE created < ?', time - 86400000)
      ]);
    },
    // Todo lo que pinta la página de estadísticas, en una sola lectura. Los días y las horas incluyen el periodo anterior para comparar.
    async readTraffic({ from, to, before, game, today, detailed }) {
      const only = game ? ' AND game = ?' : '';
      const read = (columns, dimensions, start, end, rest) => sql(`SELECT ${columns} FROM traffic_daily
        WHERE day BETWEEN ? AND ?${only} AND dimension IN (${dimensions}) ${rest}`, start, end, ...game ? [game] : []);
      const sum = (name, condition) => `sum(CASE WHEN ${condition} THEN total ELSE 0 END) AS ${name}`;
      const totals = [sum('views', "dimension='hour'"), sum('seconds', "dimension='play-hour'"), sum('starts', "dimension='start-hour'"),
        ...['created', 'started', 'seats', 'finished', 'closed', 'timed', 'lasted'].map(name => sum(name, `dimension='event' AND label='${name}'`))].join(', ');
      const hourly = "'hour','start-hour','play-hour'", main = "'event'," + hourly;
      const peak = dimension => sql(`SELECT day, label AS hour, total FROM traffic_daily
        WHERE day BETWEEN ? AND ? AND game = 'app' AND dimension = ? ORDER BY total DESC, day DESC LIMIT 1`, from, to, dimension);
      const results = await databaseRequest(() => client.batch([
        sql("SELECT min(day) AS since, min(CASE WHEN dimension='stay' THEN day END) AS timed FROM traffic_daily"),
        read('day, ' + totals, main, before.from, to, 'GROUP BY day ORDER BY day'),
        read('game, ' + totals, main, from, to, 'GROUP BY game'),
        read('game, ' + totals, main, before.from, before.to, 'GROUP BY game'),
        read('dimension, label, sum(total) AS total', "'source','device','country','size','length','player','stay'", from, to,
          'GROUP BY dimension, label ORDER BY total DESC, label'),
        read("dimension, CAST(strftime('%w',day) AS INTEGER) AS weekday, label AS hour, sum(total) AS total", hourly, from, to, 'GROUP BY dimension, weekday, label'),
        read('dimension, game, label AS hour, sum(total) AS total', hourly, from, to, "AND game != 'lobby' GROUP BY dimension, game, label"),
        // Partidas que empezaron cuando todavía no se medía el tiempo, y lo que dura cada juego desde que se mide.
        read(`day, game, sum(CASE WHEN dimension='start-hour' THEN -total WHEN label='started' THEN total ELSE 0 END) AS missing`,
          "'event','start-hour'", before.from, to, 'GROUP BY day, game HAVING missing > 0'),
        sql(`SELECT game, ${sum('seconds', "dimension='play-hour'")}, ${sum('starts', "dimension='start-hour'")} FROM traffic_daily
          WHERE dimension IN ('play-hour','start-hour') GROUP BY game`),
        sql(`SELECT day, label AS hour, total FROM traffic_daily WHERE game = 'app' AND dimension = 'peak-online' AND day >= date(?, '-1 day')`, today),
        peak('peak-play'), peak('peak-online'),
        ...detailed ? [read('dimension, day, label AS hour, sum(total) AS total', hourly, before.from, to, 'GROUP BY dimension, day, label')] : []
      ], 'read'));
      const [first, days, games, earlier, breakdown, week, perGame, untimed, pace, online, playing, record, hours] = results.map(result => result.rows);
      return { since: first[0].since, timedSince: first[0].timed, days, games, earlier, breakdown, week, perGame, untimed, pace, online,
        peaks: game ? null : { playing: playing[0] ?? null, online: record[0] ?? null }, hours: hours ?? null };
    },
    // Fechas de alta de las cuentas: ya están guardadas, así que valen también para días anteriores a las estadísticas.
    signups: async (from, to) => (await all('SELECT created FROM profiles WHERE created >= ? AND created < ?', from, to)).map(row => Number(row.created)),
    stats, festival,
    async accountOverview(id) {
      // Una sola lectura consistente en Turso, también al reanudar en otro móvil.
      const [profile, login, scores, progress, awards] = await databaseRequest(() => client.batch([
        sql(profileWhere, id),
        sql(`SELECT c.email, p.adult_confirmed, g.email AS googleEmail, g.profile IS NOT NULL AS google,
          a.email AS appleEmail, a.profile IS NOT NULL AS apple FROM profiles p
          LEFT JOIN profile_credentials c ON c.profile = p.id LEFT JOIN google_accounts g ON g.profile = p.id
          LEFT JOIN apple_accounts a ON a.profile = p.id WHERE p.id = ?`, id),
        sql(statsQuery, id), sql(progressQuery, id), sql(awardsQuery, id)
      ], 'read'));
      const { email, google, googleEmail, apple, appleEmail, adult_confirmed } = login.rows[0];
      return { ...profile.rows[0], email, google: !!google, googleEmail, apple: !!apple, appleEmail,
        adultConfirmed: !!adult_confirmed, stats: scores.rows, festival: summarizeSeason(progress.rows, awards.rows) };
    },
    friends: id => all(profileSelect + ` JOIN friends friends ON friends.friend = p.id
      WHERE friends.profile = ? ORDER BY p.name COLLATE NOCASE`, id),
    findFriend,
    async areFriends(id, friend) {
      return !!await get('SELECT 1 FROM friends WHERE profile = ? AND friend = ?', id, friend);
    },
    async friendship(id, other) {
      const row = await get(`SELECT CASE
        WHEN EXISTS (SELECT 1 FROM blocks WHERE profile = ?1 AND blocked = ?2) THEN 'blocked'
        WHEN EXISTS (SELECT 1 FROM friends WHERE profile = ?1 AND friend = ?2) THEN 'friends'
        WHEN EXISTS (SELECT 1 FROM friend_requests WHERE sender = ?1 AND recipient = ?2) THEN 'sent'
        WHEN EXISTS (SELECT 1 FROM friend_requests WHERE sender = ?2 AND recipient = ?1) THEN 'received'
        ELSE 'none' END AS status`, id, other);
      return row.status;
    },
    async requestFriend(sender, value) {
      const recipient = (await findFriend(value))?.id;
      if (!recipient || sender.id === recipient) throw Error('Elige el perfil de otra persona.');
      if (await get('SELECT 1 FROM blocks WHERE profile = ? AND blocked = ?', sender.id, recipient)) {
        throw Error('Has bloqueado a esta persona. Desbloquéala para enviarle una solicitud.');
      }
      // Si la otra persona te ha bloqueado, la solicitud se descarta sin avisar a nadie.
      if (await get('SELECT 1 FROM blocks WHERE profile = ? AND blocked = ?', recipient, sender.id)) return null;
      const id = randomUUID(), created = Date.now();
      const request = await exec(`INSERT INTO friend_requests (id, sender, recipient, created)
        SELECT ?1, ?2, ?3, ?4
        WHERE NOT EXISTS (SELECT 1 FROM friends WHERE profile = ?2 AND friend = ?3)
          AND NOT EXISTS (SELECT 1 FROM friend_requests WHERE sender = ?3 AND recipient = ?2)
          AND (SELECT count(*) FROM friend_requests WHERE sender = ?2) < 100
          AND (SELECT count(*) FROM friend_requests WHERE recipient = ?3) < 100
        ON CONFLICT(sender, recipient) DO NOTHING`, id, sender.id, recipient, created);
      if (request.rowsAffected) return {
        id, type: 'friend_request', profile: recipient, sender: sender.id,
        text: sender.name + ' quiere añadirte como amigo.', created, read: 0
      };
      const existing = await get(`SELECT 1 FROM friends WHERE profile = ?1 AND friend = ?2
        UNION ALL SELECT 1 FROM friend_requests WHERE (sender = ?1 AND recipient = ?2) OR (sender = ?2 AND recipient = ?1)`,
      sender.id, recipient);
      if (!existing) throw Error('Se ha alcanzado el límite de solicitudes pendientes.');
      return null;
    },
    async respondFriend(recipient, id, accept) {
      const request = 'id = ?1 AND recipient = ?2';
      if (!accept) return !!(await exec('DELETE FROM friend_requests WHERE ' + request, id, recipient)).rowsAffected;
      const [, resolved, pending] = await batch([
        sql(`WITH allowed AS MATERIALIZED (
          SELECT sender, recipient FROM friend_requests WHERE ${request}
            AND (SELECT count(*) FROM friends WHERE profile = sender) < 100
            AND (SELECT count(*) FROM friends WHERE profile = recipient) < 100
        )
        INSERT OR IGNORE INTO friends (profile, friend)
        SELECT sender, recipient FROM allowed UNION ALL SELECT recipient, sender FROM allowed`, id, recipient),
        sql(`DELETE FROM friend_requests WHERE ${request}
          AND EXISTS (SELECT 1 FROM friends WHERE profile = ?2 AND friend = sender)
          AND EXISTS (SELECT 1 FROM friends WHERE profile = sender AND friend = ?2)`, id, recipient),
        sql('SELECT 1 FROM friend_requests WHERE ' + request, id, recipient)
      ]);
      if (pending.rows.length) throw Error('Se ha alcanzado el límite de amigos.');
      return !!resolved.rowsAffected;
    },
    removeFriend: (id, friend) =>
      exec('DELETE FROM friends WHERE (profile = ? AND friend = ?) OR (profile = ? AND friend = ?)', id, friend, friend, id),
    tournaments: id => all(`SELECT t.* FROM tournaments t JOIN members m ON t.code = m.code WHERE m.profile = ?
      ORDER BY t.ended, t.rowid DESC`, id),
    async createTournament(id, name) {
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || name.length > 48) throw Error('Escribe un nombre de hasta 48 caracteres.');
      requireCleanName(name, 'Ese nombre de torneo no está permitido. Elige otro.');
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
    inbox: id => all(`
      SELECT * FROM (SELECT id, type, text, game, room, created, read, NULL AS sender
        FROM notifications WHERE profile = ?1 AND type <> 'invite' ORDER BY created DESC LIMIT 50)
      UNION ALL
      SELECT id, type, text, game, room, created, read, NULL AS sender
        FROM notifications WHERE profile = ?1 AND type = 'invite'
      UNION ALL
      SELECT r.id, 'friend_request', p.name || ' quiere añadirte como amigo.', NULL, NULL, r.created, r.read, r.sender
        FROM friend_requests r JOIN profiles p ON p.id = r.sender WHERE r.recipient = ?1
      ORDER BY created DESC`, id),
    readNotice: (id, notice) => batch([
      sql('UPDATE notifications SET read = 1 WHERE id = ? AND profile = ?', notice, id),
      sql('UPDATE friend_requests SET read = 1 WHERE id = ? AND recipient = ?', notice, id)
    ]),
    readAll: id => batch([
      sql('UPDATE notifications SET read = 1 WHERE profile = ? AND read = 0', id),
      sql('UPDATE friend_requests SET read = 1 WHERE recipient = ? AND read = 0', id)
    ]),
    deleteNotice: (id, notice) => exec("DELETE FROM notifications WHERE profile = ? AND id = ? AND type <> 'invite'", id, notice),
    clearInbox: id => exec("DELETE FROM notifications WHERE profile = ? AND type <> 'invite'", id),
    subscribe: (id, kind, endpoint, data) =>
      exec('INSERT OR REPLACE INTO subscriptions VALUES (?, ?, ?, ?)', kind, endpoint, id, JSON.stringify(data)),
    subscriptions: id => all('SELECT kind, endpoint, data FROM subscriptions WHERE profile = ?', id),
    unsubscribe: (kind, endpoint, id) =>
      exec('DELETE FROM subscriptions WHERE kind = ? AND endpoint = ? AND profile = ?', kind, endpoint, id),
    prune: now => batch([
      sql("DELETE FROM notifications WHERE created < ? AND type <> 'invite'", now - 30 * day),
      sql('DELETE FROM profile_links WHERE expires <= ?', now),
      sql('DELETE FROM google_flows WHERE expires <= ?', now),
      sql('DELETE FROM apple_flows WHERE expires <= ?', now),
      // Las solicitudes de amistad sin respuesta caducan a los 90 días.
      sql('DELETE FROM friend_requests WHERE created < ?', now - 90 * day),
      // Los reportes resueltos se conservan un año para poder revisar casos repetidos.
      sql("DELETE FROM reports WHERE status <> 'open' AND resolved < ?", now - 365 * day),
      sql('DELETE FROM device_bans WHERE until < ?', now),
      sql(liftSuspension, now)
    ]),

    confirmAdult: id => exec('UPDATE profiles SET adult_confirmed = ? WHERE id = ?', Date.now(), id),

    // Cierra la sesión en todos los dispositivos: invalida los tokens de dispositivo y el token original.
    revokeAllDevices: id => batch([
      sql('DELETE FROM profile_devices WHERE profile = ?', id),
      sql('DELETE FROM profile_links WHERE profile = ?', id),
      sql('UPDATE profiles SET secret = ? WHERE id = ?', hash(randomBytes(32)), id)
    ]),

    // Perfiles sin actividad desde `before` (para la purga opcional HAB_INACTIVE_DAYS).
    inactiveProfiles: (before, limit = 20) =>
      all('SELECT id FROM profiles WHERE last_seen < ? ORDER BY last_seen LIMIT ?', before, limit),

    // Borra la cuenta y todo lo asociado en un único lote. Las claves foráneas no siempre se aplican
    // (Turso no ejecuta el PRAGMA), así que cada tabla se limpia de forma explícita y en orden.
    async deleteProfile(id) {
      const invite = "type = 'invite' AND (key LIKE 'invite:%:%:' || ?1 OR key LIKE 'invite:%:%:' || ?1 || ':%')";
      const { emptied } = await get(`SELECT json_group_array(match) AS emptied FROM results mine WHERE profile = ?1
        AND NOT EXISTS (SELECT 1 FROM results r WHERE r.match = mine.match AND r.profile <> ?1)`, id);
      const statements = [
        sql('DELETE FROM notifications WHERE ' + invite + ' RETURNING id, profile', id),
        sql('DELETE FROM notifications WHERE profile = ?', id),
        sql('DELETE FROM subscriptions WHERE profile = ?', id),
        // El registro de administración no conserva a quien borra su cuenta, ni como autor ni como afectado.
        sql('DELETE FROM admin_log WHERE admin = ? OR target = ?', id, id),
        sql('DELETE FROM friend_requests WHERE sender = ?1 OR recipient = ?1', id),
        sql('DELETE FROM friends WHERE profile = ?1 OR friend = ?1', id),
        sql('UPDATE matches SET tournament = NULL WHERE tournament IN (SELECT code FROM tournaments WHERE owner = ?)', id),
        sql('DELETE FROM members WHERE code IN (SELECT code FROM tournaments WHERE owner = ?)', id),
        sql('DELETE FROM tournaments WHERE owner = ?', id),
        sql('DELETE FROM members WHERE profile = ?', id),
        sql('DELETE FROM closed_results WHERE profile = ?', id),
        sql('DELETE FROM michi_scores WHERE profile = ?', id),
        sql('DELETE FROM festival_games WHERE profile = ?', id),
        sql('DELETE FROM festival_awards WHERE profile = ?', id),
        sql('DELETE FROM results WHERE profile = ?', id),
        // Las partidas quedan sin los resultados de esta persona; las que se quedan vacías se eliminan después, porque sus resultados las usan.
        sql('DELETE FROM matches WHERE id IN (SELECT value FROM json_each(?))', emptied),
        sql('DELETE FROM profile_photos WHERE profile = ?', id),
        sql('DELETE FROM profile_links WHERE profile = ?', id),
        sql('DELETE FROM account_links WHERE profile = ?', id),
        sql('DELETE FROM profile_devices WHERE profile = ?', id),
        sql('DELETE FROM google_flows WHERE profile = ?', id),
        sql('DELETE FROM google_accounts WHERE profile = ?', id),
        sql('DELETE FROM apple_flows WHERE profile = ?', id),
        sql('DELETE FROM apple_accounts WHERE profile = ?', id),
        sql('DELETE FROM profile_credentials WHERE profile = ?', id),
        sql('DELETE FROM profile_handles WHERE profile = ?', id),
        sql('DELETE FROM blocks WHERE profile = ?1 OR blocked = ?1', id),
        // Los reportes que envió se conservan sin autor; los que la señalaban contienen sus datos y se borran.
        sql('UPDATE reports SET reporter = NULL WHERE reporter = ?', id),
        sql('DELETE FROM reports WHERE target = ?', id),
        sql('DELETE FROM profiles WHERE id = ?', id)
      ];
      const results = await batch(statements);
      if (!results.at(-1).rowsAffected) throw Error('La cuenta ya no existe.');
      return { removedInvitations: results[0].rows.map(({ id: notice, profile }) => ({ id: notice, profile })) };
    },

    // Fallos de la app, agrupados: una fila por fallo distinto, con cuántas veces y dónde ha pasado.
    errors: () => all("SELECT * FROM app_errors ORDER BY status = 'done', last DESC LIMIT 100"),
    async saveError({ id, message, place, game, stack, platforms, build, agent, first, last, total }) {
      const row = await get('SELECT platforms, total FROM app_errors WHERE id = ?', id), merged = row ? JSON.parse(row.platforms) : {};
      for (const [platform, times] of Object.entries(platforms)) merged[platform] = (merged[platform] ?? 0) + times;
      // Si vuelve a pasar en una versión distinta de la que se dio por resuelta, se abre otra vez.
      await exec(`INSERT INTO app_errors VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'open') ON CONFLICT(id) DO UPDATE SET
        stack = excluded.stack, platforms = excluded.platforms, build = excluded.build, agent = excluded.agent, last = excluded.last, total = total + excluded.total,
        status = CASE WHEN status = 'done' AND excluded.build IS build THEN 'done' ELSE 'open' END`,
      id, message, place, game, stack, JSON.stringify(merged), build, agent, first, last, total);
      return (row?.total ?? 0) + total;
    },
    pruneErrors: () => batch([
      sql("DELETE FROM app_errors WHERE last < ? OR (status = 'done' AND last < ?)", Date.now() - 60 * day, Date.now() - 14 * day),
      sql('DELETE FROM app_errors WHERE id NOT IN (SELECT id FROM app_errors ORDER BY last DESC LIMIT 300)')
    ]),
    async closeError(id) { return (await exec("UPDATE app_errors SET status = 'done' WHERE id = ?", id)).rowsAffected > 0; },
    // Moderación (AUDITORIA.md L-40): bloqueos, reportes y suspensiones.
    async block(id, other) {
      if (!other || other === id || !await get('SELECT 1 FROM profiles WHERE id = ?', other)) throw Error('Elige el perfil de otra persona.');
      const invite = "type = 'invite' AND ((profile = ?1 AND key LIKE 'invite:%:%:' || ?2 || '%') OR (profile = ?2 AND key LIKE 'invite:%:%:' || ?1 || '%'))";
      const results = await batch([
        sql('INSERT OR IGNORE INTO blocks VALUES (?, ?, ?)', id, other, Date.now()),
        sql('DELETE FROM friends WHERE (profile = ?1 AND friend = ?2) OR (profile = ?2 AND friend = ?1)', id, other),
        sql('DELETE FROM friend_requests WHERE (sender = ?1 AND recipient = ?2) OR (sender = ?2 AND recipient = ?1)', id, other),
        sql('DELETE FROM notifications WHERE ' + invite + ' RETURNING id, profile', id, other)
      ]);
      return results[3].rows.map(({ id: notice, profile }) => ({ id: notice, profile }));
    },
    unblock: (id, other) => exec('DELETE FROM blocks WHERE profile = ? AND blocked = ?', id, other),
    blocks: id => all(profileSelect + ' JOIN blocks b ON b.blocked = p.id WHERE b.profile = ? ORDER BY p.name COLLATE NOCASE', id),
    async blockedBy(id, other) {
      return !!await get('SELECT 1 FROM blocks WHERE profile = ? AND blocked = ?', other, id);
    },
    // ¿Hay un bloqueo, en cualquier sentido, entre esta cuenta y alguna de las otras?
    async blockedAmong(id, others) {
      const ids = [...new Set(others.filter(other => other && other !== id))];
      if (!id || !ids.length) return false;
      const marks = ids.map(() => '?').join(',');
      return !!await get(`SELECT 1 FROM blocks WHERE (profile = ? AND blocked IN (${marks}))
        OR (blocked = ? AND profile IN (${marks})) LIMIT 1`, id, ...ids, id, ...ids);
    },
    async createReport({ reporter = null, target = null, game = null, room = null, kind, reason, details = null, content = null, player = null, device = null, trail = null }) {
      const report = { id: randomUUID(), reporter, target, game, room, kind, reason, details, content, created: Date.now(), status: 'open' };
      const result = await exec(`INSERT INTO reports (id, reporter, target, game, room, kind, reason, details, content, created, player, device, trail)
        SELECT ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?
        WHERE ? IS NULL OR (SELECT count(*) FROM reports WHERE reporter = ? AND created > ?) < 20`,
        report.id, reporter, target, game, room, kind, reason, details, content, report.created, player, device, trail,
        reporter, reporter, report.created - 3_600_000);
      if (!result.rowsAffected) return null;
      return report;
    },
    // La lista no trae las pantallas guardadas: pesan mucho y solo hacen falta al abrir un reporte.
    reports: status => all(`SELECT r.id, r.reporter, r.target, r.game, r.room, r.kind, r.reason, r.details, r.created, r.status, r.note, r.resolved,
        r.player, r.device, r.trail, substr(r.content, 1, 400) AS head, t.name AS targetName, h.username AS targetUsername, f.version AS targetPhoto,
        t.suspended AS targetSuspended, rp.name AS reporterName,
        (SELECT count(*) FROM reports o WHERE o.id <> r.id AND (o.target = r.target OR o.device = r.device)) AS others,
        EXISTS (SELECT 1 FROM device_bans b WHERE b.device = r.device) AS barred
      FROM reports r LEFT JOIN profiles t ON t.id = r.target LEFT JOIN profile_handles h ON h.profile = r.target
      LEFT JOIN profile_photos f ON f.profile = r.target LEFT JOIN profiles rp ON rp.id = r.reporter
      WHERE r.status = ? ORDER BY r.created DESC LIMIT 100`, status),
    report: id => get('SELECT * FROM reports WHERE id = ?', id),
    bans: () => all('SELECT device, name, reason, created, until FROM device_bans ORDER BY created DESC'),
    barDevice: (device, { name = null, reason = null, until = null }) => exec(`INSERT INTO device_bans (device, name, reason, created, until) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(device) DO UPDATE SET name = excluded.name, reason = excluded.reason, created = excluded.created, until = excluded.until`,
      device, name, reason, Date.now(), until),
    unbarDevice: device => exec('DELETE FROM device_bans WHERE device = ?', device),
    // Ajustes globales que decide la administración (orden del lobby, avisos…), guardados como JSON.
    setting: readSetting,
    saveSetting: (key, value) => exec(`INSERT INTO app_settings (key, value, updated) VALUES (?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated = excluded.updated`, key, JSON.stringify(value), Date.now()),
    seasons: () => seasons,
    // Al cambiar los retos, quien ya los cumple recibe su premio en ese momento.
    async saveSeasons(next) {
      await this.saveSetting('seasons', next);
      seasons = next;
      const running = seasonAt(new Date(), seasons);
      if (running) await batch([awardStatement(running)]);
    },
    async seasonCounts() {
      const rows = await all(`SELECT event, edition, count(DISTINCT profile) AS players,
        (SELECT count(*) FROM festival_awards a WHERE a.event = g.event AND a.edition = g.edition) AS winners
        FROM festival_games g GROUP BY event, edition`);
      return Object.fromEntries(seasons.map(season => {
        const year = editionAt(season)?.year ?? Math.max(...rows.filter(row => row.event === season.id).map(row => row.edition));
        const { players = 0, winners = 0 } = rows.find(row => row.event === season.id && row.edition === year) || {};
        return [season.id, { year: Number.isFinite(year) ? year : null, players, winners }];
      }));
    },
    // Regala un conjunto sin pasar por los retos. La edición 0 no es de ninguna temporada.
    grantGift: (id, gift) => exec('INSERT OR IGNORE INTO festival_awards VALUES (?, ?, 0, ?, ?)', id, 'regalo:' + gift, gift, Date.now()),
    brandImage: version => get('SELECT contents FROM brand_images WHERE version = ?', version),
    async saveBrandImage(contents) {
      const version = createHash('sha256').update(contents).digest('hex').slice(0, 16);
      await exec('INSERT OR IGNORE INTO brand_images VALUES (?, ?)', version, contents);
      return version;
    },
    // Solo se conserva el logotipo en uso.
    pruneBrandImages: version => exec('DELETE FROM brand_images WHERE version <> ?', version ?? ''),
    async adminCounts() {
      const day = Date.now() - 86_400_000;
      const row = await get(`SELECT (SELECT count(*) FROM profiles) AS profiles,
        (SELECT count(*) FROM profiles WHERE created > ?) AS newProfiles,
        (SELECT count(*) FROM profiles WHERE last_seen > ?) AS activeProfiles,
        (SELECT count(*) FROM profiles WHERE suspended IS NOT NULL) + (SELECT count(*) FROM device_bans) AS suspended,
        (SELECT count(*) FROM reports WHERE status = 'open') AS openReports,
        (SELECT count(*) FROM app_errors WHERE status = 'open') AS openErrors`, day, day);
      return Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Number(value) || 0]));
    },
    // Registro de lo que hace la administración. Solo identificadores: el nombre se resuelve al consultarlo.
    async logAdmin(admin, action, target = null, detail = null) {
      await exec('INSERT INTO admin_log (at, admin, action, target, detail) VALUES (?, ?, ?, ?, ?)',
        Date.now(), admin, action, target, detail === null ? null : String(detail).slice(0, 300));
      await exec('DELETE FROM admin_log WHERE at < ?', Date.now() - 180 * 86_400_000);
    },
    adminLog: (limit = 60) => all(`SELECT l.id, l.at, l.action, l.target, l.detail, l.admin, a.name AS adminName, t.name AS targetName
      FROM admin_log l LEFT JOIN profiles a ON a.id = l.admin LEFT JOIN profiles t ON t.id = l.target
      ORDER BY l.at DESC, l.id DESC LIMIT ?`, limit),
    async subscriptionCounts() {
      const rows = await all('SELECT kind, count(*) AS devices, count(DISTINCT profile) AS profiles FROM subscriptions GROUP BY kind');
      return Object.fromEntries(rows.map(row => [row.kind, { devices: Number(row.devices), profiles: Number(row.profiles) }]));
    },
    // Búsqueda por ID, usuario o nombre; sin texto, por actividad, por alta o las cuentas suspendidas. También una lista de
    // identificadores, para completar a quien está en línea. Nunca devuelve secretos ni correos.
    adminProfiles(query, { view = 'recent', offset = 0, limit = 30, ids } = {}) {
      const text = String(query ?? '').trim().replace(/^@/, '').slice(0, 40);
      const columns = `SELECT p.id, p.name, p.avatar, p.frame, p.backdrop, h.username, CASE WHEN p.avatar = 'photo' THEN f.version END AS photo, p.created, p.last_seen AS lastSeen,
          p.suspended, p.suspended_until AS suspendedUntil, (SELECT count(*) FROM reports r WHERE r.target = p.id) AS reports
        FROM profiles p LEFT JOIN profile_handles h ON h.profile = p.id LEFT JOIN profile_photos f ON f.profile = p.id`;
      if (ids) return ids.length ? all(columns + ' WHERE p.id IN (' + ids.map(() => '?').join(',') + ')', ...ids) : [];
      if (!text) {
        const order = { suspended: ' WHERE p.suspended IS NOT NULL ORDER BY p.suspended DESC', new: ' ORDER BY p.created DESC NULLS LAST', recent: ' ORDER BY p.last_seen DESC' }[view];
        return all(columns + order + ', p.id LIMIT ? OFFSET ?', limit, offset);
      }
      if (text.length < 2) return [];
      const like = '%' + text.toLowerCase().replace(/[\\%_]/g, '\\$&') + '%';
      return all(columns + ` WHERE p.id = ? OR lower(h.username) LIKE ? ESCAPE '\\' OR lower(p.name) LIKE ? ESCAPE '\\'
        ORDER BY (p.id = ?) DESC, p.last_seen DESC, p.id LIMIT ? OFFSET ?`, text.toUpperCase(), like, like, text.toUpperCase(), limit, offset);
    },
    // Ficha completa de una cuenta. Los correos van tapados: bastan para reconocerlos si alguien pide ayuda.
    async adminProfile(id) {
      const results = await databaseRequest(() => client.batch([
        sql(profileWhere, id),
        sql(`SELECT p.created, p.last_seen AS lastSeen, p.adult_confirmed AS adult, p.suspended, p.suspended_until AS suspendedUntil, p.suspended_reason AS suspendedReason,
          (SELECT email FROM profile_credentials WHERE profile = p.id) AS email,
          (SELECT coalesce(email, '') FROM google_accounts WHERE profile = p.id) AS google, (SELECT coalesce(email, '') FROM apple_accounts WHERE profile = p.id) AS apple,
          (SELECT count(*) FROM friends WHERE profile = p.id) AS friends, (SELECT count(*) FROM blocks WHERE blocked = p.id) AS blockedBy,
          (SELECT count(*) FROM blocks WHERE profile = p.id) AS blocks, (SELECT count(*) FROM reports WHERE reporter = p.id) AS reportsSent,
          (SELECT count(*) FROM profile_devices WHERE profile = p.id) AS sessions, (SELECT count(*) FROM subscriptions WHERE profile = p.id) AS push
          FROM profiles p WHERE p.id = ?`, id),
        sql(statsQuery, id), sql(progressQuery, id), sql(awardsQuery, id),
        sql('SELECT id, game, kind, reason, created, status FROM reports WHERE target = ? ORDER BY created DESC LIMIT 20', id),
        sql('SELECT l.at, l.action, l.detail, a.name AS adminName FROM admin_log l LEFT JOIN profiles a ON a.id = l.admin WHERE l.target = ? ORDER BY l.at DESC LIMIT 20', id)
      ], 'read'));
      const [profile, info, stats, progress, awards, reports, log] = results.map(result => result.rows);
      if (!profile[0]) return null;
      const mask = email => email && email.replace(/^(.)(.*)(.@)/, (_, first, middle, last) => first + '•'.repeat(Math.max(2, Math.min(6, middle.length))) + last);
      const { email, google, apple, ...facts } = info[0];
      return { ...profile[0], ...facts, access: { email: mask(email), google: google === null ? null : mask(google) || true, apple: apple === null ? null : mask(apple) || true },
        stats, festival: summarizeSeason(progress, awards), reports, log };
    },
    resolveReport: (id, status, note) =>
      exec('UPDATE reports SET status = ?, note = ?, resolved = ? WHERE id = ?', status, note ?? null, Date.now(), id),
    async suspend(id, suspended, { until = null, reason = null } = {}) {
      await batch([
        sql('UPDATE profiles SET suspended = ?, suspended_until = ?, suspended_reason = ? WHERE id = ?', suspended ? Date.now() : null, until, reason, id),
        ...(suspended ? [sql('DELETE FROM profile_devices WHERE profile = ?', id),
          sql('UPDATE profiles SET secret = ? WHERE id = ?', hash(randomBytes(32)), id)] : [])
      ]);
    },
    // Una suspensión con fecha se levanta sola: aquí, por si aún no ha pasado la limpieza.
    async suspended(id) {
      await exec(liftSuspension, Date.now());
      const row = await get('SELECT suspended, suspended_until AS until, suspended_reason AS reason FROM profiles WHERE id = ?', id);
      return row?.suspended ? row : null;
    },
    async rename(id, name) {
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || name.length > 36) throw Error('Escribe un nombre de hasta 36 caracteres.');
      const [, result] = await batch([sql('UPDATE profiles SET name = ? WHERE id = ?', requireCleanName(name), id), sql(profileWhere, id)]);
      return result.rows[0];
    },
    async resetName(id) {
      const [, , result] = await batch([
        sql("UPDATE profiles SET name = 'Jugador ' || substr(id, 1, 4), avatar = CASE avatar WHEN 'photo' THEN avatar ELSE 'initials' END, frame = NULL, backdrop = NULL WHERE id = ?", id),
        sql('DELETE FROM profile_handles WHERE profile = ?', id),
        sql(profileWhere, id)
      ]);
      return result.rows[0];
    },
    async addNotice(notice) {
      const prepared = newNotice(notice);
      const result = await exec(noticeInsert, prepared.id, prepared.profile, prepared.key, prepared.type,
        prepared.text, prepared.game, prepared.room, prepared.created);
      return result.rowsAffected ? prepared : null;
    },

    // Copia de los datos de la cuenta (derecho de acceso y portabilidad). Sin hashes ni tokens.
    async exportProfile(id) {
      const [profile, dates, credentials, google, friends, sent, received, stats, notices, subscriptions, tournaments, photo, devices] = await Promise.all([
        get(profileWhere, id),
        get('SELECT created, last_seen AS lastSeen, adult_confirmed AS adultConfirmedAt FROM profiles WHERE id = ?', id),
        get('SELECT email FROM profile_credentials WHERE profile = ?', id),
        get('SELECT email FROM google_accounts WHERE profile = ?', id),
        all(profileSelect + ' JOIN friends fr ON fr.friend = p.id WHERE fr.profile = ? ORDER BY p.name COLLATE NOCASE', id),
        all('SELECT r.id, r.recipient, r.created FROM friend_requests r WHERE r.sender = ?', id),
        all('SELECT r.id, r.sender, r.created FROM friend_requests r WHERE r.recipient = ?', id),
        all(`SELECT m.id AS match, m.game, m.tournament, r.won, r.eligible,
            EXISTS (SELECT 1 FROM closed_results c WHERE c.match = r.match AND c.profile = r.profile) AS closed
          FROM results r JOIN matches m ON m.id = r.match WHERE r.profile = ?`, id),
        all('SELECT id, type, text, game, room, created, read FROM notifications WHERE profile = ? ORDER BY created DESC', id),
        all('SELECT kind, data FROM subscriptions WHERE profile = ?', id),
        all('SELECT t.code, t.name, t.owner = ?1 AS organizer, t.ended FROM tournaments t JOIN members m ON m.code = t.code WHERE m.profile = ?1', id),
        get('SELECT version FROM profile_photos WHERE profile = ?', id),
        get('SELECT count(*) AS count FROM profile_devices WHERE profile = ?', id)
      ]);
      const [blocked, reportsSent, apple, michiScores, festivals, prizes] = await Promise.all([
        all(profileSelect + ' JOIN blocks b ON b.blocked = p.id WHERE b.profile = ?', id),
        all('SELECT id, kind, reason, details, created, status FROM reports WHERE reporter = ?', id),
        get('SELECT email FROM apple_accounts WHERE profile = ?', id),
        all('SELECT level, day, attempts, points, misses FROM michi_scores WHERE profile = ? ORDER BY day, level', id),
        all('SELECT event, edition, game, played, won FROM festival_games WHERE profile = ? ORDER BY edition, event, game', id),
        all('SELECT event, edition, gift, created FROM festival_awards WHERE profile = ? ORDER BY created', id)
      ]);
      if (!profile) throw Error('La cuenta ya no existe.');
      return {
        exportedAt: new Date().toISOString(),
        profile: { ...profile, created: dates?.created ?? null, lastSeen: dates?.lastSeen ?? null,
          adultConfirmedAt: dates?.adultConfirmedAt ?? null },
        email: credentials?.email ?? null,
        google: google ? { linked: true, email: google.email ?? null } : { linked: false },
        apple: apple ? { linked: true, email: apple.email ?? null } : { linked: false },
        photo: photo ? { version: photo.version, note: 'Se descarga desde /api/photo/' + id + '/' + photo.version } : null,
        signedInDevices: devices?.count ?? 0,
        festivals, prizes, friends, friendRequests: { sent, received }, matches: stats, notifications: notices,
        pushSubscriptions: subscriptions.map(({ kind, data }) => {
          const { language } = JSON.parse(data || '{}');
          return { kind, language: language ?? null };
        }),
        tournaments, blocked, reportsSent, michiScores
      };
    }
  };
}
