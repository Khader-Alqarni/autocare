import {
  ActualVsPredictedAnalytics,
  AppSettings,
  CalendarEvent,
  Expense,
  ExpenseAnalytics,
  ExpenseGroup,
  ForecastHorizonSummary,
  ForecastMethod,
  HealthScoreBreakdown,
  HealthScoreFactor,
  MaintenanceCostStats,
  MaintenanceItem,
  MaintenanceProgress,
  MaintenanceStatus,
  MileageAnomaly,
  MileageIntelligence,
  OdometerReading,
  ServiceRecord,
  SmartRecommendation,
  TcoAnalytics,
  Vehicle,
} from './types';

const MS_PER_DAY = 86_400_000;
const DAYS_PER_MONTH = 30.4375;

export function parseIsoDate(dateStr: string | null | undefined): Date | null {
  if (!dateStr) return null;
  const parsed = new Date(`${dateStr.slice(0, 10)}T00:00:00Z`);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function formatIsoDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(dateStr: string, days: number): string {
  const base = parseIsoDate(dateStr) ?? new Date();
  const next = new Date(base.getTime() + Math.round(days) * MS_PER_DAY);
  return formatIsoDate(next);
}

export function addMonths(dateStr: string, months: number): string {
  const base = parseIsoDate(dateStr) ?? new Date();
  const next = new Date(
    Date.UTC(base.getUTCFullYear(), base.getUTCMonth() + Math.round(months), base.getUTCDate())
  );
  return formatIsoDate(next);
}

export function daysBetween(startStr: string, endStr: string): number {
  const start = parseIsoDate(startStr);
  const end = parseIsoDate(endStr);
  if (!start || !end) return 0;
  return (end.getTime() - start.getTime()) / MS_PER_DAY;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

// ---------------------------------------------------------------------------
// 1. MILEAGE INTELLIGENCE & VEHICLE AGE ENGINE (Phases 5 & 7)
// ---------------------------------------------------------------------------

export function computeRollingMonthlyAverage(
  sortedReadings: OdometerReading[],
  windowMonths: number,
  referenceDateStr: string
): number | null {
  if (sortedReadings.length < 2) return null;
  const cutoffDateStr = addMonths(referenceDateStr, -windowMonths);
  const latest = sortedReadings[sortedReadings.length - 1];
  // Find earliest reading on or after cutoff, or the reading immediately preceding cutoff
  let baseline = sortedReadings.find((r) => r.readingDate >= cutoffDateStr);
  const firstIdx = baseline ? sortedReadings.indexOf(baseline) : -1;
  if (firstIdx > 0 && baseline && baseline.readingDate > cutoffDateStr) {
    baseline = sortedReadings[firstIdx - 1];
  }
  if (!baseline || baseline.id === latest.id) {
    return null;
  }
  const days = daysBetween(baseline.readingDate, latest.readingDate);
  const deltaKm = latest.mileage - baseline.mileage;
  if (days < 7 || deltaKm < 0) return null;
  return round2((deltaKm / days) * DAYS_PER_MONTH);
}

export function detectMileageAnomalies(sortedReadings: OdometerReading[]): MileageAnomaly[] {
  const anomalies: MileageAnomaly[] = [];
  for (let i = 1; i < sortedReadings.length; i++) {
    const prev = sortedReadings[i - 1];
    const curr = sortedReadings[i];
    const deltaKm = curr.mileage - prev.mileage;
    const days = Math.max(1, daysBetween(prev.readingDate, curr.readingDate));
    if (deltaKm < 0) {
      anomalies.push({
        readingId: curr.id,
        date: curr.readingDate,
        mileage: curr.mileage,
        previousMileage: prev.mileage,
        type: 'decrease',
        message: `Odometer decreased by ${Math.abs(deltaKm).toLocaleString()} km on ${curr.readingDate} (from ${prev.mileage.toLocaleString()} to ${curr.mileage.toLocaleString()} km).`,
      });
    } else {
      const dailyRate = deltaKm / days;
      // Flag unrealistic jump (> 650 km/day sustained or > 20,000 km in under 15 days)
      if (dailyRate > 650 && deltaKm > 2500) {
        anomalies.push({
          readingId: curr.id,
          date: curr.readingDate,
          mileage: curr.mileage,
          previousMileage: prev.mileage,
          type: 'spike',
          message: `Unusual mileage jump of +${deltaKm.toLocaleString()} km in ${Math.round(days)} day(s) (${Math.round(dailyRate)} km/day) recorded on ${curr.readingDate}.`,
        });
      }
    }
  }
  return anomalies;
}

export function computeMileageIntelligence(
  vehicle: Vehicle,
  readings: OdometerReading[],
  referenceDateStr: string
): MileageIntelligence {
  const sorted = [...readings]
    .filter((r) => r.vehicleId === vehicle.id)
    .sort((a, b) => a.readingDate.localeCompare(b.readingDate) || a.mileage - b.mileage);

  const anomalies = detectMileageAnomalies(sorted);

  // Filter out rollback points strictly for rate math while keeping raw history intact
  const cleanReadings: OdometerReading[] = [];
  for (const r of sorted) {
    if (cleanReadings.length === 0 || r.mileage >= cleanReadings[cleanReadings.length - 1].mileage) {
      cleanReadings.push(r);
    }
  }

  const latestReading = cleanReadings.length > 0 ? cleanReadings[cleanReadings.length - 1] : null;
  const firstReading = cleanReadings.length > 0 ? cleanReadings[0] : null;

  const currentActualMileage = latestReading
    ? Math.max(latestReading.mileage, vehicle.currentActualMileage)
    : vehicle.currentActualMileage;
  const lastActualDate = latestReading ? latestReading.readingDate : vehicle.lastOdometerDate;

  let avgDailyKm = 0;
  let avgMonthlyKm = vehicle.manualMonthlyMileage > 0 ? vehicle.manualMonthlyMileage : 1200;

  if (firstReading && latestReading && firstReading.id !== latestReading.id) {
    const spanDays = daysBetween(firstReading.readingDate, latestReading.readingDate);
    const spanKm = Math.max(0, latestReading.mileage - firstReading.mileage);
    if (spanDays >= 1) {
      avgDailyKm = round2(spanKm / spanDays);
      avgMonthlyKm = round2(avgDailyKm * DAYS_PER_MONTH);
    }
  } else {
    const ownDays = Math.max(1, daysBetween(vehicle.purchaseDate, lastActualDate));
    const driven = Math.max(0, currentActualMileage - vehicle.initialMileage);
    if (driven > 0 && ownDays >= 1) {
      avgDailyKm = round2(driven / ownDays);
      avgMonthlyKm = round2(avgDailyKm * DAYS_PER_MONTH);
    } else {
      avgDailyKm = round2(avgMonthlyKm / DAYS_PER_MONTH);
    }
  }

  const avgYearlyKm = round2(avgMonthlyKm * 12);
  const recent3MonthAvgMonthly = computeRollingMonthlyAverage(cleanReadings, 3, lastActualDate);
  const recent6MonthAvgMonthly = computeRollingMonthlyAverage(cleanReadings, 6, lastActualDate);
  const recent12MonthAvgMonthly = computeRollingMonthlyAverage(cleanReadings, 12, lastActualDate);

  // Weighted historical average gives higher importance to recent intervals (50% 3m, 30% 6m, 20% overall)
  let weightedSum = 0;
  let weightTotal = 0;
  if (recent3MonthAvgMonthly !== null) {
    weightedSum += recent3MonthAvgMonthly * 0.5;
    weightTotal += 0.5;
  }
  if (recent6MonthAvgMonthly !== null) {
    weightedSum += recent6MonthAvgMonthly * 0.3;
    weightTotal += 0.3;
  }
  if (recent12MonthAvgMonthly !== null) {
    weightedSum += recent12MonthAvgMonthly * 0.15;
    weightTotal += 0.15;
  }
  weightedSum += avgMonthlyKm * (weightTotal > 0 ? 0.2 : 1);
  weightTotal += weightTotal > 0 ? 0.2 : 1;
  const weightedMonthlyKm = round2(weightedSum / weightTotal);

  let activeMonthlyRateKm = avgMonthlyKm;
  if (vehicle.mileagePredictionMode === 'manual' && vehicle.manualMonthlyMileage > 0) {
    activeMonthlyRateKm = vehicle.manualMonthlyMileage;
  } else if (vehicle.mileagePredictionMode === 'weighted') {
    activeMonthlyRateKm = weightedMonthlyKm;
  }

  const daysSinceActual = Math.max(0, daysBetween(lastActualDate, referenceDateStr));
  const estimatedDeltaSinceLastActual = Math.round(
    (activeMonthlyRateKm / DAYS_PER_MONTH) * daysSinceActual
  );
  const estimatedCurrentMileage = currentActualMileage + estimatedDeltaSinceLastActual;

  // Vehicle Age (Section 7: use actual in-service date when available, else Jan 1 of model year labeled clearly)
  const isModelYearApproximation = !vehicle.inServiceDate;
  const ageStartDate = vehicle.inServiceDate || `${vehicle.modelYear}-01-01`;
  const ageDays = Math.max(0, daysBetween(ageStartDate, referenceDateStr));
  const vehicleAgeYears = round2(ageDays / 365.25);
  const wholeYears = Math.floor(vehicleAgeYears);
  const remMonths = Math.round((vehicleAgeYears - wholeYears) * 12);
  const vehicleAgeLabel =
    wholeYears > 0
      ? `${wholeYears}y ${remMonths}m${isModelYearApproximation ? ' (approx. Jan 1 model year)' : ''}`
      : `${remMonths}m${isModelYearApproximation ? ' (approx. Jan 1 model year)' : ''}`;

  const ownershipDays = Math.max(1, daysBetween(vehicle.purchaseDate, referenceDateStr));
  const ownershipMonths = round2(ownershipDays / DAYS_PER_MONTH);
  const ownershipYears = round2(ownershipDays / 365.25);
  const totalDrivenSincePurchase = Math.max(0, estimatedCurrentMileage - vehicle.initialMileage);
  const remainingYearsTo10 = Math.max(0, 10 - vehicleAgeYears);
  const estimatedLifetimeMileageAt10Yrs = Math.round(
    estimatedCurrentMileage + remainingYearsTo10 * activeMonthlyRateKm * 12
  );

  // Build actual vs predicted trend points (historical + custom forward horizon)
  const trendPoints: MileageIntelligence['trendPoints'] = [];
  const startBase = firstReading ?? {
    readingDate: vehicle.purchaseDate,
    mileage: vehicle.initialMileage,
  };
  for (const r of cleanReadings) {
    const d = Math.max(0, daysBetween(startBase.readingDate, r.readingDate));
    const predicted = Math.round(startBase.mileage + (activeMonthlyRateKm / DAYS_PER_MONTH) * d);
    trendPoints.push({
      date: r.readingDate,
      label: r.readingDate.slice(0, 7),
      actual: r.mileage,
      predicted,
    });
  }

  // Add current reference point if beyond last reading
  if (daysSinceActual > 0) {
    trendPoints.push({
      date: referenceDateStr,
      label: `${referenceDateStr.slice(0, 7)} (Est.)`,
      actual: null,
      predicted: estimatedCurrentMileage,
    });
  }

  // Add future projection milestones
  const forecastHorizonMonths = clamp(vehicle.customPredictionMonths || 12, 3, 36);
  const stepMonths = forecastHorizonMonths <= 12 ? 3 : 6;
  for (let m = stepMonths; m <= forecastHorizonMonths; m += stepMonths) {
    const futureDate = addMonths(referenceDateStr, m);
    trendPoints.push({
      date: futureDate,
      label: `${futureDate.slice(0, 7)} (Proj.)`,
      actual: null,
      predicted: Math.round(estimatedCurrentMileage + activeMonthlyRateKm * m),
    });
  }

  return {
    currentActualMileage,
    lastActualDate,
    estimatedCurrentMileage,
    estimatedDeltaSinceLastActual,
    avgDailyKm: round2(activeMonthlyRateKm / DAYS_PER_MONTH),
    avgMonthlyKm,
    avgYearlyKm,
    recent3MonthAvgMonthly,
    recent6MonthAvgMonthly,
    recent12MonthAvgMonthly,
    weightedMonthlyKm,
    activeMonthlyRateKm,
    predictionMode: vehicle.mileagePredictionMode,
    vehicleAgeYears,
    vehicleAgeLabel,
    isModelYearApproximation,
    ownershipMonths,
    ownershipYears,
    totalDrivenSincePurchase,
    estimatedLifetimeMileageAt10Yrs,
    anomalies,
    trendPoints,
  };
}

// ---------------------------------------------------------------------------
// 2. COST ESTIMATION ENGINE (Phase 7)
// ---------------------------------------------------------------------------

export function computeMaintenanceCostStats(
  item: MaintenanceItem,
  records: ServiceRecord[],
  forecastMethod: ForecastMethod
): MaintenanceCostStats {
  const expectedTotal = round2(
    (item.expectedPartsCost || 0) +
      (item.expectedLaborCost || 0) +
      (item.expectedAdditionalCost || 0)
  );

  const itemRecords = records
    .filter((r) => r.maintenanceItemId === item.id)
    .sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));

  const historicalCount = itemRecords.length;
  let historicalAvg: number | null = null;
  let mostRecentActual: number | null = null;
  let weightedAvg: number | null = null;
  let minRecorded: number | null = null;
  let maxRecorded: number | null = null;

  if (historicalCount > 0) {
    const costs = itemRecords.map((r) => r.totalCost);
    const sum = costs.reduce((acc, v) => acc + v, 0);
    historicalAvg = round2(sum / historicalCount);
    mostRecentActual = round2(costs[costs.length - 1]);
    minRecorded = round2(Math.min(...costs));
    maxRecorded = round2(Math.max(...costs));

    // Linear recency weights (1, 2, 3, ..., n) giving newest records highest weight
    let wSum = 0;
    let wTotal = 0;
    costs.forEach((c, idx) => {
      const weight = idx + 1;
      wSum += c * weight;
      wTotal += weight;
    });
    weightedAvg = round2(wSum / wTotal);
  }

  const hasOverride =
    item.upcomingOverrideCost !== null &&
    item.upcomingOverrideCost !== undefined &&
    item.upcomingOverrideCost >= 0;

  let activeForecastCost = expectedTotal;
  let forecastSourceLabel = 'Manual Expected';

  if (hasOverride) {
    activeForecastCost = round2(item.upcomingOverrideCost as number);
    forecastSourceLabel = 'One-Time Override';
  } else {
    switch (forecastMethod) {
      case 'manual':
        activeForecastCost = expectedTotal;
        forecastSourceLabel = 'Manual Expected';
        break;
      case 'historical_avg':
        if (historicalAvg !== null) {
          activeForecastCost = historicalAvg;
          forecastSourceLabel = 'Historical Average';
        } else {
          activeForecastCost = expectedTotal;
          forecastSourceLabel = 'Manual (No History)';
        }
        break;
      case 'most_recent':
        if (mostRecentActual !== null) {
          activeForecastCost = mostRecentActual;
          forecastSourceLabel = 'Most Recent Actual';
        } else {
          activeForecastCost = expectedTotal;
          forecastSourceLabel = 'Manual (No History)';
        }
        break;
      case 'weighted_avg':
        if (weightedAvg !== null) {
          activeForecastCost = weightedAvg;
          forecastSourceLabel = 'Weighted Historical Avg';
        } else {
          activeForecastCost = expectedTotal;
          forecastSourceLabel = 'Manual (No History)';
        }
        break;
    }
  }

  return {
    expectedTotal,
    historicalCount,
    historicalAvg,
    mostRecentActual,
    weightedAvg,
    minRecorded,
    maxRecorded,
    activeForecastCost,
    forecastSourceLabel,
    hasOverride,
  };
}

