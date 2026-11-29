export type ForecastMethod = 'manual' | 'historical_avg' | 'most_recent' | 'weighted_avg';
export type MileagePredictionMode = 'automatic' | 'manual' | 'weighted';
export type MaintenanceStatus = 'healthy' | 'approaching' | 'due_soon' | 'overdue';
export type ScheduleSource = 'manufacturer' | 'user';
export type IntervalType = 'mileage' | 'time' | 'both' | 'one_time';
export type ThemeMode = 'light' | 'dark';

export type NavSection =
  | 'dashboard'
  | 'vehicles'
  | 'maintenance'
  | 'service-history'
  | 'upcoming'
  | 'calendar'
  | 'expenses'
  | 'cost-forecast'
  | 'mileage'
  | 'health'
  | 'ai-insights'
  | 'reports'
  | 'settings';

export type ExpenseGroup =
  | 'Maintenance & Repairs'
  | 'Operating Expenses'
  | 'Ownership Expenses'
  | 'Other Expenses';

export const EXPENSE_CATEGORIES: Record<ExpenseGroup, string[]> = {
  'Maintenance & Repairs': [
    'Scheduled Maintenance',
    'Unexpected Repairs',
    'Replacement Parts',
    'Labor Costs',
    'Inspection Costs',
  ],
  'Operating Expenses': [
    'Fuel',
    'Engine Oil & Fluids',
    'Car Washing',
    'Detailing',
    'Tires',
    'Parking',
    'Tolls',
  ],
  'Ownership Expenses': [
    'Insurance',
    'Vehicle Registration',
    'Inspection Fees',
    'Financing Payments',
    'Depreciation',
  ],
  'Other Expenses': [
    'Accessories',
    'Modifications',
    'Fines',
    'Roadside Assistance',
    'Custom',
  ],
};

export const MAINTENANCE_CATEGORIES = [
  'Engine & Oil',
  'Filters',
  'Transmission & Drivetrain',
  'Braking System',
  'Cooling & Fluids',
  'Ignition & Electrical',
  'Tires & Suspension',
  'Steering & Alignment',
  'Turbo & Forced Induction',
  'General Inspection',
  'Custom',
] as const;

export interface Vehicle {
  id: string;
  make: string;
  model: string;
  trim: string;
  modelYear: number;
  inServiceDate: string | null;
  purchaseDate: string;
  initialMileage: number;
  currentActualMileage: number;
  lastOdometerDate: string;
  imageUrl: string | null;
  engine: string;
  transmission: string;
  vin: string;
  licensePlate: string;
  purchasePrice: number;
  estimatedAnnualDepreciationPct: number;
  warrantyExpiration: string | null;
  insuranceExpiration: string | null;
  registrationExpiration: string | null;
  mileagePredictionMode: MileagePredictionMode;
  manualMonthlyMileage: number;
  customPredictionMonths: number;
  createdAt: string;
}

export interface MaintenanceItem {
  id: string;
  vehicleId: string;
  name: string;
  category: string;
  scheduleSource: ScheduleSource;
  intervalType: IntervalType;
  intervalKm: number | null;
  intervalMonths: number | null;
  lastServiceDate: string | null;
  lastServiceMileage: number | null;
  expectedPartsCost: number;
  expectedLaborCost: number;
  expectedAdditionalCost: number;
  upcomingOverrideCost: number | null;
  customReminderKm: number | null;
  customReminderDays: number | null;
  isActive: boolean;
  isUnresolvedIssue: boolean;
  notes: string;
  createdAt: string;
}

export interface ServiceRecord {
  id: string;
  vehicleId: string;
  maintenanceItemId: string | null;
  maintenanceName: string;
  category: string;
  serviceDate: string;
  actualMileage: number;
  brandPartNumber: string;
  workshop: string;
  partsCost: number;
  laborCost: number;
  additionalCost: number;
  totalCost: number;
  predictedDateAtService: string | null;
  predictedMileageAtService: number | null;
  estimatedCostAtService: number | null;
  notes: string;
  attachmentName: string | null;
  attachmentData: string | null;
  createdAt: string;
}

