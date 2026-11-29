import React, { useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, CheckCircle2, SlidersHorizontal } from 'lucide-react';
import {
  DashboardWidgetConfig,
  ExpenseAnalytics,
  ForecastHorizonSummary,
  HealthScoreBreakdown,
  MaintenanceProgress,
  MileageIntelligence,
  NavSection,
  Vehicle,
} from '../domain/types';
import { formatDate, formatKm, formatSar, statusColorClasses } from '../utils/formatters';
import { DualProgressBar, VehicleImage } from '../components/UiPrimitives';

interface DashboardViewProps {
  vehicle: Vehicle;
  mileageIntel: MileageIntelligence;
  progressList: MaintenanceProgress[];
  forecast: ForecastHorizonSummary;
  expenseAnalytics: ExpenseAnalytics;
  healthScore: HealthScoreBreakdown;
  widgets: DashboardWidgetConfig;
  onUpdateWidgets: (next: DashboardWidgetConfig) => void;
  onNavigate: (s: NavSection) => void;
  onLogService: (p: MaintenanceProgress) => void;
  onAddOdometer: () => void;
}

export function DashboardView({
  vehicle,
  mileageIntel,
  progressList,
  forecast,
  expenseAnalytics,
  healthScore,
  widgets,
  onUpdateWidgets,
  onNavigate,
  onLogService,
  onAddOdometer,
}: DashboardViewProps) {
  const [customizeOpen, setCustomizeOpen] = useState(false);

  const prioritized = [...progressList]
    .filter((p) => p.item.isActive)
    .sort((a, b) => a.effectiveRemainingPct - b.effectiveRemainingPct)
    .slice(0, 4);

  const overdueCount = progressList.filter((p) => p.item.isActive && p.status === 'overdue').length;
  const dueSoonCount = progressList.filter((p) => p.item.isActive && p.status === 'due_soon').length;

  const toggleWidget = (key: keyof DashboardWidgetConfig) => {
    onUpdateWidgets({ ...widgets, [key]: !widgets[key] });
  };

  return (
    <div className="space-y-6">
      {/* Top Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            {vehicle.modelYear} {vehicle.make} {vehicle.model}
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            {vehicle.trim || vehicle.engine} · Plate {vehicle.licensePlate || 'Unassigned'} · Age{' '}
            {mileageIntel.vehicleAgeLabel}
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onAddOdometer}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            Update Odometer
          </button>
          <button
            type="button"
            onClick={() => setCustomizeOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26] text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Customize Widgets</span>
          </button>
        </div>
      </div>

      {/* Widget Customization Bar */}
      {customizeOpen && (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4">
          <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
            Visible Dashboard Widgets
          </div>
          <div className="flex flex-wrap gap-4">
            {(
              [
                ['showVehicleHero', 'Vehicle Hero & Odometer'],
                ['showHealthScore', 'Maintenance Health Score'],
                ['showForecastStrip', 'Upcoming Financial Forecast'],
                ['showUpcomingDue', 'Priority Maintenance Queue'],
                ['showExpenseSummary', 'Monthly Expense Chart'],
                ['showMileageTrend', 'Mileage Projection Chart'],
              ] as Array<[keyof DashboardWidgetConfig, string]>
            ).map(([k, label]) => (
              <label key={k} className="inline-flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={widgets[k]}
                  onChange={() => toggleWidget(k)}
                  className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>
        </div>
      )}

      {/* Primary Hero Split (Vehicle Visual + Health Score) */}
      {(widgets.showVehicleHero || widgets.showHealthScore) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {widgets.showVehicleHero && (
            <div
              className={`${
                widgets.showHealthScore ? 'lg:col-span-8' : 'lg:col-span-12'
              } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-hidden flex flex-col sm:flex-row`}
            >
              <div className="sm:w-1/2 relative bg-slate-900">
                <VehicleImage
                  src={vehicle.imageUrl}
                  alt={`${vehicle.modelYear} ${vehicle.make} ${vehicle.model}`}
                  className="w-full h-56 sm:h-full object-cover"
                />
              </div>
              <div className="sm:w-1/2 p-6 flex flex-col justify-between">
                <div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    Odometer Intelligence · {mileageIntel.predictionMode} mode
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-4">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Actual Verified</div>
                      <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-0.5">
                        {formatKm(mileageIntel.currentActualMileage)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5">
                        as of {formatDate(mileageIntel.lastActualDate)}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">Estimated Current</div>
                      <div className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-0.5">
                        {formatKm(mileageIntel.estimatedCurrentMileage)}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
                        +{mileageIntel.estimatedDeltaSinceLastActual.toLocaleString()} km est.
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
                  <div>
                    <div className="text-slate-400">Avg / Month</div>
                    <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-slate-100 mt-0.5">
                      {Math.round(mileageIntel.activeMonthlyRateKm).toLocaleString()} km
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Insurance</div>
                    <div className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {formatDate(vehicle.insuranceExpiration)}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Registration</div>
                    <div className="font-mono tabular-nums font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {formatDate(vehicle.registrationExpiration)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {widgets.showHealthScore && (
            <div
              className={`${
                widgets.showVehicleHero ? 'lg:col-span-4' : 'lg:col-span-12'
              } rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 flex flex-col justify-between`}
            >
              <div>
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    Maintenance Health Score
                  </span>
                  <button
                    type="button"
                    onClick={() => onNavigate('health')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                  >
                    Breakdown
                  </button>
                </div>

                <div className="mt-4 flex items-baseline gap-3">
                  <span className="font-mono tabular-nums text-5xl font-bold tracking-tight text-slate-900 dark:text-white">
                    {healthScore.score}
                  </span>
                  <span className="text-sm font-mono text-slate-400">/ 100</span>
                  <span
                    className={`ml-auto text-sm font-semibold ${
                      healthScore.score >= 80
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : healthScore.score >= 65
                        ? 'text-amber-700 dark:text-amber-400'
                        : 'text-red-700 dark:text-red-400'
                    }`}
                  >
                    {healthScore.rating}
                  </span>
                </div>

                <div className="mt-3 h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      healthScore.score >= 80
                        ? 'bg-emerald-600'
                        : healthScore.score >= 65
                        ? 'bg-amber-500'
                        : 'bg-red-600'
                    }`}
                    style={{ width: `${healthScore.score}%` }}
                  />
                </div>

                <div className="mt-4 space-y-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <div className="flex justify-between">
                    <span>Overdue items</span>
                    <span className="font-mono tabular-nums font-semibold text-red-600 dark:text-red-400">
                      {overdueCount}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span>Due soon (&lt;20%)</span>
                    <span className="font-mono tabular-nums font-semibold text-orange-600 dark:text-orange-400">
                      {dueSoonCount}
                    </span>
                  </div>
                </div>
              </div>

              <p className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 text-[11px] leading-relaxed text-slate-400 dark:text-slate-500">
                Schedule compliance metric only; does not replace a physical mechanical inspection.
              </p>
            </div>
          )}
        </div>
      )}

      {/* 4-Column Full-Width KPI / Forecast Strip */}
      {widgets.showForecastStrip && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Total Lifetime Spend</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
              {formatSar(expenseAnalytics.totalLifetimeExpenditure)}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
              {formatSar(expenseAnalytics.avgMonthlyExpenditure)} / month avg
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Next 30 Days Maint.</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
              {formatSar(forecast.next30Days)}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
              3 months: {formatSar(forecast.next3Months)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Next 12 Months Maint.</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-blue-700 dark:text-blue-400 mt-1.5">
              {formatSar(forecast.next12Months)}
            </div>
            <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
              6 months: {formatSar(forecast.next6Months)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
            <div className="text-xs text-slate-500 dark:text-slate-400">Cost per 1,000 km</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1.5">
              {formatSar(expenseAnalytics.costPer1000Km)}
            </div>
            <div className="text-xs text-slate-400 mt-1">
              Top: {expenseAnalytics.highestCategory?.name || '—'}
            </div>
          </div>
        </div>
      )}

      {/* Priority Maintenance Queue */}
      {widgets.showUpcomingDue && (
        <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26]">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Priority Maintenance Queue
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Whichever limit comes first (mileage or time) governs the active service status.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('upcoming')}
              className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
            >
              <span>View all</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {prioritized.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-slate-500">
                No active maintenance schedules configured for this vehicle.
              </div>
            ) : (
              prioritized.map((p) => {
                const st = statusColorClasses(p.status);
                return (
                  <div
                    key={p.item.id}
                    className="px-6 py-4 grid grid-cols-1 lg:grid-cols-12 gap-4 items-center"
                  >
                    <div className="lg:col-span-4">
                      <div className="font-medium text-sm text-slate-900 dark:text-white">
                        {p.item.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        {p.item.category} ·{' '}
                        <span className={`font-semibold ${st.text}`}>{p.statusLabel}</span> · Est.{' '}
                        <span className="font-mono tabular-nums">
                          {formatSar(p.costStats.activeForecastCost)}
                        </span>
                      </div>
                    </div>
                    <div className="lg:col-span-6">
                      <DualProgressBar progress={p} />
                    </div>
                    <div className="lg:col-span-2 flex lg:justify-end">
                      <button
                        type="button"
                        onClick={() => onLogService(p)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                        <span>Log Service</span>
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </section>
      )}

      {/* Charts Row */}
      {(widgets.showExpenseSummary || widgets.showMileageTrend) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {widgets.showExpenseSummary && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Monthly Expenditure (SAR)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Maintenance, fuel, and ownership outflows by month
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('expenses')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Open Ledger
                </button>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={expenseAnalytics.monthlySeries.slice(-8)}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="month" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#1E293B',
                        color: '#F8FAFC',
                        fontSize: 12,
                        borderRadius: 8,
                      }}
                    />
                    <Bar dataKey="maintenance" name="Maintenance" stackId="a" fill="#1D4ED8" radius={[0, 0, 0, 0]} />
                    <Bar dataKey="fuel" name="Fuel" stackId="a" fill="#0EA5E9" />
                    <Bar dataKey="ownership" name="Ownership" stackId="a" fill="#64748B" />
                    <Bar dataKey="other" name="Other" stackId="a" fill="#94A3B8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {widgets.showMileageTrend && (
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6">
              <div className="flex items-center justify-between mb-4">
                <div>
                  <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                    Actual vs. Predicted Odometer (km)
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Historical readings compared with forward projection curve
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('mileage')}
                  className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline"
                >
                  Mileage Engine
                </button>
              </div>
              <div className="h-60 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={mileageIntel.trendPoints}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#94A3B8' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0F172A',
                        borderColor: '#1E293B',
                        color: '#F8FAFC',
                        fontSize: 12,
                        borderRadius: 8,
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="predicted"
                      name="Predicted km"
                      stroke="#64748B"
                      strokeDasharray="4 4"
                      fill="rgba(100,116,139,0.1)"
                    />
                    <Area
                      type="monotone"
                      dataKey="actual"
                      name="Actual km"
                      stroke="#1D4ED8"
                      strokeWidth={2}
                      fill="rgba(29,78,216,0.14)"
                      connectNulls={false}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
