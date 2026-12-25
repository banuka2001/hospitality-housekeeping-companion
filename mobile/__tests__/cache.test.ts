import '../testing/sqlite';
import { clearRooms, forgetRoom, readRooms, saveRooms } from '../src/rooms/cache';
import { api } from '../src/api/client';
import type { Room } from '../src/api/rooms';

const room: Room = {
  id: 'r1', number: '204', priority: 'HIGH', status: 'PENDING', version: 4, updatedAt: '2026-12-24T08:00:00Z',
};

beforeEach(clearRooms);

test('preserves version and time across detail updates and isolates staff and origin', () => {
  saveRooms('a', [room, { ...room, id: 'r2', number: '205' }]);
  expect(readRooms('a', 'r1')?.rooms[0]).toMatchObject(room);
  expect(readRooms('b')).toBeUndefined();
  expect(readRooms('b', 'r1')).toBeUndefined();
  saveRooms('a', [{ ...room, status: 'READY', version: 5 }], true);
  expect(readRooms('a')?.rooms.map(r => r.version)).toEqual([5, 4]);
  const previous = api.defaults.baseURL;
  try {
    api.defaults.baseURL = 'https://example.invalid';
    expect(readRooms('a')).toBeUndefined();
  } finally {
    api.defaults.baseURL = previous;
  }
  forgetRoom('a', 'r1');
  expect(readRooms('a', 'r1')).toBeUndefined();
  saveRooms('a', []);
  expect(readRooms('a')?.rooms).toEqual([]);
  expect(readRooms('a', 'r2')).toBeUndefined();
  clearRooms();
  expect(readRooms('a')).toBeUndefined();
});

test('rolls back a failed replacement', () => {
  saveRooms('a', [room]);
  expect(() => saveRooms('a', [{ ...room, number: null } as unknown as Room])).toThrow();
  expect(readRooms('a')?.rooms[0]).toMatchObject(room);
});

import { complete, enqueue, list, mark } from '../src/sync/queue';

test('guards double taps, retains owner queue on logout and atomically acknowledges without regression', () => {
  enqueue('a', room, { type: 'status', status: 'CLEANING' }, 'one');
  expect(() => enqueue('a', room, { type: 'status', status: 'CLEANING' }, 'two')).toThrow();
  enqueue('a', room, { type: 'status', status: 'READY' }, 'two');
  clearRooms();
  const [first, second] = list('a');
  expect(list('b')).toEqual([]);
  expect(second.expectedVersion).toBe(5);
  mark(first, 'sending');
  expect(list('a')[0].attempts).toBe(1);
  expect(() => complete(first, { ...room, number: null! })).toThrow();
  expect(list('a')).toHaveLength(2);
  saveRooms('a', [{ ...room, status: 'READY', version: 6 }]);
  complete(first, { ...room, status: 'CLEANING', version: 5 });
  expect(readRooms('a')?.rooms[0].version).toBe(6);
  expect(list('a')).toEqual([second]);
});

import { receipts } from '../src/sync/queue';

test('logout removes cached assignments and receipts, retains only scoped pending work', () => {
  saveRooms('first', [room]);
  enqueue('first', room, { type: 'issue', category: 'OTHER', notes: 'Latch' }, 'accepted');
  complete(list('first')[0], { reference: 'confirmed' });
  expect(receipts('first')).toHaveLength(1);
  enqueue('first', room, { type: 'issue', category: 'PLUMBING', notes: 'Drain' }, 'pending');
  clearRooms();
  expect(receipts('first')).toEqual([]);
  expect(readRooms('first')).toBeUndefined();
  expect(list('second')).toEqual([]);
  expect(list('first').map(item => item.actionId)).toEqual(['pending']);
  const origin = api.defaults.baseURL;
  try {
    api.defaults.baseURL = 'https://example.invalid';
    expect(list('first')).toEqual([]);
  } finally {
    api.defaults.baseURL = origin;
  }
});

test('inspection stays with its owner and cannot be queued twice or by a housekeeper', () => {
  const ready: Room = { ...room, status: 'READY' };
  const inspection = { type: 'status', status: 'INSPECTED' } as const;
  expect(() => enqueue('cleaner', ready, inspection, 'denied')).toThrow();
  expect(() => enqueue('inspector', room, inspection, 'early', 'INSPECTOR')).toThrow();
  enqueue('inspector', ready, inspection, 'approve', 'INSPECTOR');
  expect(() => enqueue('inspector', ready, inspection, 'again', 'INSPECTOR')).toThrow();
  clearRooms();
  expect(list('cleaner')).toEqual([]);
  expect(list('inspector')).toMatchObject([{ actionId: 'approve', expectedVersion: 4, payload: inspection }]);
});
