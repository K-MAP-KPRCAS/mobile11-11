import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AppNotification,
  AuthSession,
  BreakdownReport,
  DashboardData,
  Machine,
  ServiceRecord,
  UserProfile,
  Workshop,
} from '../types/models';

const STORE_KEY = 'wc_local_fallback_store_v1';

interface LocalStore {
  workshops: Workshop[];
  users: (UserProfile & { password: string })[];
  sessions: Record<string, string>; // token -> userId
  machines: Machine[];
  services: ServiceRecord[];
  breakdowns: BreakdownReport[];
  notifications: AppNotification[];
}

function defaultStore(): LocalStore {
  return {
    workshops: [],
    users: [],
    sessions: {},
    machines: [],
    services: [],
    breakdowns: [],
    notifications: [],
  };
}

function makeId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

function addDays(isoDate: string, days: number): string {
  const d = new Date(`${isoDate}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return isoDate;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function evalStatus(nextServiceDate: string, currentStatus = 'operational', daysBefore = 7): Machine['status'] {
  if (currentStatus === 'under_repair' || currentStatus === 'retired') return currentStatus;
  const now = new Date(`${todayIso()}T00:00:00Z`).getTime();
  const target = new Date(`${nextServiceDate}T00:00:00Z`).getTime();
  const delta = Math.round((target - now) / 86400000);
  if (delta < 0) return 'overdue';
  if (delta <= daysBefore) return 'due_soon';
  return 'operational';
}

async function loadStore(): Promise<LocalStore> {
  const raw = await AsyncStorage.getItem(STORE_KEY);
  return raw ? (JSON.parse(raw) as LocalStore) : defaultStore();
}

async function saveStore(store: LocalStore): Promise<void> {
  await AsyncStorage.setItem(STORE_KEY, JSON.stringify(store));
}

function requireUser(store: LocalStore, token?: string | null): UserProfile & { password: string } {
  if (!token) throw new Error('Please sign in first.');
  const uid = store.sessions[token];
  const user = store.users.find((u) => u.id === uid);
  if (!user) throw new Error('Session expired. Please sign in again.');
  return user;
}

export const localFallback = {
  async register(payload: {
    email: string;
    password: string;
    full_name: string;
    workshop_name: string;
    role: 'owner' | 'technician';
  }): Promise<AuthSession> {
    const store = await loadStore();
    const email = payload.email.trim().toLowerCase();
    if (store.users.some((u) => u.email === email)) {
      throw new Error('An account with this email already exists.');
    }
    const workshop: Workshop = {
      id: makeId('ws'),
      name: payload.workshop_name.trim() || 'My Workshop',
      timezone: 'Asia/Kolkata',
      reminder_days_before: 7,
    };
    const user: UserProfile & { password: string } = {
      id: makeId('usr'),
      workshop_id: workshop.id,
      full_name: payload.full_name.trim(),
      email,
      role: payload.role,
      password: payload.password,
    };
    const token = makeId('local_tok');
    store.workshops.push(workshop);
    store.users.push(user);
    store.sessions[token] = user.id;
    await saveStore(store);
    const { password: _pw, ...safeUser } = user;
    return { access_token: token, token_type: 'bearer', user: safeUser, workshop };
  },

  async login(email: string, password: string): Promise<AuthSession> {
    const store = await loadStore();
    const norm = email.trim().toLowerCase();
    const user = store.users.find((u) => u.email === norm && u.password === password);
    if (!user) throw new Error('Invalid email or password (or register on this device first).');
    const workshop = store.workshops.find((w) => w.id === user.workshop_id) ?? {
      id: user.workshop_id,
      name: 'My Workshop',
      timezone: 'Asia/Kolkata',
      reminder_days_before: 7,
    };
    const token = makeId('local_tok');
    store.sessions[token] = user.id;
    await saveStore(store);
    const { password: _pw, ...safeUser } = user;
    return { access_token: token, token_type: 'bearer', user: safeUser, workshop };
  },

  async logout(token?: string | null): Promise<{ logged_out: boolean }> {
    if (token) {
      const store = await loadStore();
      delete store.sessions[token];
      await saveStore(store);
    }
    return { logged_out: true };
  },

  async getMe(token?: string | null): Promise<{ user: UserProfile; workshop: Workshop }> {
    const store = await loadStore();
    const { password: _pw, ...user } = requireUser(store, token);
    const workshop = store.workshops.find((w) => w.id === user.workshop_id) ?? {
      id: user.workshop_id,
      name: 'My Workshop',
      timezone: 'Asia/Kolkata',
      reminder_days_before: 7,
    };
    return { user, workshop };
  },

  async getDashboard(token?: string | null): Promise<DashboardData> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const workshop = store.workshops.find((w) => w.id === user.workshop_id);
    const windowDays = workshop?.reminder_days_before ?? 7;
    const today = todayIso();
    const nowMs = new Date(`${today}T00:00:00Z`).getTime();

    const machines = store.machines.filter((m) => m.workshop_id === user.workshop_id);
    const overdue: Machine[] = [];
    const dueSoon: Machine[] = [];
    const upcoming: Machine[] = [];

    for (const m of machines) {
      if (m.status === 'retired') continue;
      const delta = Math.round((new Date(`${m.next_service_date}T00:00:00Z`).getTime() - nowMs) / 86400000);
      if (delta < 0) overdue.push(m);
      else if (delta <= windowDays) {
        dueSoon.push(m);
        upcoming.push(m);
      } else if (delta <= 30) {
        upcoming.push(m);
      }
    }

    const activeBreakdowns = store.breakdowns.filter(
      (b) => b.workshop_id === user.workshop_id && (b.repair_status === 'open' || b.repair_status === 'in_progress')
    );
    const unread = store.notifications.filter((n) => n.workshop_id === user.workshop_id && !n.is_read);

    return {
      total_machines: machines.length,
      due_for_service: dueSoon.length,
      overdue_machines: overdue.length,
      active_breakdowns: activeBreakdowns.length,
      unread_notifications: unread.length,
      upcoming_maintenance: upcoming.sort((a, b) => a.next_service_date.localeCompare(b.next_service_date)).slice(0, 10),
      overdue_list: overdue.sort((a, b) => a.next_service_date.localeCompare(b.next_service_date)).slice(0, 10),
      reference_date: today,
      timezone: workshop?.timezone ?? 'Asia/Kolkata',
    };
  },

  async listMachines(token?: string | null, params?: { search?: string; status?: string }): Promise<Machine[]> {
    const store = await loadStore();
    const user = requireUser(store, token);
    let items = store.machines.filter((m) => m.workshop_id === user.workshop_id);
    if (params?.search) {
      const q = params.search.trim().toLowerCase();
      items = items.filter(
        (m) =>
          m.name.toLowerCase().includes(q) ||
          m.machine_code.toLowerCase().includes(q) ||
          (m.model_number ?? '').toLowerCase().includes(q)
      );
    }
    if (params?.status) items = items.filter((m) => m.status === params.status);
    return items.sort((a, b) => a.next_service_date.localeCompare(b.next_service_date));
  },

  async createMachine(token: string | null | undefined, payload: Partial<Machine>): Promise<Machine> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const pDate = payload.purchase_date ?? todayIso();
    const interval = Number(payload.service_interval_days) || 30;
    const nextDate = addDays(payload.last_service_date ?? pDate, interval);
    const machine: Machine = {
      id: makeId('mch'),
      workshop_id: user.workshop_id,
      name: payload.name ?? 'Machine',
      machine_code: payload.machine_code ?? makeId('CODE'),
      model_number: payload.model_number ?? null,
      purchase_date: pDate,
      service_interval_days: interval,
      last_service_date: payload.last_service_date ?? null,
      next_service_date: nextDate,
      status: evalStatus(nextDate),
      notes: payload.notes ?? null,
      version: 1,
      client_id: payload.client_id ?? null,
    };
    store.machines.push(machine);
    await saveStore(store);
    return machine;
  },

  async updateMachine(token: string | null | undefined, id: string, payload: Partial<Machine>): Promise<Machine> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const idx = store.machines.findIndex((m) => m.id === id && m.workshop_id === user.workshop_id);
    if (idx === -1) throw new Error('Machine not found');
    const prev = store.machines[idx];
    const pDate = payload.purchase_date ?? prev.purchase_date;
    const lDate = payload.last_service_date !== undefined ? payload.last_service_date : prev.last_service_date;
    const interval = payload.service_interval_days ?? prev.service_interval_days;
    const nextDate = payload.next_service_date ?? addDays(lDate ?? pDate, interval);
    const updated: Machine = {
      ...prev,
      ...payload,
      next_service_date: nextDate,
      status: payload.status ?? evalStatus(nextDate, prev.status),
      version: prev.version + 1,
    };
    store.machines[idx] = updated;
    await saveStore(store);
    return updated;
  },

  async deleteMachine(token: string | null | undefined, id: string): Promise<{ deleted: boolean }> {
    const store = await loadStore();
    const user = requireUser(store, token);
    store.machines = store.machines.filter((m) => !(m.id === id && m.workshop_id === user.workshop_id));
    await saveStore(store);
    return { deleted: true };
  },

  async listServices(token?: string | null, machineId?: string): Promise<ServiceRecord[]> {
    const store = await loadStore();
    const user = requireUser(store, token);
    return store.services
      .filter((s) => s.workshop_id === user.workshop_id && (!machineId || s.machine_id === machineId))
      .sort((a, b) => b.service_date.localeCompare(a.service_date));
  },

  async createService(
    token: string | null | undefined,
    payload: Partial<ServiceRecord>
  ): Promise<{ service_record: ServiceRecord; machine: Machine }> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const machine = store.machines.find((m) => m.id === payload.machine_id && m.workshop_id === user.workshop_id);
    if (!machine) throw new Error('Machine not found');
    const record: ServiceRecord = {
      id: makeId('svc'),
      workshop_id: user.workshop_id,
      machine_id: machine.id,
      technician_id: user.id,
      technician_name: payload.technician_name ?? user.full_name,
      service_date: payload.service_date ?? todayIso(),
      description: payload.description ?? 'Scheduled servicing',
      parts_replaced: payload.parts_replaced ?? null,
      cost: Number(payload.cost) || 0,
      notes: payload.notes ?? null,
      client_id: payload.client_id ?? null,
    };
    store.services.push(record);
    machine.last_service_date = record.service_date;
    machine.next_service_date = addDays(record.service_date, machine.service_interval_days);
    machine.status = evalStatus(machine.next_service_date, machine.status);
    machine.version += 1;
    await saveStore(store);
    return { service_record: record, machine };
  },

  async listBreakdowns(token?: string | null, machineId?: string): Promise<BreakdownReport[]> {
    const store = await loadStore();
    const user = requireUser(store, token);
    return store.breakdowns
      .filter((b) => b.workshop_id === user.workshop_id && (!machineId || b.machine_id === machineId))
      .sort((a, b) => b.breakdown_date.localeCompare(a.breakdown_date));
  },

  async createBreakdown(token: string | null | undefined, payload: Partial<BreakdownReport>): Promise<BreakdownReport> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const report: BreakdownReport = {
      id: makeId('brk'),
      workshop_id: user.workshop_id,
      machine_id: payload.machine_id ?? '',
      reported_by: user.id,
      breakdown_date: payload.breakdown_date ?? todayIso(),
      issue_description: payload.issue_description ?? 'Issue reported',
      severity: payload.severity ?? 'medium',
      repair_status: 'open',
      repair_notes: payload.repair_notes ?? null,
      resolution_date: null,
      client_id: payload.client_id ?? null,
    };
    store.breakdowns.push(report);
    await saveStore(store);
    return report;
  },

  async updateBreakdown(
    token: string | null | undefined,
    id: string,
    payload: Partial<BreakdownReport>
  ): Promise<BreakdownReport> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const idx = store.breakdowns.findIndex((b) => b.id === id && b.workshop_id === user.workshop_id);
    if (idx === -1) throw new Error('Breakdown report not found');
    store.breakdowns[idx] = { ...store.breakdowns[idx], ...payload };
    await saveStore(store);
    return store.breakdowns[idx];
  },

  async listNotifications(token?: string | null, unreadOnly = false): Promise<AppNotification[]> {
    const store = await loadStore();
    const user = requireUser(store, token);
    return store.notifications
      .filter((n) => n.workshop_id === user.workshop_id && (!unreadOnly || !n.is_read))
      .sort((a, b) => b.created_at.localeCompare(a.created_at));
  },

  async generateReminders(
    token?: string | null
  ): Promise<{ created_count: number; duplicate_skipped_count: number }> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const workshop = store.workshops.find((w) => w.id === user.workshop_id);
    const windowDays = workshop?.reminder_days_before ?? 7;
    const nowMs = new Date(`${todayIso()}T00:00:00Z`).getTime();
    let created = 0;
    let skipped = 0;

    for (const m of store.machines.filter((x) => x.workshop_id === user.workshop_id && x.status !== 'retired')) {
      const delta = Math.round((new Date(`${m.next_service_date}T00:00:00Z`).getTime() - nowMs) / 86400000);
      let type: AppNotification['type'] | null = null;
      let title = '';
      let msg = '';
      if (delta < 0) {
        type = 'overdue';
        title = `Overdue: ${m.name}`;
        msg = `${m.name} is overdue by ${Math.abs(delta)} day(s).`;
      } else if (delta === 0) {
        type = 'due_today';
        title = `Due Today: ${m.name}`;
        msg = `${m.name} is due for servicing today.`;
      } else if (delta <= windowDays) {
        type = 'upcoming';
        title = `Upcoming: ${m.name}`;
        msg = `${m.name} is due for servicing in ${delta} day(s).`;
      }
      if (!type) continue;
      const dedupKey = `${user.workshop_id}:${m.id}:${type}:${m.next_service_date}`;
      if (store.notifications.some((n) => n.dedup_key === dedupKey)) {
        skipped += 1;
        continue;
      }
      store.notifications.push({
        id: makeId('ntf'),
        workshop_id: user.workshop_id,
        machine_id: m.id,
        type,
        title,
        message: msg,
        due_date: m.next_service_date,
        dedup_key: dedupKey,
        is_read: false,
        created_at: new Date().toISOString(),
      });
      created += 1;
    }
    await saveStore(store);
    return { created_count: created, duplicate_skipped_count: skipped };
  },

  async markNotificationRead(token: string | null | undefined, id: string): Promise<AppNotification> {
    const store = await loadStore();
    const user = requireUser(store, token);
    const n = store.notifications.find((x) => x.id === id && x.workshop_id === user.workshop_id);
    if (!n) throw new Error('Notification not found');
    n.is_read = true;
    await saveStore(store);
    return n;
  },

  async markAllNotificationsRead(token?: string | null): Promise<{ updated_count: number }> {
    const store = await loadStore();
    const user = requireUser(store, token);
    let count = 0;
    for (const n of store.notifications) {
      if (n.workshop_id === user.workshop_id && !n.is_read) {
        n.is_read = true;
        count += 1;
      }
    }
    await saveStore(store);
    return { updated_count: count };
  },
};
