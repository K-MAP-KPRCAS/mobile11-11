import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppButton, AppInput, Card } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { colors, spacing, typography } from '../theme/tokens';

export const LoginScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { login } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!email.includes('@') || password.length < 6) {
      Alert.alert('Validation Error', 'Enter a valid email and password (min 6 characters).');
      return;
    }
    setLoading(true);
    try {
      await login(email.trim(), password);
    } catch (err) {
      Alert.alert('Login Failed', err instanceof Error ? err.message : 'Unable to sign in');
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.root}>
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={styles.brand}>WorkshopCare</Text>
        <Text style={[typography.caption, { marginBottom: spacing.xl }]}>
          Prevent unexpected machine breakdowns with smart maintenance tracking.
        </Text>
        <Card>
          <AppInput label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
          <AppInput label="Password" value={password} onChangeText={setPassword} secureTextEntry />
          <AppButton title="Sign In" onPress={handleLogin} loading={loading} />
          <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')} style={styles.linkBtn}>
            <Text style={styles.linkText}>Forgot password?</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation.navigate('Register')} style={styles.linkBtn}>
            <Text style={styles.linkText}>Create a new workshop account</Text>
          </TouchableOpacity>
        </Card>
      </ScrollView>
    </KeyboardAvoidingView>
  );
};

export const RegisterScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { register } = useAuth();
  const [fullName, setFullName] = useState('');
  const [workshopName, setWorkshopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<'owner' | 'technician'>('owner');
  const [loading, setLoading] = useState(false);

  const handleRegister = async () => {
    if (fullName.trim().length < 2 || !email.includes('@') || password.length < 6) {
      Alert.alert('Validation Error', 'Please fill out all required fields properly.');
      return;
    }
    setLoading(true);
    try {
      await register({
        full_name: fullName.trim(),
        workshop_name: workshopName.trim() || 'My Workshop',
        email: email.trim(),
        password,
        role,
      });
    } catch (err) {
      Alert.alert('Registration Failed', err instanceof Error ? err.message : 'Unable to register');
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={typography.title}>Create Account</Text>
      <Text style={[typography.caption, { marginBottom: spacing.lg }]}>
        Set up your WorkshopCare workspace.
      </Text>
      <Card>
        <AppInput label="Full Name" value={fullName} onChangeText={setFullName} />
        <AppInput label="Workshop Name" value={workshopName} onChangeText={setWorkshopName} />
        <AppInput label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <AppInput label="Password" value={password} onChangeText={setPassword} secureTextEntry />
        <View style={{ flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md }}>
          {(['owner', 'technician'] as const).map((r) => (
            <AppButton
              key={r}
              title={r.toUpperCase()}
              variant={role === r ? 'primary' : 'secondary'}
              onPress={() => setRole(r)}
              style={{ flex: 1 }}
            />
          ))}
        </View>
        <AppButton title="Register" onPress={handleRegister} loading={loading} />
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.linkBtn}>
          <Text style={styles.linkText}>Back to Sign In</Text>
        </TouchableOpacity>
      </Card>
    </ScrollView>
  );
};

export const ForgotPasswordScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const handleReset = async () => {
    if (!email.includes('@')) {
      Alert.alert('Invalid Email', 'Enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      await api.forgotPassword(email.trim());
      Alert.alert('Reset Link Requested', 'Password reset instructions will be sent if the account exists.');
      navigation.goBack();
    } catch (err) {
      Alert.alert('Reset Failed', err instanceof Error ? err.message : 'Unable to request password reset');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      <Text style={typography.title}>Forgot Password</Text>
      <Card style={{ marginTop: spacing.lg }}>
        <AppInput label="Registered Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" />
        <AppButton title="Send Reset Link" onPress={handleReset} loading={loading} />
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  container: { flexGrow: 1, justifyContent: 'center', padding: spacing.lg, backgroundColor: colors.background },
  brand: { fontSize: 32, fontWeight: '800', color: colors.primary, marginBottom: spacing.xs },
  linkBtn: { marginTop: spacing.md, alignItems: 'center' },
  linkText: { color: colors.primary, fontWeight: '600', fontSize: 14 },
});