// ---------------------------------------------------------------------------
// 3. MAINTENANCE CALCULATION & PREDICTIVE ENGINE (Phases 4 & 8)
// ---------------------------------------------------------------------------

export function classifyMaintenanceStatus(effectiveRemainingPct: number): {
  status: MaintenanceStatus;
  label: string;
} {
  if (effectiveRemainingPct <= 0) {
    return { status: 'overdue', label: 'Overdue' };
  }
  if (effectiveRemainingPct < 20) {
    return { status: 'due_soon', label: 'Due Soon' };
  }
  if (effectiveRemainingPct <= 50) {
    return { status: 'approaching', label: 'Approaching' };
  }
  return { status: 'healthy', label: 'Healthy' };
}

export function computeMaintenanceProgress(
  item: MaintenanceItem,
  vehicle: Vehicle,
  mileageIntel: MileageIntelligence,
  serviceRecords: ServiceRecord[],
  forecastMethod: ForecastMethod,
  referenceDateStr: string
): MaintenanceProgress {
  const costStats = computeMaintenanceCostStats(item, serviceRecords, forecastMethod);
  const currentEstMileage = mileageIntel.estimatedCurrentMileage;
  const dailyKmRate = Math.max(1, mileageIntel.activeMonthlyRateKm / DAYS_PER_MONTH);

  const baseMileage = item.lastServiceMileage ?? vehicle.initialMileage;
  const baseDate = item.lastServiceDate ?? vehicle.purchaseDate;

  let nextScheduledMileage: number | null = null;
  let remainingKm: number | null = null;
  let mileageRemainingPct: number | null = null;
  let daysByMileage: number | null = null;

  const hasMileageInterval =
    (item.intervalType === 'mileage' || item.intervalType === 'both') &&
    item.intervalKm !== null &&
    item.intervalKm > 0;

  if (hasMileageInterval && item.intervalKm) {
    nextScheduledMileage = baseMileage + item.intervalKm;
    remainingKm = nextScheduledMileage - currentEstMileage;
    mileageRemainingPct = round2((remainingKm / item.intervalKm) * 100);
    daysByMileage = Math.round(remainingKm / dailyKmRate);
  }

  let nextScheduledDateByTime: string | null = null;
  let remainingDaysByTime: number | null = null;
  let timeRemainingPct: number | null = null;

  const hasTimeInterval =
    (item.intervalType === 'time' || item.intervalType === 'both') &&
    item.intervalMonths !== null &&
    item.intervalMonths > 0;

  if (hasTimeInterval && item.intervalMonths) {
    nextScheduledDateByTime = addMonths(baseDate, item.intervalMonths);
    const totalIntervalDays = Math.max(1, daysBetween(baseDate, nextScheduledDateByTime));
    remainingDaysByTime = Math.round(daysBetween(referenceDateStr, nextScheduledDateByTime));
    timeRemainingPct = round2((remainingDaysByTime / totalIntervalDays) * 100);
  }

  // Determine effective status: whichever comes first (smallest remaining percentage / earliest due date)
  let effectiveRemainingPct = 100;
  let limitingFactor: 'mileage' | 'time' | 'one_time' = 'one_time';
  let estimatedDueInDays: number | null = null;
  let nextScheduledDate: string | null = null;

  if (hasMileageInterval && hasTimeInterval && mileageRemainingPct !== null && timeRemainingPct !== null) {
    const mileageDueDate = addDays(referenceDateStr, daysByMileage ?? 0);
    if (
      (daysByMileage ?? Infinity) <= (remainingDaysByTime ?? Infinity) ||
      mileageRemainingPct <= timeRemainingPct
    ) {
      // Pick whichever triggers sooner
      if ((daysByMileage ?? Infinity) <= (remainingDaysByTime ?? Infinity)) {
        limitingFactor = 'mileage';
        estimatedDueInDays = daysByMileage;
        nextScheduledDate = mileageDueDate;
      } else {
        limitingFactor = 'time';
        estimatedDueInDays = remainingDaysByTime;
        nextScheduledDate = nextScheduledDateByTime;
      }
    } else {
      limitingFactor = 'time';
      estimatedDueInDays = remainingDaysByTime;
      nextScheduledDate = nextScheduledDateByTime;
    }
    effectiveRemainingPct = Math.min(mileageRemainingPct, timeRemainingPct);
  } else if (hasMileageInterval && mileageRemainingPct !== null) {
    limitingFactor = 'mileage';
    effectiveRemainingPct = mileageRemainingPct;
    estimatedDueInDays = daysByMileage;
    nextScheduledDate = addDays(referenceDateStr, daysByMileage ?? 0);
  } else if (hasTimeInterval && timeRemainingPct !== null) {
    limitingFactor = 'time';
    effectiveRemainingPct = timeRemainingPct;
    estimatedDueInDays = remainingDaysByTime;
    nextScheduledDate = nextScheduledDateByTime;
  } else {
    limitingFactor = 'one_time';
    effectiveRemainingPct = item.lastServiceDate ? 100 : 15;
    estimatedDueInDays = item.lastServiceDate ? null : 30;
    nextScheduledDate = item.lastServiceDate ? null : addDays(referenceDateStr, 30);
  }

  const { status, label } = classifyMaintenanceStatus(effectiveRemainingPct);

  return {
    item,
    nextScheduledMileage,
    nextScheduledDate,
    nextScheduledDateByTime,
    remainingKm,
    remainingDays: remainingDaysByTime ?? estimatedDueInDays,
    mileageRemainingPct,
    timeRemainingPct,
    effectiveRemainingPct: round2(effectiveRemainingPct),
    limitingFactor,
    status,
    statusLabel: label,
    costStats,
    estimatedDueInDays,
  };
}

