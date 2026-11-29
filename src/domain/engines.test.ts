import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyMaintenanceStatus,
  computeActualVsPredicted,
  computeExpenseAnalytics,
  computeHealthScore,
  computeMaintenanceCostStats,
  computeMaintenanceProgress,
  computeMileageIntelligence,
  computeSmartRecommendations,
  computeTcoAnalytics,
  computeUpcomingForecast,
  detectMileageAnomalies,
  evaluateNotificationTriggers,
  getUnifiedExpenses,
} from './engines';
import {
  AppSettings,
  Expense,
  MaintenanceItem,
  OdometerReading,
  ServiceRecord,
  Vehicle,
} from './types';

const baseVehicle: Vehicle = {
  id: 'v1',
  make: 'Toyota',
  model: 'Land Cruiser',
  trim: 'GXR',
  modelYear: 2023,
  inServiceDate: '2023-01-01',
  purchaseDate: '2023-01-01',
  initialMileage: 0,
  currentActualMileage: 36000,
  lastOdometerDate: '2025-12-31',
  imageUrl: null,
  engine: '3.5L V6',
  transmission: '10AT',
  vin: 'TESTVIN123',
  licensePlate: 'ABC 123',
  purchasePrice: 300000,
  estimatedAnnualDepreciationPct: 10,
  warrantyExpiration: '2026-01-15',
  insuranceExpiration: '2026-01-10',
  registrationExpiration: '2026-06-01',
  mileagePredictionMode: 'automatic',
  manualMonthlyMileage: 1500,
  customPredictionMonths: 12,
  createdAt: '2023-01-01T00:00:00Z',
};

const sampleReadings: OdometerReading[] = [
  { id: 'r1', vehicleId: 'v1', readingDate: '2023-01-01', mileage: 0, source: 'initial', notes: '', createdAt: '' },
  { id: 'r2', vehicleId: 'v1', readingDate: '2024-01-01', mileage: 12000, source: 'manual', notes: '', createdAt: '' },
  { id: 'r3', vehicleId: 'v1', readingDate: '2025-01-01', mileage: 24000, source: 'manual', notes: '', createdAt: '' },
  { id: 'r4', vehicleId: 'v1', readingDate: '2025-07-01', mileage: 30000, source: 'manual', notes: '', createdAt: '' },
  { id: 'r5', vehicleId: 'v1', readingDate: '2025-10-01', mileage: 33000, source: 'manual', notes: '', createdAt: '' },
  { id: 'r6', vehicleId: 'v1', readingDate: '2025-12-31', mileage: 36000, source: 'manual', notes: '', createdAt: '' },
];

test('status classification enforces exact Green / Yellow / Orange / Red thresholds', () => {
  assert.equal(classifyMaintenanceStatus(75).status, 'healthy');
  assert.equal(classifyMaintenanceStatus(50.1).status, 'healthy');
  assert.equal(classifyMaintenanceStatus(50).status, 'approaching');
  assert.equal(classifyMaintenanceStatus(20).status, 'approaching');
  assert.equal(classifyMaintenanceStatus(19.9).status, 'due_soon');
  assert.equal(classifyMaintenanceStatus(1).status, 'due_soon');
  assert.equal(classifyMaintenanceStatus(0).status, 'overdue');
  assert.equal(classifyMaintenanceStatus(-15).status, 'overdue');
});

