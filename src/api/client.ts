import {
  AppSettings,
  BackupMetadata,
  Expense,
  FullAppState,
  MaintenanceItem,
  NotificationLog,
  OdometerReading,
  ServiceRecord,
  Vehicle,
} from '../domain/types';

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options?.headers ?? {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || `Request failed (${res.status})`);
  }
  return data as T;
}

export const api = {
  getState: () => request<FullAppState>('/api/state'),

  createVehicle: (payload: Omit<Vehicle, 'id' | 'createdAt'>) =>
    request<Vehicle>('/api/vehicles', { method: 'POST', body: JSON.stringify(payload) }),
  updateVehicle: (id: string, patch: Partial<Vehicle>) =>
    request<Vehicle>(`/api/vehicles/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
  deleteVehicle: (id: string) =>
    request<{ deleted: boolean }>(`/api/vehicles/${id}`, { method: 'DELETE' }),

  createMaintenanceItem: (payload: Omit<MaintenanceItem, 'id' | 'createdAt'>) =>
    request<MaintenanceItem>('/api/maintenance-items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateMaintenanceItem: (id: string, patch: Partial<MaintenanceItem>) =>
    request<MaintenanceItem>(`/api/maintenance-items/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteMaintenanceItem: (id: string) =>
    request<{ deleted: boolean }>(`/api/maintenance-items/${id}`, { method: 'DELETE' }),

  logServiceRecord: (
    payload: Omit<ServiceRecord, 'id' | 'createdAt' | 'totalCost'> & {
      paymentMethod?: string;
      syncExpense?: boolean;
    }
  ) =>
    request<{ record: ServiceRecord; linkedExpense: Expense | null }>('/api/service-records', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateServiceRecord: (id: string, patch: Partial<ServiceRecord>) =>
    request<ServiceRecord>(`/api/service-records/${id}`, {
      method: 'PUT',
      body: JSON.stringify(patch),
    }),
  deleteServiceRecord: (id: string) =>
    request<{ deleted: boolean }>(`/api/service-records/${id}`, { method: 'DELETE' }),

  createExpense: (payload: Omit<Expense, 'id' | 'createdAt'>) =>
    request<Expense>('/api/expenses', { method: 'POST', body: JSON.stringify(payload) }),
  updateExpense: (id: string, patch: Partial<Expense>) =>
    request<Expense>(`/api/expenses/${id}`, { method: 'PUT', body: JSON.stringify(patch) }),
  deleteExpense: (id: string) =>
    request<{ deleted: boolean }>(`/api/expenses/${id}`, { method: 'DELETE' }),

  createOdometerReading: (payload: Omit<OdometerReading, 'id' | 'createdAt'>) =>
    request<OdometerReading>('/api/odometer', { method: 'POST', body: JSON.stringify(payload) }),
  deleteOdometerReading: (id: string) =>
    request<{ deleted: boolean }>(`/api/odometer/${id}`, { method: 'DELETE' }),

  syncNotifications: (
    candidates: Array<{
      vehicleId: string;
      alertKey: string;
      title: string;
      body: string;
      severity: NotificationLog['severity'];
      category: string;
    }>
  ) =>
    request<{ inserted: NotificationLog[] }>('/api/notifications/sync', {
      method: 'POST',
      body: JSON.stringify({ candidates }),
    }),
  markNotificationRead: (id: string) =>
    request<{ ok: boolean }>(`/api/notifications/${id}/read`, { method: 'POST' }),

  updateSettings: (patch: Partial<AppSettings>) =>
    request<AppSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) }),

  listBackups: () =>
    request<{
      backups: BackupMetadata[];
      integrity: { ok: boolean; messages: string[]; migrations: number; tables: Record<string, number> };
    }>('/api/backups'),
  createBackup: (label = 'manual') =>
    request<BackupMetadata>('/api/backups', { method: 'POST', body: JSON.stringify({ label }) }),
  restoreBackup: (filename: string) =>
    request<{ restored: boolean; state: FullAppState }>('/api/backups/restore', {
      method: 'POST',
      body: JSON.stringify({ filename }),
    }),
  importJson: (payload: FullAppState) =>
    request<{ imported: boolean; state: FullAppState }>('/api/import-json', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  generateAiInsights: (reportType: string, vehicleSummary: Record<string, unknown>) =>
    request<{
      generatedAt: string;
      model: string;
      headline: string;
      executiveSummary: string;
      sections: Array<{ title: string; highlights: string[]; actionableNote: string }>;
      disclaimer: string;
    }>('/api/ai/insights', {
      method: 'POST',
      body: JSON.stringify({ reportType, vehicleSummary }),
    }),
};
