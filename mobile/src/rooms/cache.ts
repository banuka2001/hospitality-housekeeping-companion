import { openDatabaseSync, type SQLiteDatabase } from 'expo-sqlite';

import { api } from '../api/client';
import { isRoom, type Room } from '../api/rooms';

let database: SQLiteDatabase | undefined;

export function open() {
  if (!database) {
    const db = openDatabaseSync('assignments.db');
    db.execSync(`
      CREATE TABLE IF NOT EXISTS assignment_lists_v1 (
        origin TEXT NOT NULL, staffId TEXT NOT NULL, fetchedAt INTEGER NOT NULL,
        PRIMARY KEY (origin, staffId)
      );
      CREATE TABLE IF NOT EXISTS rooms_v1 (
        origin TEXT NOT NULL, staffId TEXT NOT NULL, id TEXT NOT NULL,
        number TEXT NOT NULL, priority TEXT NOT NULL, status TEXT NOT NULL,
        updatedAt TEXT NOT NULL, version INTEGER NOT NULL, fetchedAt INTEGER NOT NULL,
        PRIMARY KEY (origin, staffId, id)
      );
      CREATE TABLE IF NOT EXISTS outbox_v1 (
        sequence INTEGER PRIMARY KEY AUTOINCREMENT,
        origin TEXT NOT NULL, staffId TEXT NOT NULL, roomId TEXT NOT NULL,
        actionId TEXT NOT NULL, expectedVersion INTEGER NOT NULL,
        createdAt INTEGER NOT NULL, payload TEXT NOT NULL,
        state TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0,
        problem TEXT, UNIQUE(origin, staffId, actionId)
      );
      CREATE TABLE IF NOT EXISTS receipts_v1 (
        origin TEXT NOT NULL, staffId TEXT NOT NULL, roomId TEXT NOT NULL,
        actionId TEXT NOT NULL, reference TEXT NOT NULL,
        PRIMARY KEY (origin, staffId, actionId)
      );
      CREATE INDEX IF NOT EXISTS delivery_order ON outbox_v1(origin, staffId, sequence);
    `);
    database = db;
  }
  return database;
}

export function scope(staffId: string) {
  return [api.defaults.baseURL!, staffId];
}

// Serialize these short, five-room transactions with session changes on the JS thread.
export function saveRooms(staffId: string, rooms: Room[], detail = false) {
  const db = open();
  const owner = scope(staffId);
  const now = Date.now();
  db.withTransactionSync(() => {
    if (!detail) {
      const ids = rooms.map(room => room.id);
      db.runSync(`DELETE FROM rooms_v1 WHERE origin = ? AND staffId = ?
        AND id NOT IN (${ids.map(() => '?').join(',')})`, [...owner, ...ids]);
      db.runSync('INSERT OR REPLACE INTO assignment_lists_v1 VALUES (?, ?, ?)', [...owner, now]);
    }
    for (const room of rooms) writeRoom(staffId, room, now);
  });
}

export function writeRoom(staffId: string, room: Room, now = Date.now()) {
  open().runSync(`INSERT INTO rooms_v1
    (origin, staffId, id, number, priority, status, updatedAt, version, fetchedAt)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(origin, staffId, id) DO UPDATE SET
      number = excluded.number, priority = excluded.priority, status = excluded.status,
      updatedAt = excluded.updatedAt, version = excluded.version, fetchedAt = excluded.fetchedAt
    WHERE excluded.version >= rooms_v1.version`,
    [...scope(staffId), room.id, room.number, room.priority, room.status, room.updatedAt, room.version, now]);
}

export function readRooms(staffId: string, id?: string) {
  const db = open();
  const owner = scope(staffId);
  const query = 'SELECT id, number, priority, status, updatedAt, version, fetchedAt FROM rooms_v1 WHERE origin = ? AND staffId = ?';
  const rows = id === undefined
    ? db.getAllSync<Room & { fetchedAt: number }>(query + ' ORDER BY priority, number', owner)
    : db.getAllSync<Room & { fetchedAt: number }>(query + ' AND id = ?', [...owner, id]);
  const stamp = id === undefined
    ? db.getFirstSync<{ fetchedAt: number }>('SELECT fetchedAt FROM assignment_lists_v1 WHERE origin = ? AND staffId = ?', owner)
    : rows[0];
  if (!stamp) return;
  if (!rows.every(isRoom) || !Number.isFinite(stamp.fetchedAt)) throw new Error('Invalid saved data');
  return { rooms: rows, fetchedAt: stamp.fetchedAt };
}

export function forgetRoom(staffId: string, id: string) {
  open().runSync('DELETE FROM rooms_v1 WHERE origin = ? AND staffId = ? AND id = ?', [...scope(staffId), id]);
}

export function clearRooms() {
  const db = open();
  db.withTransactionSync(() => {
    db.runSync('DELETE FROM rooms_v1');
    db.runSync('DELETE FROM assignment_lists_v1');
    db.runSync('DELETE FROM receipts_v1');
  });
}
