import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { type PropsWithChildren } from 'react';
import { KeyboardAvoidingView, Platform, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { colors, font } from './theme';

export function StaffScreen({ children, refresh, footer }: PropsWithChildren<{ refresh?: () => void; footer?: React.ReactNode }>) {
  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <View style={styles.header}>
        <View accessible={false} importantForAccessibility="no-hide-descendants">
          <Icon name="bed-king-outline" size={34} color={colors.sage} />
        </View>
        <View style={{ flexShrink: 1 }}>
          <Text style={styles.brand}>Housekeeping</Text>
          <Text style={styles.subtitle}>STAFF COMPANION</Text>
        </View>
      </View>
      <SafeAreaView style={styles.body} edges={['bottom']}>
        <KeyboardAvoidingView style={styles.body} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <ScrollView refreshControl={refresh && <RefreshControl refreshing={false} onRefresh={refresh} />}
            contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            {children}
          </ScrollView>
        </KeyboardAvoidingView>
        {footer}
      </SafeAreaView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.forest },
  body: { flex: 1, backgroundColor: colors.canvas },
  header: { paddingHorizontal: 20, paddingVertical: 12, minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12 },
  brand: { fontFamily: font.bold, color: colors.card, fontSize: 19 },
  subtitle: { fontFamily: font.semibold, color: colors.sage, fontSize: 11, letterSpacing: 2 },
  content: { flexGrow: 1, padding: 20, gap: 20, justifyContent: 'center', maxWidth: 500, width: '100%', alignSelf: 'center' },
});

export const common = StyleSheet.create({
  card: { backgroundColor: colors.card, borderColor: colors.subtle, borderWidth: 1, borderRadius: 16, padding: 16, gap: 16 },
  title: { color: colors.forest, fontFamily: font.bold, fontSize: 28, textAlign: 'center' },
  body: { color: colors.secondary, fontFamily: font.regular, fontSize: 16, textAlign: 'center' },
  button: { minHeight: 52, padding: 14, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fern },
  buttonText: { fontFamily: font.semibold, fontSize: 16, color: colors.card, textAlign: 'center' },
  error: { color: colors.error, fontFamily: font.medium, fontSize: 14 },
});
