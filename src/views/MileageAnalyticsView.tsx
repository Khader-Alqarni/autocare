import React, { useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { AlertTriangle, Trash2 } from 'lucide-react';
import {
  MileageIntelligence,
  MileagePredictionMode,
  OdometerReading,
  Vehicle,
} from '../domain/types';
import { formatDate, formatKm } from '../utils/formatters';
import { INPUT_CLS } from '../components/UiPrimitives';

interface MileageAnalyticsViewProps {
  vehicle: Vehicle;
  mileageIntel: MileageIntelligence;
  readings: OdometerReading[];
  onAddReading: () => void;
  onDeleteReading: (id: string) => Promise<void>;
  onUpdateMileageConfig: (patch: Partial<Vehicle>) => Promise<void>;
}

export function MileageAnalyticsView({
  vehicle,
  mileageIntel,
  readings,
  onAddReading,
  onDeleteReading,
  onUpdateMileageConfig,
}: MileageAnalyticsViewProps) {
  const [manualRate, setManualRate] = useState(String(vehicle.manualMonthlyMileage));
  const [horizonMonths, setHorizonMonths] = useState(String(vehicle.customPredictionMonths || 12));

  const handleModeChange = async (mode: MileagePredictionMode) => {
    await onUpdateMileageConfig({ mileagePredictionMode: mode });
  };

  const handleSaveManual = async () => {
    await onUpdateMileageConfig({
      manualMonthlyMileage: Math.max(100, Number(manualRate || 1200)),
      customPredictionMonths: Math.max(3, Math.min(36, Number(horizonMonths || 12))),
    });
  };

  const sortedDesc = [...readings].sort(
    (a, b) => b.readingDate.localeCompare(a.readingDate) || b.mileage - a.mileage
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Mileage Intelligence & Vehicle Age
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Distinguishes actual verified odometer readings from estimated current mileage and powers all maintenance forecasts.
        </p>
      </div>

      {/* Anomaly Alert Banner */}
      {mileageIntel.anomalies.length > 0 && (
        <div className="rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div className="space-y-1 text-xs text-amber-900 dark:text-amber-200">
            <div className="font-semibold">
              Inconsistent Odometer Readings Detected ({mileageIntel.anomalies.length})
            </div>
            {mileageIntel.anomalies.map((a) => (
              <p key={a.readingId}>{a.message}</p>
            ))}
          </div>
        </div>
      )}

      {/* Actual vs Estimated Banner Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Actual Verified Odometer</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {formatKm(mileageIntel.currentActualMileage)}
          </div>
          <div className="text-xs text-slate-400 mt-1">
            Recorded {formatDate(mileageIntel.lastActualDate)}
          </div>
        </div>
        <div className="rounded-xl border border-blue-200 dark:border-blue-900/60 bg-blue-50/40 dark:bg-blue-950/20 p-5">
          <div className="text-xs text-blue-700 dark:text-blue-400 font-medium">
            Estimated Current Mileage
          </div>
          <div className="font-mono tabular-nums text-2xl font-bold text-blue-800 dark:text-blue-300 mt-1">
            {formatKm(mileageIntel.estimatedCurrentMileage)}
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
            +{mileageIntel.estimatedDeltaSinceLastActual.toLocaleString()} km estimated since last reading
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Active Driving Pace</div>
          <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white mt-1">
            {Math.round(mileageIntel.activeMonthlyRateKm).toLocaleString()} km/mo
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            {mileageIntel.avgDailyKm} km/day · {Math.round(mileageIntel.activeMonthlyRateKm * 12).toLocaleString()} km/yr
          </div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Vehicle Age & Ownership</div>
          <div className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
            {mileageIntel.vehicleAgeLabel}
          </div>
          <div className="text-xs text-slate-400 mt-1 font-mono tabular-nums">
            Owned {mileageIntel.ownershipMonths.toFixed(1)} mos · 10y Est.{' '}
            {formatKm(mileageIntel.estimatedLifetimeMileageAt10Yrs)}
          </div>
        </div>
      </div>

      {/* Prediction Controls & Rolling Averages */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Prediction Mode & Parameters
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Changing mode recalculates all upcoming maintenance dates immediately.
            </p>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            {(
              [
                ['automatic', 'Automatic Avg'],
                ['weighted', 'Weighted Recent'],
                ['manual', 'Manual Monthly'],
              ] as Array<[MileagePredictionMode, string]>
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => handleModeChange(m)}
                className={`flex-1 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                  vehicle.mileagePredictionMode === m
                    ? 'bg-white dark:bg-[#131A26] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="manual-km-input" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Manual Monthly KM
              </label>
              <input
                id="manual-km-input"
                type="number"
                min="100"
                value={manualRate}
                onChange={(e) => setManualRate(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor="horizon-months-input" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                Forecast Horizon (mos)
              </label>
              <input
                id="horizon-months-input"
                type="number"
                min="3"
                max="36"
                value={horizonMonths}
                onChange={(e) => setHorizonMonths(e.target.value)}
                className={`${INPUT_CLS} font-mono tabular-nums`}
              />
            </div>
          </div>

          <button
            type="button"
            onClick={handleSaveManual}
            className="w-full py-2 rounded-lg bg-slate-900 dark:bg-blue-700 hover:bg-slate-800 dark:hover:bg-blue-800 text-white text-xs font-medium transition-colors"
          >
            Apply Mileage Parameters
          </button>

          <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
            <div className="font-semibold text-slate-900 dark:text-white mb-2">
              Rolling Historical Averages
            </div>
            {[
              ['Recent 3-Month Avg', mileageIntel.recent3MonthAvgMonthly],
              ['Recent 6-Month Avg', mileageIntel.recent6MonthAvgMonthly],
              ['Recent 12-Month Avg', mileageIntel.recent12MonthAvgMonthly],
              ['Weighted Historical Avg', mileageIntel.weightedMonthlyKm],
              ['Overall Lifetime Monthly Avg', mileageIntel.avgMonthlyKm],
            ].map(([label, val]) => (
              <div key={String(label)} className="flex justify-between">
                <span className="text-slate-500 dark:text-slate-400">{label}</span>
                <span className="font-mono tabular-nums font-medium text-slate-900 dark:text-white">
                  {val !== null ? `${Math.round(Number(val)).toLocaleString()} km/mo` : 'Insufficient span'}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Actual vs Predicted Chart */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Historical & Projected Mileage Curve (Actual vs. Predicted)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 mb-4">
            Solid blue line tracks verified actual readings; dashed slate curve projects forward mileage.
          </p>
          <div className="h-80 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={mileageIntel.trendPoints}>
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
                <Line
                  type="monotone"
                  dataKey="predicted"
                  name="Predicted Odometer (km)"
                  stroke="#64748B"
                  strokeDasharray="5 5"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
                <Line
                  type="monotone"
                  dataKey="actual"
                  name="Actual Verified (km)"
                  stroke="#1D4ED8"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  connectNulls={false}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Chronological Odometer Log */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Chronological Odometer History ({sortedDesc.length} Readings)
          </h3>
          {mileageIntel.isModelYearApproximation && (
            <span className="text-xs text-amber-700 dark:text-amber-400">
              Note: Vehicle age approximated using Jan 1, {vehicle.modelYear}
            </span>
          )}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3 text-right">Actual Reading (km)</th>
                <th className="px-5 py-3">Source</th>
                <th className="px-5 py-3">Notes</th>
                <th className="px-5 py-3 text-right">Remove</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {sortedDesc.map((r) => (
                <tr key={r.id}>
                  <td className="px-5 py-3 font-mono tabular-nums text-slate-700 dark:text-slate-300">
                    {formatDate(r.readingDate)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatKm(r.mileage)}
                  </td>
                  <td className="px-5 py-3 capitalize text-slate-500 dark:text-slate-400">
                    {r.source}
                  </td>
                  <td className="px-5 py-3 text-slate-600 dark:text-slate-300">{r.notes || '—'}</td>
                  <td className="px-5 py-3 text-right">
                    <button
                      type="button"
                      disabled={sortedDesc.length <= 1}
                      onClick={() => onDeleteReading(r.id)}
                      aria-label={`Delete reading from ${r.readingDate}`}
                      className="p-1.5 rounded-lg text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
