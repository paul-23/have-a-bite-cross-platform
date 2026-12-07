import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { serialize, deserialize } from 'node:v8';
import { roomCode } from './games.js';

const hash = secret => createHash('sha256').update(secret).digest('hex');
const day = 86_400_000;
export const avatars = ['initials', 'person', '🍋', '🐙', '🌵', '🦊', '🎲', '🦋', '🌙', '🍉'];

export function openStore(filename) {
  if (filename !== ':memory:') mkdirSync(dirname(filename), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(filename);
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA synchronous = FULL;
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS rooms (
      game TEXT, code TEXT, payload BLOB NOT NULL, PRIMARY KEY (game, code)
    );
    CREATE TABLE IF NOT EXISTS profiles (
      id TEXT PRIMARY KEY, secret TEXT UNIQUE NOT NULL, name TEXT NOT NULL, avatar TEXT NOT NULL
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
  `);
  const statements = new Map();
  function sql(query) {
    if (!statements.has(query)) statements.set(query, db.prepare(query));
    return statements.get(query);
  }
  function transaction(action) {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = action();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }
  function member(code, profile) {
    return !!sql('SELECT 1 FROM members WHERE code = ? AND profile = ?').get(code, profile);
  }
  function tournament(code) {
    return sql('SELECT * FROM tournaments WHERE code = ?').get(code);
  }

  return {
    close: () => db.close(),
    loadRooms: () => sql('SELECT game, payload FROM rooms').all().map(row => [row.game, deserialize(row.payload)]),
    commitRoom(game, room, { deleted = false, finish, notices = [] } = {}) {
      return transaction(() => {
        if (deleted) sql('DELETE FROM rooms WHERE game = ? AND code = ?').run(game, room.code);
        else sql('INSERT OR REPLACE INTO rooms VALUES (?, ?, ?)').run(game, room.code, serialize(room));
        if (finish) {
          const linked = finish.tournament && !tournament(finish.tournament)?.ended ? finish.tournament : null;
          if (sql('INSERT OR IGNORE INTO matches VALUES (?, ?, ?)').run(finish.id, game, linked).changes) {
            for (const [profile, won] of finish.results) {
              sql('INSERT INTO results VALUES (?, ?, ?, ?)').run(finish.id, profile, Number(won), Number(finish.eligible.includes(profile)));
            }
          }
        }
        return notices.flatMap(notice => this.saveNotice(notice) || []);
      });
    },
    authenticate(secret) {
      if (typeof secret !== 'string' || !/^[a-f0-9]{64}$/.test(secret)) return null;
      const hashed = hash(secret);
      return sql('SELECT id, name, avatar FROM profiles WHERE secret = ?').get(hashed)
        ?? sql('SELECT id, name, avatar FROM profiles JOIN profile_devices ON id = profile WHERE profile_devices.secret = ?').get(hashed)
        ?? null;
    },
    profile(id) {
      return sql(`SELECT p.id, p.name, p.avatar, f.version AS photo FROM profiles p
        LEFT JOIN profile_photos f ON f.profile = p.id WHERE p.id = ?`).get(id);
    },
    saveProfile(id, { name, avatar = 'initials' }, credentials) {
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || name.length > 36 || !avatars.includes(avatar)) throw Error('Escribe un nombre de hasta 36 caracteres.');
      if (id) {
        sql('UPDATE profiles SET name = ?, avatar = ? WHERE id = ?').run(name, avatar, id);
        return this.profile(id);
      }
      return transaction(() => {
        id = randomBytes(6).toString('hex').toUpperCase();
        const token = randomBytes(32).toString('hex');
        sql('INSERT INTO profiles VALUES (?, ?, ?, ?)').run(id, hash(token), name, avatar);
        if (credentials) this.saveCredentials(id, credentials);
        return { ...this.profile(id), token };
      });
    },
    saveCredentials(id, { email, password }) {
      if (this.profileEmail(id)) throw Error('Este perfil ya tiene un correo vinculado.');
      if (this.credentials(email)) throw Error('Ese correo ya tiene una cuenta. Puedes iniciar sesión.');
      sql('INSERT INTO profile_credentials VALUES (?, ?, ?)').run(id, email, password);
    },
    profileEmail(id) {
      return sql('SELECT email FROM profile_credentials WHERE profile = ?').get(id)?.email ?? null;
    },
    credentials(email) {
      return sql('SELECT profile, password FROM profile_credentials WHERE email = ?').get(email);
    },
    issueDevice(id) {
      const token = randomBytes(32).toString('hex');
      sql('INSERT INTO profile_devices VALUES (?, ?)').run(hash(token), id);
      return { ...this.profile(id), token };
    },
    revokeDevice(id, token) {
      const secret = hash(token);
      sql('DELETE FROM profile_devices WHERE profile = ? AND secret = ?').run(id, secret);
      sql('UPDATE profiles SET secret = ? WHERE id = ? AND secret = ?').run(hash(randomBytes(32)), id, secret);
    },
    photo(id) {
      return sql('SELECT contents, version FROM profile_photos WHERE profile = ?').get(id);
    },
    savePhoto(id, contents) {
      if (!contents) sql('DELETE FROM profile_photos WHERE profile = ?').run(id);
      else sql('INSERT OR REPLACE INTO profile_photos VALUES (?, ?, ?)').run(id, contents, randomUUID());
      return this.profile(id);
    },
    makeProfileLink(id) {
      const code = randomBytes(12).toString('hex').toUpperCase();
      sql('INSERT OR REPLACE INTO profile_links VALUES (?, ?, ?)').run(hash(code), id, Date.now() + 600_000);
      return { code };
    },
    claimProfileLink(code) {
      code = typeof code === 'string' ? code.replace(/[\s-]/g, '').toUpperCase() : '';
      if (!/^[A-F0-9]{24}$/.test(code)) throw Error('Código de vinculación no válido.');
      return transaction(() => {
        const lookup = hash(code);
        const link = sql('SELECT profile FROM profile_links WHERE code = ? AND expires > ?').get(lookup, Date.now());
        if (!link) throw Error('El código de vinculación ha caducado o ya se ha usado.');
        const account = this.issueDevice(link.profile);
        sql('DELETE FROM profile_links WHERE code = ?').run(lookup);
        return account;
      });
    },
    stats(id) {
      return sql(`SELECT game, count(*) AS played, sum(won) AS wins FROM results
        JOIN matches ON matches.id = results.match WHERE profile = ? GROUP BY game`).all(id);
    },
    friends(id) {
      return sql(`SELECT p.id, p.name, p.avatar, photo.version AS photo FROM friends f JOIN profiles p ON p.id = f.friend
        LEFT JOIN profile_photos photo ON photo.profile = p.id
        WHERE f.profile = ? ORDER BY p.name COLLATE NOCASE`).all(id);
    },
    areFriends(id, friend) {
      return !!sql('SELECT 1 FROM friends WHERE profile = ? AND friend = ?').get(id, friend);
    },
    addFriend(id, friend) {
      friend = String(friend || '').trim().toUpperCase();
      if (id === friend || !this.profile(friend)) throw Error('Código de amigo no válido.');
      transaction(() => {
        if (this.friends(id).length >= 100 || this.friends(friend).length >= 100) throw Error('La lista de amigos está llena.');
        const add = sql('INSERT OR IGNORE INTO friends VALUES (?, ?)');
        add.run(id, friend);
        add.run(friend, id);
      });
    },
    removeFriend(id, friend) {
      sql('DELETE FROM friends WHERE (profile = ? AND friend = ?) OR (profile = ? AND friend = ?)').run(id, friend, friend, id);
    },
    tournaments(id) {
      return sql(`SELECT t.* FROM tournaments t JOIN members m ON t.code = m.code WHERE m.profile = ?
        ORDER BY t.ended, t.rowid DESC`).all(id);
    },
    createTournament(id, name) {
      name = typeof name === 'string' ? name.trim() : '';
      if (!name || name.length > 48) throw Error('Escribe un nombre de hasta 48 caracteres.');
      return transaction(() => {
        const code = roomCode(tournament);
        sql('INSERT INTO tournaments (code, name, owner) VALUES (?, ?, ?)').run(code, name, id);
        sql('INSERT INTO members VALUES (?, ?)').run(code, id);
        return tournament(code);
      });
    },
    joinTournament(id, code) {
      code = String(code || '').trim().toUpperCase();
      const target = tournament(code);
      if (!target || target.ended) throw Error('Torneo no disponible.');
      if (!member(code, id) && sql('SELECT count(*) AS size FROM members WHERE code = ?').get(code).size >= 100) {
        throw Error('El torneo está lleno.');
      }
      sql('INSERT OR IGNORE INTO members VALUES (?, ?)').run(code, id);
      return target;
    },
    finishTournament(id, code) {
      if (!sql('UPDATE tournaments SET ended = 1 WHERE code = ? AND owner = ?').run(code, id).changes) {
        throw Error('Solo el organizador puede cerrar el torneo.');
      }
    },
    activeMember(id, code) {
      return !!(id && code && tournament(code)?.ended === 0 && member(code, id));
    },
    tournamentBoard(id, code) {
      if (!member(code, id)) throw Error('No participas en este torneo.');
      return sql(`SELECT p.id, p.name, p.avatar, count(m.id) AS played,
          coalesce(sum(CASE WHEN m.id IS NOT NULL THEN 1 + 2 * r.won END), 0) AS points
        FROM members u JOIN profiles p ON p.id = u.profile
        LEFT JOIN results r ON r.profile = p.id AND r.eligible = 1
        LEFT JOIN matches m ON m.id = r.match AND m.tournament = u.code
        WHERE u.code = ? GROUP BY p.id ORDER BY points DESC, p.name COLLATE NOCASE, p.id`).all(code);
    },
    saveNotice({ profile, key, type, text, game, room }) {
      const id = randomUUID(), created = Date.now();
      if (!sql('INSERT OR IGNORE INTO notifications VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0)')
        .run(id, profile, key, type, text, game, room, created).changes) return null;
      return { id, profile, type, text, game, room, created, read: 0 };
    },
    inbox(id) {
      return sql(`SELECT id, type, text, game, room, created, read FROM notifications
        WHERE profile = ? ORDER BY created DESC LIMIT 50`).all(id);
    },
    readNotice(id, notice) {
      sql('UPDATE notifications SET read = 1 WHERE id = ? AND profile = ?').run(notice, id);
    },
    subscribe(id, kind, endpoint, data) {
      sql('INSERT OR REPLACE INTO subscriptions VALUES (?, ?, ?, ?)').run(kind, endpoint, id, JSON.stringify(data));
    },
    subscriptions(id) {
      return sql('SELECT kind, endpoint, data FROM subscriptions WHERE profile = ?').all(id);
    },
    unsubscribe(kind, endpoint, id) {
      sql('DELETE FROM subscriptions WHERE kind = ? AND endpoint = ? AND profile = ?').run(kind, endpoint, id);
    },
    prune(now) {
      sql('DELETE FROM notifications WHERE created < ?').run(now - 30 * day);
      sql('DELETE FROM profile_links WHERE expires <= ?').run(now);
    }
  };
}
