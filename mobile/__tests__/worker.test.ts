import '../testing/sqlite';
import { api } from '../src/api/client';
import { enqueue, list, mark } from '../src/sync/queue';
import { createWorker } from '../src/sync/worker';

jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));

const room = { id: 'r1', number: '204', priority: 'HIGH', status: 'PENDING',
  updatedAt: '2026-12-24T08:00:00Z', version: 0 } as const;
const result = { data: { ...room, status: 'CLEANING', version: 1 } };

function setup(staffId: string) {
  const staff = { staffId, username: staffId };
  const session = { staff, token: 'test-only', expiresAt: '' };
  const expire = jest.fn();
  const current = jest.fn(() => true);
  enqueue(staffId, room, { type: 'status', status: 'CLEANING' });
  const worker = createWorker(session, current, expire, jest.fn(), () => { throw Error('Storage'); });
  return { worker, current, expire, patch: jest.spyOn(api, 'patch') };
}

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('recovers sending state, serializes triggers and retries the same head after a delay', async () => {
  jest.useFakeTimers();
  const { worker, patch } = setup('retry');
  mark(list('retry')[0], 'sending');
  enqueue('retry', room, { type: 'status', status: 'READY' });
  patch.mockRejectedValueOnce({ isAxiosError: true, response: { status: 503 } })
    .mockResolvedValueOnce(result).mockResolvedValueOnce({ data: { ...room, status: 'READY', version: 2 } });
  await Promise.all([worker.run(), worker.run()]);
  expect(list('retry').map(item => item.state)).toEqual(['retry', 'pending']);
  expect(patch).toHaveBeenCalledTimes(1);
  await jest.advanceTimersByTimeAsync(4000);
  expect(patch.mock.calls[0]).toEqual(patch.mock.calls[1]);
  expect(patch.mock.calls[2][1]).toMatchObject({ status: 'READY', expectedVersion: 1 });
  expect(list('retry')).toHaveLength(0);
});

test.each([400, 403, 409])('halts on rejection %i', async code => {
  const owner = String(code);
  const { worker, patch } = setup(owner);
  patch.mockRejectedValue({ isAxiosError: true, response: { status: code } });
  await worker.run();
  await worker.run();
  expect(patch).toHaveBeenCalledTimes(1);
  expect(list(owner)[0].state).toBe(code === 409 ? 'conflict' : 'failed');
});

test('never acknowledges a reply after sign out', async () => {
  const { worker, patch, current } = setup('late');
  patch.mockResolvedValue(result);
  const task = worker.run();
  current.mockReturnValue(false);
  await task;
  expect(list('late')[0].state).toBe('sending');
});
