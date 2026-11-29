import React, { useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ForecastHorizonSummary, ForecastMethod, MaintenanceItem, MaintenanceProgress } from '../domain/types';
import { formatKm, formatMonthYear, formatSar, statusColorClasses } from '../utils/formatters';
import { INPUT_CLS } from '../components/UiPrimitives';

interface CostForecastViewProps {
  forecastMethod: ForecastMethod;
  progressList: MaintenanceProgress[];
  forecast: ForecastHorizonSummary;
  onChangeForecastMethod: (method: ForecastMethod) => Promise<void>;
  onUpdateItemCosts: (id: string, patch: Partial<MaintenanceItem>) => Promise<void>;
}

const METHODS: Array<{ id: ForecastMethod; title: string; desc: string }> = [
  {
    id: 'manual',
    title: 'Manual Expected Cost',
    desc: 'Uses your configured expected parts + labor + additional SAR baseline.',
  },
  {
    id: 'historical_avg',
    title: 'Historical Average',
    desc: 'Averages all completed historical actual costs recorded for each item.',
  },
  {
    id: 'most_recent',
    title: 'Most Recent Actual',
    desc: 'Projects using the latest workshop invoice amount paid for that service.',
  },
  {
    id: 'weighted_avg',
    title: 'Weighted Historical Avg',
    desc: 'Weights recent actual costs more heavily to reflect current inflation.',
  },
];

