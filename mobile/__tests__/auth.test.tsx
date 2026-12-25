import '../testing/sqlite';
jest.mock('expo-image-picker', () => ({ requestCameraPermissionsAsync: async () => ({ granted: false }) }));
import ReportScreen from '../src/app/report/[id]';
import SyncScreen from '../src/app/synchronization';
import QueueDetail from '../src/app/queue/[actionId]';

jest.mock('@react-native-community/netinfo', () => ({ addEventListener: () => () => {} }));
import { Alert } from 'react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import RootLayout from '../src/app/_layout';
import LoginScreen from '../src/app';
import Rooms from '../src/app/rooms';
import Detail from '../src/app/room/[id]';
import ProfileScreen from '../src/app/profile';
import type { Room } from '../src/api/rooms';
import { clearRooms, forgetRoom, readRooms, saveRooms } from '../src/rooms/cache';
import { api } from '../src/api/client';

jest.mock('@expo-google-fonts/manrope', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
jest.mock('../src/rooms/cache', () => ({
  ...jest.requireActual('../src/rooms/cache'),
  clearRooms: jest.fn(), saveRooms: jest.fn(), forgetRoom: jest.fn(), readRooms: jest.fn(),
}));
jest.mock('expo-crypto', () => ({ randomUUID: () => require('node:crypto').randomUUID() }));
jest.mock('expo-secure-store', () => ({
  getItemAsync: jest.fn(),
  setItemAsync: jest.fn(),
  deleteItemAsync: jest.fn(),
}));

const staff = { staffId: 'staff-test', username: 'example' };
const session = { staff, token: 'test-only', expiresAt: new Date(Date.now() + 600000).toISOString() };
const cached = JSON.stringify({ origin: api.defaults.baseURL, session });
const unauthorized = { isAxiosError: true, response: { status: 401 } };

async function openApp(initialUrl = '/') {
  await renderRouter({ _layout: RootLayout, index: LoginScreen, rooms: Rooms, 'room/[id]': Detail, 'report/[id]': ReportScreen, profile: ProfileScreen, synchronization: SyncScreen, 'queue/[actionId]': QueueDetail }, { initialUrl });
}

async function submit() {
  await fireEvent.changeText(await screen.findByLabelText('Staff username'), ' example ');
  await fireEvent.changeText(screen.getByLabelText('Password'), 'sample');
  await fireEvent.press(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(() => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(null);
  jest.mocked(SecureStore.setItemAsync).mockResolvedValue(undefined);
  jest.mocked(SecureStore.deleteItemAsync).mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  jest.clearAllMocks();
});

test('guards profile deep links and validates required fields before sending credentials', async () => {
  const post = jest.spyOn(api, 'post');
  await openApp('/profile');
  await fireEvent.press(await screen.findByText('Sign in'));
  expect(screen.getByText('Enter your username.')).toBeOnTheScreen();
  expect(screen.getByText('Enter your password.')).toBeOnTheScreen();
  expect(screen.queryByText('My profile')).toBeNull();
  expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(true);
  await fireEvent.press(screen.getByLabelText('Show password'));
  expect(screen.getByLabelText('Password').props.secureTextEntry).toBe(false);
  expect(post).not.toHaveBeenCalled();
});

test('rejects wrong credentials then saves only session data on success', async () => {
  const post = jest.spyOn(api, 'post').mockRejectedValueOnce(unauthorized).mockResolvedValueOnce({ data: session });
  jest.spyOn(api, 'get').mockResolvedValue({ data: [] });
  await openApp();
  await submit();
  expect(await screen.findByText('Username or password is incorrect.')).toBeOnTheScreen();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  await submit();
  await fireEvent.press(await screen.findByText('Profile'));
  expect(await screen.findByText(staff.username)).toBeOnTheScreen();
  expect(post).toHaveBeenLastCalledWith('/auth/login', { username: 'example', password: 'sample' });
  expect(SecureStore.setItemAsync).toHaveBeenCalledWith(expect.any(String), cached);
});

test('cannot sign in when secure storage cannot save the session', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  jest.mocked(SecureStore.setItemAsync).mockRejectedValueOnce(new Error('unavailable'));
  await openApp();
  await submit();
  expect(await screen.findByText(/Could not save/)).toBeOnTheScreen();
  expect(screen.queryByText('My profile')).toBeNull();
});

test('offline restoration labels a saved identity and a later 401 closes the protected route', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(cached);
  const get = jest.spyOn(api, 'get').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: [] }).mockRejectedValueOnce(unauthorized);
  await openApp();
  await fireEvent.press(await screen.findByText('Profile'));
  await fireEvent.press(await screen.findByText('Retry'));
  expect(get).toHaveBeenCalledWith('/me', { headers: { Authorization: 'Bearer ' + session.token } });
  expect(await screen.findByText('Your session expired. Sign in again. Saved changes stay with your account.')).toBeOnTheScreen();
  expect(screen.queryByText(staff.username)).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalled();
});