export function computeUpcomingForecast(
  progressList: MaintenanceProgress[]
): ForecastHorizonSummary {
  let next30Days = 0;
  let next3Months = 0;
  let next6Months = 0;
  let next12Months = 0;
  let totalUpcoming = 0;

  const activeItems = progressList
    .filter((p) => p.item.isActive && p.estimatedDueInDays !== null)
    .sort((a, b) => (a.estimatedDueInDays ?? 9999) - (b.estimatedDueInDays ?? 9999));

  const items: ForecastHorizonSummary['items'] = activeItems.map((p) => {
    const cost = p.costStats.activeForecastCost;
    const days = p.estimatedDueInDays ?? 9999;

    // Overdue items (days <= 0) are immediate obligations included in 30d, 3m, 6m, 12m buckets
    if (days <= 30) next30Days += cost;
    if (days <= 92) next3Months += cost;
    if (days <= 183) next6Months += cost;
    if (days <= 365) next12Months += cost;
    totalUpcoming += cost;

    return {
      itemId: p.item.id,
      name: p.item.name,
      category: p.item.category,
      estimatedCost: cost,
      expectedDate: p.nextScheduledDate,
      expectedMileage: p.nextScheduledMileage,
      daysUntilDue: p.estimatedDueInDays,
      status: p.status,
      hasOverride: p.costStats.hasOverride,
      forecastSourceLabel: p.costStats.forecastSourceLabel,
    };
  });

  return {
    next30Days: round2(next30Days),
    next3Months: round2(next3Months),
    next6Months: round2(next6Months),
    next12Months: round2(next12Months),
    totalUpcoming: round2(totalUpcoming),
    items,
  };
}

