import type { Role } from '../api/auth';
import type { Room, StatusAction } from '../api/rooms';
import type { Item } from './queue';

export function blocked(item: Item) {
  return item.state === 'conflict' || item.state === 'failed' || item.state === 'denied';
}

// Derive the next request without modifying the confirmed snapshot or queued versions.
export function project(room: Room, items: Item[], role: Role = 'STAFF') {
  let { status, version } = room;
  for (const item of items) {
    if (item.roomId !== room.id) continue;
    if (blocked(item)) return;
    if (item.payload.type !== 'status') continue;
    // A refresh may already include an unacknowledged delivery. Wait for its receipt.
    if (item.expectedVersion !== version) return;
    status = item.payload.status;
    version++;
  }
  const next: StatusAction['status'] | undefined =
    role === 'INSPECTOR' ? (status === 'READY' ? 'INSPECTED' : undefined) :
    status === 'PENDING' ? 'CLEANING' : status === 'CLEANING' ? 'READY' : undefined;
  return { next, version, status };
}