test('mileage intelligence computes automatic, manual, weighted rates and detects rollback anomalies', () => {
  const intel = computeMileageIntelligence(baseVehicle, sampleReadings, '2026-01-31');
  // 36,000 km over 3 years = ~1,000 km/month
  assert.ok(intel.avgMonthlyKm > 980 && intel.avgMonthlyKm < 1020);
  assert.equal(intel.currentActualMileage, 36000);
  assert.ok(intel.estimatedCurrentMileage > 36900 && intel.estimatedCurrentMileage < 37100);
  assert.equal(intel.isModelYearApproximation, false);
  assert.equal(intel.anomalies.length, 0);

  // Manual override mode
  const manualIntel = computeMileageIntelligence(
    { ...baseVehicle, mileagePredictionMode: 'manual', manualMonthlyMileage: 2000 },
    sampleReadings,
    '2026-01-31'
  );
  assert.equal(manualIntel.activeMonthlyRateKm, 2000);
  assert.ok(manualIntel.estimatedCurrentMileage > 37900);

  // Model year Jan 1 approximation when inServiceDate is null
  const approxIntel = computeMileageIntelligence(
    { ...baseVehicle, inServiceDate: null, modelYear: 2022 },
    sampleReadings,
    '2026-01-01'
  );
  assert.equal(approxIntel.isModelYearApproximation, true);
  assert.ok(approxIntel.vehicleAgeLabel.includes('approx. Jan 1 model year'));

  // Anomaly detection: rollback + spike
  const badReadings: OdometerReading[] = [
    ...sampleReadings,
    { id: 'r7', vehicleId: 'v1', readingDate: '2026-01-05', mileage: 35000, source: 'manual', notes: '', createdAt: '' },
    { id: 'r8', vehicleId: 'v1', readingDate: '2026-01-08', mileage: 42000, source: 'manual', notes: '', createdAt: '' },
  ];
  const anomalies = detectMileageAnomalies(badReadings);
  assert.equal(anomalies.length, 2);
  assert.equal(anomalies[0].type, 'decrease');
  assert.equal(anomalies[1].type, 'spike');
});

test('combined mileage + time maintenance progress chooses whichever comes first and reports separate bars', () => {
  const intel = computeMileageIntelligence(baseVehicle, sampleReadings, '2026-01-01');
  const item: MaintenanceItem = {
    id: 'm1',
    vehicleId: 'v1',
    name: 'Engine Oil',
    category: 'Engine & Oil',
    scheduleSource: 'manufacturer',
    intervalType: 'both',
    intervalKm: 10000,
    intervalMonths: 6,
    lastServiceDate: '2025-07-01', // 6 months ago -> 0 days left (overdue by time)
    lastServiceMileage: 30000, // 6,000 km driven -> 4,000 km left (40% left by mileage)
    expectedPartsCost: 250,
    expectedLaborCost: 50,
    expectedAdditionalCost: 0,
    upcomingOverrideCost: null,
    customReminderKm: null,
    customReminderDays: null,
    isActive: true,
    isUnresolvedIssue: false,
    notes: '',
    createdAt: '',
  };

  const prog = computeMaintenanceProgress(item, baseVehicle, intel, [], 'manual', '2026-01-01');
  assert.equal(prog.nextScheduledMileage, 40000);
  assert.equal(prog.nextScheduledDate, '2026-01-01');
  assert.equal(prog.limitingFactor, 'time');
  assert.equal(prog.status, 'overdue');
  assert.ok((prog.mileageRemainingPct ?? 0) > 35 && (prog.mileageRemainingPct ?? 0) < 45);
  assert.equal(prog.timeRemainingPct, 0);
});

