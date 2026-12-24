import { fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { api } from '../src/api/client';
import ConnectionScreen from '../src/development/ConnectionScreen';

const metrics = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

async function showScreen() {
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <ConnectionScreen />
    </SafeAreaProvider>,
  );
}

afterEach(() => {
  jest.restoreAllMocks();
});

test('checks the service on launch and reports a valid reply', async () => {
  const get = jest.spyOn(api, 'get').mockResolvedValue({ status: 200, data: { status: 'UP' } });
  await showScreen();
  expect(get).toHaveBeenCalledWith('/health', { signal: expect.anything() });
  expect(await screen.findByText('Connected')).toBeOnTheScreen();
});

test('shows a failed connection and lets the user try again', async () => {
  const get = jest.spyOn(api, 'get')
    .mockRejectedValueOnce(new Error('Network Error'))
    .mockResolvedValueOnce({ status: 200, data: { status: 'UP' } });
  await showScreen();
  expect(await screen.findByText('Connection failed')).toBeOnTheScreen();
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('Connected')).toBeOnTheScreen();
  expect(get).toHaveBeenCalledTimes(2);
});

test('an unrelated HTTP 200 reply cannot be mistaken for readiness', async () => {
  jest.spyOn(api, 'get').mockResolvedValue({ status: 200, data: {} });
  await showScreen();
  expect(await screen.findByText('Connection failed')).toBeOnTheScreen();
});
