import React, { useState } from 'react';
import { ShieldCheck, Sparkles, WifiOff } from 'lucide-react';
import {
  ExpenseAnalytics,
  ForecastHorizonSummary,
  HealthScoreBreakdown,
  MaintenanceProgress,
  MileageIntelligence,
  SmartRecommendation,
  TcoAnalytics,
  Vehicle,
} from '../domain/types';
import { api } from '../api/client';
import { formatKm, formatSar } from '../utils/formatters';

interface AiInsightsViewProps {
  aiEnabled: boolean;
  onToggleAi: (enabled: boolean) => Promise<void>;
  vehicle: Vehicle;
  mileageIntel: MileageIntelligence;
  progressList: MaintenanceProgress[];
  forecast: ForecastHorizonSummary;
  expenseAnalytics: ExpenseAnalytics;
  tco: TcoAnalytics;
  healthScore: HealthScoreBreakdown;
  recommendations: SmartRecommendation[];
}

type ReportType =
  | 'comprehensive'
  | 'maintenance_summary'
  | 'expense_summary'
  | 'cost_saving'
  | 'mileage_trend'
  | 'ownership_forecast';

const REPORT_OPTIONS: Array<{ id: ReportType; label: string; desc: string }> = [
  { id: 'comprehensive', label: 'Full Executive Briefing', desc: 'Combined maintenance, spend, mileage & risk review.' },
  { id: 'maintenance_summary', label: 'Maintenance Summary', desc: 'Upcoming obligations, overdue risks & workshop focus.' },
  { id: 'expense_summary', label: 'Monthly Expense Review', desc: 'Category concentration, fuel spend & monthly burn.' },
  { id: 'cost_saving', label: 'Cost-Saving Observations', desc: 'Identify elevated workshop costs & optimization areas.' },
  { id: 'mileage_trend', label: 'Mileage Trend Analysis', desc: 'Driving pace shifts & projected 10-year utilization.' },
  { id: 'ownership_forecast', label: 'Ownership Cost Forecast', desc: 'Next-year SAR cash budget & TCO projection.' },
];