export interface Expense {
  id: string;
  vehicleId: string;
  name: string;
  expenseGroup: ExpenseGroup;
  category: string;
  amount: number;
  date: string;
  odometer: number | null;
  vendor: string;
  paymentMethod: string;
  notes: string;
  attachmentName: string | null;
  attachmentData: string | null;
  maintenanceItemId: string | null;
  serviceRecordId: string | null;
  isRecurring: boolean;
  recurrenceIntervalMonths: number | null;
  createdAt: string;
}

export interface OdometerReading {
  id: string;
  vehicleId: string;
  readingDate: string;
  mileage: number;
  source: 'manual' | 'service' | 'expense' | 'initial';
  notes: string;
  createdAt: string;
}

export interface NotificationLog {
  id: string;
  vehicleId: string;
  alertKey: string;
  title: string;
  body: string;
  severity: 'info' | 'warning' | 'urgent' | 'overdue';
  category: string;
  isRead: boolean;
  triggeredAt: string;
}

export interface DashboardWidgetConfig {
  showVehicleHero: boolean;
  showHealthScore: boolean;
  showUpcomingDue: boolean;
  showExpenseSummary: boolean;
  showMileageTrend: boolean;
  showForecastStrip: boolean;
}

export interface NotificationSettings {
  enabled: boolean;
  threshold50: boolean;
  threshold75: boolean;
  threshold90: boolean;
  onDue: boolean;
  onOverdue: boolean;
  expirationLeadDays: number;
  recurringLeadDays: number;
  systemTrayMode: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  currency: string;
  forecastMethod: ForecastMethod;
  aiEnabled: boolean;
  autoBackupEnabled: boolean;
  lastBackupAt: string | null;
  notifications: NotificationSettings;
  dashboardWidgets: DashboardWidgetConfig;
}

// Computed domain outputs
export interface MileageAnomaly {
  readingId: string;
  date: string;
  mileage: number;
  previousMileage: number;
  type: 'decrease' | 'spike';
  message: string;
}

export interface MileageIntelligence {
  currentActualMileage: number;
  lastActualDate: string;
  estimatedCurrentMileage: number;
  estimatedDeltaSinceLastActual: number;
  avgDailyKm: number;
  avgMonthlyKm: number;
  avgYearlyKm: number;
  recent3MonthAvgMonthly: number | null;
  recent6MonthAvgMonthly: number | null;
  recent12MonthAvgMonthly: number | null;
  weightedMonthlyKm: number;
  activeMonthlyRateKm: number;
  predictionMode: MileagePredictionMode;
  vehicleAgeYears: number;
  vehicleAgeLabel: string;
  isModelYearApproximation: boolean;
  ownershipMonths: number;
  ownershipYears: number;
  totalDrivenSincePurchase: number;
  estimatedLifetimeMileageAt10Yrs: number;
  anomalies: MileageAnomaly[];
  trendPoints: Array<{
    date: string;
    label: string;
    actual: number | null;
    predicted: number;
  }>;
}

export interface MaintenanceCostStats {
  expectedTotal: number;
  historicalCount: number;
  historicalAvg: number | null;
  mostRecentActual: number | null;
  weightedAvg: number | null;
  minRecorded: number | null;
  maxRecorded: number | null;
  activeForecastCost: number;
  forecastSourceLabel: string;
  hasOverride: boolean;
}

export interface MaintenanceProgress {
  item: MaintenanceItem;
  nextScheduledMileage: number | null;
  nextScheduledDate: string | null;
  nextScheduledDateByTime: string | null;
  remainingKm: number | null;
  remainingDays: number | null;
  mileageRemainingPct: number | null;
  timeRemainingPct: number | null;
  effectiveRemainingPct: number;
  limitingFactor: 'mileage' | 'time' | 'one_time';
  status: MaintenanceStatus;
  statusLabel: string;
  costStats: MaintenanceCostStats;
  estimatedDueInDays: number | null;
}

