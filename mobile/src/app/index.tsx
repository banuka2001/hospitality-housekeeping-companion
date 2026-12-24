import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { type ComponentRef, useRef, useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useSession } from '../auth/SessionProvider';
import { common, StaffScreen } from '../ui/StaffScreen';
import { colors, font } from '../ui/theme';

export default function LoginScreen() {
  const { signIn, notice } = useSession();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState('');
  const nameInput = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordInput = useRef<ComponentRef<typeof TextInput>>(null);

  async function submit() {
    if (submitting) return;
    setSubmitted(true);
    setError(null);
    if (!username.trim()) return nameInput.current?.focus();
    if (!password.trim()) return passwordInput.current?.focus();
    Keyboard.dismiss();
    setVisible(false);
    setSubmitting(true);
    const problem = await signIn(username.trim(), password);
    setError(problem);
    setSubmitting(false);
  }

  const missingName = submitted && !username.trim();
  const missingPassword = submitted && !password.trim();

  return (
    <StaffScreen>
      <View style={styles.welcome}>
        <View style={styles.motif} importantForAccessibility="no-hide-descendants">
          <View style={styles.circle} />
          <View style={styles.tile} />
          <Icon name="bed-king-outline" size={48} color={colors.forest} />
        </View>
        <Text accessibilityRole="header" style={common.title}>Welcome back</Text>
        <Text style={common.body}>Sign in to manage your room assignments.</Text>
      </View>
      <View style={common.card}>
        {notice && !submitted ? <Text accessibilityLiveRegion="polite" style={common.error}>{notice}</Text> : null}
        <View style={styles.field}>
          <Text style={styles.label}>Staff username</Text>
          <View style={[styles.control, focus === 'name' && styles.focus, missingName && styles.invalid]}>
            <Icon name="account-outline" size={22} color={colors.secondary} />
            <TextInput ref={nameInput} accessibilityLabel="Staff username"
              accessibilityHint={missingName ? 'Enter your username.' : undefined}
              style={styles.input} value={username} autoCapitalize="none" autoCorrect={false}
              editable={!submitting} returnKeyType="next" onSubmitEditing={() => passwordInput.current?.focus()}
              onFocus={() => setFocus('name')} onBlur={() => setFocus('')}
              onChangeText={text => { setUsername(text); setError(null); }} />
          </View>
          {missingName && <Text accessibilityLiveRegion="polite" style={common.error}>Enter your username.</Text>}
        </View>
        <View style={styles.field}>
          <Text style={styles.label}>Password</Text>
          <View style={[styles.control, focus === 'password' && styles.focus, missingPassword && styles.invalid]}>
            <Icon name="lock-outline" size={22} color={colors.secondary} />
            <TextInput ref={passwordInput} accessibilityLabel="Password" secureTextEntry={!visible}
              accessibilityHint={missingPassword ? 'Enter your password.' : undefined}
              style={styles.input} value={password} autoCapitalize="none" autoCorrect={false}
              editable={!submitting} returnKeyType="done" onSubmitEditing={submit}
              onFocus={() => setFocus('password')} onBlur={() => setFocus('')}
              onChangeText={text => { setPassword(text); setError(null); }} />
            <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide password' : 'Show password'}
              style={styles.toggle} disabled={submitting} onPress={() => setVisible(value => !value)}>
              <Icon name={visible ? 'eye-off-outline' : 'eye-outline'} size={22} color={colors.forest} />
            </Pressable>
          </View>
          {missingPassword && <Text accessibilityLiveRegion="polite" style={common.error}>Enter your password.</Text>}
        </View>
        {error && <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={common.error}>{error}</Text>}
        <Pressable accessibilityRole="button" disabled={submitting} accessibilityState={{ busy: submitting }}
          onPress={submit} style={({ pressed }) => [common.button, (pressed || submitting) && styles.pressed]}>
          <Text style={common.buttonText}>{submitting ? 'Signing in…' : 'Sign in'}</Text>
        </Pressable>
      </View>
      <Text style={styles.foot}>Authorized hotel staff only</Text>
    </StaffScreen>
  );
}

const styles = StyleSheet.create({
  welcome: { alignItems: 'center', gap: 8 },
  motif: { width: 80, height: 76, alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', top: 0, left: 0, width: 68, height: 68, borderRadius: 34, backgroundColor: colors.sage },
  tile: { position: 'absolute', right: 0, bottom: 0, width: 56, height: 56, borderRadius: 18, backgroundColor: colors.sage },
  field: { gap: 6 },
  label: { fontFamily: font.semibold, fontSize: 15, color: colors.primary },
  control: { flexDirection: 'row', alignItems: 'center', borderWidth: 1, borderRadius: 12, borderColor: colors.border, paddingLeft: 12 },
  input: { flex: 1, minHeight: 52, paddingHorizontal: 10, fontSize: 16, color: colors.primary, fontFamily: font.regular },
  focus: { borderColor: colors.fern, borderWidth: 2 },
  invalid: { borderColor: colors.error },
  toggle: { minHeight: 48, minWidth: 48, alignItems: 'center', justifyContent: 'center' },
  pressed: { backgroundColor: colors.forest },
  foot: { color: colors.secondary, fontSize: 14, textAlign: 'center', fontFamily: font.medium },
});
