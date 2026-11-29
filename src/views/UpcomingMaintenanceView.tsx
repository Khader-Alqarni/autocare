import React, { useState } from 'react';
import { CheckCircle2 } from 'lucide-react';
import { ForecastHorizonSummary, MaintenanceProgress } from '../domain/types';
import { formatDate, formatKm, formatMonthYear, formatSar, statusColorClasses } from '../utils/formatters';
import { DualProgressBar, EmptyState } from '../components/UiPrimitives';

interface UpcomingMaintenanceViewProps {
  progressList: MaintenanceProgress[];
  forecast: ForecastHorizonSummary;
  onLogService: (progress: MaintenanceProgress) => void;
}

type HorizonKey = 'all' | '30d' | '3m' | '6m' | '12m';

export function UpcomingMaintenanceView({
  progressList,
  forecast,
  onLogService,
}: UpcomingMaintenanceViewProps) {
  const [horizon, setHorizon] = useState<HorizonKey>('all');

  const maxDays: Record<HorizonKey, number> = {
    all: Infinity,
    '30d': 30,
    '3m': 92,
    '6m': 183,
    '12m': 365,
  };

  const timeline = progressList
    .filter((p) => p.item.isActive && (p.estimatedDueInDays ?? 9999) <= maxDays[horizon])
    .sort((a, b) => (a.estimatedDueInDays ?? 9999) - (b.estimatedDueInDays ?? 9999));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Upcoming Maintenance Timeline
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Predicted service schedule automatically recalculated whenever odometer readings or monthly driving distance change.
        </p>
      </div>

      {/* Horizon Forecast Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {(
          [
            ['30d', 'Next 30 Days', forecast.next30Days],
            ['3m', 'Next 3 Months', forecast.next3Months],
            ['6m', 'Next 6 Months', forecast.next6Months],
            ['12m', 'Next 12 Months', forecast.next12Months],
          ] as Array<[HorizonKey, string, number]>
        ).map(([key, label, cost]) => (
          <button
            key={key}
            type="button"
            onClick={() => setHorizon(horizon === key ? 'all' : key)}
            className={`text-left rounded-xl border p-4 transition-colors ${
              horizon === key
                ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-500'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] hover:border-slate-300 dark:hover:border-slate-700'
            }`}
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
              {formatSar(cost)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {horizon === key ? 'Filtered (click to reset)' : 'Click to filter timeline'}
            </div>
          </button>
        ))}
      </div>

      {/* Timeline List */}
      {timeline.length === 0 ? (
        <EmptyState
          title="No Maintenance Due in Selected Window"
          description="No active scheduled services fall within the selected forecast horizon."
          actionLabel="Show Full Timeline"
          onAction={() => setHorizon('all')}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] divide-y divide-slate-200 dark:divide-slate-800">
          {timeline.map((p) => {
            const st = statusColorClasses(p.status);
            return (
              <div
                key={p.item.id}
                className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
              >
                <div className="lg:col-span-2">
                  <div className={`text-xs font-semibold ${st.text}`}>{p.statusLabel}</div>
                  <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                    {formatMonthYear(p.nextScheduledDate)}
                  </div>
                  <div className="font-mono tabular-nums text-[11px] text-slate-400">
                    {formatDate(p.nextScheduledDate)}
                  </div>
                </div>

                <div className="lg:col-span-3">
                  <div className="font-medium text-sm text-slate-900 dark:text-white">
                    {p.item.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    {p.item.category} · Target {formatKm(p.nextScheduledMileage)}
                  </div>
                </div>

                <div className="lg:col-span-4">
                  <DualProgressBar progress={p} />
                </div>

                <div className="lg:col-span-3 flex items-center justify-between lg:justify-end gap-4">
                  <div className="text-right">
                    <div className="font-mono tabular-nums text-sm font-bold text-slate-900 dark:text-white">
                      {formatSar(p.costStats.activeForecastCost)}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {p.costStats.forecastSourceLabel}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onLogService(p)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Complete</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