// ---------------------------------------------------------------------------
// 4. EXPENSE, TCO & COST PER KILOMETER ENGINE (Phases 6 & 8)
// ---------------------------------------------------------------------------

/**
 * Deduplicates service records that already have a linked expense record (`serviceRecordId`)
 * so financial totals NEVER double-count maintenance spend.
 */
export function getUnifiedExpenses(
  vehicleId: string | 'all',
  expenses: Expense[],
  serviceRecords: ServiceRecord[]
): Expense[] {
  const filteredExpenses =
    vehicleId === 'all' ? expenses : expenses.filter((e) => e.vehicleId === vehicleId);
  const linkedRecordIds = new Set(
    filteredExpenses.map((e) => e.serviceRecordId).filter(Boolean) as string[]
  );

  const filteredRecords =
    vehicleId === 'all' ? serviceRecords : serviceRecords.filter((r) => r.vehicleId === vehicleId);

  // Only synthesize an expense view for historical service records that aren't already mirrored in `expenses`
  const unlinkedServiceAsExpenses: Expense[] = filteredRecords
    .filter((r) => !linkedRecordIds.has(r.id) && r.totalCost > 0)
    .map((r) => ({
      id: `sr-exp-${r.id}`,
      vehicleId: r.vehicleId,
      name: r.maintenanceName,
      expenseGroup: 'Maintenance & Repairs',
      category: 'Scheduled Maintenance',
      amount: r.totalCost,
      date: r.serviceDate,
      odometer: r.actualMileage,
      vendor: r.workshop || 'Service Center',
      paymentMethod: 'Card',
      notes: r.notes,
      attachmentName: r.attachmentName,
      attachmentData: r.attachmentData,
      maintenanceItemId: r.maintenanceItemId,
      serviceRecordId: r.id,
      isRecurring: false,
      recurrenceIntervalMonths: null,
      createdAt: r.createdAt,
    }));

  return [...filteredExpenses, ...unlinkedServiceAsExpenses].sort((a, b) =>
    b.date.localeCompare(a.date)
  );
}

export function computeExpenseAnalytics(
  unifiedExpenses: Expense[],
  upcomingForecast12m: number,
  ownershipMonths: number,
  totalKmDriven: number
): ExpenseAnalytics {
  let totalLifetimeExpenditure = 0;
  let totalMaintenanceExpenditure = 0;
  let totalFuelExpenditure = 0;
  let totalRepairExpenditure = 0;
  let totalOwnershipExpenditure = 0;
  let totalOperatingExpenditure = 0;
  let totalOtherExpenditure = 0;

  const categoryMap = new Map<string, { group: ExpenseGroup; amount: number; count: number }>();
  const monthlyMap = new Map<
    string,
    { total: number; maintenance: number; fuel: number; ownership: number; other: number }
  >();
  const annualMap = new Map<
    string,
    { total: number; maintenance: number; fuel: number; ownership: number }
  >();

  for (const exp of unifiedExpenses) {
    // Non-cash depreciation entries are excluded from cash lifetime expenditure if entered separately
    if (exp.category === 'Depreciation') continue;

    const amt = exp.amount || 0;
    totalLifetimeExpenditure += amt;

    if (exp.expenseGroup === 'Maintenance & Repairs') {
      if (exp.category === 'Unexpected Repairs') {
        totalRepairExpenditure += amt;
      } else {
        totalMaintenanceExpenditure += amt;
      }
    } else if (exp.expenseGroup === 'Operating Expenses') {
      totalOperatingExpenditure += amt;
      if (exp.category === 'Fuel') {
        totalFuelExpenditure += amt;
      }
    } else if (exp.expenseGroup === 'Ownership Expenses') {
      totalOwnershipExpenditure += amt;
    } else {
      totalOtherExpenditure += amt;
    }

    const catKey = exp.category;
    const prevCat = categoryMap.get(catKey) ?? { group: exp.expenseGroup, amount: 0, count: 0 };
    categoryMap.set(catKey, {
      group: exp.expenseGroup,
      amount: round2(prevCat.amount + amt),
      count: prevCat.count + 1,
    });

    const monthKey = exp.date.slice(0, 7);
    const prevMonth = monthlyMap.get(monthKey) ?? {
      total: 0,
      maintenance: 0,
      fuel: 0,
      ownership: 0,
      other: 0,
    };
    prevMonth.total = round2(prevMonth.total + amt);
    if (exp.expenseGroup === 'Maintenance & Repairs') prevMonth.maintenance = round2(prevMonth.maintenance + amt);
    else if (exp.category === 'Fuel') prevMonth.fuel = round2(prevMonth.fuel + amt);
    else if (exp.expenseGroup === 'Ownership Expenses') prevMonth.ownership = round2(prevMonth.ownership + amt);
    else prevMonth.other = round2(prevMonth.other + amt);
    monthlyMap.set(monthKey, prevMonth);

    const yearKey = exp.date.slice(0, 4);
    const prevYear = annualMap.get(yearKey) ?? { total: 0, maintenance: 0, fuel: 0, ownership: 0 };
    prevYear.total = round2(prevYear.total + amt);
    if (exp.expenseGroup === 'Maintenance & Repairs') prevYear.maintenance = round2(prevYear.maintenance + amt);
    else if (exp.category === 'Fuel') prevYear.fuel = round2(prevYear.fuel + amt);
    else if (exp.expenseGroup === 'Ownership Expenses') prevYear.ownership = round2(prevYear.ownership + amt);
    annualMap.set(yearKey, prevYear);
  }

  const monthsDenom = Math.max(1, ownershipMonths);
  const avgMonthlyExpenditure = round2(totalLifetimeExpenditure / monthsDenom);
  const avgAnnualExpenditure = round2(avgMonthlyExpenditure * 12);
  const costPer1000Km =
    totalKmDriven > 0 ? round2((totalLifetimeExpenditure / totalKmDriven) * 1000) : 0;

  const byCategory = Array.from(categoryMap.entries())
    .map(([category, v]) => ({ category, ...v }))
    .sort((a, b) => b.amount - a.amount);

  const highestCategory =
    byCategory.length > 0 ? { name: byCategory[0].category, amount: byCategory[0].amount } : null;

  // Estimate recurring non-maintenance annual spend (operating + ownership) + upcoming 12m maintenance forecast
  const recurringNonMaintAnnual = round2(
    ((totalOperatingExpenditure + totalOwnershipExpenditure + totalOtherExpenditure) / monthsDenom) * 12
  );
  const predictedNextYearExpenditure = round2(recurringNonMaintAnnual + upcomingForecast12m);

  const monthlySeries = Array.from(monthlyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, v]) => ({
      month,
      ...v,
      estimated: avgMonthlyExpenditure,
    }));

  const annualSeries = Array.from(annualMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([year, v]) => ({ year, ...v }));

  return {
    totalLifetimeExpenditure: round2(totalLifetimeExpenditure),
    totalMaintenanceExpenditure: round2(totalMaintenanceExpenditure + totalRepairExpenditure),
    totalFuelExpenditure: round2(totalFuelExpenditure),
    totalRepairExpenditure: round2(totalRepairExpenditure),
    totalOwnershipExpenditure: round2(totalOwnershipExpenditure),
    totalOperatingExpenditure: round2(totalOperatingExpenditure),
    totalOtherExpenditure: round2(totalOtherExpenditure),
    avgMonthlyExpenditure,
    avgAnnualExpenditure,
    costPer1000Km,
    highestCategory,
    upcomingObligations12m: round2(upcomingForecast12m),
    predictedNextYearExpenditure,
    byCategory,
    monthlySeries,
    annualSeries,
  };
}

