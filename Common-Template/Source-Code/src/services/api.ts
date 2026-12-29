import {
  ApiEnvelope,
  AppNotification,
  AuthSession,
  BreakdownReport,
  DashboardData,
  Machine,
  ServiceRecord,
} from '../types/models';
import { localFallback } from './localFallback';

const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL?.replace(/\/$/, '') ?? '';

export class ApiError extends Error {
  status: number;
  details?: unknown;
  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function requestWithFallback<T>(
  path: string,
  options: RequestInit,
  token: string | null | undefined,
  fallbackFn: () => Promise<T>
): Promise<T> {
  if (!API_BASE_URL || token?.startsWith('local_tok_')) {
    return fallbackFn();
  }

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...((options.headers as Record<string, string>) ?? {}),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      signal: controller.signal,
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
  } catch (err) {
    // Only fall back on connectivity/network errors, not real HTTP API errors
    if (err instanceof ApiError) {
      throw err;
    }
    return fallbackFn();
  } finally {
    clearTimeout(timer);
  }
}

export const api = {
  register: (payload: {
    email: string;
    password: string;
    full_name: string;
    workshop_name: string;
    role: 'owner' | 'technician';
  }) =>
    requestWithFallback<AuthSession>(
      '/auth/register',
      { method: 'POST', body: JSON.stringify(payload) },
      null,
      () => localFallback.register(payload)
    ),

  login: (email: string, password: string) =>
    requestWithFallback<AuthSession>(
      '/auth/login',
      { method: 'POST', body: JSON.stringify({ email, password }) },
      null,
      () => localFallback.login(email, password)
    ),

  forgotPassword: (email: string) =>
    requestWithFallback<{ email: string }>(
      '/auth/forgot-password',
      { method: 'POST', body: JSON.stringify({ email }) },
      null,
      () => Promise.reject(new Error('Password reset is unavailable while offline'))
    ),

  logout: (token: string) =>
    requestWithFallback<{ logged_out: boolean }>(
      '/auth/logout',
      { method: 'POST' },
      token,
      () => localFallback.logout(token)
    ),

  getMe: (token: string) =>
    requestWithFallback<{ user: AuthSession['user']; workshop: AuthSession['workshop'] }>(
      '/auth/me',
      {},
      token,
      () => localFallback.getMe(token)
    ),

  getDashboard: (token: string) =>
    requestWithFallback<DashboardData>('/dashboard', {}, token, () => localFallback.getDashboard(token)),

  listMachines: (token: string, params?: { search?: string; status?: string }) => {
    const query = new URLSearchParams();
    if (params?.search) query.set('search', params.search);
    if (params?.status) query.set('status', params.status);
    const qs = query.toString() ? `?${query.toString()}` : '';
    return requestWithFallback<Machine[]>(`/machines${qs}`, {}, token, () =>
      localFallback.listMachines(token, params)
    );
  },

  createMachine: (token: string, payload: Partial<Machine>) =>
    requestWithFallback<Machine>(
      '/machines',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      () => localFallback.createMachine(token, payload)
    ),

  updateMachine: (token: string, id: string, payload: Partial<Machine>) =>
    requestWithFallback<Machine>(
      `/machines/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token,
      () => localFallback.updateMachine(token, id, payload)
    ),

  deleteMachine: (token: string, id: string) =>
    requestWithFallback<{ deleted: boolean }>(
      `/machines/${id}`,
      { method: 'DELETE' },
      token,
      () => localFallback.deleteMachine(token, id)
    ),

  listServices: (token: string, machineId?: string) =>
    requestWithFallback<ServiceRecord[]>(
      `/services${machineId ? `?machine_id=${machineId}` : ''}`,
      {},
      token,
      () => localFallback.listServices(token, machineId)
    ),

  createService: (token: string, payload: Partial<ServiceRecord>) =>
    requestWithFallback<{ service_record: ServiceRecord; machine: Machine }>(
      '/services',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      () => localFallback.createService(token, payload)
    ),

  listBreakdowns: (token: string, machineId?: string) =>
    requestWithFallback<BreakdownReport[]>(
      `/breakdowns${machineId ? `?machine_id=${machineId}` : ''}`,
      {},
      token,
      () => localFallback.listBreakdowns(token, machineId)
    ),

  createBreakdown: (token: string, payload: Partial<BreakdownReport>) =>
    requestWithFallback<BreakdownReport>(
      '/breakdowns',
      { method: 'POST', body: JSON.stringify(payload) },
      token,
      () => localFallback.createBreakdown(token, payload)
    ),

  updateBreakdown: (token: string, id: string, payload: Partial<BreakdownReport>) =>
    requestWithFallback<BreakdownReport>(
      `/breakdowns/${id}`,
      { method: 'PUT', body: JSON.stringify(payload) },
      token,
      () => localFallback.updateBreakdown(token, id, payload)
    ),

  listNotifications: (token: string, unreadOnly = false) =>
    requestWithFallback<AppNotification[]>(
      `/notifications${unreadOnly ? '?unread_only=true' : ''}`,
      {},
      token,
      () => localFallback.listNotifications(token, unreadOnly)
    ),

  generateReminders: (token: string) =>
    requestWithFallback<{ created_count: number; duplicate_skipped_count: number }>(
      '/notifications/generate',
      { method: 'POST', body: JSON.stringify({}) },
      token,
      () => localFallback.generateReminders(token)
    ),

  markNotificationRead: (token: string, id: string) =>
    requestWithFallback<AppNotification>(
      `/notifications/${id}/read`,
      { method: 'PATCH' },
      token,
      () => localFallback.markNotificationRead(token, id)
    ),

  markAllNotificationsRead: (token: string) =>
    requestWithFallback<{ updated_count: number }>(
      '/notifications/read-all',
      { method: 'POST' },
      token,
      () => localFallback.markAllNotificationsRead(token)
    ),
};
