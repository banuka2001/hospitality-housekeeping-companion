import * as Picker from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';

import { styles } from '../rooms/RoomViews';
import { common } from '../ui/StaffScreen';

export type Photo = { uri: string; size: number; mime: 'image/jpeg' | 'image/png' };

export function validate(asset: Picker.ImagePickerAsset): Photo | undefined {
  const { uri, fileSize, mimeType, width, height } = asset;
  if (!uri || !fileSize || fileSize > 5242880 || fileSize < 1 || !width || !height ||
      width * height > 16000000 || (mimeType !== 'image/jpeg' && mimeType !== 'image/png')) return;
  return { uri, size: fileSize, mime: mimeType };
}

export function PhotoField({ photo, setPhoto }: { photo?: Photo; setPhoto: (value?: Photo) => void }) {
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  async function choose(camera: boolean) {
    setBusy(true);
    setMessage('');
    try {
      if (camera && !(await Picker.requestCameraPermissionsAsync()).granted) {
        return setMessage('Camera access denied. You can still submit a text-only report.');
      }
      const options: Picker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
      const result = camera ? await Picker.launchCameraAsync(options) : await Picker.launchImageLibraryAsync(options);
      if (result.canceled) return;
      const selected = validate(result.assets[0]);
      if (!selected) return setMessage('Choose a JPEG or PNG up to 5 MiB and 16 megapixels with size information.');
      setPhoto(selected);
    } catch {
      setMessage('Photo unavailable. Try again or continue without a photo.');
    } finally {
      setBusy(false);
    }
  }
  return <View style={common.card}>
    <Text style={styles.heading}>Photo (optional)</Text>
    <Text style={common.body}>Use a synthetic photo only. You can report without a photo.</Text>
    {!!message && <Text accessibilityLiveRegion="polite" style={styles.warning}>{message}</Text>}
    {photo ? <>
      <Image accessibilityLabel="Selected sample" source={{ uri: photo.uri }} style={{ height: 140, borderRadius: 12 }} />
      <Text style={common.body}>{photo.mime} · {Math.ceil(photo.size / 1024)} KiB</Text>
      <Pressable accessibilityRole="button" style={styles.chip} onPress={() => setPhoto(undefined)}>
        <Text style={common.error}>Remove photo</Text>
      </Pressable>
    </> : <View style={styles.row}>
      {[false, true].map(camera => <Pressable key={String(camera)} accessibilityRole="button"
        disabled={busy} style={styles.chip} onPress={() => void choose(camera)}>
        <Text style={common.body}>{camera ? 'Take photo' : 'Choose sample photo'}</Text>
      </Pressable>)}
    </View>}
  </View>;
}
