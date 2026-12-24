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
  const { data, cached, loading, message, refresh, advance, plan } = useRooms(id);
  return (
    <StaffScreen refresh={refresh}>
      <Pressable accessibilityRole="button" style={common.button} onPress={() => router.dismissTo('/rooms')}>
        <Text style={common.buttonText}>Back to rooms</Text>
      </Pressable>
      <Feedback {...{ loading, message, refresh }} />
      {data?.[0] && <View style={common.card}><RoomInfo cached={cached} detail room={data[0]} /></View>}
      {plan?.next && (
        <Pressable accessibilityRole="button" disabled={loading} onPress={advance} style={common.button}>
          <Text style={common.buttonText}>{plan.next === 'CLEANING' ? 'Start cleaning' : 'Mark ready'}</Text>
        </Pressable>
      )}
    </StaffScreen>
  );
}