test('does not forward stored credentials to another API origin', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(JSON.stringify({ origin: 'different', session }));
  const get = jest.spyOn(api, 'get');
  await openApp();
  expect(await screen.findByText('Sign in')).toBeOnTheScreen();
  expect(get).not.toHaveBeenCalled();
});

async function confirmLogout() {
  const dialog = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await fireEvent.press(await screen.findByText('Log out'));
  const buttons = dialog.mock.calls[0][2]!;
  expect(buttons[0].text).toBe('Stay signed in');
  await act(async () => buttons[1].onPress?.());
}

test('offline logout clears storage and prevents an old 401 from removing a newer session', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(cached);
  let rejectLate!: (error: unknown) => void;
  const late = new Promise<never>((_, reject) => { rejectLate = reject; });
  jest.spyOn(api, 'get').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: [] }).mockReturnValueOnce(late).mockResolvedValue({ data: [] });
  const next = { ...session, token: 'second-test', staff: { username: 'other', staffId: 'second' } };
  const post = jest.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: next });
  await openApp();
  await fireEvent.press(await screen.findByText('Profile'));
  await fireEvent.press(await screen.findByText('Retry'));
  await confirmLogout();
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(screen.queryByText(staff.username)).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('/auth/logout', null, { headers: { Authorization: 'Bearer ' + session.token } });
  await submit();
  await act(async () => rejectLate(unauthorized));
  await fireEvent.press(await screen.findByText('Profile'));
  expect(await screen.findByText('other')).toBeOnTheScreen();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
});

test('cleanup failure keeps the profile hidden and allows a local retry', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(cached);
  jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error('storage'));
  jest.spyOn(api, 'get').mockResolvedValue({ data: staff });
  jest.spyOn(api, 'post').mockResolvedValue({ status: 204 });
  await openApp();
  await fireEvent.press(await screen.findByText('Profile'));
  await confirmLogout();
  expect(screen.queryByText(staff.username)).toBeNull();
  await fireEvent.press(await screen.findByText('Clear session and retry'));
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(2);
});

const room: Room = {
  id: 'r1', number: '204', priority: 'HIGH', status: 'PENDING', version: 0, updatedAt: '2026-12-24T08:00:00Z',
};

test('filters the active list, opens a stable ID and hides denied details', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  const get = jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [room] })
    .mockResolvedValueOnce({ data: room })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 404 } });
  await openApp();
  await submit();
  expect(await screen.findByText('Room 204')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Filter rooms'));
  await fireEvent.press(screen.getByText('Ready'));
  await fireEvent.press(await screen.findByText('Clear filters'));
  await fireEvent.press(screen.getByText('Room 204'));
  expect(await screen.findByText(/Next staff action/)).toBeOnTheScreen();
  expect(get).toHaveBeenCalledWith('/rooms/r1', { headers: { Authorization: 'Bearer ' + session.token } });
  await fireEvent.press(screen.getByText('Refresh'));
  expect(await screen.findByText(/Room unavailable/)).toBeOnTheScreen();
  expect(forgetRoom).toHaveBeenCalledWith(staff.staffId, room.id);
  expect(readRooms).not.toHaveBeenCalled();
  expect(screen.queryByText('Room 204')).toBeNull();
});

