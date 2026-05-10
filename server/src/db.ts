import Database from 'better-sqlite3';
import path from 'path';
import { fileURLToPath } from 'url';
import type { Room, Session } from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DB_PATH = path.join(__dirname, '../../pinochle.db');

let db: Database.Database;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma('journal_mode = WAL');
    migrate(db);
  }
  return db;
}

function migrate(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      code TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      room_code TEXT NOT NULL,
      seat INTEGER NOT NULL,
      name TEXT NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);
}

// ─── Room persistence ─────────────────────────────────────────────────────────

// Rooms in active memory are the source of truth during play.
// SQLite snapshots are used only for reconnect after a server restart.

export function persistRoom(room: Room): void {
  // Strip reconnect timers (non-serializable) from sessions before persisting
  const serializable = JSON.parse(JSON.stringify(room));
  getDb()
    .prepare('INSERT OR REPLACE INTO rooms (code, data, updated_at) VALUES (?, ?, ?)')
    .run(room.code, JSON.stringify(serializable), Date.now());
}

export function loadRoom(code: string): Room | null {
  const row = getDb()
    .prepare('SELECT data FROM rooms WHERE code = ?')
    .get(code) as { data: string } | undefined;
  if (!row) return null;
  return JSON.parse(row.data) as Room;
}

// ─── Session persistence ──────────────────────────────────────────────────────

export function persistSession(session: Session): void {
  getDb()
    .prepare(
      'INSERT OR REPLACE INTO sessions (id, room_code, seat, name, updated_at) VALUES (?, ?, ?, ?, ?)',
    )
    .run(session.id, session.roomCode, session.seat, session.name, Date.now());
}

export function loadSession(id: string): { roomCode: string; seat: number; name: string } | null {
  const row = getDb()
    .prepare('SELECT room_code, seat, name FROM sessions WHERE id = ?')
    .get(id) as { room_code: string; seat: number; name: string } | undefined;
  if (!row) return null;
  return { roomCode: row.room_code, seat: row.seat, name: row.name };
}
