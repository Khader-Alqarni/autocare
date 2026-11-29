import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { buildXlsxBytes } from './xlsxWriter';
import {
  Expense,
  ExpenseAnalytics,
  ForecastHorizonSummary,
  FullAppState,
  HealthScoreBreakdown,
  MaintenanceProgress,
  MileageIntelligence,
  OdometerReading,
  ServiceRecord,
  TcoAnalytics,
  Vehicle,
} from '../domain/types';
import { formatDate, formatKm, formatSar } from './formatters';

export interface ReportBundle {
  vehicle: Vehicle;
  mileageIntel: MileageIntelligence;
  progressList: MaintenanceProgress[];
  serviceRecords: ServiceRecord[];
  expenses: Expense[];
  odometerReadings: OdometerReading[];
  expenseAnalytics: ExpenseAnalytics;
  tco: TcoAnalytics;
  healthScore: HealthScoreBreakdown;
  forecast: ForecastHorizonSummary;
  dateFrom?: string;
  dateTo?: string;
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportPdfReport(bundle: ReportBundle): void {
  const { vehicle, mileageIntel, progressList, serviceRecords, expenses, expenseAnalytics, tco, healthScore, forecast } = bundle;
  const doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();

  // Header Banner
  doc.setFillColor(15, 23, 42);
  doc.rect(0, 0, pageWidth, 88, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('AutoCare Vehicle Executive Report', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(
    `${vehicle.modelYear} ${vehicle.make} ${vehicle.model} ${vehicle.trim}  |  Plate: ${vehicle.licensePlate || 'N/A'}  |  VIN: ${vehicle.vin || 'N/A'}`,
    40,
    58
  );
  doc.text(
    `Generated: ${new Date().toISOString().slice(0, 10)}  |  Range: ${bundle.dateFrom || 'All Time'} to ${bundle.dateTo || 'Present'}`,
    40,
    74
  );

  // Executive KPIs Table
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('1. Vehicle Profile, Health & Financial Summary', 40, 114);

  autoTable(doc, {
    startY: 124,
    theme: 'grid',
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 9, cellPadding: 5 },
    head: [['Metric', 'Value', 'Metric', 'Value']],
    body: [
      ['Actual Odometer', formatKm(mileageIntel.currentActualMileage), 'Maintenance Health Score', `${healthScore.score}/100 (${healthScore.rating})`],
      ['Estimated Current Mileage', formatKm(mileageIntel.estimatedCurrentMileage), 'Total Lifetime Spend', formatSar(expenseAnalytics.totalLifetimeExpenditure)],
      ['Vehicle Age', mileageIntel.vehicleAgeLabel, 'Total Cash Outlay (w/ Purchase)', formatSar(tco.totalCashOutlayWithPurchase)],
      ['Active Monthly Rate', `${mileageIntel.activeMonthlyRateKm.toLocaleString()} km/mo`, 'Est. Non-Cash Depreciation', formatSar(tco.estimatedDepreciationNonCash)],
      ['Cost Per Kilometer', `${tco.costPerKm.toFixed(2)} SAR/km`, 'Next 12-Month Maint. Forecast', formatSar(forecast.next12Months)],
      ['Insurance Expiry', formatDate(vehicle.insuranceExpiration), 'Registration Expiry', formatDate(vehicle.registrationExpiration)],
    ],
  });

  // Upcoming Maintenance & Financial Forecast
  const afterKpiY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('2. Upcoming Maintenance & Financial Forecast', 40, afterKpiY);

  autoTable(doc, {
    startY: afterKpiY + 8,
    theme: 'striped',
    headStyles: { fillColor: [29, 78, 216] },
    styles: { fontSize: 8.5, cellPadding: 4 },
    head: [['Maintenance Item', 'Status', 'Remaining', 'Next Date', 'Next Mileage', 'Est. Cost (SAR)']],
    body: progressList.map((p) => [
      p.item.name,
      p.statusLabel,
      `${p.effectiveRemainingPct}%`,
      formatDate(p.nextScheduledDate),
      formatKm(p.nextScheduledMileage),
      formatSar(p.costStats.activeForecastCost),
    ]),
  });

  // Service History
  const afterUpY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('3. Completed Service History', 40, afterUpY);

  autoTable(doc, {
    startY: afterUpY + 8,
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 8.5, cellPadding: 4 },
    head: [['Date', 'Maintenance Item', 'Mileage', 'Workshop', 'Total Cost']],
    body:
      serviceRecords.length > 0
        ? serviceRecords.map((r) => [
            formatDate(r.serviceDate),
            r.maintenanceName,
            formatKm(r.actualMileage),
            r.workshop || '—',
            formatSar(r.totalCost),
          ])
        : [['—', 'No service records in selected range', '—', '—', '—']],
  });

  // Expense Breakdown
  const afterSrY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('4. Expense Breakdown by Category', 40, afterSrY);

  autoTable(doc, {
    startY: afterSrY + 8,
    theme: 'striped',
    headStyles: { fillColor: [30, 41, 59] },
    styles: { fontSize: 8.5, cellPadding: 4 },
    head: [['Category', 'Group', 'Entries', 'Total (SAR)']],
    body:
      expenseAnalytics.byCategory.length > 0
        ? expenseAnalytics.byCategory.map((c) => [
            c.category,
            c.group,
            String(c.count),
            formatSar(c.amount),
          ])
        : [['—', 'No expenses in selected range', '0', '0 SAR']],
  });

  // Disclaimer Footer
  const finalY = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 18;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(healthScore.disclaimer, 40, Math.min(finalY, 800), { maxWidth: pageWidth - 80 });

  const safeName = `${vehicle.modelYear}_${vehicle.make}_${vehicle.model}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
  doc.save(`autocare_report_${safeName}.pdf`);
}

export function exportExcelWorkbook(bundle: ReportBundle): void {
  const summaryRows = [
    { Field: 'Vehicle', Value: `${bundle.vehicle.modelYear} ${bundle.vehicle.make} ${bundle.vehicle.model}` },
    { Field: 'License Plate', Value: bundle.vehicle.licensePlate },
    { Field: 'VIN', Value: bundle.vehicle.vin },
    { Field: 'Actual Odometer (km)', Value: bundle.mileageIntel.currentActualMileage },
    { Field: 'Estimated Odometer (km)', Value: bundle.mileageIntel.estimatedCurrentMileage },
    { Field: 'Vehicle Age', Value: bundle.mileageIntel.vehicleAgeLabel },
    { Field: 'Maintenance Health Score', Value: `${bundle.healthScore.score}/100` },
    { Field: 'Total Lifetime Spend (SAR)', Value: bundle.expenseAnalytics.totalLifetimeExpenditure },
    { Field: 'Total Cash Outlay w/ Purchase (SAR)', Value: bundle.tco.totalCashOutlayWithPurchase },
    { Field: 'Est. Non-Cash Depreciation (SAR)', Value: bundle.tco.estimatedDepreciationNonCash },
    { Field: 'Cost Per KM (SAR)', Value: bundle.tco.costPerKm },
    { Field: '30-Day Maint. Forecast (SAR)', Value: bundle.forecast.next30Days },
    { Field: '3-Month Maint. Forecast (SAR)', Value: bundle.forecast.next3Months },
    { Field: '6-Month Maint. Forecast (SAR)', Value: bundle.forecast.next6Months },
    { Field: '12-Month Maint. Forecast (SAR)', Value: bundle.forecast.next12Months },
  ];

  const maintRows = bundle.progressList.map((p) => ({
    Name: p.item.name,
    Category: p.item.category,
    Source: p.item.scheduleSource,
    Status: p.statusLabel,
    'Remaining %': p.effectiveRemainingPct,
    'Next Date': p.nextScheduledDate ?? '',
    'Next Mileage (km)': p.nextScheduledMileage ?? '',
    'Forecast Cost (SAR)': p.costStats.activeForecastCost,
    'Forecast Method': p.costStats.forecastSourceLabel,
  }));

  const historyRows = bundle.serviceRecords.map((r) => ({
    Date: r.serviceDate,
    Item: r.maintenanceName,
    Category: r.category,
    'Odometer (km)': r.actualMileage,
    Workshop: r.workshop,
    'Parts (SAR)': r.partsCost,
    'Labor (SAR)': r.laborCost,
    'Additional (SAR)': r.additionalCost,
    'Total (SAR)': r.totalCost,
    'Brand/Part #': r.brandPartNumber,
  }));

  const expenseRows = bundle.expenses.map((e) => ({
    Date: e.date,
    Name: e.name,
    Group: e.expenseGroup,
    Category: e.category,
    'Amount (SAR)': e.amount,
    Odometer: e.odometer ?? '',
    Vendor: e.vendor,
    Payment: e.paymentMethod,
    Recurring: e.isRecurring ? `Every ${e.recurrenceIntervalMonths}m` : 'No',
  }));

  const odoRows = bundle.odometerReadings.map((o) => ({
    Date: o.readingDate,
    'Mileage (km)': o.mileage,
    Source: o.source,
    Notes: o.notes,
  }));

  const bytes = buildXlsxBytes([
    { name: 'Summary', rows: summaryRows },
    { name: 'Upcoming Maintenance', rows: maintRows },
    { name: 'Service History', rows: historyRows },
    { name: 'Expenses', rows: expenseRows },
    { name: 'Odometer History', rows: odoRows },
  ]);

  const blob = new Blob([bytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const safeName = `${bundle.vehicle.modelYear}_${bundle.vehicle.make}_${bundle.vehicle.model}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
  triggerDownload(blob, `autocare_data_${safeName}.xlsx`);
}

export function exportExpensesCsv(vehicle: Vehicle, expenses: Expense[]): void {
  const headers = ['Date', 'Name', 'Group', 'Category', 'Amount (SAR)', 'Odometer (km)', 'Vendor', 'Payment Method', 'Recurring', 'Notes'];
  const escapeCsv = (val: string | number | null | undefined) => {
    const str = String(val ?? '');
    return /[",\n]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
  };
  const lines = [
    headers.join(','),
    ...expenses.map((e) =>
      [
        e.date,
        e.name,
        e.expenseGroup,
        e.category,
        e.amount,
        e.odometer ?? '',
        e.vendor,
        e.paymentMethod,
        e.isRecurring ? `Every ${e.recurrenceIntervalMonths}m` : 'No',
        e.notes,
      ]
        .map(escapeCsv)
        .join(',')
    ),
  ];
  const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const safeName = `${vehicle.modelYear}_${vehicle.make}_${vehicle.model}`
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .toLowerCase();
  triggerDownload(blob, `autocare_expenses_${safeName}.csv`);
}

export function exportFullJsonBackup(state: FullAppState): void {
  const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `autocare_backup_${new Date().toISOString().slice(0, 10)}.json`);
}
