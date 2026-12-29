import {
  ApiEnvelope,
  AppNotification,
  AuthSession,
  BreakdownReport,
  DashboardData,
  Machine,
  ServiceRecord,
} from '../types/models';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? 'http://localhost:8000/api/v1';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  });

  const json = (await response.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!response.ok || !json?.success) {
    throw new ApiError(
      response.status,
      json?.message ?? `Request failed (${response.status})`,
      json?.errors
    );
  }
  return json.data;
}

export const api = {
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    workshop_name: string;
    role: 'owner' | 'technician';
  }) => request<AuthSession>('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),

  login: (email: string, password: string) =>
    request<AuthSession>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  logout: (token: string) => request<{ logged_out: boolean }>('/auth/logout', { method: 'POST' }, token),

  getMe: (token: string) => request<{ user: AuthSession['user']; workshop: AuthSession['workshop'] }>('/auth/me', {}, token),

  getDashboard: (token: string) => request<DashboardData>('/dashboard', {}, token),

  listMachines: (token: string, params?: { search?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return request<Machine[]>(`/machines${qs}`, {}, token);
  },

  createMachine: (token: string, payload: Partial<Machine>) =>
    request<Machine>('/machines', { method: 'POST', body: JSON.stringify(payload) }, token),

  updateMachine: (token: string, id: string, payload: Partial<Machine>) =>
    request<Machine>(`/machines/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, token),

  deleteMachine: (token: string, id: string) =>
    request<{ deleted: boolean }>(`/machines/${id}`, { method: 'DELETE' }, token),

  listServices: (token: string, machineId?: string) =>
    request<ServiceRecord[]>(`/services${machineId ? `?machine_id=${machineId}` : ''}`, {}, token),

  createService: (token: string, payload: Partial<ServiceRecord>) =>
    request<{ service_record: ServiceRecord; machine: Machine }>(
      '/services',
      { method: 'POST', body: JSON.stringify(payload) },
      token
    ),

  listBreakdowns: (token: string, machineId?: string) =>
    request<BreakdownReport[]>(`/breakdowns${machineId ? `?machine_id=${machineId}` : ''}`, {}, token),

  createBreakdown: (token: string, payload: Partial<BreakdownReport>) =>
    request<BreakdownReport>('/breakdowns', { method: 'POST', body: JSON.stringify(payload) }, token),

  updateBreakdown: (token: string, id: string, payload: Partial<BreakdownReport>) =>
    request<BreakdownReport>(`/breakdowns/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, token),

  listNotifications: (token: string, unreadOnly = false) =>
    request<AppNotification[]>(`/notifications${unreadOnly ? '?unread_only=true' : ''}`, {}, token),

  generateReminders: (token: string) =>
    request<{ created_count: number; duplicate_skipped_count: number }>(
      '/notifications/generate',
      { method: 'POST', body: JSON.stringify({}) },
      token
    ),

  markNotificationRead: (token: string, id: string) =>
    request<AppNotification>(`/notifications/${id}/read`, { method: 'PATCH' }, token),

  markAllNotificationsRead: (token: string) =>
    request<{ updated_count: number }>('/notifications/read-all', { method: 'POST' }, token),
};
