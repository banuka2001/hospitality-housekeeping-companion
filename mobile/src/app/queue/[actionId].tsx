import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';

import { useSession } from '../../auth/SessionProvider';
import { label, styles } from '../../rooms/RoomViews';
import { useRooms } from '../../rooms/useRooms';
import { blocked } from '../../sync/projection';
import { affected, discard, type Item } from '../../sync/queue';
import { useSync } from '../../sync/SyncProvider';
import { common, StaffScreen } from '../../ui/StaffScreen';

export default function QueueDetail() {
  const { actionId } = useLocalSearchParams<{ actionId: string }>();
  const { items, loaded, error } = useSync();
  const item = items.find(row => row.actionId === actionId);
  return (
    <StaffScreen>
      <Pressable accessibilityRole="button" style={common.button} onPress={() => router.dismissTo('/synchronization')}>
        <Text style={common.buttonText}>Back to sync</Text>
      </Pressable>
      {item ? <Review key={actionId} item={item} /> :
        <Text style={common.body}>{error || (loaded ? 'This change is no longer in the queue.' : 'Loading saved changes…')}</Text>}
    </StaffScreen>
  );
}

function Review({ item }: { item: Item }) {
  const { session, isCurrent } = useSession();
  const { items, sync } = useSync();
  const { data, cached, loading, message, refresh } = useRooms(item.roomId);
  const [error, setError] = useState('');
  const room = data?.[0];
  const count = affected(items, item).length;
  const first = item.actionId === items[0]?.actionId;
  function confirm() {
    Alert.alert('Discard saved change?', 'Remove this request and ' + (count - 1) +
      ' dependent changes on this device. Server changes are unaffected.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => {
        if (!session || !isCurrent(session)) return;
        try {
          discard(item, count);
          sync();
          router.dismissTo('/synchronization');
        } catch {
          setError('Could not discard. Check storage and review again.');
        }
      } },
    ]);
  }
  return <>
    <Text style={common.title} accessibilityRole="header">Review room change</Text>
    <Text style={styles.warning}>{!first ? 'Waiting for earlier action' : item.problem ?? label(item.state)}</Text>
    <Text style={common.body}>Saved at {new Date(item.createdAt).toLocaleString()} · Attempts {item.attempts}</Text>
    {!!message && <Text style={styles.warning}>{message}</Text>}
    {room && <View style={common.card}>
      <Text style={styles.heading}>Room {room.number} · Your saved request</Text>
      <Text style={common.body}>{item.payload.type === 'status' ? label(item.payload.status)
        : label(item.payload.category) + ' · ' + item.payload.notes} · Expected version {item.expectedVersion}</Text>
      {item.payload.type === 'issue' && item.payload.photo && <Text style={common.body}>Photo attached</Text>}
      <Text style={styles.heading}>{cached ? 'Cached status' : 'Latest server status'}</Text>
      <Text style={common.body}>{label(room.status)} · Version {room.version}</Text>
      <Text style={common.body}>{new Date(room.updatedAt).toLocaleString()}</Text>
      {item.state === 'conflict' && <Text style={common.error}>
        This request was not applied, even if the status matches. After discarding, reopen the room to make a new request.
      </Text>}
    </View>}
    <Pressable accessibilityRole="button" disabled={loading} style={common.button} onPress={refresh}>
      <Text style={common.buttonText}>{loading ? 'Checking room…' : 'Refresh latest'}</Text>
    </Pressable>
    {!!error && <Text style={common.error}>{error}</Text>}
    {first && blocked(item) && !loading &&
      <Pressable accessibilityRole="button" style={common.card} onPress={confirm}>
        <Text style={common.error}>Discard saved change</Text>
      </Pressable>}
  </>;
}
