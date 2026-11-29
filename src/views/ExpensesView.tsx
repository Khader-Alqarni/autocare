import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Edit2, FileText, Search, Trash2 } from 'lucide-react';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseGroup,
  ServiceRecord,
  Vehicle,
} from '../domain/types';
import { computeExpenseAnalytics, getUnifiedExpenses } from '../domain/engines';
import { formatDate, formatKm, formatSar } from '../utils/formatters';
import { ConfirmDialog, EmptyState, FILTER_INPUT_CLS, INPUT_CLS, ModalShell } from '../components/UiPrimitives';

interface ExpensesViewProps {
  vehicles: Vehicle[];
  activeVehicle: Vehicle;
  allExpenses: Expense[];
  allServiceRecords: ServiceRecord[];
  upcomingForecast12m: number;
  ownershipMonths: number;
  totalKmDriven: number;
  onAddExpense: () => void;
  onEditExpense: (exp: Expense) => void;
  onDeleteExpense: (id: string) => Promise<void>;
}

const PIE_COLORS = ['#1D4ED8', '#0EA5E9', '#0F766E', '#64748B', '#D97706', '#DC2626', '#7C3AED'];

export function ExpensesView({
  vehicles,
  activeVehicle,
  allExpenses,
  allServiceRecords,
  upcomingForecast12m,
  ownershipMonths,
  totalKmDriven,
  onAddExpense,
  onEditExpense,
  onDeleteExpense,
}: ExpensesViewProps) {
  const [vehicleScope, setVehicleScope] = useState<string>(activeVehicle.id);
  const [groupFilter, setGroupFilter] = useState<'all' | ExpenseGroup>('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [chartTab, setChartTab] = useState<'monthly' | 'annual' | 'category' | 'trends'>('monthly');
  const [previewExp, setPreviewExp] = useState<Expense | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Expense | null>(null);

  // Sync default vehicleScope when active vehicle changes unless user picked "all"
  const effectiveScope = vehicleScope === 'all' ? 'all' : activeVehicle.id;

  const unified = useMemo(() => {
    const base = getUnifiedExpenses(effectiveScope, allExpenses, allServiceRecords);
    return base.filter((e) => {
      if (groupFilter !== 'all' && e.expenseGroup !== groupFilter) return false;
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        return (
          e.name.toLowerCase().includes(q) ||
          e.category.toLowerCase().includes(q) ||
          e.vendor.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [effectiveScope, allExpenses, allServiceRecords, groupFilter, dateFrom, dateTo, search]);

  const analytics = useMemo(
    () =>
      computeExpenseAnalytics(
        unified,
        upcomingForecast12m,
        ownershipMonths,
        totalKmDriven
      ),
    [unified, upcomingForecast12m, ownershipMonths, totalKmDriven]
  );

  const vehicleNameById = useMemo(
    () => new Map(vehicles.map((v) => [v.id, `${v.modelYear} ${v.make} ${v.model}`])),
    [vehicles]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Vehicle Expenses & Financial Dashboard
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Complete SAR ledger covering maintenance, repairs, fuel, operating, ownership, and custom categories with zero double-counting.
        </p>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Total Lifetime Spend</div>
          <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
            {formatSar(analytics.totalLifetimeExpenditure)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            {formatSar(analytics.avgMonthlyExpenditure)}/mo · {formatSar(analytics.avgAnnualExpenditure)}/yr
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Maintenance & Repairs</div>
          <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
            {formatSar(analytics.totalMaintenanceExpenditure)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            Unexpected repairs: {formatSar(analytics.totalRepairExpenditure)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Fuel & Ownership</div>
          <div className="font-mono tabular-nums text-xl font-bold text-slate-900 dark:text-white mt-1">
            {formatSar(analytics.totalFuelExpenditure)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            Ownership: {formatSar(analytics.totalOwnershipExpenditure)}
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4">
          <div className="text-xs text-slate-500 dark:text-slate-400">Predicted Next-Year Spend</div>
          <div className="font-mono tabular-nums text-xl font-bold text-blue-700 dark:text-blue-400 mt-1">
            {formatSar(analytics.predictedNextYearExpenditure)}
          </div>
          <div className="text-[11px] text-slate-400 mt-1 font-mono tabular-nums">
            {formatSar(analytics.costPer1000Km)} / 1,000 km · Top: {analytics.highestCategory?.name ?? '—'}
          </div>
        </div>
      </div>

      {/* Interactive Financial Charts Panel */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Expense Analytics Visualizations
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Switch between monthly actual vs. average baseline, annual totals, category share, and fuel/maintenance trends.
            </p>
          </div>
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            {(
              [
                ['monthly', 'Monthly'],
                ['annual', 'Annual'],
                ['category', 'By Category'],
                ['trends', 'Fuel & Maint.'],
              ] as Array<[typeof chartTab, string]>
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setChartTab(k)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  chartTab === k
                    ? 'bg-white dark:bg-[#131A26] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="h-72 w-full">
          {chartTab === 'monthly' && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.monthlySeries}>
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
                <Bar dataKey="total" name="Actual Monthly (SAR)" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
                <Bar dataKey="estimated" name="Monthly Avg Baseline (SAR)" fill="#94A3B8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {chartTab === 'annual' && (
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.annualSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="year" tick={{ fontSize: 11, fill: '#94A3B8' }} />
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
                <Bar dataKey="maintenance" name="Maintenance" stackId="y" fill="#1D4ED8" />
                <Bar dataKey="fuel" name="Fuel" stackId="y" fill="#0EA5E9" />
                <Bar dataKey="ownership" name="Ownership" stackId="y" fill="#64748B" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}

          {chartTab === 'category' && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6 h-full items-center">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={analytics.byCategory.slice(0, 7)}
                    dataKey="amount"
                    nameKey="category"
                    cx="50%"
                    cy="50%"
                    innerRadius={56}
                    outerRadius={94}
                    paddingAngle={2}
                  >
                    {analytics.byCategory.slice(0, 7).map((_, idx) => (
                      <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#0F172A',
                      borderColor: '#1E293B',
                      color: '#F8FAFC',
                      fontSize: 12,
                      borderRadius: 8,
                    }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 overflow-y-auto max-h-64 pr-2">
                {analytics.byCategory.map((c, idx) => (
                  <div key={c.category} className="flex items-center justify-between text-xs py-1 border-b border-slate-100 dark:border-slate-800/60">
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                      />
                      <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {c.category}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white shrink-0">
                      {formatSar(c.amount)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {chartTab === 'trends' && (
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={analytics.monthlySeries}>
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
                <Line type="monotone" dataKey="fuel" name="Fuel Trend (SAR)" stroke="#0EA5E9" strokeWidth={2} dot={{ r: 3 }} />
                <Line type="monotone" dataKey="maintenance" name="Maintenance Trend (SAR)" stroke="#1D4ED8" strokeWidth={2} dot={{ r: 3 }} />
              </LineChart>
            </ResponsiveContainer>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-3.5 flex flex-wrap items-center gap-2.5">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search expenses"
            placeholder="Search vendor, expense, category..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${INPUT_CLS} pl-9 py-1.5 text-xs`}
          />
        </div>
        <select
          aria-label="Filter by vehicle scope"
          value={effectiveScope}
          onChange={(e) => setVehicleScope(e.target.value)}
          className={FILTER_INPUT_CLS}
        >
          <option value={activeVehicle.id}>Active Vehicle Only</option>
          <option value="all">All Vehicles ({vehicles.length})</option>
        </select>
        <select
          aria-label="Filter by expense group"
          value={groupFilter}
          onChange={(e) => setGroupFilter(e.target.value as 'all' | ExpenseGroup)}
          className={FILTER_INPUT_CLS}
        >
          <option value="all">All Expense Groups</option>
          {(Object.keys(EXPENSE_CATEGORIES) as ExpenseGroup[]).map((g) => (
            <option key={g} value={g}>{g}</option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Filter from date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          className={FILTER_INPUT_CLS}
        />
        <input
          type="date"
          aria-label="Filter to date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          className={FILTER_INPUT_CLS}
        />
      </div>

      {/* Expense Ledger Table */}
      {unified.length === 0 ? (
        <EmptyState
          title="No Expenses Recorded for Current Filter"
          description="Add fuel fill-ups, insurance renewals, detailing, repairs, or clear active date filters."
          actionLabel="Record First Expense"
          onAction={onAddExpense}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Expense & Category</th>
                {effectiveScope === 'all' && <th className="px-5 py-3">Vehicle</th>}
                <th className="px-5 py-3">Vendor / Payment</th>
                <th className="px-5 py-3 text-right">Odometer</th>
                <th className="px-5 py-3 text-right">Amount (SAR)</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {unified.map((exp) => (
                <tr key={exp.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3.5 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatDate(exp.date)}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-slate-900 dark:text-white">{exp.name}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {exp.expenseGroup} · {exp.category}
                      {exp.isRecurring ? ` · Recurring (${exp.recurrenceIntervalMonths}m)` : ''}
                      {exp.serviceRecordId ? ' · Linked to Service Log' : ''}
                    </div>
                  </td>
                  {effectiveScope === 'all' && (
                    <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                      {vehicleNameById.get(exp.vehicleId) || '—'}
                    </td>
                  )}
                  <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                    <div>{exp.vendor || '—'}</div>
                    <div className="text-[11px] text-slate-400">{exp.paymentMethod}</div>
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatKm(exp.odometer)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {formatSar(exp.amount)}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {exp.attachmentData && (
                        <button
                          type="button"
                          onClick={() => setPreviewExp(exp)}
                          aria-label={`View receipt for ${exp.name}`}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      )}
                      {!exp.id.startsWith('sr-exp-') && (
                        <>
                          <button
                            type="button"
                            onClick={() => onEditExpense(exp)}
                            aria-label={`Edit expense ${exp.name}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDelete(exp)}
                            aria-label={`Delete expense ${exp.name}`}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <ModalShell
        open={Boolean(previewExp)}
        title={previewExp?.attachmentName || 'Receipt Attachment'}
        onClose={() => setPreviewExp(null)}
      >
        {previewExp?.attachmentData?.startsWith('data:image/') ? (
          <img src={previewExp.attachmentData} alt={previewExp.name} className="w-full rounded-lg" />
        ) : previewExp?.attachmentData ? (
          <a
            href={previewExp.attachmentData}
            download={previewExp.attachmentName || 'receipt.pdf'}
            className="inline-flex px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium"
          >
            Download Receipt PDF
          </a>
        ) : null}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Expense Record"
        message={confirmDelete ? `Delete "${confirmDelete.name}" (${formatSar(confirmDelete.amount)})?` : ''}
        confirmLabel="Delete Expense"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await onDeleteExpense(confirmDelete.id);
            setConfirmDelete(null);
          }
        }}
      />
    </div>
  );
}
