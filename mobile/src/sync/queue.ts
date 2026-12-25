import { cleanup, sweep } from '../issues/files';
import type { Role } from '../api/auth';
import type { Report } from '../api/issues';
import { randomUUID } from 'expo-crypto';
import type { Room } from '../api/rooms';
import { blocked, project } from './projection';
import type { StatusAction } from '../api/rooms';
import { open, scope, writeRoom } from '../rooms/cache';

export type Payload = Report | { type: 'status'; status: StatusAction['status'] };

export type Item = {
  sequence: number;
  staffId: string;
  roomId: string;
  actionId: string;
  expectedVersion: number;
  createdAt: number;
  payload: Payload;
  state: 'pending' | 'sending' | 'retry' | 'conflict' | 'failed' | 'denied';
  attempts: number;
  problem: string | null;
};

export function list(staffId: string): Item[] {
  return open().getAllSync<Omit<Item, 'payload'> & { payload: string }>(
    'SELECT * FROM outbox_v1 WHERE origin = ? AND staffId = ? ORDER BY sequence', scope(staffId)
  ).map(row => ({ ...row, payload: JSON.parse(row.payload) }));
}

export function enqueue(staffId: string, room: Room, payload: Payload, actionId = randomUUID(), role: Role = 'STAFF') {
  const db = open();
  db.withTransactionSync(() => {
    const plan = project(room, list(staffId), role);
    if (!plan || (role === 'INSPECTOR' && payload.type === 'issue')
        || (payload.type === 'status' && payload.status !== plan.next)) {
      throw new Error('Check saved changes first');
    }
    db.runSync(`INSERT INTO outbox_v1
      (origin, staffId, roomId, actionId, expectedVersion, createdAt, payload)
      VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [...scope(staffId), room.id, actionId, plan.version, Date.now(), JSON.stringify(payload)]);
  });
  return actionId;
}

export function mark(item: Item, state: Item['state'], problem: string | null = null) {
  open().runSync(`UPDATE outbox_v1 SET state = ?, problem = ?, attempts = attempts + ?
    WHERE origin = ? AND staffId = ? AND actionId = ?`,
    [state, problem, Number(state === 'sending'), ...scope(item.staffId), item.actionId]);
}

export type Receipt = { reference: string; roomId: string; actionId: string };

export function receipts(staffId: string) {
  return open().getAllSync<Receipt>(
    'SELECT reference, roomId, actionId FROM receipts_v1 WHERE origin=? AND staffId=? ORDER BY rowid DESC',
    scope(staffId));
}

export function complete(item: Item, result: Room | { reference: string }) {
  const db = open();
  db.withTransactionSync(() => {
    if ('reference' in result) {
      db.runSync('INSERT INTO receipts_v1 VALUES (?, ?, ?, ?, ?)',
        [...scope(item.staffId), item.roomId, item.actionId, result.reference]);
    } else writeRoom(item.staffId, result);
    db.runSync('DELETE FROM outbox_v1 WHERE origin = ? AND staffId = ? AND actionId = ?',
      [...scope(item.staffId), item.actionId]);
  });
}

export function affected(items: Item[], head: Item) {
  return items.filter(item => item.sequence === head.sequence ||
    (head.payload.type === 'status' && item.roomId === head.roomId && item.sequence > head.sequence));
}

export function cleanOrphans(staffId: string) {
  // Include every API origin for this owner before deciding a file is unused.
  const rows = open().getAllSync<{ actionId: string }>(
    'SELECT actionId FROM outbox_v1 WHERE staffId=?', [staffId]);
  sweep(staffId, rows.map(row => row.actionId));
}

export function discard(head: Item, count: number) {
  const db = open();
  let rows: Item[] = [];
  db.withTransactionSync(() => {
    const items = list(head.staffId);
    rows = affected(items, head);
    if (items[0]?.actionId !== head.actionId || !blocked(items[0]) || rows.length !== count) {
      throw new Error('Review changed');
    }
    for (const row of rows) {
      db.runSync('DELETE FROM outbox_v1 WHERE origin = ? AND staffId = ? AND actionId = ?',
        [...scope(head.staffId), row.actionId]);
    }
  });
  cleanup(rows);
}
