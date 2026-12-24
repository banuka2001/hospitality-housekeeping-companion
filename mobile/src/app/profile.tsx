import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useSession } from '../auth/SessionProvider';
import { common, StaffScreen } from '../ui/StaffScreen';
import { colors, font } from '../ui/theme';

export default function ProfileScreen() {
  const { staff, status, recheck } = useSession();
  if (!staff) return null;
  return (
    <StaffScreen>
      <Text accessibilityRole="header" style={common.title}>My profile</Text>
      <View style={common.card}>
        <View style={styles.avatar}>
          <Text style={common.title}>{staff.username[0].toUpperCase()}</Text>
        </View>
        <Text style={styles.name}>{staff.username}</Text>
        <Text style={common.body}>Housekeeping staff</Text>
        <Text style={common.body}>Staff ID · {staff.staffId}</Text>
      </View>
      {status === 'unverified' && (
        <View style={[common.card, styles.warning]}>
          <Text accessibilityLiveRegion="polite" style={[common.body, styles.warningText]}>
            Saved session. Reconnect to verify your account.
          </Text>
          <Pressable accessibilityRole="button" onPress={recheck} style={common.button}>
            <Text style={common.buttonText}>Retry</Text>
          </Pressable>
        </View>
      )}
      <Text style={common.body}>Your room assignments and saved changes belong to your staff account.</Text>
    </StaffScreen>
  );
}

const styles = StyleSheet.create({
  avatar: { alignSelf: 'center', backgroundColor: colors.sage, padding: 16, minWidth: 72, borderRadius: 48 },
  name: { color: colors.primary, textAlign: 'center', fontFamily: font.bold, fontSize: 22 },
  warning: { backgroundColor: colors.cautionSurface },
  warningText: { color: colors.caution },
});
