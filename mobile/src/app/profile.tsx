import { useSync } from '../sync/SyncProvider';
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '../auth/SessionProvider';
import { Navigation } from '../rooms/RoomViews';
import { common, StaffScreen } from '../ui/StaffScreen';
import { colors, font } from '../ui/theme';

export default function ProfileScreen() {
  const { staff, status, recheck, signOut } = useSession();
  const { items } = useSync();
  if (!staff) return null;
  function confirmLogout() {
    Alert.alert('Log out?', 'This clears saved rooms. ' + (items.length
      ? items.length + ' outstanding. Unconfirmed work stays here for this account and will be checked after sign-in.'
      : 'Sign in again to reload them.'), [
      { text: 'Stay signed in', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: signOut },
    ]);
  }
  return (
    <StaffScreen footer={<Navigation profile />}>
      <Text accessibilityRole="header" style={common.title}>My profile</Text>
      <View style={common.card}>
        <View style={styles.avatar}>
          <Text style={common.title}>{staff.username[0].toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{staff.username}</Text>
        <Text style={common.body}>{staff.role === 'INSPECTOR' ? 'Inspector' : 'Housekeeping staff'}</Text>
        <Text style={common.body}>Staff ID · {staff.staffId}</Text>
      </View>
      {status === 'unverified' && (
        <View style={[common.card, styles.warning]}>
          <Text accessibilityLiveRegion="polite" style={[common.body, styles.warningText]}>
            Saved session. Reconnect to verify your account.
          </Text>
          <Pressable accessibilityRole="button" onPress={() => void recheck()} style={common.button}>
            <Text style={common.buttonText}>Retry</Text>
          </Pressable>
        </View>
      )}
      <Text style={common.body}>{staff.role === 'INSPECTOR'
        ? 'Inspect rooms marked Ready. Saved inspections stay with your account.'
        : 'Your room assignments and saved changes belong to your staff account.'}</Text>
      <Pressable accessibilityRole="button" onPress={confirmLogout}
        style={({ pressed }) => [common.button, styles.logout, pressed && styles.pressed]}>
        <Text style={[common.buttonText, styles.logoutText]}>Log out</Text>
      </Pressable>
    </StaffScreen>
  );
}

const styles = StyleSheet.create({
  logout: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.error },
  pressed: { backgroundColor: colors.errorSurface },
  logoutText: { color: colors.error },
  avatar: { alignSelf: 'center', backgroundColor: colors.sage, padding: 16, minWidth: 72, borderRadius: 48 },
  name: { color: colors.primary, textAlign: 'center', fontFamily: font.bold, fontSize: 22 },
  warning: { backgroundColor: colors.cautionSurface },
  warningText: { color: colors.caution },
});