test('distinguishes a failed list from a confirmed empty shift', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  jest.spyOn(api, 'get').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: [] });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Try again'));
  expect(await screen.findByText('No rooms assigned')).toBeOnTheScreen();
});

const offline = { isAxiosError: true };
const snapshot = { rooms: [{ ...room, fetchedAt: Date.now() }], fetchedAt: Date.now() };

test('restores only the current saved list and detail until refresh succeeds', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(cached);
  jest.spyOn(api, 'get').mockRejectedValueOnce(offline).mockRejectedValueOnce(offline)
    .mockRejectedValueOnce(offline).mockResolvedValueOnce({ data: { ...room, status: 'CLEANING', version: 1 } });
  jest.mocked(readRooms).mockReturnValueOnce(snapshot).mockReturnValueOnce(snapshot);
  await openApp();
  expect(await screen.findByText(/Cached data/)).toBeOnTheScreen();
  expect(readRooms).toHaveBeenCalledWith(staff.staffId, undefined);
  await fireEvent.press(screen.getByText('Room 204'));
  expect(await screen.findByText(/Next staff action/)).toBeOnTheScreen();
  expect(readRooms).toHaveBeenCalledWith(staff.staffId, room.id);
  await fireEvent.press(screen.getByText('Try again'));
  expect(await screen.findByText("Mark ready")).toBeOnTheScreen();
  expect(screen.queryByText(/Cached data/)).toBeNull();
  expect(saveRooms).toHaveBeenLastCalledWith(staff.staffId, [expect.objectContaining({ version: 1 })], true);
});

test('keeps an offline cache miss distinct from zero assigned rooms', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  jest.spyOn(api, 'get').mockRejectedValueOnce(offline);
  await openApp();
  await submit();
  expect(await screen.findByText(/No saved rooms yet/)).toBeOnTheScreen();
  expect(screen.queryByText('No rooms assigned')).toBeNull();
});

test('ignores a list arriving after logout and a new login', async () => {
  let finish!: (response: { data: typeof room[] }) => void;
  const late = new Promise<{ data: typeof room[] }>(resolve => { finish = resolve; });
  const next = { ...session, staff: { username: 'other', staffId: 'second' } };
  jest.spyOn(api, 'post').mockResolvedValueOnce({ data: session }).mockResolvedValueOnce({ status: 204 })
    .mockResolvedValueOnce({ data: next });
  jest.spyOn(api, 'get').mockReturnValueOnce(late).mockResolvedValueOnce({ data: [] });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Profile'));
  await confirmLogout();
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(clearRooms).toHaveBeenCalledTimes(1);
  await submit();
  expect(await screen.findByText('No rooms assigned')).toBeOnTheScreen();
  await act(async () => finish({ data: [room] }));
  expect(saveRooms).toHaveBeenCalledTimes(1);
  expect(saveRooms).toHaveBeenCalledWith('second', [], false);
  expect(screen.queryByText('Room 204')).toBeNull();
});

test('a room 401 clears the session and saved assignments without offline fallback', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  jest.spyOn(api, 'get').mockRejectedValueOnce(unauthorized);
  await openApp();
  await submit();
  expect(await screen.findByText(/session expired/)).toBeOnTheScreen();
  expect(readRooms).not.toHaveBeenCalled();
  expect(clearRooms).toHaveBeenCalledTimes(1);
});

test('keeps live rooms usable during a cache write failure and offers cleanup retry', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [room] });
  jest.mocked(saveRooms).mockImplementationOnce(() => { throw new Error('disk full'); });
  jest.mocked(clearRooms).mockImplementationOnce(() => { throw new Error('unavailable'); });
  await openApp();
  await submit();
  expect(await screen.findByText(/Could not save them/)).toBeOnTheScreen();
  expect(screen.getByText('Room 204')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Profile'));
  await confirmLogout();
  await fireEvent.press(await screen.findByText('Clear session and retry'));
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(clearRooms).toHaveBeenCalledTimes(2);
});