test('cost estimation engine supports manual, historical_avg, most_recent, weighted_avg and one-time override', () => {
  const item: MaintenanceItem = {
    id: 'm-oil',
    vehicleId: 'v1',
    name: 'Engine Oil',
    category: 'Engine & Oil',
    scheduleSource: 'manufacturer',
    intervalType: 'mileage',
    intervalKm: 10000,
    intervalMonths: null,
    lastServiceDate: '2025-01-01',
    lastServiceMileage: 30000,
    expectedPartsCost: 200,
    expectedLaborCost: 50,
    expectedAdditionalCost: 0,
    upcomingOverrideCost: null,
    customReminderKm: null,
    customReminderDays: null,
    isActive: true,
    isUnresolvedIssue: false,
    notes: '',
    createdAt: '',
  };

  const records: ServiceRecord[] = [
    {
      id: 's1', vehicleId: 'v1', maintenanceItemId: 'm-oil', maintenanceName: 'Engine Oil', category: 'Engine & Oil',
      serviceDate: '2024-01-01', actualMileage: 10000, brandPartNumber: '', workshop: '',
      partsCost: 200, laborCost: 100, additionalCost: 0, totalCost: 300,
      predictedDateAtService: null, predictedMileageAtService: null, estimatedCostAtService: 250,
      notes: '', attachmentName: null, attachmentData: null, createdAt: '',
    },
    {
      id: 's2', vehicleId: 'v1', maintenanceItemId: 'm-oil', maintenanceName: 'Engine Oil', category: 'Engine & Oil',
      serviceDate: '2025-01-01', actualMileage: 20000, brandPartNumber: '', workshop: '',
      partsCost: 300, laborCost: 150, additionalCost: 0, totalCost: 450,
      predictedDateAtService: null, predictedMileageAtService: null, estimatedCostAtService: 300,
      notes: '', attachmentName: null, attachmentData: null, createdAt: '',
    },
  ];

  assert.equal(computeMaintenanceCostStats(item, records, 'manual').activeForecastCost, 250);
  assert.equal(computeMaintenanceCostStats(item, records, 'historical_avg').activeForecastCost, 375);
  assert.equal(computeMaintenanceCostStats(item, records, 'most_recent').activeForecastCost, 450);
  // Weighted: (300*1 + 450*2)/3 = 1200/3 = 400
  assert.equal(computeMaintenanceCostStats(item, records, 'weighted_avg').activeForecastCost, 400);

  // Override supersedes method without altering expectedTotal
  const overridden = computeMaintenanceCostStats(
    { ...item, upcomingOverrideCost: 520 },
    records,
    'weighted_avg'
  );
  assert.equal(overridden.activeForecastCost, 520);
  assert.equal(overridden.expectedTotal, 250);
  assert.equal(overridden.hasOverride, true);
});

test('expense unification prevents double-counting linked service records and separates cash vs depreciation in TCO', () => {
  const sr: ServiceRecord = {
    id: 'sr-1', vehicleId: 'v1', maintenanceItemId: 'm1', maintenanceName: 'Oil Change', category: 'Engine & Oil',
    serviceDate: '2025-06-01', actualMileage: 28000, brandPartNumber: '', workshop: 'Shop A',
    partsCost: 300, laborCost: 100, additionalCost: 0, totalCost: 400,
    predictedDateAtService: '2025-06-01', predictedMileageAtService: 28000, estimatedCostAtService: 380,
    notes: '', attachmentName: null, attachmentData: null, createdAt: '',
  };
  const expenses: Expense[] = [
    {
      id: 'e1', vehicleId: 'v1', name: 'Oil Change', expenseGroup: 'Maintenance & Repairs', category: 'Scheduled Maintenance',
      amount: 400, date: '2025-06-01', odometer: 28000, vendor: 'Shop A', paymentMethod: 'Card', notes: '',
      attachmentName: null, attachmentData: null, maintenanceItemId: 'm1', serviceRecordId: 'sr-1',
      isRecurring: false, recurrenceIntervalMonths: null, createdAt: '',
    },
    {
      id: 'e2', vehicleId: 'v1', name: 'Fuel', expenseGroup: 'Operating Expenses', category: 'Fuel',
      amount: 1000, date: '2025-07-01', odometer: 30000, vendor: 'SASCO', paymentMethod: 'Card', notes: '',
      attachmentName: null, attachmentData: null, maintenanceItemId: null, serviceRecordId: null,
      isRecurring: false, recurrenceIntervalMonths: null, createdAt: '',
    },
    {
      id: 'e3', vehicleId: 'v1', name: 'Insurance', expenseGroup: 'Ownership Expenses', category: 'Insurance',
      amount: 5000, date: '2025-01-05', odometer: 24000, vendor: 'Tawuniya', paymentMethod: 'Card', notes: '',
      attachmentName: null, attachmentData: null, maintenanceItemId: null, serviceRecordId: null,
      isRecurring: true, recurrenceIntervalMonths: 12, createdAt: '',
    },
  ];

  const unified = getUnifiedExpenses('v1', expenses, [sr]);
  // Must be 3 expenses (400 + 1000 + 5000 = 6400), NOT 6800!
  assert.equal(unified.length, 3);
  const analytics = computeExpenseAnalytics(unified, 1200, 36, 36000);
  assert.equal(analytics.totalLifetimeExpenditure, 6400);
  assert.equal(analytics.totalMaintenanceExpenditure, 400);
  assert.equal(analytics.totalFuelExpenditure, 1000);
  assert.equal(analytics.totalOwnershipExpenditure, 5000);

  const intel = computeMileageIntelligence(baseVehicle, sampleReadings, '2025-12-31');
  const tco = computeTcoAnalytics(baseVehicle, unified, intel, ['Maintenance & Repairs', 'Operating Expenses']);
  assert.equal(tco.totalCashExpenditureExcludingPurchase, 6400);
  assert.equal(tco.totalCashOutlayWithPurchase, 306400);
  assert.ok(tco.estimatedDepreciationNonCash > 0);
  // Cost per km only for Maintenance + Operating = 1400 / 36000 = 0.04 SAR/km
  assert.equal(tco.selectedCategoriesTotal, 1400);
  assert.equal(tco.costPerKm, 0.04);
});