export function CostForecastView({
  forecastMethod,
  progressList,
  forecast,
  onChangeForecastMethod,
  onUpdateItemCosts,
}: CostForecastViewProps) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [partsVal, setPartsVal] = useState('');
  const [laborVal, setLaborVal] = useState('');
  const [addVal, setAddVal] = useState('');
  const [overrideVal, setOverrideVal] = useState('');

  const startEdit = (item: MaintenanceItem) => {
    setEditingId(item.id);
    setPartsVal(String(item.expectedPartsCost));
    setLaborVal(String(item.expectedLaborCost));
    setAddVal(String(item.expectedAdditionalCost));
    setOverrideVal(item.upcomingOverrideCost !== null ? String(item.upcomingOverrideCost) : '');
  };

  const commitEdit = async (id: string) => {
    await onUpdateItemCosts(id, {
      expectedPartsCost: Math.max(0, Number(partsVal || 0)),
      expectedLaborCost: Math.max(0, Number(laborVal || 0)),
      expectedAdditionalCost: Math.max(0, Number(addVal || 0)),
      upcomingOverrideCost: overrideVal.trim() !== '' ? Math.max(0, Number(overrideVal)) : null,
    });
    setEditingId(null);
  };

  const chartData = [
    { window: '30 Days', amount: forecast.next30Days },
    { window: '3 Months', amount: forecast.next3Months },
    { window: '6 Months', amount: forecast.next6Months },
    { window: '12 Months', amount: forecast.next12Months },
    { window: 'All Scheduled', amount: forecast.totalUpcoming },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Maintenance Cost Estimation & Financial Forecast
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Configure expected parts and labor costs, choose your forecasting model, or apply one-time upcoming service overrides without modifying defaults.
        </p>
      </div>

      {/* Forecasting Method Selector */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {METHODS.map((m) => {
          const active = m.id === forecastMethod;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onChangeForecastMethod(m.id)}
              className={`text-left rounded-xl border p-4 transition-colors ${
                active
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-500'
                  : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{m.title}</div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                {m.desc}
              </p>
            </button>
          );
        })}
      </div>

      {/* Horizon Totals Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
        {[
          ['Next 30 Days', forecast.next30Days],
          ['Next 3 Months', forecast.next3Months],
          ['Next 6 Months', forecast.next6Months],
          ['Next 12 Months', forecast.next12Months],
          ['Total Upcoming', forecast.totalUpcoming],
        ].map(([label, val]) => (
          <div
            key={String(label)}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4"
          >
            <div className="text-xs text-slate-500 dark:text-slate-400">{label}</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white mt-1">
              {formatSar(Number(val))}
            </div>
          </div>
        ))}
      </div>

      {/* Forecast Chart + Upcoming Schedule Table */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Cumulative Cash Obligation Forecast (SAR)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Completed services automatically switch to actual cost and never double-count.
          </p>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                <XAxis dataKey="window" tick={{ fontSize: 11, fill: '#94A3B8' }} />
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
                <Bar dataKey="amount" name="Estimated Cost (SAR)" fill="#1D4ED8" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Upcoming Maintenance Financial Schedule
            </h3>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="px-5 py-3">Maintenance</th>
                  <th className="px-5 py-3">Expected Date</th>
                  <th className="px-5 py-3 text-right">Target KM</th>
                  <th className="px-5 py-3 text-right">Estimated Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
                {forecast.items.map((fi) => {
                  const st = statusColorClasses(fi.status);
                  return (
                    <tr key={fi.itemId}>
                      <td className="px-5 py-3">
                        <div className="font-medium text-slate-900 dark:text-white">{fi.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400">
                          {fi.forecastSourceLabel} · <span className={st.text}>{fi.status.replace('_', ' ')}</span>
                        </div>
                      </td>
                      <td className="px-5 py-3 text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {formatMonthYear(fi.expectedDate)}
                      </td>
                      <td className="px-5 py-3 text-right text-xs font-mono tabular-nums text-slate-600 dark:text-slate-400 whitespace-nowrap">
                        {formatKm(fi.expectedMileage)}
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                        {formatSar(fi.estimatedCost)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Per-Item Cost Configuration Matrix */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Per-Item Cost Baselines, Historical Stats & Overrides
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            All SAR values are editable. Setting a Next Override adjusts only the upcoming visit without changing your default expected cost.
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Maintenance Item</th>
                <th className="px-5 py-3 text-right">Expected (Parts / Labor / Add)</th>
                <th className="px-5 py-3 text-right">Hist. Avg / Recent</th>
                <th className="px-5 py-3 text-right">Min – Max</th>
                <th className="px-5 py-3 text-right">Active Forecast</th>
                <th className="px-5 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {progressList.map((p) => {
                const isEditing = editingId === p.item.id;
                return (
                  <tr key={p.item.id}>
                    <td className="px-5 py-3.5">
                      <div className="font-medium text-sm text-slate-900 dark:text-white">
                        {p.item.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {p.costStats.historicalCount} historical record(s)
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {isEditing ? (
                        <div className="flex items-center justify-end gap-1.5">
                          <input
                            type="number"
                            aria-label="Expected parts cost"
                            value={partsVal}
                            onChange={(e) => setPartsVal(e.target.value)}
                            className={`${INPUT_CLS} w-20 py-1 px-2 text-xs font-mono`}
                          />
                          <input
                            type="number"
                            aria-label="Expected labor cost"
                            value={laborVal}
                            onChange={(e) => setLaborVal(e.target.value)}
                            className={`${INPUT_CLS} w-20 py-1 px-2 text-xs font-mono`}
                          />
                          <input
                            type="number"
                            aria-label="Expected additional cost"
                            value={addVal}
                            onChange={(e) => setAddVal(e.target.value)}
                            className={`${INPUT_CLS} w-16 py-1 px-2 text-xs font-mono`}
                          />
                        </div>
                      ) : (
                        <div>
                          <div className="font-semibold text-slate-900 dark:text-white">
                            {formatSar(p.costStats.expectedTotal)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.item.expectedPartsCost} / {p.item.expectedLaborCost} / {p.item.expectedAdditionalCost}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      <div>Avg: {formatSar(p.costStats.historicalAvg)}</div>
                      <div className="text-[11px] text-slate-400">
                        Last: {formatSar(p.costStats.mostRecentActual)}
                      </div>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-slate-500 dark:text-slate-400">
                      {p.costStats.minRecorded !== null
                        ? `${p.costStats.minRecorded} – ${p.costStats.maxRecorded} SAR`
                        : '—'}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          aria-label="One-time upcoming override cost"
                          placeholder="Override SAR"
                          value={overrideVal}
                          onChange={(e) => setOverrideVal(e.target.value)}
                          className={`${INPUT_CLS} w-28 py-1 px-2 text-xs font-mono ml-auto`}
                        />
                      ) : (
                        <div>
                          <div className="font-semibold text-blue-700 dark:text-blue-400">
                            {formatSar(p.costStats.activeForecastCost)}
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {p.costStats.forecastSourceLabel}
                          </div>
                        </div>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => commitEdit(p.item.id)}
                            className="px-2.5 py-1 rounded-md bg-blue-700 text-white font-medium"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => startEdit(p.item)}
                          aria-label={`Configure cost for ${p.item.name}`}
                          className="px-2.5 py-1 rounded-md border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium"
                        >
                          Edit / Override
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
