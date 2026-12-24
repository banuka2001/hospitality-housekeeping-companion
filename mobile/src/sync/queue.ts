import type { StatusAction } from '../api/rooms';
import { open, scope } from '../rooms/cache';

export type Payload = { type: 'status'; status: StatusAction['status'] };
export type Item = {
  sequence: number;
  staffId: string;
  roomId: string;
  actionId: string;
  expectedVersion: number;
  createdAt: number;
  payload: Payload;
  state: 'pending' | 'sending' | 'retry' | 'conflict' | 'failed';
  attempts: number;
  problem: string | null;
};

export function list(staffId: string): Item[] {
  return open().getAllSync<Omit<Item, 'payload'> & { payload: string }>(
    'SELECT * FROM outbox_v1 WHERE origin = ? AND staffId = ? ORDER BY sequence', scope(staffId)
  ).map(row => ({ ...row, payload: JSON.parse(row.payload) }));
}
