import React, { useMemo, useState } from 'react';
import { Download, FileJson, FileSpreadsheet, FileText } from 'lucide-react';
import {
  ForecastMethod,
  FullAppState,
  Vehicle,
} from '../domain/types';
import {
  computeExpenseAnalytics,
  computeHealthScore,
  computeMaintenanceProgress,
  computeMileageIntelligence,
  computeTcoAnalytics,
  computeUpcomingForecast,
  getUnifiedExpenses,
} from '../domain/engines';
import {
  exportExcelWorkbook,
  exportExpensesCsv,
  exportFullJsonBackup,
  exportPdfReport,
} from '../utils/exporters';
import { formatDate, formatKm, formatSar, todayIso } from '../utils/formatters';
import { INPUT_CLS } from '../components/UiPrimitives';

interface ReportsViewProps {
  state: FullAppState;
  activeVehicle: Vehicle;
  forecastMethod: ForecastMethod;
}

export function ReportsView({ state, activeVehicle, forecastMethod }: ReportsViewProps) {
  const [selectedVehicleId, setSelectedVehicleId] = useState(activeVehicle.id);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const vehicle =
    state.vehicles.find((v) => v.id === selectedVehicleId) ?? activeVehicle;

  const bundle = useMemo(() => {
    const refDate = todayIso();
    const readings = state.odometerReadings.filter((r) => r.vehicleId === vehicle.id);
    const items = state.maintenanceItems.filter((m) => m.vehicleId === vehicle.id);
    const allSr = state.serviceRecords.filter((s) => s.vehicleId === vehicle.id);
    const filteredSr = allSr.filter((s) => {
      if (dateFrom && s.serviceDate < dateFrom) return false;
      if (dateTo && s.serviceDate > dateTo) return false;
      return true;
    });

    const unifiedAll = getUnifiedExpenses(vehicle.id, state.expenses, allSr);
    const filteredExp = unifiedAll.filter((e) => {
      if (dateFrom && e.date < dateFrom) return false;
      if (dateTo && e.date > dateTo) return false;
      return true;
    });

    const mileageIntel = computeMileageIntelligence(vehicle, readings, refDate);
    const progressList = items.map((item) =>
      computeMaintenanceProgress(item, vehicle, mileageIntel, allSr, forecastMethod, refDate)
    );
    const forecast = computeUpcomingForecast(progressList);
    const expenseAnalytics = computeExpenseAnalytics(
      filteredExp,
      forecast.next12Months,
      mileageIntel.ownershipMonths,
      mileageIntel.totalDrivenSincePurchase
    );
    const tco = computeTcoAnalytics(vehicle, filteredExp, mileageIntel, [
      'Maintenance & Repairs',
      'Operating Expenses',
      'Ownership Expenses',
      'Other Expenses',
    ]);
    const healthScore = computeHealthScore(progressList, allSr);

    return {
      vehicle,
      mileageIntel,
      progressList,
      serviceRecords: filteredSr,
      expenses: filteredExp,
      odometerReadings: readings,
      expenseAnalytics,
      tco,
      healthScore,
      forecast,
      dateFrom: dateFrom || undefined,
      dateTo: dateTo || undefined,
    };
  }, [state, vehicle, forecastMethod, dateFrom, dateTo]);

  const notify = (msg: string) => {
    setStatusMessage(msg);
    setTimeout(() => setStatusMessage(null), 4000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Executive Reports & Data Export
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Generate professional multi-section PDF dossiers, multi-sheet Excel workbooks, CSV ledgers, or complete JSON archives.
        </p>
      </div>

      {/* Filters & Export Controls */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="rep-veh" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              Target Vehicle
            </label>
            <select
              id="rep-veh"
              value={vehicle.id}
              onChange={(e) => setSelectedVehicleId(e.target.value)}
              className={INPUT_CLS}
            >
              {state.vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.modelYear} {v.make} {v.model} ({v.licensePlate || 'No Plate'})
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="rep-from" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              From Date (Optional)
            </label>
            <input
              id="rep-from"
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
          <div>
            <label htmlFor="rep-to" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5">
              To Date (Optional)
            </label>
            <input
              id="rep-to"
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              className={INPUT_CLS}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              exportPdfReport(bundle);
              notify('PDF executive report downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium whitespace-nowrap"
          >
            <FileText className="w-3.5 h-3.5" />
            <span>Download PDF Report</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportExcelWorkbook(bundle);
              notify('Multi-sheet Excel (.xlsx) workbook downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
          >
            <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            <span>Export Excel (.xlsx)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportExpensesCsv(bundle.vehicle, bundle.expenses);
              notify('Expense ledger CSV downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Export CSV</span>
          </button>
          <button
            type="button"
            onClick={() => {
              exportFullJsonBackup(state);
              notify('Full AutoCare JSON database archive downloaded.');
            }}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0B0F17] text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium whitespace-nowrap"
          >
            <FileJson className="w-3.5 h-3.5" />
            <span>Export Full JSON</span>
          </button>
          {statusMessage && (
            <span className="text-xs font-medium text-emerald-700 dark:text-emerald-400 ml-auto">
              {statusMessage}
            </span>
          )}
        </div>
      </div>

      {/* Live Report Preview Sheet */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-xs text-slate-400">Live Report Preview</div>
            <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mt-0.5">
              {vehicle.modelYear} {vehicle.make} {vehicle.model} {vehicle.trim}
            </h3>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono">
              VIN: {vehicle.vin || 'N/A'} · Plate: {vehicle.licensePlate || 'N/A'} · Range:{' '}
              {dateFrom || 'All Time'} → {dateTo || 'Present'}
            </div>
          </div>
          <div className="text-right">
            <div className="text-xs text-slate-400">Maintenance Health Score</div>
            <div className="font-mono tabular-nums text-2xl font-bold text-slate-900 dark:text-white">
              {bundle.healthScore.score}/100 ({bundle.healthScore.rating})
            </div>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div className="text-slate-400">Actual / Est. Odometer</div>
            <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatKm(bundle.mileageIntel.currentActualMileage)} /{' '}
              {formatKm(bundle.mileageIntel.estimatedCurrentMileage)}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div className="text-slate-400">Selected Period Spend</div>
            <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatSar(bundle.expenseAnalytics.totalLifetimeExpenditure)}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div className="text-slate-400">Cash TCO (w/ Purchase)</div>
            <div className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white mt-1">
              {formatSar(bundle.tco.totalCashOutlayWithPurchase)}
            </div>
          </div>
          <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50">
            <div className="text-slate-400">Next 12m Maint. Forecast</div>
            <div className="font-mono tabular-nums font-semibold text-blue-700 dark:text-blue-400 mt-1">
              {formatSar(bundle.forecast.next12Months)}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div>
            <h4 className="font-semibold text-slate-900 dark:text-white mb-2">
              Service Records Included ({bundle.serviceRecords.length})
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {bundle.serviceRecords.slice(0, 5).map((r) => (
                <div key={r.id} className="py-2 flex justify-between gap-2">
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {formatDate(r.serviceDate)} · {r.maintenanceName}
                  </span>
                  <span className="font-mono tabular-nums font-medium shrink-0">
                    {formatSar(r.totalCost)}
                  </span>
                </div>
              ))}
              {bundle.serviceRecords.length === 0 && (
                <div className="py-3 text-slate-400">No service records in selected range.</div>
              )}
            </div>
          </div>

          <div>
            <h4 className="font-semibold text-slate-900 dark:text-white mb-2">
              Expense Breakdown ({bundle.expenseAnalytics.byCategory.length} Categories)
            </h4>
            <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-200 dark:border-slate-800">
              {bundle.expenseAnalytics.byCategory.slice(0, 5).map((c) => (
                <div key={c.category} className="py-2 flex justify-between gap-2">
                  <span className="truncate text-slate-700 dark:text-slate-300">
                    {c.category} ({c.count})
                  </span>
                  <span className="font-mono tabular-nums font-medium shrink-0">
                    {formatSar(c.amount)}
                  </span>
                </div>
              ))}
              {bundle.expenseAnalytics.byCategory.length === 0 && (
                <div className="py-3 text-slate-400">No expenses in selected range.</div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
