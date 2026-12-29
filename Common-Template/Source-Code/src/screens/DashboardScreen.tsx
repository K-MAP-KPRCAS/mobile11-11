import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { AppButton, Card, EmptyState, LoadingView, StatusBadge, SyncBanner } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { colors, spacing, typography } from '../theme/tokens';
import { DashboardData } from '../types/models';

export const DashboardScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { token, isOnline, pendingSyncCount, workshop } = useAuth();
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      setError(null);
      const res = await api.getDashboard(token);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load dashboard');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [token]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingView label="Loading dashboard..." />;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); load(); }} />}
    >
      <Text style={typography.title}>{workshop?.name ?? 'Workshop Dashboard'}</Text>
      <Text style={[typography.caption, { marginBottom: spacing.md }]}>
        Live metrics {data ? `• ${data.timezone} (${data.reference_date})` : ''}
      </Text>

      <SyncBanner isOnline={isOnline} pendingCount={pendingSyncCount} />

      {error ? (
        <Card style={{ borderColor: colors.danger }}>
          <Text style={{ color: colors.danger }}>{error}</Text>
        </Card>
      ) : null}

      <View style={styles.grid}>
        <Card style={styles.kpiCard}>
          <Text style={styles.kpiValue}>{data?.total_machines ?? 0}</Text>
          <Text style={typography.caption}>Total Machines</Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: colors.warning }]}>{data?.due_for_service ?? 0}</Text>
          <Text style={typography.caption}>Due for Service</Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: colors.danger }]}>{data?.overdue_machines ?? 0}</Text>
          <Text style={typography.caption}>Overdue</Text>
        </Card>
        <Card style={styles.kpiCard}>
          <Text style={[styles.kpiValue, { color: colors.info }]}>{data?.active_breakdowns ?? 0}</Text>
          <Text style={typography.caption}>Active Breakdowns</Text>
        </Card>
      </View>

      <View style={styles.actionsRow}>
        <AppButton title="+ Machine" onPress={() => navigation.navigate('Machines', { screen: 'MachineForm' })} style={{ flex: 1 }} />
        <AppButton title="+ Service" variant="secondary" onPress={() => navigation.navigate('Servicing', { screen: 'AddService' })} style={{ flex: 1 }} />
      </View>

      <Text style={[typography.subtitle, { marginBottom: spacing.sm, marginTop: spacing.md }]}>
        Upcoming Maintenance
      </Text>
      {data?.upcoming_maintenance.length ? (
        data.upcoming_maintenance.map((m) => (
          <Card key={m.id}>
            <View style={styles.rowBetween}>
              <Text style={typography.subtitle}>{m.name}</Text>
              <StatusBadge label={m.status} />
            </View>
            <Text style={typography.caption}>
              {m.machine_code} • Next service: {m.next_service_date}
            </Text>
          </Card>
        ))
      ) : (
        <EmptyState title="All caught up" subtitle="No upcoming maintenance in the next 30 days." />
      )}
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  kpiCard: { width: '48%', alignItems: 'center', marginBottom: spacing.xs },
  kpiValue: { fontSize: 28, fontWeight: '800', color: colors.primary },
  actionsRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 },
});
