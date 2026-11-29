import { MaintenanceStatus } from '../domain/types';

export function formatSar(value: number | null | undefined, compact = false): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  if (compact && Math.abs(value) >= 1000) {
    return `${(value / 1000).toFixed(1)}k SAR`;
  }
  return `${value.toLocaleString('en-US', {
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })} SAR`;
}

export function formatKm(value: number | null | undefined): string {
  if (value === null || value === undefined || Number.isNaN(value)) return '—';
  return `${Math.round(value).toLocaleString('en-US')} km`;
}

export function formatDate(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function formatMonthYear(dateStr: string | null | undefined): string {
  if (!dateStr) return '—';
  const d = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  });
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function statusColorClasses(status: MaintenanceStatus): {
  bar: string;
  text: string;
  subtle: string;
} {
  switch (status) {
    case 'healthy':
      return {
        bar: 'bg-emerald-600 dark:bg-emerald-500',
        text: 'text-emerald-700 dark:text-emerald-400',
        subtle: 'bg-emerald-50 dark:bg-emerald-950/40',
      };
    case 'approaching':
      return {
        bar: 'bg-amber-500 dark:bg-amber-400',
        text: 'text-amber-700 dark:text-amber-400',
        subtle: 'bg-amber-50 dark:bg-amber-950/40',
      };
    case 'due_soon':
      return {
        bar: 'bg-orange-600 dark:bg-orange-500',
        text: 'text-orange-700 dark:text-orange-400',
        subtle: 'bg-orange-50 dark:bg-orange-950/40',
      };
    case 'overdue':
      return {
        bar: 'bg-red-600 dark:bg-red-500',
        text: 'text-red-700 dark:text-red-400',
        subtle: 'bg-red-50 dark:bg-red-950/40',
      };
  }
}

export function readFileAsDataUrl(file: File): Promise<{ name: string; data: string }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({ name: file.name, data: String(reader.result) });
    reader.onerror = () => reject(new Error('Failed to read selected file.'));
    reader.readAsDataURL(file);
  });
}
