import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { checkHealth } from '../api/client';

const messages = {
  checking: ['Checking connection', 'Contacting the hotel service…'],
  connected: ['Connected', 'The hotel service and its database are ready.'],
  failed: ['Connection failed', 'Check that the local service is running and the API address is correct.'],
};

export default function ConnectionScreen() {
  const [state, setState] = useState<keyof typeof messages>('checking');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    async function check() {
      const ready = await checkHealth(controller.signal).catch(() => false);
      if (!controller.signal.aborted) {
        setState(ready ? 'connected' : 'failed');
      }
    }
    void check();
    return () => controller.abort();
  }, [attempt]);

  const checking = state === 'checking';
  const [title, description] = messages[state];

  return (
    <SafeAreaView style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.brand}>HOUSEKEEPING</Text>
        <View style={styles.card}>
          <View style={styles.status}>
            {checking ? (
              <ActivityIndicator color="#145A50" />
            ) : (
              <View style={[styles.dot, state === 'failed' && styles.error]} />
            )}
            <Text style={styles.label}>Local service</Text>
          </View>
          <View accessibilityLiveRegion="polite">
            <Text accessibilityRole="header" style={styles.title}>{title}</Text>
            <Text style={styles.description}>{description}</Text>
          </View>
          <Pressable
            accessibilityRole="button"
            disabled={checking}
            style={({ pressed }) => [styles.button, (pressed || checking) && styles.muted]}
            onPress={() => {
              setState('checking');
              setAttempt(previous => previous + 1);
            }}>
            <Text style={styles.buttonText}>
              {checking ? 'Checking…' : state === 'failed' ? 'Retry' : 'Check again'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#F1F5F2' },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, maxWidth: 520, width: '100%', alignSelf: 'center' },
  brand: { color: '#145A50', fontWeight: '700', letterSpacing: 2.5, marginBottom: 18 },
  card: { backgroundColor: '#FFFFFF', borderRadius: 24, padding: 24, gap: 22 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: '#198657' },
  error: { backgroundColor: '#BD422D' },
  label: { fontSize: 16, fontWeight: '600', color: '#415650' },
  title: { fontSize: 30, fontWeight: '700', color: '#132F2B' },
  description: { fontSize: 16, lineHeight: 24, marginTop: 8, color: '#415650' },
  button: { backgroundColor: '#145A50', alignItems: 'center', borderRadius: 14, padding: 16 },
  muted: { opacity: 0.65 },
  buttonText: { color: '#FFFFFF', fontWeight: '600', fontSize: 17 },
});
