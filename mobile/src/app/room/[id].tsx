import { useSession } from '../../auth/SessionProvider';
import { useSync } from '../../sync/SyncProvider';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, Text, View } from 'react-native';

import { Feedback, RoomInfo } from '../../rooms/RoomViews';
import { useRooms } from '../../rooms/useRooms';
import { common, StaffScreen } from '../../ui/StaffScreen';

export default function Detail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <RoomDetail key={id} id={id} />;
}

function RoomDetail({ id }: { id: string }) {
  const inspector = useSession().staff?.role === 'INSPECTOR';
  const { items, sync } = useSync();
  const { data, cached, loading, message, refresh, advance, plan } = useRooms(id);
  return (
    <StaffScreen refresh={refresh}>
      <Pressable accessibilityRole="button" style={common.button} onPress={() => router.dismissTo('/rooms')}>
        <Text style={common.buttonText}>Back to rooms</Text>
      </Pressable>
      <Feedback {...{ loading, message, refresh }} />
      {data?.[0] && <View style={common.card}><RoomInfo cached={cached} detail room={data[0]} /></View>}
      {!inspector && data?.[0] && plan && <Pressable accessibilityRole="button" style={common.card}
        onPress={() => router.push({ pathname: '/report/[id]', params: { id } })}>
        <Text style={common.body}>Report an issue</Text>
      </Pressable>}
      {plan?.next && data?.[0]?.status !== plan.status &&
        <Text style={common.body}>The next step waits for your earlier cleaning request.</Text>}
      {plan?.next && (
        <Pressable accessibilityRole="button" disabled={loading} onPress={advance} style={common.button}>
          <Text style={common.buttonText}>{{ CLEANING: 'Start cleaning', READY: 'Mark ready', INSPECTED: 'Mark inspected' }[plan.next]}</Text>
        </Pressable>
      )}
      {items[0]?.roomId === id && items[0].state === 'retry' && (
        <Pressable accessibilityRole="button" onPress={sync} style={common.button}>
          <Text style={common.buttonText}>Retry change</Text>
        </Pressable>
      )}
      {items.some(item => item.roomId === id) &&
        <Pressable accessibilityRole="button" style={common.card} onPress={() => router.push('/synchronization')}>
          <Text style={common.body}>View synchronization</Text>
        </Pressable>}
    </StaffScreen>
  );
}
