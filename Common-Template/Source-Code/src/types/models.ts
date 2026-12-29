export type UserRole = 'owner' | 'technician';
export type MachineStatus = 'operational' | 'due_soon' | 'overdue' | 'under_repair' | 'retired';
export type BreakdownSeverity = 'low' | 'medium' | 'high' | 'critical';
export type RepairStatus = 'open' | 'in_progress' | 'resolved';
export type NotificationType = 'upcoming' | 'due_today' | 'overdue' | 'breakdown';

export interface ApiEnvelope<T> {
  success: boolean;
  message: string;
  data: T;
  errors?: unknown;
}

export interface Workshop {
  id: string;
  name: string;
  timezone: string;
  reminder_days_before: number;
}

export interface UserProfile {
  id: string;
  workshop_id: string;
  full_name: string;
  email: string;
  role: UserRole;
}

export interface AuthSession {
  access_token: string;
  token_type: string;
  user: UserProfile;
  workshop: Workshop;
}

export interface Machine {
  id: string;
  workshop_id: string;
  name: string;
  machine_code: string;
  model_number?: string | null;
  purchase_date: string;
  service_interval_days: number;
  last_service_date?: string | null;
  next_service_date: string;
  status: MachineStatus;
  notes?: string | null;
  version: number;
  client_id?: string | null;
}

export interface ServiceRecord {
  id: string;
  workshop_id: string;
  machine_id: string;
  technician_id?: string | null;
  technician_name: string;
  service_date: string;
  description: string;
  parts_replaced?: string | null;
  cost: number;
  notes?: string | null;
  client_id?: string | null;
}

export interface BreakdownReport {
  id: string;
  workshop_id: string;
  machine_id: string;
  reported_by?: string | null;
  breakdown_date: string;
  issue_description: string;
  severity: BreakdownSeverity;
  repair_status: RepairStatus;
  repair_notes?: string | null;
  resolution_date?: string | null;
  client_id?: string | null;
}

export interface AppNotification {
  id: string;
  workshop_id: string;
  machine_id?: string | null;
  type: NotificationType;
  title: string;
  message: string;
  due_date?: string | null;
  dedup_key: string;
  is_read: boolean;
  created_at: string;
}

export interface DashboardData {
  total_machines: number;
  due_for_service: number;
  overdue_machines: number;
  active_breakdowns: number;
  unread_notifications: number;
  upcoming_maintenance: Machine[];
  overdue_list: Machine[];
  reference_date: string;
  timezone: string;
}

export interface SyncQueueItem {
  id: string;
  entity_type: 'machine' | 'service' | 'breakdown';
  action: 'create' | 'update';
  payload: string;
  client_id: string;
  status: 'pending' | 'synced' | 'conflict';
  attempts: number;
  last_error?: string | null;
  created_at: string;
}
