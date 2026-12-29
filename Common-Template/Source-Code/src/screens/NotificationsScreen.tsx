import React, { useCallback, useEffect, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppButton, Card, EmptyState, LoadingView, StatusBadge } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { colors, spacing, typography } from '../theme/tokens';
import { AppNotification } from '../types/models';

export const NotificationsScreen: React.FC = () => {
  const { token } = useAuth();
  const [items, setItems] = useState<AppNotification[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setItems(await api.listNotifications(token));
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  const handleGenerate = async () => {
    if (!token) return;
    await api.generateReminders(token);
    await load();
  };

  const handleMarkRead = async (id: string) => {
    if (!token) return;
    await api.markNotificationRead(token, id);
    await load();
  };

  const handleMarkAll = async () => {
    if (!token) return;
    await api.markAllNotificationsRead(token);
    await load();
  };

  if (loading) return <LoadingView label="Loading notifications..." />;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <View style={styles.row}>
        <AppButton title="Check Reminders" onPress={handleGenerate} style={{ flex: 1 }} />
        <AppButton title="Mark All Read" variant="secondary" onPress={handleMarkAll} style={{ flex: 1 }} />
      </View>
      {items.length ? (
        items.map((n) => (
          <TouchableOpacity key={n.id} onPress={() => !n.is_read && handleMarkRead(n.id)}>
            <Card style={!n.is_read ? { borderColor: colors.primary } : undefined}>
              <View style={styles.rowBetween}>
                <Text style={[typography.subtitle, { flex: 1 }]}>{n.title}</Text>
                <StatusBadge label={n.type} />
              </View>
              <Text style={[typography.body, { marginTop: spacing.xs }]}>{n.message}</Text>
              <Text style={[typography.caption, { marginTop: spacing.xs }]}>
                {n.is_read ? 'Read' : 'Tap to mark as read'}
              </Text>
            </Card>
          </TouchableOpacity>
        ))
      ) : (
        <EmptyState title="No notifications yet" subtitle="Run Check Reminders to evaluate upcoming and overdue machines." />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
  row: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
});
