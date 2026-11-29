import React, { useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import {
  ActualVsPredictedAnalytics,
  Expense,
  ExpenseGroup,
  HealthScoreBreakdown,
  MileageIntelligence,
  SmartRecommendation,
  Vehicle,
} from '../domain/types';
import { computeTcoAnalytics } from '../domain/engines';
import { formatDate, formatSar } from '../utils/formatters';

interface VehicleHealthViewProps {
  vehicle: Vehicle;
  unifiedExpenses: Expense[];
  mileageIntel: MileageIntelligence;
  healthScore: HealthScoreBreakdown;
  recommendations: SmartRecommendation[];
  actualVsPredicted: ActualVsPredictedAnalytics;
}

const ALL_GROUPS: ExpenseGroup[] = [
  'Maintenance & Repairs',
  'Operating Expenses',
  'Ownership Expenses',
  'Other Expenses',
];

export function VehicleHealthView({
  vehicle,
  unifiedExpenses,
  mileageIntel,
  healthScore,
  recommendations,
  actualVsPredicted,
}: VehicleHealthViewProps) {
  const [selectedGroups, setSelectedGroups] = useState<ExpenseGroup[]>([
    'Maintenance & Repairs',
    'Operating Expenses',
    'Ownership Expenses',
  ]);
  const [includePurchase, setIncludePurchase] = useState(false);
  const [includeDepreciation, setIncludeDepreciation] = useState(true);

  const toggleGroup = (g: ExpenseGroup) => {
    setSelectedGroups((prev) =>
      prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]
    );
  };

  const tco = useMemo(
    () =>
      computeTcoAnalytics(
        vehicle,
        unifiedExpenses,
        mileageIntel,
        selectedGroups,
        includePurchase,
        includeDepreciation
      ),
    [vehicle, unifiedExpenses, mileageIntel, selectedGroups, includePurchase, includeDepreciation]
  );

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Vehicle Health, TCO & Predictive Accuracy
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Transparent maintenance health scoring, total cost of ownership separation, smart recommendations, and actual-vs-predicted verification.
        </p>
      </div>

      {/* Row 1: Maintenance Health Score + Smart Recommendations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Maintenance Health Score
              </h3>
              <span className="font-mono text-xs font-semibold text-slate-500 dark:text-slate-400">
                0–100 Scale
              </span>
            </div>

            <div className="mt-4 flex items-baseline gap-3">
              <span className="font-mono tabular-nums text-5xl font-bold text-slate-900 dark:text-white">
                {healthScore.score}
              </span>
              <span className="text-sm text-slate-400 font-mono">/ 100</span>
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

            <div className="mt-5 divide-y divide-slate-100 dark:divide-slate-800">
              {healthScore.factors.map((f, idx) => (
                <div key={idx} className="py-2.5 flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-white">
                      {f.label}
                    </div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {f.detail}
                    </div>
                  </div>
                  <span
                    className={`font-mono tabular-nums text-xs font-semibold shrink-0 ${
                      f.impact < 0
                        ? 'text-red-600 dark:text-red-400'
                        : 'text-emerald-600 dark:text-emerald-400'
                    }`}
                  >
                    {f.impact === 0 ? '0 pts' : `${f.impact} pts`}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-5 p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-[11px] text-slate-600 dark:text-slate-400 leading-relaxed">
            {healthScore.disclaimer}
          </div>
        </section>

        <section className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Smart Maintenance Recommendations ({recommendations.length})
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Analyzes due intervals, repeated repairs, cost spikes, and manufacturer vs. user-defined schedules.
              </p>
            </div>
          </div>

          {recommendations.length === 0 ? (
            <div className="py-10 text-center text-sm text-emerald-700 dark:text-emerald-400 flex flex-col items-center gap-2">
              <CheckCircle2 className="w-6 h-6" />
              <span>No urgent anomalies or overdue schedules detected.</span>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recommendations.map((rec) => (
                <div key={rec.id} className="py-3.5 flex items-start gap-3">
                  {rec.severity === 'urgent' ? (
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
                  ) : rec.severity === 'warning' ? (
                    <AlertCircle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                  ) : (
                    <Info className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-white">
                      {rec.title}
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                      {rec.description}
                    </p>
                    <div className="text-[11px] text-slate-400 mt-1">
                      Source: {rec.sourceType === 'manufacturer' ? 'Manufacturer Schedule' : rec.sourceType === 'user' ? 'User-Defined Schedule' : 'Historical Pattern Analytics'}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Row 2: Total Cost of Ownership (TCO) & Interactive Cost Per KM */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-slate-900 dark:text-white">
              Total Cost of Ownership (TCO) & Cost Per Kilometer
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cash expenditures are reported separately from estimated non-cash depreciation ({vehicle.estimatedAnnualDepreciationPct}%/year model).
            </p>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-500 dark:text-slate-400">Selected Cost Per Kilometer</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-blue-700 dark:text-blue-400">
              {tco.costPerKm.toFixed(2)} SAR / km
            </div>
            <div className="text-[11px] text-slate-400 font-mono tabular-nums">
              {formatSar(tco.selectedCategoriesTotal)} ÷ {tco.totalKmDriven.toLocaleString()} km driven
            </div>
          </div>
        </div>

        {/* Category toggles for Cost Per KM */}
        <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
          <div className="text-xs font-semibold text-slate-800 dark:text-slate-200 mb-2.5">
            Select Categories Included in Cost-Per-Kilometer Calculation:
          </div>
          <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
            {ALL_GROUPS.map((grp) => (
              <label key={grp} className="inline-flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={selectedGroups.includes(grp)}
                  onChange={() => toggleGroup(grp)}
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>{grp}</span>
              </label>
            ))}
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includeDepreciation}
                onChange={(e) => setIncludeDepreciation(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>Estimated Depreciation (Non-Cash)</span>
            </label>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input
                type="checkbox"
                checked={includePurchase}
                onChange={(e) => setIncludePurchase(e.target.checked)}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>Full Purchase Price</span>
            </label>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Cash Outlay (w/ Purchase)</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white mt-1">
              {formatSar(tco.totalCashOutlayWithPurchase)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
              Purchase: {formatSar(tco.purchasePrice)}
            </div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Cash Operating & Ownership</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white mt-1">
              {formatSar(tco.totalCashExpenditureExcludingPurchase)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
              Maint: {formatSar(tco.cashMaintenanceAndRepairs)} · Op: {formatSar(tco.cashOperatingExpenses)}
            </div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Est. Non-Cash Depreciation</div>
            <div className="font-mono tabular-nums text-lg font-bold text-amber-700 dark:text-amber-400 mt-1">
              {formatSar(tco.estimatedDepreciationNonCash)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              Economic TCO (Cash + Depr): {formatSar(tco.totalCostOfOwnershipWithDepreciation)}
            </div>
          </div>
          <div className="p-4 rounded-lg border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500 dark:text-slate-400">Monthly / Annual Cash Cost</div>
            <div className="font-mono tabular-nums text-lg font-bold text-slate-900 dark:text-white mt-1">
              {formatSar(tco.monthlyOwnershipCost)} / mo
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5 font-mono tabular-nums">
              {formatSar(tco.annualOwnershipCost)} / year
            </div>
          </div>
        </div>
      </section>

      {/* Row 3: Actual vs Predicted Analytics */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Actual vs. Predicted Forecasting Accuracy
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Measures variance between estimated costs, predicted dates, and actual recorded service performance.
            </p>
          </div>
          <div className="flex items-center gap-5 text-xs font-mono tabular-nums">
            <div>
              <span className="text-slate-400">Mileage: </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {actualVsPredicted.mileageAccuracyPct !== null ? `${actualVsPredicted.mileageAccuracyPct}%` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Cost: </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {actualVsPredicted.costAccuracyPct !== null ? `${actualVsPredicted.costAccuracyPct}%` : '—'}
              </span>
            </div>
            <div>
              <span className="text-slate-400">Date: </span>
              <span className="font-semibold text-slate-900 dark:text-white">
                {actualVsPredicted.dateAccuracyPct !== null ? `${actualVsPredicted.dateAccuracyPct}%` : '—'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-1.5 text-xs text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-slate-900/50 p-4 rounded-lg border border-slate-200 dark:border-slate-800">
          <div className="font-semibold text-slate-900 dark:text-white">Calibration Insights</div>
          {actualVsPredicted.assumptionAdvice.map((tip, i) => (
            <p key={i}>• {tip}</p>
          ))}
        </div>

        {actualVsPredicted.costComparisons.length > 0 && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                  <th className="py-2.5 pr-4">Service</th>
                  <th className="py-2.5 pr-4">Date</th>
                  <th className="py-2.5 pr-4 text-right">Estimated</th>
                  <th className="py-2.5 pr-4 text-right">Actual</th>
                  <th className="py-2.5 text-right">Variance</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {actualVsPredicted.costComparisons.map((c) => (
                  <tr key={c.id}>
                    <td className="py-2.5 pr-4 font-medium text-slate-900 dark:text-white">{c.name}</td>
                    <td className="py-2.5 pr-4 font-mono tabular-nums text-slate-500">{formatDate(c.date)}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums">{formatSar(c.estimated)}</td>
                    <td className="py-2.5 pr-4 text-right font-mono tabular-nums font-semibold">{formatSar(c.actual)}</td>
                    <td
                      className={`py-2.5 text-right font-mono tabular-nums font-semibold ${
                        c.variance > 0
                          ? 'text-red-600 dark:text-red-400'
                          : 'text-emerald-600 dark:text-emerald-400'
                      }`}
                    >
                      {c.variance > 0 ? '+' : ''}
                      {formatSar(c.variance)} ({c.variancePct > 0 ? '+' : ''}
                      {c.variancePct}%)
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
