import { SyncProvider } from '../sync/SyncProvider';
import {
  Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold, useFonts,
} from '@expo-google-fonts/manrope';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, Pressable, Text } from 'react-native';

import { SessionProvider, useSession } from '../auth/SessionProvider';
import { common, StaffScreen } from '../ui/StaffScreen';
import { colors } from '../ui/theme';

export function SessionRoutes() {
  const { status, staff, retryStorage } = useSession();
  if (status === 'restoring' || status === 'clearing') {
    return (
      <StaffScreen>
        <ActivityIndicator color={colors.fern} />
        <Text style={common.body}>{status === 'clearing' ? 'Signing out…' : 'Restoring your session…'}</Text>
      </StaffScreen>
    );
  }
  if (status === 'storageError') {
    return (
      <StaffScreen>
        <Text style={common.body}>Local storage is unavailable. Retry to clear the session and saved rooms before signing in.</Text>
        <Pressable accessibilityRole="button" style={common.button} onPress={retryStorage}>
          <Text style={common.buttonText}>Clear session and retry</Text>
        </Pressable>
      </StaffScreen>
    );
  }
  return (
    <SyncProvider key={staff?.staffId}>
      <Stack screenOptions={{ headerShown: false, animation: 'none' }}>
        <Stack.Protected guard={!staff}>
          <Stack.Screen name="index" />
        </Stack.Protected>
        <Stack.Protected guard={!!staff}>
          <Stack.Screen name="rooms" />
          <Stack.Screen name="room/[id]" />
          <Stack.Screen name="synchronization" />
          <Stack.Screen name="queue/[actionId]" />
          <Stack.Protected guard={staff?.role !== 'INSPECTOR'}>
            <Stack.Screen name="report/[id]" />
          </Stack.Protected>
          <Stack.Screen name="profile" />
        </Stack.Protected>
      </Stack>
    </SyncProvider>
  );
}

export default function RootLayout() {
  const [loaded, error] = useFonts({
    Manrope_400Regular, Manrope_500Medium, Manrope_600SemiBold, Manrope_700Bold,
  });
  if (!loaded && !error) return <ActivityIndicator color={colors.fern} />;
  return (
    <SessionProvider>
      <StatusBar style="light" />
      <SessionRoutes />
    </SessionProvider>
  );
}