test('reuses an uncertain request and applies only confirmed versions', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: session });
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [room] }).mockResolvedValueOnce({ data: room });
  const patch = jest.spyOn(api, 'patch').mockRejectedValueOnce(offline)
    .mockResolvedValueOnce({ data: { ...room, version: 1, status: 'CLEANING' } })
    .mockRejectedValueOnce({ isAxiosError: true, response: { status: 409 } });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Room 204'));
  await fireEvent.press(await screen.findByText('Start cleaning'));
  expect(await screen.findByText(/unconfirmed/)).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Retry change'));
  expect(await screen.findByText('Mark ready')).toBeOnTheScreen();
  expect(patch.mock.calls[0]).toEqual(patch.mock.calls[1]);
  expect(patch.mock.calls[0][1]).toMatchObject({ expectedVersion: 0, status: 'CLEANING' });
  await fireEvent.press(screen.getByText('Mark ready'));
  expect(await screen.findByText(/Room changed/)).toBeOnTheScreen();
  expect(screen.getByText(/Cleaning · Current/)).toBeOnTheScreen();
  expect(screen.queryByText('Mark ready')).toBeNull();
});

test('denied camera keeps notes and a text-only report gets a server receipt', async () => {
  const other = { ...session, staff: { staffId: 'reporter', username: 'example' } };
  const assigned = { ...room, id: 'r2' };
  const reference = 'ISS-' + 'b'.repeat(36);
  jest.spyOn(api, 'post').mockResolvedValueOnce({ data: other }).mockResolvedValueOnce({ data: { reference } });
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [assigned] }).mockResolvedValue({ data: assigned });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Room 204'));
  await fireEvent.press(await screen.findByText('Report an issue'));
  await fireEvent.press(await screen.findByText('Plumbing'));
  await fireEvent.changeText(screen.getByLabelText('Notes'), 'Slow drain');
  await fireEvent.press(screen.getByText('Take photo'));
  expect(await screen.findByText(/Camera access denied/)).toBeOnTheScreen();
  expect(screen.getByDisplayValue('Slow drain')).toBeOnTheScreen();
  expect(screen.queryByText(reference)).toBeNull();
  await fireEvent.press(screen.getByText('Submit issue'));
  expect(await screen.findByText(reference)).toBeOnTheScreen();
});

test('combined filters keep full confirmed counts and outstanding work visible', async () => {
  jest.spyOn(api, 'post').mockResolvedValue({ data: { ...session, staff: { ...staff, staffId: 'shift' } } });
  jest.spyOn(api, 'get').mockResolvedValue({ data: [
    room, { ...room, id: 'r3', number: '208', status: 'READY', priority: 'NORMAL' },
  ] });
  const { enqueue } = require('../src/sync/queue');
  enqueue('shift', room, { type: 'status', status: 'CLEANING' });
  jest.spyOn(api, 'patch').mockRejectedValue({ isAxiosError: true, response: { status: 409 } });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Filter rooms'));
  await fireEvent.press(screen.getByRole('radio', { name: 'Ready' }));
  await fireEvent.press(screen.getByRole('radio', { name: 'Normal' }));
  expect(screen.queryByText('Room 204')).toBeNull();
  expect(screen.getByText('Room 208')).toBeOnTheScreen();
  expect(screen.getByText('1 of 2 ready or inspected')).toBeOnTheScreen();
  expect(screen.getByText(/1 awaiting confirmation/)).toBeOnTheScreen();
});

test('category validation and draft cancellation keep notes until explicit discard', async () => {
  const own = { ...session, staff: { ...staff, staffId: 'draft' } };
  jest.spyOn(api, 'post').mockResolvedValue({ data: own });
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [room] }).mockResolvedValue({ data: room });
  const dialog = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Room 204'));
  await fireEvent.press(await screen.findByText('Report an issue'));
  await fireEvent.changeText(await screen.findByLabelText('Notes'), 'Latch');
  await fireEvent.press(screen.getByText('Submit issue'));
  expect(screen.getByText('Choose a category.')).toBeOnTheScreen();
  await fireEvent.press(screen.getByText('Cancel'));
  expect(dialog).toHaveBeenCalledWith('Discard draft?', expect.any(String), expect.any(Array));
  expect(screen.getByDisplayValue('Latch')).toBeOnTheScreen();
  await act(async () => dialog.mock.calls[0][2]![1].onPress?.());
  expect(await screen.findByText('Start cleaning')).toBeOnTheScreen();
});