export function computeTcoAnalytics(
  vehicle: Vehicle,
  unifiedExpenses: Expense[],
  mileageIntel: MileageIntelligence,
  selectedGroups: ExpenseGroup[],
  includePurchasePriceInCostPerKm = false,
  includeDepreciationInCostPerKm = false
): TcoAnalytics {
  let cashOwnershipExpenses = 0;
  let cashOperatingExpenses = 0;
  let cashMaintenanceAndRepairs = 0;
  let cashOtherExpenses = 0;
  let explicitDepreciationRecords = 0;

  for (const exp of unifiedExpenses) {
    if (exp.category === 'Depreciation') {
      explicitDepreciationRecords += exp.amount;
      continue;
    }
    switch (exp.expenseGroup) {
      case 'Ownership Expenses':
        cashOwnershipExpenses += exp.amount;
        break;
      case 'Operating Expenses':
        cashOperatingExpenses += exp.amount;
        break;
      case 'Maintenance & Repairs':
        cashMaintenanceAndRepairs += exp.amount;
        break;
      case 'Other Expenses':
        cashOtherExpenses += exp.amount;
        break;
    }
  }

  const totalCashExpenditureExcludingPurchase = round2(
    cashOwnershipExpenses + cashOperatingExpenses + cashMaintenanceAndRepairs + cashOtherExpenses
  );
  const totalCashOutlayWithPurchase = round2(
    vehicle.purchasePrice + totalCashExpenditureExcludingPurchase
  );

  // Non-cash depreciation: compound annual depreciation rate applied over ownership duration (or explicit records)
  const annualRate = clamp(vehicle.estimatedAnnualDepreciationPct || 0, 0, 50) / 100;
  const formulaDepreciation =
    vehicle.purchasePrice > 0 && annualRate > 0
      ? vehicle.purchasePrice * (1 - Math.pow(1 - annualRate, Math.max(0, mileageIntel.ownershipYears)))
      : 0;
  const estimatedDepreciationNonCash = round2(
    explicitDepreciationRecords > 0 ? explicitDepreciationRecords : formulaDepreciation
  );

  const totalCostOfOwnershipWithDepreciation = round2(
    totalCashExpenditureExcludingPurchase + estimatedDepreciationNonCash
  );

  let selectedCategoriesTotal = 0;
  if (selectedGroups.includes('Maintenance & Repairs')) selectedCategoriesTotal += cashMaintenanceAndRepairs;
  if (selectedGroups.includes('Operating Expenses')) selectedCategoriesTotal += cashOperatingExpenses;
  if (selectedGroups.includes('Ownership Expenses')) selectedCategoriesTotal += cashOwnershipExpenses;
  if (selectedGroups.includes('Other Expenses')) selectedCategoriesTotal += cashOtherExpenses;
  if (includePurchasePriceInCostPerKm) selectedCategoriesTotal += vehicle.purchasePrice;
  if (includeDepreciationInCostPerKm) selectedCategoriesTotal += estimatedDepreciationNonCash;

  const totalKmDriven = Math.max(0, mileageIntel.totalDrivenSincePurchase);
  const costPerKm = totalKmDriven > 0 ? round2(selectedCategoriesTotal / totalKmDriven) : 0;

  const ownershipMonths = Math.max(1, mileageIntel.ownershipMonths);
  const ownershipYears = Math.max(1 / 12, mileageIntel.ownershipYears);
  const monthlyOwnershipCost = round2(totalCashExpenditureExcludingPurchase / ownershipMonths);
  const annualOwnershipCost = round2(totalCashExpenditureExcludingPurchase / ownershipYears);

  return {
    purchasePrice: round2(vehicle.purchasePrice),
    cashOwnershipExpenses: round2(cashOwnershipExpenses),
    cashOperatingExpenses: round2(cashOperatingExpenses),
    cashMaintenanceAndRepairs: round2(cashMaintenanceAndRepairs),
    cashOtherExpenses: round2(cashOtherExpenses),
    totalCashExpenditureExcludingPurchase,
    totalCashOutlayWithPurchase,
    estimatedDepreciationNonCash,
    totalCostOfOwnershipWithDepreciation,
    selectedCategoriesTotal: round2(selectedCategoriesTotal),
    costPerKm,
    monthlyOwnershipCost,
    annualOwnershipCost,
    totalKmDriven,
  };
}

// ---------------------------------------------------------------------------
// 5. MAINTENANCE HEALTH SCORE ENGINE (Section 9)
// ---------------------------------------------------------------------------

