import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, StyleSheet, Text, TouchableOpacity } from 'react-native';
import { AppButton, AppInput, Card, EmptyState, LoadingView } from '../components/UI';
import { useAuth } from '../context/AuthContext';
import { api } from '../services/api';
import { cacheServices, enqueueOfflineAction, getCachedServices } from '../services/offlineDb';
import { scheduleMachineServiceReminder } from '../services/notifications';
import { colors, spacing, typography } from '../theme/tokens';
import { ServiceRecord } from '../types/models';

export const ServiceHistoryScreen: React.FC<{ navigation: any }> = ({ navigation }) => {
  const { token, isOnline } = useAuth();
  const [records, setRecords] = useState<ServiceRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    if (!token) return;
    try {
      if (isOnline) {
        const res = await api.listServices(token);
        setRecords(res);
        await cacheServices(res);
      } else {
        setRecords(await getCachedServices());
      }
    } catch {
      setRecords(await getCachedServices());
    } finally {
      setLoading(false);
    }
  }, [token, isOnline]);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) return <LoadingView label="Loading service history..." />;

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <AppButton title="+ Add Service Record" onPress={() => navigation.navigate('AddService')} style={{ marginBottom: spacing.md }} />
      {records.length ? (
        records.map((r) => (
          <TouchableOpacity key={r.id} onPress={() => navigation.navigate('ServiceDetail', { record: r })}>
            <Card>
              <Text style={typography.subtitle}>{r.description}</Text>
              <Text style={typography.caption}>
                {r.service_date} • Tech: {r.technician_name} • ₹{r.cost.toFixed(2)}
              </Text>
            </Card>
          </TouchableOpacity>
        ))
      ) : (
        <EmptyState title="No service records" subtitle="Record completed maintenance to update machine schedules." />
      )}
    </ScrollView>
  );
};

export const AddServiceScreen: React.FC<{ route: any; navigation: any }> = ({ route, navigation }) => {
  const { token, user, isOnline, refreshPendingCount } = useAuth();
  const [machineId, setMachineId] = useState(route.params?.machineId ?? '');
  const [serviceDate, setServiceDate] = useState(new Date().toISOString().slice(0, 10));
  const [technician, setTechnician] = useState(user?.full_name ?? '');
  const [description, setDescription] = useState('');
  const [parts, setParts] = useState('');
  const [cost, setCost] = useState('0');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!machineId.trim() || !description.trim() || !technician.trim()) {
      Alert.alert('Validation Error', 'Machine ID, technician name, and description are required.');
      return;
    }
    const payload = {
      machine_id: machineId.trim(),
      service_date: serviceDate.trim(),
      technician_name: technician.trim(),
      description: description.trim(),
      parts_replaced: parts.trim() || null,
      cost: Number(cost) || 0,
      notes: notes.trim() || null,
    };
    setSaving(true);
    try {
      if (!isOnline && token) {
        await enqueueOfflineAction('service', 'create', payload, `offline-svc-${Date.now()}`);
        await refreshPendingCount();
        Alert.alert('Saved Offline', 'Service record queued for sync.');
        navigation.goBack();
        return;
      }
      if (!token) return;
      const res = await api.createService(token, payload);
      await scheduleMachineServiceReminder(res.machine).catch(() => undefined);
      Alert.alert('Saved', `Next service updated to ${res.machine.next_service_date}`);
      navigation.goBack();
    } catch (err) {
      Alert.alert('Error', err instanceof Error ? err.message : 'Unable to add service record');
    } finally {
      setSaving(false);
    }
  };

  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <AppInput label="Machine ID" value={machineId} onChangeText={setMachineId} />
        <AppInput label="Service Date (YYYY-MM-DD)" value={serviceDate} onChangeText={setServiceDate} />
        <AppInput label="Technician Name" value={technician} onChangeText={setTechnician} />
        <AppInput label="Maintenance Description" value={description} onChangeText={setDescription} multiline />
        <AppInput label="Parts Replaced" value={parts} onChangeText={setParts} />
        <AppInput label="Service Cost" value={cost} onChangeText={setCost} keyboardType="numeric" />
        <AppInput label="Notes" value={notes} onChangeText={setNotes} multiline />
        <AppButton title="Save Service Record" onPress={handleSave} loading={saving} />
      </Card>
    </ScrollView>
  );
};

export const ServiceDetailScreen: React.FC<{ route: any }> = ({ route }) => {
  const { record } = route.params as { record: ServiceRecord };
  return (
    <ScrollView style={styles.root} contentContainerStyle={styles.content}>
      <Card>
        <Text style={typography.title}>{record.description}</Text>
        <Text style={[typography.body, { marginTop: spacing.sm }]}>Date: {record.service_date}</Text>
        <Text style={typography.body}>Technician: {record.technician_name}</Text>
        <Text style={typography.body}>Parts: {record.parts_replaced || 'None'}</Text>
        <Text style={typography.body}>Cost: ₹{record.cost.toFixed(2)}</Text>
        <Text style={typography.body}>Notes: {record.notes || '—'}</Text>
      </Card>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  content: { padding: spacing.lg },
});