test('Sync tab announces blocked work and opens authorized review without retrying', async () => {
  const own = { ...session, staff: { ...staff, staffId: 'reviewer' } };
  const { enqueue } = require('../src/sync/queue');
  enqueue('reviewer', room, { type: 'status', status: 'CLEANING' });
  enqueue('reviewer', room, { type: 'status', status: 'READY' });
  jest.spyOn(api, 'post').mockResolvedValue({ data: own });
  const newer = { ...room, version: 1, status: 'CLEANING' };
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [newer] }).mockResolvedValue({ data: newer });
  const patch = jest.spyOn(api, 'patch').mockRejectedValue({ isAxiosError: true, response: { status: 409 } });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByRole('tab', { name: 'Sync, 2 outstanding, 1 need review' }));
  expect(await screen.findByText('Waiting for earlier action')).toBeOnTheScreen();
  expect(screen.queryByText('Sync now')).toBeNull();
  await fireEvent.press(screen.getByText('Refresh & review'));
  expect(await screen.findByText(/Expected version 0/)).toBeOnTheScreen();
  expect(screen.getByText(/Cleaning · Version 1/)).toBeOnTheScreen();
  expect(patch).toHaveBeenCalledTimes(1);
});

test('inspector sees ready rooms first and retries inspection without duplicating it', async () => {
  const inspector = { ...session, staff: { staffId: 'inspection', username: 'example', role: 'INSPECTOR' } };
  const ready = { ...room, status: 'READY', version: 2 };
  const done = { ...room, id: 'r4', number: '305', status: 'INSPECTED' };
  jest.spyOn(api, 'post').mockResolvedValue({ data: inspector });
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [ready, done] }).mockResolvedValue({ data: ready });
  const patch = jest.spyOn(api, 'patch').mockRejectedValueOnce(offline)
    .mockResolvedValueOnce({ data: { ...ready, status: 'INSPECTED', version: 3 } });
  await openApp();
  await submit();
  expect(await screen.findByText('Inspections')).toBeOnTheScreen();
  expect(await screen.findByText('1 awaiting inspection')).toBeOnTheScreen();
  expect(screen.queryByText('Room 305')).toBeNull();
  await fireEvent.press(screen.getByText('Room 204'));
  await fireEvent.press(await screen.findByText('Mark inspected'));
  expect(await screen.findByText(/unconfirmed/)).toBeOnTheScreen();
  expect(screen.getByText('Ready · Current')).toBeOnTheScreen();
  expect(screen.queryByText('Report an issue')).toBeNull();
  expect(screen.queryByText('Mark inspected')).toBeNull();
  await fireEvent.press(screen.getByText('Retry change'));
  expect(await screen.findByText('Status confirmed · Inspected')).toBeOnTheScreen();
  expect(patch.mock.calls[0]).toEqual(patch.mock.calls[1]);
  expect(patch.mock.calls[0][1]).toMatchObject({ expectedVersion: 2, status: 'INSPECTED' });
});

test('housekeeping staff cannot approve a ready room', async () => {
  const ready = { ...room, status: 'READY' };
  const cleaner = { ...session, staff: { ...staff, staffId: 'ready-housekeeper', role: 'STAFF' } };
  jest.spyOn(api, 'post').mockResolvedValue({ data: cleaner });
  jest.spyOn(api, 'get').mockResolvedValueOnce({ data: [ready] }).mockResolvedValue({ data: ready });
  await openApp();
  await submit();
  await fireEvent.press(await screen.findByText('Room 204'));
  expect(await screen.findByText('Waiting for authorized inspection')).toBeOnTheScreen();
  expect(screen.queryByText('Mark inspected')).toBeNull();
  expect(screen.getByText('Report an issue')).toBeOnTheScreen();
});