export function computeHealthScore(
  progressList: MaintenanceProgress[],
  serviceRecords: ServiceRecord[]
): HealthScoreBreakdown {
  const activeItems = progressList.filter((p) => p.item.isActive);
  let score = 100;
  const factors: HealthScoreFactor[] = [];

  const overdueItems = activeItems.filter((p) => p.status === 'overdue');
  const dueSoonItems = activeItems.filter((p) => p.status === 'due_soon');
  const approachingItems = activeItems.filter((p) => p.status === 'approaching');
  const unresolvedItems = activeItems.filter((p) => p.item.isUnresolvedIssue);

  // 1. Overdue maintenance (-15 pts each, capped at -45)
  if (overdueItems.length > 0) {
    const deduction = Math.min(45, overdueItems.length * 15);
    score -= deduction;
    factors.push({
      label: `Overdue Maintenance (${overdueItems.length})`,
      impact: -deduction,
      detail: overdueItems.map((p) => p.item.name).join(', '),
      severity: 'negative',
    });
  } else {
    factors.push({
      label: 'Zero Overdue Services',
      impact: 0,
      detail: 'All active scheduled items are within service limits.',
      severity: 'positive',
    });
  }

  // 2. Due soon (<20% remaining) (-6 pts each, capped at -18)
  if (dueSoonItems.length > 0) {
    const deduction = Math.min(18, dueSoonItems.length * 6);
    score -= deduction;
    factors.push({
      label: `Urgent Upcoming Services (${dueSoonItems.length})`,
      impact: -deduction,
      detail: `${dueSoonItems.map((p) => p.item.name).join(', ')} under 20% remaining.`,
      severity: 'warning',
    });
  }

  // 3. Approaching (20-50%) (-2 pts each, capped at -8)
  if (approachingItems.length > 0) {
    const deduction = Math.min(8, approachingItems.length * 2);
    score -= deduction;
    factors.push({
      label: `Approaching Service Window (${approachingItems.length})`,
      impact: -deduction,
      detail: `${approachingItems.length} item(s) between 20% and 50% remaining.`,
      severity: 'neutral',
    });
  }

  // 4. Unresolved maintenance issues (-12 pts each, capped at -24)
  if (unresolvedItems.length > 0) {
    const deduction = Math.min(24, unresolvedItems.length * 12);
    score -= deduction;
    factors.push({
      label: `Unresolved Issues Flagged (${unresolvedItems.length})`,
      impact: -deduction,
      detail: unresolvedItems.map((p) => p.item.name).join(', '),
      severity: 'negative',
    });
  }

  // 5. Missed / significantly late historical intervals (>30 days past predicted date)
  const lateRecords = serviceRecords.filter((r) => {
    if (!r.predictedDateAtService) return false;
    return daysBetween(r.predictedDateAtService, r.serviceDate) > 30;
  });
  if (lateRecords.length > 0) {
    const deduction = Math.min(12, lateRecords.length * 4);
    score -= deduction;
    factors.push({
      label: `Late Historical Services (${lateRecords.length})`,
      impact: -deduction,
      detail: `${lateRecords.length} past service(s) completed more than 30 days after predicted date.`,
      severity: 'warning',
    });
  }

  // 6. Service history completeness & compliance bonus/penalty
  if (serviceRecords.length === 0) {
    score -= 10;
    factors.push({
      label: 'No Logged Service History',
      impact: -10,
      detail: 'Log completed services to establish verified maintenance compliance.',
      severity: 'warning',
    });
  } else {
    const onTimeCount = serviceRecords.length - lateRecords.length;
    const complianceRate = Math.round((onTimeCount / serviceRecords.length) * 100);
    factors.push({
      label: `Logged Service Compliance (${complianceRate}%)`,
      impact: 0,
      detail: `${serviceRecords.length} completed record(s) archived (${onTimeCount} on schedule).`,
      severity: complianceRate >= 80 ? 'positive' : 'neutral',
    });
  }

  score = clamp(Math.round(score), 0, 100);

  let rating: HealthScoreBreakdown['rating'] = 'Excellent';
  if (score < 45) rating = 'Critical';
  else if (score < 65) rating = 'Needs Attention';
  else if (score < 80) rating = 'Fair';
  else if (score < 90) rating = 'Good';

  return {
    score,
    rating,
    factors,
    disclaimer:
      'Informational Schedule Metric Only: This Maintenance Health Score reflects logged service intervals, compliance history, and recorded issues. It does not represent actual mechanical condition and does not replace a certified physical vehicle inspection.',
  };
}

// ---------------------------------------------------------------------------
// 6. SMART RECOMMENDATIONS & ACTUAL VS PREDICTED ANALYTICS (Sections 10 & 11)
// ---------------------------------------------------------------------------

export function computeSmartRecommendations(
  progressList: MaintenanceProgress[],
  serviceRecords: ServiceRecord[],
  referenceDateStr: string
): SmartRecommendation[] {
  const recs: SmartRecommendation[] = [];

  for (const p of progressList) {
    if (!p.item.isActive) continue;
    if (p.status === 'overdue') {
      recs.push({
        id: `rec-overdue-${p.item.id}`,
        title: `${p.item.name} is Overdue`,
        description: `${p.item.name} (${p.item.scheduleSource === 'manufacturer' ? 'Manufacturer schedule' : 'User-defined schedule'}) has exceeded its ${p.limitingFactor} limit. Estimated cost: ${p.costStats.activeForecastCost.toLocaleString()} SAR.`,
        severity: 'urgent',
        category: 'overdue',
        sourceType: p.item.scheduleSource,
        relatedItemId: p.item.id,
      });
    } else if (p.status === 'due_soon') {
      recs.push({
        id: `rec-soon-${p.item.id}`,
        title: `Plan Upcoming ${p.item.name}`,
        description: `${p.effectiveRemainingPct}% remaining (${p.remainingKm !== null ? `${p.remainingKm.toLocaleString()} km` : ''}${p.remainingKm !== null && p.remainingDays !== null ? ' / ' : ''}${p.remainingDays !== null ? `${p.remainingDays} days` : ''}). Book a workshop slot soon.`,
        severity: 'warning',
        category: 'approaching',
        sourceType: p.item.scheduleSource,
        relatedItemId: p.item.id,
      });
    }

    // Check if most recent actual cost is >25% above historical average
    if (
      p.costStats.historicalCount >= 2 &&
      p.costStats.mostRecentActual !== null &&
      p.costStats.historicalAvg !== null &&
      p.costStats.mostRecentActual > p.costStats.historicalAvg * 1.25
    ) {
      const pctAbove = Math.round(
        ((p.costStats.mostRecentActual - p.costStats.historicalAvg) / p.costStats.historicalAvg) * 100
      );
      recs.push({
        id: `rec-spike-${p.item.id}`,
        title: `Higher-Than-Average Cost for ${p.item.name}`,
        description: `Last recorded cost (${p.costStats.mostRecentActual.toLocaleString()} SAR) was ${pctAbove}% above your historical average (${p.costStats.historicalAvg.toLocaleString()} SAR). Compare workshop quotes before next service.`,
        severity: 'warning',
        category: 'cost_spike',
        sourceType: 'analytics',
        relatedItemId: p.item.id,
      });
    }
  }

  // Repeated repairs detection (same maintenance name or category >= 2 times within 365 days)
  const oneYearAgo = addDays(referenceDateStr, -365);
  const recentRecords = serviceRecords.filter((r) => r.serviceDate >= oneYearAgo);
  const byName = new Map<string, ServiceRecord[]>();
  for (const r of recentRecords) {
    const key = r.maintenanceName.toLowerCase();
    const list = byName.get(key) ?? [];
    list.push(r);
    byName.set(key, list);
  }
  for (const [, list] of byName.entries()) {
    if (list.length >= 3) {
      recs.push({
        id: `rec-repeat-${list[0].id}`,
        title: `Frequent Service Pattern: ${list[0].maintenanceName}`,
        description: `Logged ${list.length} times in the past 12 months totaling ${list.reduce((s, r) => s + r.totalCost, 0).toLocaleString()} SAR. Review part quality or underlying wear causes.`,
        severity: 'warning',
        category: 'repeated_repair',
        sourceType: 'analytics',
      });
    }
  }

  // Increasing maintenance cost trend (compare first half vs second half of logged services)
  const chrono = [...serviceRecords].sort((a, b) => a.serviceDate.localeCompare(b.serviceDate));
  if (chrono.length >= 4) {
    const mid = Math.floor(chrono.length / 2);
    const earlyAvg = chrono.slice(0, mid).reduce((s, r) => s + r.totalCost, 0) / mid;
    const lateAvg =
      chrono.slice(mid).reduce((s, r) => s + r.totalCost, 0) / (chrono.length - mid);
    if (earlyAvg > 0 && lateAvg > earlyAvg * 1.2) {
      const incPct = Math.round(((lateAvg - earlyAvg) / earlyAvg) * 100);
      recs.push({
        id: 'rec-cost-trend',
        title: 'Upward Maintenance Cost Trend Detected',
        description: `Recent service visits average ${Math.round(lateAvg).toLocaleString()} SAR compared to ${Math.round(earlyAvg).toLocaleString()} SAR earlier (+${incPct}%). Consider switching your forecast method to Weighted Historical Average.`,
        severity: 'info',
        category: 'cost_trend',
        sourceType: 'analytics',
      });
    }
  }

  // Distinguish manufacturer vs user schedule coverage
  const mfgCount = progressList.filter((p) => p.item.scheduleSource === 'manufacturer').length;
  if (mfgCount === 0 && progressList.length > 0) {
    recs.push({
      id: 'rec-mfg-schedule',
      title: 'Add Manufacturer Service Intervals',
      description:
        'All current maintenance items are user-defined. Enter intervals from your official owner manual to track factory warranty schedules separately.',
      severity: 'info',
      category: 'schedule_gap',
      sourceType: 'user',
    });
  }

  return recs;
}