export interface ForecastHorizonSummary {
  next30Days: number;
  next3Months: number;
  next6Months: number;
  next12Months: number;
  totalUpcoming: number;
  items: Array<{
    itemId: string;
    name: string;
    category: string;
    estimatedCost: number;
    expectedDate: string | null;
    expectedMileage: number | null;
    daysUntilDue: number | null;
    status: MaintenanceStatus;
    hasOverride: boolean;
    forecastSourceLabel: string;
  }>;
}

export interface ExpenseAnalytics {
  totalLifetimeExpenditure: number;
  totalMaintenanceExpenditure: number;
  totalFuelExpenditure: number;
  totalRepairExpenditure: number;
  totalOwnershipExpenditure: number;
  totalOperatingExpenditure: number;
  totalOtherExpenditure: number;
  avgMonthlyExpenditure: number;
  avgAnnualExpenditure: number;
  costPer1000Km: number;
  highestCategory: { name: string; amount: number } | null;
  upcomingObligations12m: number;
  predictedNextYearExpenditure: number;
  byCategory: Array<{ category: string; group: ExpenseGroup; amount: number; count: number }>;
  monthlySeries: Array<{
    month: string;
    total: number;
    maintenance: number;
    fuel: number;
    ownership: number;
    other: number;
    estimated: number;
  }>;
  annualSeries: Array<{ year: string; total: number; maintenance: number; fuel: number; ownership: number }>;
}

export interface TcoAnalytics {
  purchasePrice: number;
  cashOwnershipExpenses: number;
  cashOperatingExpenses: number;
  cashMaintenanceAndRepairs: number;
  cashOtherExpenses: number;
  totalCashExpenditureExcludingPurchase: number;
  totalCashOutlayWithPurchase: number;
  estimatedDepreciationNonCash: number;
  totalCostOfOwnershipWithDepreciation: number;
  selectedCategoriesTotal: number;
  costPerKm: number;
  monthlyOwnershipCost: number;
  annualOwnershipCost: number;
  totalKmDriven: number;
}

export interface HealthScoreFactor {
  label: string;
  impact: number;
  detail: string;
  severity: 'positive' | 'neutral' | 'warning' | 'negative';
}

export interface HealthScoreBreakdown {
  score: number;
  rating: 'Excellent' | 'Good' | 'Fair' | 'Needs Attention' | 'Critical';
  factors: HealthScoreFactor[];
  disclaimer: string;
}

export interface SmartRecommendation {
  id: string;
  title: string;
  description: string;
  severity: 'info' | 'warning' | 'urgent';
  category: 'overdue' | 'approaching' | 'repeated_repair' | 'cost_spike' | 'cost_trend' | 'schedule_gap';
  sourceType: 'manufacturer' | 'user' | 'analytics';
  relatedItemId?: string;
}

export interface ActualVsPredictedAnalytics {
  costComparisons: Array<{
    id: string;
    name: string;
    date: string;
    estimated: number;
    actual: number;
    variance: number;
    variancePct: number;
  }>;
  dateComparisons: Array<{
    id: string;
    name: string;
    predictedDate: string;
    actualDate: string;
    daysDelta: number;
  }>;
  mileageAccuracyPct: number | null;
  costAccuracyPct: number | null;
  dateAccuracyPct: number | null;
  overallAccuracyPct: number | null;
  assumptionAdvice: string[];
}

export interface CalendarEvent {
  id: string;
  date: string;
  title: string;
  type: 'completed' | 'upcoming' | 'overdue' | 'predicted' | 'expiration' | 'recurring';
  amount?: number;
  mileage?: number | null;
  category: string;
  description: string;
  vehicleId: string;
}

export interface BackupMetadata {
  filename: string;
  sizeBytes: number;
  createdAt: string;
}

export interface FullAppState {
  vehicles: Vehicle[];
  maintenanceItems: MaintenanceItem[];
  serviceRecords: ServiceRecord[];
  expenses: Expense[];
  odometerReadings: OdometerReading[];
  notificationLogs: NotificationLog[];
  settings: AppSettings;
}