export function AiInsightsView({
  aiEnabled,
  onToggleAi,
  vehicle,
  mileageIntel,
  progressList,
  forecast,
  expenseAnalytics,
  tco,
  healthScore,
  recommendations,
}: AiInsightsViewProps) {
  const [selectedType, setSelectedType] = useState<ReportType>('comprehensive');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [aiReport, setAiReport] = useState<{
    generatedAt: string;
    model: string;
    headline: string;
    executiveSummary: string;
    sections: Array<{ title: string; highlights: string[]; actionableNote: string }>;
    disclaimer: string;
  } | null>(null);

  const handleGenerate = async () => {
    setError(null);
    setLoading(true);
    try {
      const snapshot = {
        vehicle: `${vehicle.modelYear} ${vehicle.make} ${vehicle.model} (${vehicle.trim})`,
        actualMileageKm: mileageIntel.currentActualMileage,
        estimatedMileageKm: mileageIntel.estimatedCurrentMileage,
        activeMonthlyKm: mileageIntel.activeMonthlyRateKm,
        recent3MonthMonthlyKm: mileageIntel.recent3MonthAvgMonthly,
        vehicleAge: mileageIntel.vehicleAgeLabel,
        healthScore: healthScore.score,
        overdueCount: progressList.filter((p) => p.status === 'overdue').length,
        upcomingMaintenance: forecast.items.slice(0, 8),
        forecastTotalsSar: {
          next30Days: forecast.next30Days,
          next3Months: forecast.next3Months,
          next6Months: forecast.next6Months,
          next12Months: forecast.next12Months,
        },
        expensesSar: {
          lifetime: expenseAnalytics.totalLifetimeExpenditure,
          avgMonthly: expenseAnalytics.avgMonthlyExpenditure,
          maintenance: expenseAnalytics.totalMaintenanceExpenditure,
          fuel: expenseAnalytics.totalFuelExpenditure,
          ownership: expenseAnalytics.totalOwnershipExpenditure,
          topCategory: expenseAnalytics.highestCategory,
          costPerKm: tco.costPerKm,
          estimatedDepreciationNonCash: tco.estimatedDepreciationNonCash,
        },
        localAlerts: recommendations.map((r) => r.title),
      };
      const result = await api.generateAiInsights(selectedType, snapshot);
      setAiReport(result);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            AI-Assisted Vehicle Insights
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Optional read-only analytical intelligence over your locally stored SQLite vehicle data. Core features run 100% offline.
          </p>
        </div>

        <label className="inline-flex items-center gap-2.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26] text-xs font-medium cursor-pointer">
          <input
            type="checkbox"
            checked={aiEnabled}
            onChange={(e) => onToggleAi(e.target.checked)}
            className="rounded border-slate-300 text-blue-700"
          />
          <span>{aiEnabled ? 'AI Assistant Enabled' : 'Offline Mode (AI Disabled)'}</span>
        </label>
      </div>

      {/* Read-Only Safety Guarantee */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
        <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
          <span className="font-semibold text-slate-900 dark:text-white">Strict Read-Only Safeguard:</span>{' '}
          AI analysis never alters maintenance records, schedules, odometer entries, or financial figures automatically. Every observation is advisory for your manual review.
        </div>
      </div>

      {/* Always-On Offline Local Analytical Engine */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-4">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Local Offline Diagnostic Summary (Always Available)
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Computed deterministically on your device with zero internet connection required.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-white">Maintenance Outlook</div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {progressList.filter((p) => p.status === 'overdue').length} overdue and{' '}
              {progressList.filter((p) => p.status === 'due_soon').length} due-soon item(s). Next 12-month maintenance cash requirement is{' '}
              <span className="font-mono font-semibold">{formatSar(forecast.next12Months)}</span>.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-white">Spending Concentration</div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Lifetime expenditure is{' '}
              <span className="font-mono font-semibold">{formatSar(expenseAnalytics.totalLifetimeExpenditure)}</span>{' '}
              ({formatSar(expenseAnalytics.avgMonthlyExpenditure)}/mo). Highest category:{' '}
              <span className="font-semibold">{expenseAnalytics.highestCategory?.name ?? 'N/A'}</span>.
            </p>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 space-y-1.5">
            <div className="font-semibold text-slate-900 dark:text-white">Driving Pace & Utilization</div>
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              Active pace is{' '}
              <span className="font-mono font-semibold">
                {Math.round(mileageIntel.activeMonthlyRateKm).toLocaleString()} km/mo
              </span>{' '}
              (est. odometer {formatKm(mileageIntel.estimatedCurrentMileage)}). Projected 10-year lifetime distance:{' '}
              <span className="font-mono font-semibold">
                {formatKm(mileageIntel.estimatedLifetimeMileageAt10Yrs)}
              </span>.
            </p>
          </div>
        </div>
      </section>

      {/* Optional AI Report Generator */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              On-Demand AI Briefing Generator
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Select a report focus and synthesize deep recommendations from your local vehicle dataset.
            </p>
          </div>
          <button
            type="button"
            disabled={!aiEnabled || loading}
            onClick={handleGenerate}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>{loading ? 'Analyzing Vehicle Data...' : 'Generate AI Briefing'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {REPORT_OPTIONS.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSelectedType(opt.id)}
              className={`text-left p-3.5 rounded-lg border transition-colors ${
                selectedType === opt.id
                  ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30 dark:border-blue-500'
                  : 'border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
              }`}
            >
              <div className="text-xs font-semibold text-slate-900 dark:text-white">{opt.label}</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.desc}</div>
            </button>
          ))}
        </div>

        {!aiEnabled && (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-400">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>
              Offline Mode is active. Enable the AI Assistant toggle above whenever you want cloud-assisted narrative briefings.
            </span>
          </div>
        )}

        {error && (
          <div className="p-4 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            {error}
          </div>
        )}

        {aiReport && (
          <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-5">
            <div>
              <h4 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                {aiReport.headline}
              </h4>
              <p className="text-sm text-slate-600 dark:text-slate-300 mt-1.5 leading-relaxed">
                {aiReport.executiveSummary}
              </p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {aiReport.sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-2"
                >
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {sec.title}
                  </div>
                  <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 list-disc pl-4">
                    {sec.highlights.map((h, i) => (
                      <li key={i}>{h}</li>
                    ))}
                  </ul>
                  <div className="pt-2 border-t border-slate-200/70 dark:border-slate-800 text-xs font-medium text-blue-700 dark:text-blue-400">
                    Next step: {sec.actionableNote}
                  </div>
                </div>
              ))}
            </div>
            <p className="text-[11px] text-slate-400">{aiReport.disclaimer}</p>
          </div>
        )}
      </section>
    </div>
  );
}