export function computeActualVsPredicted(
  serviceRecords: ServiceRecord[],
  mileageIntel: MileageIntelligence
): ActualVsPredictedAnalytics {
  const costComparisons = serviceRecords
    .filter((r) => r.estimatedCostAtService !== null && r.estimatedCostAtService > 0)
    .map((r) => {
      const est = r.estimatedCostAtService as number;
      const variance = round2(r.totalCost - est);
      const variancePct = round2((variance / est) * 100);
      return {
        id: r.id,
        name: r.maintenanceName,
        date: r.serviceDate,
        estimated: est,
        actual: r.totalCost,
        variance,
        variancePct,
      };
    });

  const dateComparisons = serviceRecords
    .filter((r) => r.predictedDateAtService !== null)
    .map((r) => {
      const predictedDate = r.predictedDateAtService as string;
      const daysDelta = Math.round(daysBetween(predictedDate, r.serviceDate));
      return {
        id: r.id,
        name: r.maintenanceName,
        predictedDate,
        actualDate: r.serviceDate,
        daysDelta,
      };
    });

  const costAccuracyPct =
    costComparisons.length > 0
      ? round2(
          clamp(
            100 -
              costComparisons.reduce((s, c) => s + Math.abs(c.variancePct), 0) /
                costComparisons.length,
            0,
            100
          )
        )
      : null;

  const dateAccuracyPct =
    dateComparisons.length > 0
      ? round2(
          clamp(
            100 -
              (dateComparisons.reduce((s, d) => s + Math.min(60, Math.abs(d.daysDelta)), 0) /
                dateComparisons.length /
                60) *
                100,
            0,
            100
          )
        )
      : null;

  // Mileage accuracy from historical trend points with both actual and predicted
  const mileagePairs = mileageIntel.trendPoints.filter(
    (p) => p.actual !== null && p.actual > 0 && p.predicted > 0
  );
  const mileageAccuracyPct =
    mileagePairs.length >= 2
      ? round2(
          clamp(
            100 -
              (mileagePairs.reduce(
                (s, p) => s + (Math.abs((p.actual as number) - p.predicted) / (p.actual as number)) * 100,
                0
              ) /
                mileagePairs.length),
            0,
            100
          )
        )
      : null;

  const available = [mileageAccuracyPct, costAccuracyPct, dateAccuracyPct].filter(
    (v): v is number => v !== null
  );
  const overallAccuracyPct =
    available.length > 0
      ? round2(available.reduce((s, v) => s + v, 0) / available.length)
      : null;

  const assumptionAdvice: string[] = [];
  if (costComparisons.length > 0) {
    const avgCostVar =
      costComparisons.reduce((s, c) => s + c.variancePct, 0) / costComparisons.length;
    if (avgCostVar > 10) {
      assumptionAdvice.push(
        `Actual maintenance costs exceed estimates by an average of +${round2(avgCostVar)}%. Consider updating expected parts/labor costs or switching to Weighted Historical Average.`
      );
    } else if (avgCostVar < -10) {
      assumptionAdvice.push(
        `Actual costs are ${Math.abs(round2(avgCostVar))}% lower than estimated. Your budget buffer is conservative.`
      );
    } else {
      assumptionAdvice.push('Maintenance cost estimates are well-calibrated within ±10% of actual spend.');
    }
  }

  if (mileageIntel.recent3MonthAvgMonthly && Math.abs(mileageIntel.recent3MonthAvgMonthly - mileageIntel.activeMonthlyRateKm) > 250) {
    assumptionAdvice.push(
      `Recent 3-month driving (${mileageIntel.recent3MonthAvgMonthly.toLocaleString()} km/mo) differs from your active forecast rate (${mileageIntel.activeMonthlyRateKm.toLocaleString()} km/mo). Consider switching to Weighted mileage mode.`
    );
  }

  if (assumptionAdvice.length === 0) {
    assumptionAdvice.push('Log more completed services and odometer readings to refine forecasting accuracy.');
  }

  return {
    costComparisons,
    dateComparisons,
    mileageAccuracyPct,
    costAccuracyPct,
    dateAccuracyPct,
    overallAccuracyPct,
    assumptionAdvice,
  };
}

// ---------------------------------------------------------------------------
// 7. CALENDAR & NOTIFICATION RULE ENGINE (Phase 9)
// ---------------------------------------------------------------------------

