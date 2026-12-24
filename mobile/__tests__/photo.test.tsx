import { fireEvent, render, screen } from '@testing-library/react-native';
import * as Picker from 'expo-image-picker';
import { PhotoField, validate } from '../src/issues/PhotoField';

jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: jest.fn(), launchCameraAsync: jest.fn(), launchImageLibraryAsync: jest.fn(),
}));
jest.mock('../src/rooms/RoomViews', () => ({ styles: {} }));
jest.mock('@expo/vector-icons/MaterialCommunityIcons', () => 'Icon');

test('only the explicit camera action requests permission, cancellation and denial keep the form', async () => {
  const setPhoto = jest.fn();
  jest.mocked(Picker.launchImageLibraryAsync).mockResolvedValue({ canceled: true, assets: null });
  jest.mocked(Picker.requestCameraPermissionsAsync).mockResolvedValue({ granted: false } as Picker.CameraPermissionResponse);
  await render(<PhotoField setPhoto={setPhoto} />);
  await fireEvent.press(screen.getByText('Choose sample photo'));
  expect(Picker.requestCameraPermissionsAsync).not.toHaveBeenCalled();
  await fireEvent.press(screen.getByText('Take photo'));
  expect(await screen.findByText(/text-only report/)).toBeOnTheScreen();
  expect(Picker.launchCameraAsync).not.toHaveBeenCalled();
  expect(setPhoto).not.toHaveBeenCalled();
});

test('rejects missing metadata, invalid types and oversize images', () => {
  const asset = { uri: 'file:///sample', width: 10, height: 10, mimeType: 'image/png', fileSize: 1024 };
  expect(validate(asset)?.size).toBe(1024);
  expect(validate({ ...asset, mimeType: 'image/gif' })).toBeUndefined();
  expect(validate({ ...asset, fileSize: undefined })).toBeUndefined();
  expect(validate({ ...asset, fileSize: 5242881 })).toBeUndefined();
});
