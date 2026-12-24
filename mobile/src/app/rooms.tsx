import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { priorities, statuses } from '../api/rooms';
import { Feedback, label, Navigation, RoomInfo, styles } from '../rooms/RoomViews';
import { useRooms } from '../rooms/useRooms';
import { common, StaffScreen } from '../ui/StaffScreen';

function Choices({ title, values, selected, choose }: {
  title: string; values: readonly string[]; selected: string; choose: (value: string) => void;
}) {
  return (
    <View style={styles.row}>
      {['', ...values].map(value => (
        <Pressable key={value} accessibilityRole="radio" accessibilityState={{ checked: selected === value }}
          onPress={() => choose(value)} style={[styles.chip, selected === value && styles.chosen]}>
          <Text style={common.body}>{selected === value && '✓ '}{value ? label(value) : 'All ' + title}</Text>
        </Pressable>
      ))}
    </View>
  );
}

export default function Rooms() {
  const { data, cached, loading, message, refresh } = useRooms();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [status, setStatus] = useState('');
  const [priority, setPriority] = useState('');
  const visible = data?.filter(room => (!status || room.status === status) && (!priority || room.priority === priority));
  const ready = data?.filter(room => room.status === 'READY' || room.status === 'INSPECTED').length;
  return (
    <StaffScreen footer={<Navigation />} refresh={refresh}>
      <Text accessibilityRole="header" style={common.title}>My rooms</Text>
      <Feedback {...{ loading, message, refresh }} />
      {data && visible && <>
        <View style={common.card}>
          <Text style={styles.heading}>{data.length} assigned · {data.filter(room => room.status === 'CLEANING').length} cleaning</Text>
          <Text style={common.body}>{ready} of {data.length} ready or inspected</Text>
        </View>
        {!data.length ? <Text style={common.body}>No rooms assigned</Text> : <>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: filtersOpen }}
            style={[styles.chip, styles.chosen]} onPress={() => setFiltersOpen(!filtersOpen)}>
            <Text style={common.body}>{filtersOpen ? 'Hide filters' : 'Filter rooms'}
              {!!status && ' · ' + label(status)}{!!priority && ' · ' + label(priority)}</Text>
          </Pressable>
          {filtersOpen && <>
            <Choices title="statuses" values={statuses} selected={status} choose={setStatus} />
            <Choices title="priorities" values={priorities} selected={priority} choose={setPriority} />
          </>}
          <Text accessibilityLiveRegion="polite" style={styles.heading}>Showing {visible.length} of {data.length} rooms</Text>
          {!visible.length && <>
            <Text style={common.body}>No matching rooms</Text>
            <Pressable accessibilityRole="button" style={common.button} onPress={() => {
              setStatus('');
              setPriority('');
            }}>
              <Text style={common.buttonText}>Clear filters</Text>
            </Pressable>
          </>}
          {visible.map(room => (
            <Pressable key={room.id} accessibilityRole="button" style={common.card}
              onPress={() => router.push({ pathname: '/room/[id]', params: { id: room.id } })}>
              <RoomInfo cached={cached} room={room} />
            </Pressable>
          ))}
        </>}
      </>}
    </StaffScreen>
  );
}
