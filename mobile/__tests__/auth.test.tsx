import { Alert } from 'react-native';
import { act, fireEvent, renderRouter, screen } from 'expo-router/testing-library';
import * as SecureStore from 'expo-secure-store';

import RootLayout from '../src/app/_layout';
import LoginScreen from '../src/app';
import ProfileScreen from '../src/app/profile';
import { api } from '../src/api/client';

jest.mock('@expo-google-fonts/manrope', () => ({ useFonts: () => [true, null] }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');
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
  await renderRouter({ _layout: RootLayout, index: LoginScreen, profile: ProfileScreen }, { initialUrl });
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
  await openApp();
  await submit();
  expect(await screen.findByText('Username or password is incorrect.')).toBeOnTheScreen();
  expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
  await submit();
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
  const get = jest.spyOn(api, 'get').mockRejectedValueOnce(new Error('offline')).mockRejectedValueOnce(unauthorized);
  await openApp();
  await fireEvent.press(await screen.findByText('Retry'));
  expect(get).toHaveBeenCalledWith('/me', { headers: { Authorization: 'Bearer ' + session.token } });
  expect(await screen.findByText('Your session expired. Sign in again.')).toBeOnTheScreen();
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
  jest.spyOn(api, 'get').mockRejectedValueOnce(new Error('offline')).mockReturnValueOnce(late);
  const next = { ...session, token: 'second-test', staff: { username: 'other', staffId: 'second' } };
  const post = jest.spyOn(api, 'post').mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce({ data: next });
  await openApp();
  await fireEvent.press(await screen.findByText('Retry'));
  await confirmLogout();
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(screen.queryByText(staff.username)).toBeNull();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
  expect(post).toHaveBeenCalledWith('/auth/logout', null, { headers: { Authorization: 'Bearer ' + session.token } });
  await submit();
  await act(async () => rejectLate(unauthorized));
  expect(await screen.findByText('other')).toBeOnTheScreen();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(1);
});

test('cleanup failure keeps the profile hidden and allows a local retry', async () => {
  jest.mocked(SecureStore.getItemAsync).mockResolvedValue(cached);
  jest.mocked(SecureStore.deleteItemAsync).mockRejectedValueOnce(new Error('storage'));
  jest.spyOn(api, 'get').mockResolvedValue({ data: staff });
  jest.spyOn(api, 'post').mockResolvedValue({ status: 204 });
  await openApp();
  await confirmLogout();
  expect(screen.queryByText(staff.username)).toBeNull();
  await fireEvent.press(await screen.findByText('Clear session and retry'));
  expect(await screen.findByText('Welcome back')).toBeOnTheScreen();
  expect(SecureStore.deleteItemAsync).toHaveBeenCalledTimes(2);
});