test('health score, forecast buckets, recommendations, actual-vs-predicted and notifications produce transparent deterministic output', () => {
  const intel = computeMileageIntelligence(baseVehicle, sampleReadings, '2026-01-01');
  const overdueItem: MaintenanceItem = {
    id: 'm-over', vehicleId: 'v1', name: 'Brake Pads', category: 'Braking System',
    scheduleSource: 'manufacturer', intervalType: 'mileage', intervalKm: 30000, intervalMonths: null,
    lastServiceDate: '2023-01-01', lastServiceMileage: 0,
    expectedPartsCost: 400, expectedLaborCost: 200, expectedAdditionalCost: 0, upcomingOverrideCost: null,
    customReminderKm: null, customReminderDays: null, isActive: true, isUnresolvedIssue: true, notes: '', createdAt: '',
  };
  const prog = computeMaintenanceProgress(overdueItem, baseVehicle, intel, [], 'manual', '2026-01-01');
  const forecast = computeUpcomingForecast([prog]);
  assert.equal(forecast.next30Days, 600);
  assert.equal(forecast.next12Months, 600);

  const health = computeHealthScore([prog], []);
  // 100 - 15 (overdue) - 12 (unresolved) - 10 (no history) = 63
  assert.equal(health.score, 63);
  assert.ok(health.disclaimer.includes('does not replace'));

  const recs = computeSmartRecommendations([prog], [], '2026-01-01');
  assert.ok(recs.some((r) => r.category === 'overdue'));

  const avp = computeActualVsPredicted([], intel);
  assert.ok(avp.assumptionAdvice.length >= 1);

  const settings: AppSettings = {
    theme: 'light', currency: 'SAR', forecastMethod: 'manual', aiEnabled: false,
    autoBackupEnabled: false, lastBackupAt: null,
    notifications: {
      enabled: true, threshold50: true, threshold75: true, threshold90: true,
      onDue: true, onOverdue: true, expirationLeadDays: 30, recurringLeadDays: 14, systemTrayMode: true,
    },
    dashboardWidgets: {
      showVehicleHero: true, showHealthScore: true, showUpcomingDue: true,
      showExpenseSummary: true, showMileageTrend: true, showForecastStrip: true,
    },
  };
  const alerts = evaluateNotificationTriggers(baseVehicle, [prog], [], settings, '2026-01-01');
  assert.ok(alerts.some((a) => a.severity === 'overdue'));
  assert.ok(alerts.some((a) => a.category === 'Compliance'));
});
