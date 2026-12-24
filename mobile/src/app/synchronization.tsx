import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { label, Navigation, styles } from '../rooms/RoomViews';
import { blocked } from '../sync/projection';
import { useSync } from '../sync/SyncProvider';
import { common, StaffScreen } from '../ui/StaffScreen';

export default function SyncScreen() {
  const { loaded, offline, items, reports, sync, error } = useSync();
  const attention = items.filter(blocked).length;
  const head = items[0];
  return (
    <StaffScreen footer={<Navigation sync />}>
      <Text accessibilityRole="header" style={common.title}>Synchronization</Text>
      {!!error && <Text style={common.error}>{error}</Text>}
      {offline && <Text style={styles.warning}>Offline · Reconnect to synchronize</Text>}
      {!error && !loaded && <Text style={common.body}>Loading saved changes…</Text>}
      {!error && loaded && <View style={common.card}>
        <Text style={styles.heading}>Pending · {items.length - attention}</Text>
        <Text style={common.body}>Needs attention · {attention}</Text>
        {!head && <Text style={common.body}>No changes awaiting confirmation</Text>}
      </View>}
      {(error || (!offline && head && !blocked(head) && head.state !== 'sending')) &&
        <Pressable accessibilityRole="button" style={common.button} onPress={sync}>
          <Text style={common.buttonText}>Sync now</Text>
        </Pressable>}
      {!error && items.map((item, index) => (
        <Pressable key={item.actionId} style={common.card} accessibilityRole="button"
          onPress={() => router.push({ pathname: '/queue/[actionId]', params: { actionId: item.actionId } })}>
          <Text style={styles.heading}>{item.payload.type === 'status' ? 'Room status update · ' + label(item.payload.status)
            : 'Issue report · ' + label(item.payload.category)}</Text>
          <Text style={common.body}>Saved at {new Date(item.createdAt).toLocaleString()}</Text>
          <Text accessibilityLiveRegion="polite" style={blocked(item) ? common.error : styles.warning}>
            {index ? 'Waiting for earlier action' : item.problem ??
              (item.state === 'sending' ? 'Syncing…' : 'Pending sync')}
          </Text>
          <Text style={styles.heading}>{blocked(item) ? 'Refresh & review' : 'View details'}</Text>
        </Pressable>
      ))}
      {!error && reports.map(report => <View key={report.actionId} style={common.card}>
        <Text style={styles.heading}>Issue reported · Confirmed by server</Text>
        <Text selectable style={common.body}>{report.reference}</Text>
      </View>)}
    </StaffScreen>
  );
}
