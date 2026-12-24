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
  const { data, cached, loading, message, refresh, advance, saving, review, retry } = useRooms(id);
  const target = data?.[0]?.status;
  const canChange = target === 'PENDING' || target === 'CLEANING';
  return (
    <StaffScreen refresh={saving ? undefined : refresh}>
      <Pressable accessibilityRole="button" style={common.button} onPress={() => router.dismissTo('/rooms')}>
        <Text style={common.buttonText}>Back to rooms</Text>
      </Pressable>
      {!saving && <Feedback {...{ loading, message, refresh }} />}
      {data?.[0] && <View style={common.card}><RoomInfo cached={cached} detail room={data[0]} /></View>}
      {canChange && !cached && !review && (
        <Pressable accessibilityRole="button" disabled={saving} onPress={advance} style={common.button}>
          <Text style={common.buttonText}>{saving ? 'Updating…' : retry ? 'Retry change'
            : target === 'PENDING' ? 'Start cleaning' : 'Mark ready'}</Text>
        </Pressable>
      )}
    </StaffScreen>
  );
}
