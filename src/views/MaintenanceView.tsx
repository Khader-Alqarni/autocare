import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit2, Search, Trash2 } from 'lucide-react';
import { MAINTENANCE_CATEGORIES, MaintenanceItem, MaintenanceProgress, MaintenanceStatus } from '../domain/types';
import { formatDate, formatKm, formatSar, statusColorClasses } from '../utils/formatters';
import { ConfirmDialog, DualProgressBar, EmptyState, FILTER_INPUT_CLS, INPUT_CLS } from '../components/UiPrimitives';

interface MaintenanceViewProps {
  progressList: MaintenanceProgress[];
  onAddItem: () => void;
  onEditItem: (item: MaintenanceItem) => void;
  onDeleteItem: (id: string) => Promise<void>;
  onLogService: (progress: MaintenanceProgress) => void;
}

export function MaintenanceView({
  progressList,
  onAddItem,
  onEditItem,
  onDeleteItem,
  onLogService,
}: MaintenanceViewProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | MaintenanceStatus>('all');
  const [sourceFilter, setSourceFilter] = useState<'all' | 'manufacturer' | 'user'>('all');
  const [confirmDelete, setConfirmDelete] = useState<MaintenanceItem | null>(null);

  const filtered = useMemo(() => {
    return progressList
      .filter((p) => {
        if (categoryFilter !== 'all' && p.item.category !== categoryFilter) return false;
        if (statusFilter !== 'all' && p.status !== statusFilter) return false;
        if (sourceFilter !== 'all' && p.item.scheduleSource !== sourceFilter) return false;
        if (search.trim()) {
          const q = search.toLowerCase();
          return (
            p.item.name.toLowerCase().includes(q) ||
            p.item.category.toLowerCase().includes(q) ||
            p.item.notes.toLowerCase().includes(q)
          );
        }
        return true;
      })
      .sort((a, b) => a.effectiveRemainingPct - b.effectiveRemainingPct);
  }, [progressList, search, categoryFilter, statusFilter, sourceFilter]);

  const counts = {
    all: progressList.length,
    overdue: progressList.filter((p) => p.status === 'overdue').length,
    due_soon: progressList.filter((p) => p.status === 'due_soon').length,
    approaching: progressList.filter((p) => p.status === 'approaching').length,
    healthy: progressList.filter((p) => p.status === 'healthy').length,
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Maintenance Database
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Track manufacturer and user-defined intervals with independent mileage and time progress indicators.
        </p>
      </div>

      {/* Filter Bar */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search maintenance items"
            placeholder="Search oil, brakes, spark plugs..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${INPUT_CLS} pl-9 py-1.5 text-xs`}
          />
        </div>

        <select
          aria-label="Filter by category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className={FILTER_INPUT_CLS}
        >
          <option value="all">All Categories</option>
          {MAINTENANCE_CATEGORIES.map((c) => (
            <option key={c} value={c}>{c}</option>
          ))}
        </select>

        <select
          aria-label="Filter by schedule source"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'all' | 'manufacturer' | 'user')}
          className={FILTER_INPUT_CLS}
        >
          <option value="all">All Schedule Sources</option>
          <option value="manufacturer">Manufacturer Schedule</option>
          <option value="user">User-Defined Schedule</option>
        </select>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg overflow-x-auto">
          {(
            [
              ['all', `All (${counts.all})`],
              ['overdue', `Overdue (${counts.overdue})`],
              ['due_soon', `Due Soon (${counts.due_soon})`],
              ['approaching', `Approaching (${counts.approaching})`],
              ['healthy', `Healthy (${counts.healthy})`],
            ] as Array<['all' | MaintenanceStatus, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                statusFilter === key
                  ? 'bg-white dark:bg-[#131A26] text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Items List */}
      {filtered.length === 0 ? (
        <EmptyState
          title="No Maintenance Items Match"
          description="Adjust your filters or add a new maintenance item with custom mileage and time intervals."
          actionLabel="Add Maintenance Item"
          onAction={onAddItem}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] divide-y divide-slate-200 dark:divide-slate-800">
          {filtered.map((p) => {
            const st = statusColorClasses(p.status);
            return (
              <div
                key={p.item.id}
                className="p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-center"
              >
                <div className="lg:col-span-4 space-y-1">
                  <div className="flex items-center gap-2">
                    <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
                      {p.item.name}
                    </h3>
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {p.item.category} ·{' '}
                    {p.item.scheduleSource === 'manufacturer' ? 'Manufacturer' : 'User-defined'} ·{' '}
                    <span className={`font-semibold ${st.text}`}>{p.statusLabel}</span>
                    {p.item.isUnresolvedIssue ? ' · Unresolved issue' : ''}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums pt-0.5">
                    Last: {formatDate(p.item.lastServiceDate)} at{' '}
                    {formatKm(p.item.lastServiceMileage)}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                    Forecast: {formatSar(p.costStats.activeForecastCost)} (
                    {p.costStats.forecastSourceLabel})
                  </div>
                </div>

                <div className="lg:col-span-5">
                  <DualProgressBar progress={p} />
                </div>

                <div className="lg:col-span-3 flex flex-wrap lg:justify-end items-center gap-2">
                  <button
                    type="button"
                    onClick={() => onLogService(p)}
                    aria-label={`Log service for ${p.item.name}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium whitespace-nowrap"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Log Service</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onEditItem(p.item)}
                    aria-label={`Edit ${p.item.name}`}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(p.item)}
                    aria-label={`Delete ${p.item.name}`}
                    className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Remove Maintenance Schedule"
        message={
          confirmDelete
            ? `Remove "${confirmDelete.name}" from active maintenance schedules? Completed historical service records in Service History will remain preserved.`
            : ''
        }
        confirmLabel="Remove Schedule"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await onDeleteItem(confirmDelete.id);
            setConfirmDelete(null);
          }
        }}
      />
    </div>
  );
}
