import { project } from '../src/sync/projection';
import type { Item } from '../src/sync/queue';

const room = { id: 'r1', number: '204', priority: 'HIGH', status: 'PENDING',
  updatedAt: '2026-12-24T08:00:00Z', version: 4 } as const;
const clean: Item = { sequence: 1, actionId: 'first', staffId: 'a', roomId: room.id,
  expectedVersion: 4, createdAt: 1, payload: { type: 'status', status: 'CLEANING' },
  state: 'pending', attempts: 0, problem: null };

test('projects only this room and never silently rebases a chain', () => {
  expect(project(room, [{ ...clean, roomId: 'r2' }])).toMatchObject({ next: 'CLEANING', version: 4 });
  expect(project(room, [clean])).toMatchObject({ next: 'READY', version: 5 });
  expect(project({ ...room, version: 5 }, [clean])).toBeUndefined();
  expect(project(room, [{ ...clean, state: 'conflict' }])).toBeUndefined();
  expect(room.status).toBe('PENDING');
});
