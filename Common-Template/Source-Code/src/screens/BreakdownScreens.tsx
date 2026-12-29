import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppButton, AppInput, Card, EmptyState, LoadingView, StatusBadge } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { cacheBreakdowns, enqueueOfflineAction, getCachedBreakdowns } from '../services/offlineDb';
import { colors, spacing, typography } from '../theme/tokens';
import { BreakdownReport, BreakdownSeverity, RepairStatus } from '../types/models';

export const BreakdownListScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { token, isOnline } = useAuth();
  const [items, setItems] = useState<BreakdownReport[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      if (isOnline) {
        const res = await api.listBreakdowns(token);
        setItems(res);
        await cacheBreakdowns(res);
      } else {
        setItems(await getCachedBreakdowns());
      }
    } catch {
      setItems(await getCachedBreakdowns());
    } finally {
      setLoading(false);
    }
  }, [token, isOnline]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingView label="Loading breakdowns..." />;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <AppButton title="+ Report Breakdown" variant="danger" onPress={() => navigation.navigate('ReportBreakdown')} style={{ marginBottom: spacing.md }} />
      {items.length ? (
        items.map((b) => (
          <TouchableOpacity key={b.id} onPress={() => navigation.navigate('BreakdownDetail', { report: b })}>
            <Card>
              <View style={styles.rowBetween}>
                <Text style={[typography.subtitle, { flex: 1 }]}>{b.issue_description}</Text>
                <StatusBadge label={b.repair_status} />
              </View>
              <Text style={typography.caption}>
                {b.breakdown_date} • Severity: {b.severity.toUpperCase()}
              </Text>
            </Card>
          </TouchableOpacity>
        ))
      ) : (
        <EmptyState title="No breakdowns reported" subtitle="Active and resolved breakdown reports appear here." />
      )}
    </ScrollView>
  );
};

export const ReportBreakdownScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { token, isOnline, refreshPendingCount } = useAuth();
  const [machineId, setMachineId] = useState(route.params?.machineId ?? '');
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [issue, setIssue] = useState('');
  const [severity, setSeverity] = useState<BreakdownSeverity>('medium');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async () => {
    if (!machineId.trim() || issue.trim().length < 3) {
      Alert.alert('Validation Error', 'Enter machine ID and issue description.');
      return;
    }
    const payload = {
      machine_id: machineId.trim(),
      breakdown_date: date.trim(),
      issue_description: issue.trim(),
      severity,
    };
    setSaving(true);
    try {
      if (!isOnline && token) {
        await enqueueOfflineAction('breakdown', 'create', payload, `offline-brk-${Date.now()}`);
        await refreshPendingCount();
        Alert.alert('Saved Offline', 'Breakdown report queued for sync.');
        navigation.goBack();
        return;
      }
      if (!token) return;
      await api.createBreakdown(token, payload);
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to report breakdown');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <AppInput label="Machine ID" value={machineId} onChangeText={setMachineId} />
        <AppInput label="Breakdown Date (YYYY-MM-DD)" value={date} onChangeText={setDate} />
        <AppInput label="Issue Description" value={issue} onChangeText={setIssue} multiline />
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginBottom: spacing.md }}>
          {(['low', 'medium', 'high', 'critical'] as BreakdownSeverity[]).map((s) => (
            <AppButton key={s} title={s} variant={severity === s ? 'danger' : 'secondary'} onPress={() => setSeverity(s)} style={{ flex: 1, paddingHorizontal: 4 }} />
          ))}
        </View>
        <AppButton title="Submit Report" variant="danger" onPress={handleSubmit} loading={saving} />
      </Card>
    </ScrollView>
  );
};

export const BreakdownDetailScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { report } = route.params as { report: BreakdownReport };
  const { token } = useAuth();
  const [status, setStatus] = useState<RepairStatus>(report.repair_status);
  const [notes, setNotes] = useState(report.repair_notes ?? '');
  const [resolutionDate, setResolutionDate] = useState(report.resolution_date ?? '');
  const [saving, setSaving] = useState(false);

  const handleUpdate = async () => {
    if (!token) return;
    setSaving(true);
    try {
      await api.updateBreakdown(token, report.id, {
        repair_status: status,
        repair_notes: notes || null,
        resolution_date: status === 'resolved' ? resolutionDate || new Date().toISOString().slice(0, 10) : null,
      });
      Alert.alert('Updated', 'Breakdown status saved.');
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to update breakdown');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <Text style={typography.title}>{report.issue_description}</Text>
        <View style={{ flexDirection: 'row', gap: spacing.xs, marginVertical: spacing.md }}>
          {(['open', 'in_progress', 'resolved'] as RepairStatus[]).map((st) => (
            <AppButton key={st} title={st.replace('_', ' ')} variant={status === st ? 'primary' : 'secondary'} onPress={() => setStatus(st)} style={{ flex: 1, paddingHorizontal: 4 }} />
          ))}
        </View>
        <AppInput label="Repair Notes" value={notes} onChangeText={setNotes} multiline />
        <AppInput label="Resolution Date (YYYY-MM-DD)" value={resolutionDate} onChangeText={setResolutionDate} />
        <AppButton title="Save Status" onPress={handleUpdate} loading={saving} />
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
});
