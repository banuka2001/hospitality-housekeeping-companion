import { randomUUID } from 'expo-crypto';
import { copyPhoto, removePhoto } from '../../issues/files';
import { PhotoField, type Photo } from '../../issues/PhotoField';
import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { type ComponentRef, useRef, useState } from 'react';
import { Alert, Pressable, Text, TextInput, View } from 'react-native';

import { categories, type Category } from '../../api/issues';
import { useSession } from '../../auth/SessionProvider';
import { Feedback, label, styles } from '../../rooms/RoomViews';
import { useRooms } from '../../rooms/useRooms';
import { enqueue } from '../../sync/queue';
import { useSync } from '../../sync/SyncProvider';
import { common, StaffScreen } from '../../ui/StaffScreen';
import { colors } from '../../ui/theme';

export default function ReportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { session, isCurrent } = useSession();
  const { data, loading, message, refresh, plan, cached } = useRooms(id);
  const { items, reports, sync, error: storageError } = useSync();
  const [category, setCategory] = useState<Category>();
  const [photo, setPhoto] = useState<Photo>();
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saved, setSaved] = useState('');
  const notesInput = useRef<ComponentRef<typeof TextInput>>(null);
  const submitted = useRef(false);
  const room = data?.[0];
  const receipt = reports.find(report => report.actionId === saved);
  const item = items.find(row => row.actionId === saved);

  function leave() {
    router.dismissTo({ pathname: '/room/[id]', params: { id } });
  }

  const [leaving, setLeaving] = useState(false);
  usePreventRemove(!saved && !leaving && !!(category || notes || photo), ({ repeat }) => {
    Alert.alert('Discard draft?', 'Your unsaved report will be removed.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => {
        setLeaving(true);
        repeat();
      } },
    ]);
  });

  function submit() {
    if (submitted.current || !session || !isCurrent(session) || !room || !plan) return;
    if (!category) return setError('Choose a category.');
    if (!notes.trim() || notes.trim().length > 300) return setError('Enter notes between 1 and 300 characters.');
    submitted.current = true;
    const actionId = randomUUID();
    const owner = session.staff.staffId;
    let copied = false;
    try {
      const attachment = photo && copyPhoto(owner, actionId, photo);
      copied = !!attachment;
      enqueue(owner, room, { type: 'issue', category, notes: notes.trim(), photo: attachment }, actionId);
      setSaved(actionId);
      sync();
    } catch {
      if (copied) removePhoto(owner, actionId);
      submitted.current = false;
      setError('Could not save your report. Your draft is still here. Try again.');
    }
  }

  if (saved) return <StaffScreen>
    <View style={common.card} accessibilityLiveRegion="polite">
      <Text style={common.title}>{receipt ? 'Issue reported' : 'Report saved on this device'}</Text>
      <Text style={common.body}>{category && label(category)} · {photo ? 'With photo' : 'Text only'}</Text>
      {receipt ? <>
        <Text style={styles.heading}>Confirmed by server</Text>
        <Text selectable style={common.body}>{receipt.reference}</Text>
      </> : <Text style={styles.warning}>{storageError || item?.problem || (item && item !== items[0] ? 'Pending sync · Waiting for earlier action' : '') ||
        (item?.state === 'sending' ? 'Sending report…' : 'Pending sync · Awaiting server confirmation')}</Text>}
    </View>
    <Pressable accessibilityRole="button" style={common.button} onPress={() => router.replace('/synchronization')}>
      <Text style={common.buttonText}>View sync queue</Text>
    </Pressable>
    <Pressable accessibilityRole="button" style={common.card} onPress={leave}>
      <Text style={common.body}>Back to room</Text>
    </Pressable>
  </StaffScreen>;

  return <StaffScreen reveal={notesInput}>
    <Text accessibilityRole="header" style={common.title}>Report an issue</Text>
    {!room ? <Feedback {...{ message, loading, refresh }} /> : <>
      <Text style={styles.heading}>Room {room.number}</Text>
      {cached && <Text style={styles.warning}>Service unavailable. Save locally and sync when connected.</Text>}
      <View style={common.card}>
        <Text style={styles.heading}>Category</Text>
        {!category && !!error && <Text accessibilityRole="alert" style={common.error}>{error}</Text>}
        <View style={styles.row}>
          {categories.map(value => <Pressable key={value} accessibilityRole="radio"
            accessibilityState={{ checked: value === category }} onPress={() => { setCategory(value); setError(''); }}
            style={[styles.chip, value === category && styles.chosen]}>
            <Text style={common.body}>{value === category && '✓ '}{label(value)}</Text>
          </Pressable>)}
        </View>
        <Text style={styles.heading}>Notes</Text>
        <TextInput ref={notesInput} accessibilityLabel="Notes" multiline value={notes} onChangeText={value => { setNotes(value); setError(''); }}
          placeholder="Describe what needs attention…" textAlignVertical="top"
          style={[common.body, { textAlign: 'left', borderWidth: 1, borderColor: colors.border,
            borderRadius: 12, padding: 12, minHeight: 112 }]} />
        <Text style={common.body}>{notes.trim().length} / 300</Text>
      </View>
      <PhotoField photo={photo} setPhoto={setPhoto} />
      {!!category && !!error && <Text accessibilityRole="alert" style={common.error}>{error}</Text>}
      {!plan && <Text style={styles.warning}>Review saved changes in Sync first.</Text>}
      <Pressable accessibilityRole="button" style={common.button} disabled={!plan} onPress={submit}>
        <Text style={common.buttonText}>{cached ? 'Save issue locally' : 'Submit issue'}</Text>
      </Pressable>
    </>}
    <Pressable accessibilityRole="button" style={common.card} onPress={leave}>
      <Text style={common.body}>Cancel</Text>
    </Pressable>
  </StaffScreen>;
}
