import React, { useState } from 'react';
import { Car, X } from 'lucide-react';
import { MaintenanceProgress } from '../domain/types';
import { formatDate, formatKm, statusColorClasses } from '../utils/formatters';

export function VehicleImage({
  src,
  alt,
  className = 'w-full h-44 object-cover',
}: {
  src: string | null;
  alt: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);

  if (!src || failed) {
    return (
      <div
        className={`${className} flex flex-col items-center justify-center bg-gradient-to-br from-slate-100 to-slate-200 dark:from-slate-800 dark:to-slate-900 text-slate-400 dark:text-slate-500`}
      >
        <Car className="w-10 h-10 mb-1.5 opacity-60" strokeWidth={1.5} />
        <span className="text-xs font-medium">{alt}</span>
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className={className}
    />
  );
}

export function DualProgressBar({ progress }: { progress: MaintenanceProgress }) {
  const colors = statusColorClasses(progress.status);
  const clampBar = (pct: number | null) =>
    pct === null ? 0 : Math.min(100, Math.max(0, Math.round(pct)));

  const mileagePct = progress.mileageRemainingPct;
  const timePct = progress.timeRemainingPct;

  const getBarTone = (pct: number | null) => {
    if (pct === null) return 'bg-slate-300 dark:bg-slate-700';
    if (pct <= 0) return 'bg-red-600 dark:bg-red-500';
    if (pct < 20) return 'bg-orange-600 dark:bg-orange-500';
    if (pct <= 50) return 'bg-amber-500 dark:bg-amber-400';
    return 'bg-emerald-600 dark:bg-emerald-500';
  };

  return (
    <div className="space-y-2.5">
      {mileagePct !== null && (
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-600 dark:text-slate-400">
              Mileage Progress{progress.limitingFactor === 'mileage' ? ' (Primary limit)' : ''}
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {progress.remainingKm !== null
                ? progress.remainingKm < 0
                  ? `${Math.abs(Math.round(progress.remainingKm)).toLocaleString()} km overdue`
                  : `${Math.round(progress.remainingKm).toLocaleString()} km left`
                : '—'}{' '}
              · {Math.round(mileagePct)}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${getBarTone(mileagePct)}`}
              style={{ width: `${mileagePct <= 0 ? 100 : clampBar(mileagePct)}%` }}
            />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Next target: {formatKm(progress.nextScheduledMileage)}
          </div>
        </div>
      )}

      {timePct !== null && (
        <div>
          <div className="flex items-center justify-between text-xs mb-1">
            <span className="text-slate-600 dark:text-slate-400">
              Time Progress{progress.limitingFactor === 'time' ? ' (Primary limit)' : ''}
            </span>
            <span className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200">
              {progress.remainingDays !== null
                ? progress.remainingDays < 0
                  ? `${Math.abs(progress.remainingDays)} days overdue`
                  : `${progress.remainingDays} days left`
                : '—'}{' '}
              · {Math.round(timePct)}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
            <div
              className={`h-full rounded-full transition-all duration-200 ${getBarTone(timePct)}`}
              style={{ width: `${timePct <= 0 ? 100 : clampBar(timePct)}%` }}
            />
          </div>
          <div className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums">
            Next target: {formatDate(progress.nextScheduledDateByTime ?? progress.nextScheduledDate)}
          </div>
        </div>
      )}

      {mileagePct === null && timePct === null && (
        <div className={`text-xs font-medium ${colors.text}`}>
          One-time inspection · {progress.statusLabel}
        </div>
      )}
    </div>
  );
}

export function ModalShell({
  open,
  title,
  subtitle,
  onClose,
  children,
  maxWidth = 'max-w-2xl',
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-[2px] p-4"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-xl bg-white dark:bg-[#131A26] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden`}
      >
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-100">{title}</h2>
            {subtitle && (
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={`Close ${title}`}
            className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="overflow-y-auto px-6 py-5">{children}</div>
      </div>
    </div>
  );
}

export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Delete',
  onConfirm,
  onCancel,
}: {
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <ModalShell open={open} title={title} onClose={onCancel} maxWidth="max-w-md">
      <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">{message}</p>
      <div className="flex items-center justify-end gap-3 mt-6">
        <button
          type="button"
          onClick={onCancel}
          className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={onConfirm}
          className="px-4 py-2 text-sm font-medium rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap"
        >
          {confirmLabel}
        </button>
      </div>
    </ModalShell>
  );
}

export function EmptyState({
  title,
  description,
  actionLabel,
  onAction,
}: {
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] px-6 py-12 text-center">
      <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">{title}</h3>
      <p className="text-sm text-slate-500 dark:text-slate-400 mt-1.5 max-w-md mx-auto">
        {description}
      </p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-5 px-4 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white transition-colors whitespace-nowrap"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export const INPUT_CLS =
  'w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:border-blue-600';

export const FILTER_INPUT_CLS =
  'rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] px-3 py-2 text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600/40 focus:border-blue-600';

export const LABEL_CLS =
  'block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5';