export function buildCalendarEvents(
  vehicle: Vehicle,
  progressList: MaintenanceProgress[],
  serviceRecords: ServiceRecord[],
  expenses: Expense[],
  referenceDateStr: string
): CalendarEvent[] {
  const events: CalendarEvent[] = [];

  for (const r of serviceRecords) {
    events.push({
      id: `cal-sr-${r.id}`,
      date: r.serviceDate,
      title: r.maintenanceName,
      type: 'completed',
      amount: r.totalCost,
      mileage: r.actualMileage,
      category: r.category,
      description: `Completed at ${r.workshop || 'Workshop'} (${r.actualMileage.toLocaleString()} km). Total: ${r.totalCost.toLocaleString()} SAR.`,
      vehicleId: r.vehicleId,
    });
  }

  for (const p of progressList) {
    if (!p.item.isActive || !p.nextScheduledDate) continue;
    const isOverdue = p.status === 'overdue';
    events.push({
      id: `cal-due-${p.item.id}`,
      date: p.nextScheduledDate,
      title: `${p.item.name} (${p.statusLabel})`,
      type: isOverdue ? 'overdue' : p.limitingFactor === 'mileage' ? 'predicted' : 'upcoming',
      amount: p.costStats.activeForecastCost,
      mileage: p.nextScheduledMileage,
      category: p.item.category,
      description: `Next ${p.limitingFactor === 'mileage' ? 'predicted' : 'scheduled'} service. Est. ${p.costStats.activeForecastCost.toLocaleString()} SAR${p.nextScheduledMileage ? ` at ${p.nextScheduledMileage.toLocaleString()} km` : ''}.`,
      vehicleId: p.item.vehicleId,
    });
  }

  // Document expirations
  const expirations: Array<{ label: string; date: string | null }> = [
    { label: 'Insurance Expiration', date: vehicle.insuranceExpiration },
    { label: 'Registration Expiration', date: vehicle.registrationExpiration },
    { label: 'Warranty Expiration', date: vehicle.warrantyExpiration },
  ];
  for (const exp of expirations) {
    if (!exp.date) continue;
    events.push({
      id: `cal-exp-${vehicle.id}-${exp.label.toLowerCase().replace(/\s+/g, '-')}`,
      date: exp.date,
      title: `${vehicle.make} ${vehicle.model} — ${exp.label}`,
      type: 'expiration',
      category: 'Ownership Compliance',
      description: `${exp.label} for ${vehicle.make} ${vehicle.model} (${vehicle.licensePlate}).`,
      vehicleId: vehicle.id,
    });
  }

  // Recurring expenses projected up to 12 months ahead
  const horizonEnd = addMonths(referenceDateStr, 12);
  for (const exp of expenses) {
    if (!exp.isRecurring || !exp.recurrenceIntervalMonths || exp.recurrenceIntervalMonths <= 0) {
      continue;
    }
    let nextDate = addMonths(exp.date, exp.recurrenceIntervalMonths);
    let safety = 0;
    while (nextDate <= horizonEnd && safety < 24) {
      if (nextDate >= addDays(referenceDateStr, -30)) {
        events.push({
          id: `cal-rec-${exp.id}-${nextDate}`,
          date: nextDate,
          title: `Recurring: ${exp.name}`,
          type: 'recurring',
          amount: exp.amount,
          category: exp.category,
          description: `Recurring ${exp.category} expense (${exp.amount.toLocaleString()} SAR every ${exp.recurrenceIntervalMonths} month(s)).`,
          vehicleId: exp.vehicleId,
        });
      }
      nextDate = addMonths(nextDate, exp.recurrenceIntervalMonths);
      safety++;
    }
  }

  return events.sort((a, b) => a.date.localeCompare(b.date));
}

export interface PendingNotificationCandidate {
  vehicleId: string;
  alertKey: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'urgent' | 'overdue';
  category: string;
}

export function evaluateNotificationTriggers(
  vehicle: Vehicle,
  progressList: MaintenanceProgress[],
  expenses: Expense[],
  settings: AppSettings,
  referenceDateStr: string
): PendingNotificationCandidate[] {
  if (!settings.notifications.enabled) return [];
  const cfg = settings.notifications;
  const alerts: PendingNotificationCandidate[] = [];

  for (const p of progressList) {
    if (!p.item.isActive) continue;
    const usedPct = 100 - p.effectiveRemainingPct;
    const vName = `${vehicle.modelYear} ${vehicle.make} ${vehicle.model}`;

    if (p.status === 'overdue' && cfg.onOverdue) {
      alerts.push({
        vehicleId: vehicle.id,
        alertKey: `maint-overdue-${p.item.id}-${p.item.lastServiceDate || 'init'}`,
        title: `Overdue: ${p.item.name}`,
        body: `${vName} — ${p.item.name} is overdue (${p.remainingKm !== null ? `${p.remainingKm.toLocaleString()} km` : `${p.remainingDays} days`}).`,
        severity: 'overdue',
        category: 'Maintenance',
      });
    } else if (usedPct >= 90 && cfg.threshold90) {
      alerts.push({
        vehicleId: vehicle.id,
        alertKey: `maint-90-${p.item.id}-${p.item.lastServiceDate || 'init'}`,
        title: `90% Reached: ${p.item.name}`,
        body: `${vName} — ${p.item.name} is due soon (${p.effectiveRemainingPct}% remaining).`,
        severity: 'urgent',
        category: 'Maintenance',
      });
    } else if (usedPct >= 75 && cfg.threshold75) {
      alerts.push({
        vehicleId: vehicle.id,
        alertKey: `maint-75-${p.item.id}-${p.item.lastServiceDate || 'init'}`,
        title: `75% Reached: ${p.item.name}`,
        body: `${vName} — ${p.item.name} is approaching service (${p.effectiveRemainingPct}% remaining).`,
        severity: 'warning',
        category: 'Maintenance',
      });
    } else if (usedPct >= 50 && cfg.threshold50) {
      alerts.push({
        vehicleId: vehicle.id,
        alertKey: `maint-50-${p.item.id}-${p.item.lastServiceDate || 'init'}`,
        title: `50% Interval: ${p.item.name}`,
        body: `${vName} — ${p.item.name} has reached halfway (${p.effectiveRemainingPct}% remaining).`,
        severity: 'info',
        category: 'Maintenance',
      });
    }
  }

  // Expirations
  const leadDays = cfg.expirationLeadDays || 30;
  const checkExp = (label: string, dateStr: string | null) => {
    if (!dateStr) return;
    const daysLeft = Math.round(daysBetween(referenceDateStr, dateStr));
    if (daysLeft <= leadDays) {
      alerts.push({
        vehicleId: vehicle.id,
        alertKey: `exp-${label.toLowerCase()}-${vehicle.id}-${dateStr}`,
        title: daysLeft < 0 ? `${label} Expired` : `${label} Expiring Soon`,
        body: `${vehicle.modelYear} ${vehicle.make} ${vehicle.model} ${label.toLowerCase()} ${daysLeft < 0 ? `expired ${Math.abs(daysLeft)} days ago` : `expires in ${daysLeft} days`} (${dateStr}).`,
        severity: daysLeft < 0 ? 'overdue' : daysLeft <= 7 ? 'urgent' : 'warning',
        category: 'Compliance',
      });
    }
  };
  checkExp('Insurance', vehicle.insuranceExpiration);
  checkExp('Registration', vehicle.registrationExpiration);
  checkExp('Warranty', vehicle.warrantyExpiration);

  // Recurring expenses
  const recLead = cfg.recurringLeadDays || 14;
  for (const exp of expenses) {
    if (!exp.isRecurring || !exp.recurrenceIntervalMonths) continue;
    let nextDate = addMonths(exp.date, exp.recurrenceIntervalMonths);
    let guard = 0;
    while (nextDate < referenceDateStr && guard < 36) {
      nextDate = addMonths(nextDate, exp.recurrenceIntervalMonths);
      guard++;
    }
    const daysLeft = Math.round(daysBetween(referenceDateStr, nextDate));
    if (daysLeft >= 0 && daysLeft <= recLead) {
      alerts.push({
        vehicleId: vehicle.id,
        alertKey: `rec-exp-${exp.id}-${nextDate}`,
        title: `Upcoming Recurring Expense: ${exp.name}`,
        body: `${exp.name} (${exp.amount.toLocaleString()} SAR) is expected on ${nextDate}.`,
        severity: 'info',
        category: 'Expense',
      });
    }
  }

  return alerts;
}
