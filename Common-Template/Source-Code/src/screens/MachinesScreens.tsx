import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { AppButton, AppInput, Card, EmptyState, LoadingView, StatusBadge } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { cacheMachines, enqueueOfflineAction, getCachedMachines } from '../services/offlineDb';
import { scheduleMachineServiceReminder } from '../services/notifications';
import { colors, spacing, typography } from '../theme/tokens';
import { Machine } from '../types/models';

export const MachineListScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { token, isOnline } = useAuth();
  const [machines, setMachines] = useState<Machine[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      if (isOnline) {
        const res = await api.listMachines(token, {
          search: search || undefined,
          status: statusFilter || undefined,
        });
        setMachines(res);
        await cacheMachines(res);
      } else {
        setMachines(await getCachedMachines());
      }
    } catch {
      setMachines(await getCachedMachines());
    } finally {
      setLoading(false);
    }
  }, [token, isOnline, search, statusFilter]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingView label="Loading machines..." />;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <AppButton title="+ Add Machine" onPress={() => navigation.navigate('MachineForm')} style={{ marginBottom: spacing.md }} />
      <AppInput label="Search" placeholder="Name, code, or model" value={search} onChangeText={setSearch} />
      <View style={styles.filterRow}>
        {['', 'operational', 'due_soon', 'overdue'].map((st) => (
          <TouchableOpacity
            key={st || 'all'}
            onPress={() => setStatusFilter(st)}
            style={[styles.chip, statusFilter === st && styles.chipActive]}
          >
            <Text style={[styles.chipText, statusFilter === st && { color: '#FFF' }]}>
              {st ? st.replace('_', ' ').toUpperCase() : 'ALL'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {machines.length ? (
        machines.map((m) => (
          <TouchableOpacity key={m.id} onPress={() => navigation.navigate('MachineDetail', { machine: m })}>
            <Card>
              <View style={styles.rowBetween}>
                <Text style={typography.subtitle}>{m.name}</Text>
                <StatusBadge label={m.status} />
              </View>
              <Text style={typography.caption}>
                Code: {m.machine_code} • Next Service: {m.next_service_date}
              </Text>
            </Card>
          </TouchableOpacity>
        ))
      ) : (
        <EmptyState title="No machines found" subtitle="Add your first machine to start tracking servicing." />
      )}
    </ScrollView>
  );
};

export const MachineDetailScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { machine } = route.params as { machine: Machine };
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <View style={styles.rowBetween}>
          <Text style={typography.title}>{machine.name}</Text>
          <StatusBadge label={machine.status} />
        </View>
        <Text style={[typography.body, { marginTop: spacing.sm }]}>Code: {machine.machine_code}</Text>
        <Text style={typography.body}>Model: {machine.model_number || '—'}</Text>
        <Text style={typography.body}>Purchase Date: {machine.purchase_date}</Text>
        <Text style={typography.body}>Interval: Every {machine.service_interval_days} days</Text>
        <Text style={typography.body}>Last Service: {machine.last_service_date || 'Never'}</Text>
        <Text style={[typography.subtitle, { color: colors.primary, marginTop: spacing.sm }]}>
          Next Service: {machine.next_service_date}
        </Text>
      </Card>
      <AppButton title="Edit Machine" onPress={() => navigation.navigate('MachineForm', { machine })} />
      <AppButton
        title="Log Service Record"
        variant="secondary"
        style={{ marginTop: spacing.sm }}
        onPress={() => navigation.navigate('Servicing', { screen: 'AddService', params: { machineId: machine.id } })}
      />
      <AppButton
        title="Report Breakdown"
        variant="danger"
        style={{ marginTop: spacing.sm }}
        onPress={() => navigation.navigate('Breakdowns', { screen: 'ReportBreakdown', params: { machineId: machine.id } })}
      />
    </ScrollView>
  );
};

export const MachineFormScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const existing = route.params?.machine as Machine | undefined;
  const { token, isOnline, refreshPendingCount } = useAuth();
  const [name, setName] = useState(existing?.name ?? '');
  const [code, setCode] = useState(existing?.machine_code ?? '');
  const [model, setModel] = useState(existing?.model_number ?? '');
  const [purchaseDate, setPurchaseDate] = useState(existing?.purchase_date ?? '2026-01-01');
  const [interval, setInterval] = useState(String(existing?.service_interval_days ?? 30));
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!name.trim() || !code.trim() || !Number(interval)) {
      Alert.alert('Validation Error', 'Enter machine name, code, and service interval.');
      return;
    }
    const payload = {
      name: name.trim(),
      machine_code: code.trim(),
      model_number: model.trim() || null,
      purchase_date: purchaseDate.trim(),
      service_interval_days: Number(interval),
    };
    setSaving(true);
    try {
      if (!isOnline && token) {
        const cid = `offline-machine-${Date.now()}`;
        await enqueueOfflineAction('machine', existing ? 'update' : 'create', existing ? { ...payload, id: existing.id } : payload, cid);
        await refreshPendingCount();
        Alert.alert('Saved Offline', 'Queued for sync when back online.');
        navigation.goBack();
        return;
      }
      if (!token) return;
      const saved = existing
        ? await api.updateMachine(token, existing.id, payload)
        : await api.createMachine(token, payload);
      await scheduleMachineServiceReminder(saved).catch(() => undefined);
      navigation.goBack();
    } catch (err) {
      Alert.alert('Save Failed', err instanceof Error ? err.message : 'Unable to save machine');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <AppInput label="Machine Name" value={name} onChangeText={setName} />
        <AppInput label="Machine Code" value={code} onChangeText={setCode} />
        <AppInput label="Model Number" value={model} onChangeText={setModel} />
        <AppInput label="Purchase Date (YYYY-MM-DD)" value={purchaseDate} onChangeText={setPurchaseDate} />
        <AppInput label="Service Interval (Days)" value={interval} onChangeText={setInterval} keyboardType="numeric" />
        <AppButton title={existing ? 'Update Machine' : 'Create Machine'} onPress={handleSave} loading={saving} />
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.md },
  chip: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 11, fontWeight: '600', color: colors.text },
});
