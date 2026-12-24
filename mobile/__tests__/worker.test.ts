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
  expect(list(owner)[0].state).toBe(code === 409 ? 'conflict' : code === 403 ? 'denied' : 'failed');
});

test('never acknowledges a reply after sign out', async () => {
  const { worker, patch, current } = setup('late');
  patch.mockResolvedValue(result);
  const task = worker.run();
  current.mockReturnValue(false);
  await task;
  expect(list('late')[0].state).toBe('sending');
});

import { discard } from '../src/sync/queue';

test('discard requires a blocked head and explicit dependent count', async () => {
  const { worker, patch } = setup('review');
  enqueue('review', room, { type: 'status', status: 'READY' });
  enqueue('review', { ...room, id: 'r2' }, { type: 'status', status: 'CLEANING' });
  expect(() => discard(list('review')[0], 2)).toThrow();
  patch.mockRejectedValue({ isAxiosError: true, response: { status: 409 } });
  await worker.run();
  const [head] = list('review');
  expect(() => discard(head, 1)).toThrow();
  discard(head, 2);
  expect(list('review').map(item => item.roomId)).toEqual(['r2']);
});

test('401 requests sign-in and retains identity for same-account recovery', async () => {
  const { worker, patch, expire } = setup('expired');
  patch.mockRejectedValueOnce({ isAxiosError: true, response: { status: 401 } });
  await worker.run();
  expect(expire).toHaveBeenCalledTimes(1);
  expect(patch.mock.calls[0][1]).toMatchObject({ actionId: list('expired')[0].actionId });
});

import { receipts } from '../src/sync/queue';

test('a report follows the projected version and stores only the confirmed reference', async () => {
  const { worker, patch } = setup('report');
  patch.mockResolvedValue(result);
  enqueue('report', room, { type: 'issue', category: 'OTHER', notes: 'Door' });
  expect(list('report')[1].expectedVersion).toBe(1);
  expect(receipts('report')).toEqual([]);
  const reference = 'ISS-' + 'a'.repeat(36);
  const post = jest.spyOn(api, 'post').mockRejectedValueOnce({ isAxiosError: true })
    .mockResolvedValue({ data: { reference } });
  await worker.run();
  expect(receipts('report')).toEqual([]);
  await worker.run();
  expect(post.mock.calls[0][1]).toEqual(post.mock.calls[1][1]);
  expect(receipts('report')[0].reference).toBe(reference);
  expect(list('report')).toEqual([]);
});

test('a missing attachment blocks the issue without a text-only fallback', async () => {
  const { worker, patch } = setup('missing');
  patch.mockResolvedValue(result);
  enqueue('missing', room, { type: 'issue', category: 'OTHER', notes: 'Light',
    photo: { mime: 'image/png', uri: 'file:///missing', size: 40, checksum: 'absent' } });
  const post = jest.spyOn(api, 'post');
  await worker.run();
  await worker.run();
  expect(list('missing')[0]).toMatchObject({ state: 'failed', attempts: 1 });
  expect(post).not.toHaveBeenCalled();
});
