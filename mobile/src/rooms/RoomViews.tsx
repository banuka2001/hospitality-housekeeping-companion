import { useSession } from '../auth/SessionProvider';
import { blocked } from '../sync/projection';
import { useSync } from '../sync/SyncProvider';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { statuses, type Room } from '../api/rooms';
import { common } from '../ui/StaffScreen';
import { colors, font } from '../ui/theme';

export const label = (value: string) => value[0] + value.slice(1).toLowerCase().replaceAll('_', ' ');

export function Navigation({ profile = false, sync = false }) {
  const { items } = useSync();
  const review = items.filter(blocked).length;
  return (
    <View style={styles.nav}>
      {(['Rooms', 'Sync', 'Profile'] as const).map(item => {
        const selected = item === (profile ? 'Profile' : sync ? 'Sync' : 'Rooms');
        return (
          <Pressable key={item} accessibilityRole="tab"
            accessibilityLabel={item === 'Sync' && items.length
              ? 'Sync, ' + items.length + ' outstanding, ' + review + ' need review' : item}
            accessibilityState={{ selected }}
            style={[styles.tab, selected && styles.chosen]}
            onPress={() => router.navigate(item === 'Rooms' ? '/rooms' : item === 'Sync' ? '/synchronization' : '/profile')}>
            <Icon name={item === 'Rooms' ? 'bed-outline' : item === 'Sync' ? 'sync' : 'account-outline'} size={22}
              color={selected ? colors.forest : colors.card} />
            <Text style={[common.buttonText, styles.navLabel, selected && styles.ink]}>{item}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Feedback({ loading, message, refresh }: {
  loading: boolean; message: string; refresh: () => void;
}) {
  return (
    <>
      {!!message && <Text accessibilityLiveRegion="polite" style={styles.warning}>{message}</Text>}
      <Pressable accessibilityRole="button" disabled={loading} onPress={refresh} style={common.button}>
        <Text style={common.buttonText}>{loading ? 'Loading…' : message ? 'Try again' : 'Refresh'}</Text>
      </Pressable>
    </>
  );
}

const badges = {
  PENDING: ['#E9EDF2', '#465366'], CLEANING: ['#E1EDFF', '#1D4B91'],
  READY: ['#DFF3E8', '#22643F'], INSPECTED: ['#EAE4F5', '#634491'],
};
const actions = {
  PENDING: 'Start cleaning', CLEANING: 'Mark ready',
  READY: 'Waiting for authorized inspection', INSPECTED: 'Inspection complete',
};

export function RoomInfo({ room, cached, detail = false }: { room: Room; cached: boolean; detail?: boolean }) {
  const inspector = useSession().staff?.role === 'INSPECTOR';
  const [backgroundColor, color] = badges[room.status];
  const { items, confirmed } = useSync();
  const changes = items.filter(item => item.roomId === room.id);
  const high = room.priority === 'HIGH';
  return (
    <>
      <Text style={common.title}>Room {room.number}</Text>
      <View style={styles.row}>
        <Text style={[styles.badge, high && styles.high]}>⚑ {label(room.priority)} priority</Text>
        <Text style={[styles.badge, { backgroundColor, color }]}>{label(room.status)}</Text>
      </View>
      <Text style={common.body}>{cached && 'Cached · '}Last confirmed update · {new Date(room.updatedAt).toLocaleString()}</Text>
      {detail && confirmed[room.id]?.version === room.version &&
        <Text accessibilityLiveRegion="polite" style={[styles.badge, styles.success]}>
          Status confirmed · {label(room.status)}
        </Text>}
      {changes.map(item => (
        <Text key={item.actionId} accessibilityLiveRegion="polite" style={blocked(item) ? styles.high : styles.warning}>
          {items[0] !== item ? 'Waiting for earlier action' : item.problem ??
            (item.state === 'sending' ? 'Syncing…' : 'Saved locally · Pending sync')}{'\n'}
          {item.payload.type === 'issue' ? 'Issue report' : label(item.payload.status) + ' requested'}
        </Text>
      ))}
      {detail && <>
        <Text style={styles.heading}>Confirmed status</Text>
        {statuses.map(status => (
          <Text key={status} style={status === room.status ? styles.heading : common.body}>
            {label(status)}{status === room.status ? ' · Current' : ''}
          </Text>
        ))}
        {!changes.some(item => item.payload.type === 'status') && <Text style={common.body}>{statuses.indexOf(room.status) < 2 ? 'Next staff action · ' : ''}
          {inspector && room.status === 'READY' ? 'Check the room before confirming inspection.' : actions[room.status]}</Text>}
      </>}
    </>
  );
}

export const styles = StyleSheet.create({
  nav: { backgroundColor: colors.forest, marginHorizontal: 16, marginBottom: 12, padding: 8,
    borderRadius: 28, flexDirection: 'row', elevation: 4 },
  navLabel: { fontSize: 12, paddingHorizontal: 2 },
  tab: { flex: 1, minHeight: 56, justifyContent: 'center', alignItems: 'center', borderRadius: 20 },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: 'center' },
  chosen: { backgroundColor: colors.sage },
  ink: { color: colors.forest },
  heading: { color: colors.forest, fontFamily: font.semibold, fontSize: 18, textAlign: 'center' },
  warning: { color: colors.caution, backgroundColor: colors.cautionSurface, padding: 12, fontFamily: font.medium },
  badge: { color: colors.secondary, backgroundColor: colors.canvas, borderRadius: 8, padding: 8, fontFamily: font.semibold },
  success: { color: badges.READY[1], backgroundColor: badges.READY[0] },
  high: { color: colors.error, backgroundColor: colors.errorSurface },
  chip: { minHeight: 48, minWidth: 48, maxWidth: '100%', justifyContent: 'center', padding: 10, borderWidth: 1, borderColor: colors.border, borderRadius: 20 },
});
