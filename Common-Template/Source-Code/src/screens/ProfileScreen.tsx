import React from 'react';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { AppButton, Card, StatusBadge } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { colors, spacing, typography } from '../theme/tokens';

export const ProfileScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { user, workshop, isOnline, pendingSyncCount, syncNow, logout } = useAuth();

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <Text style={typography.title}>{user?.full_name ?? 'User'}</Text>
        <Text style={[typography.caption, { marginVertical: spacing.xs }]}>{user?.email}</Text>
        {user ? <StatusBadge label={user.role} /> : null}
      </Card>

      <Card>
        <Text style={typography.subtitle}>Workshop Settings</Text>
        <Text style={[typography.body, { marginTop: spacing.xs }]}>Name: {workshop?.name}</Text>
        <Text style={typography.body}>Timezone: {workshop?.timezone}</Text>
        <Text style={typography.body}>Reminder Window: {workshop?.reminder_days_before} days</Text>
      </Card>

      <Card>
        <Text style={typography.subtitle}>Offline Sync</Text>
        <Text style={[typography.body, { marginVertical: spacing.xs }]}>
          Status: {isOnline ? 'Online' : 'Offline'} • Pending: {pendingSyncCount}
        </Text>
        <AppButton title="Sync Now" variant="secondary" onPress={syncNow} />
      </Card>

      <AppButton title="Breakdown Reports" variant="secondary" onPress={() => navigation.navigate('Breakdowns')} style={{ marginBottom: spacing.sm }} />
      <AppButton title="Sign Out" variant="danger" onPress={logout} />
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
});
