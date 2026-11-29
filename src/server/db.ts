import Database from 'better-sqlite3';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import {
  AppSettings,
  BackupMetadata,
  Expense,
  FullAppState,
  MaintenanceItem,
  NotificationLog,
  OdometerReading,
  ServiceRecord,
  Vehicle,
} from '../domain/types';

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'light',
  currency: 'SAR',
  forecastMethod: 'weighted_avg',
  aiEnabled: true,
  autoBackupEnabled: true,
  lastBackupAt: null,
  notifications: {
    enabled: true,
    threshold50: false,
    threshold75: true,
    threshold90: true,
    onDue: true,
    onOverdue: true,
    expirationLeadDays: 30,
    recurringLeadDays: 14,
    systemTrayMode: true,
  },
  dashboardWidgets: {
    showVehicleHero: true,
    showHealthScore: true,
    showUpcomingDue: true,
    showExpenseSummary: true,
    showMileageTrend: true,
    showForecastStrip: true,
  },
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const BACKUPS_DIR = path.resolve(DATA_DIR, 'backups');

export class AutoCareDatabase {
  public db: Database.Database;
  public dbPath: string;
  public backupsDir: string;

  constructor(dbPath?: string) {
    this.dbPath = dbPath ?? path.resolve(DATA_DIR, 'autocare.db');
    this.backupsDir = dbPath === ':memory:' ? BACKUPS_DIR : path.resolve(path.dirname(this.dbPath), 'backups');

    if (this.dbPath !== ':memory:') {
      fs.mkdirSync(path.dirname(this.dbPath), { recursive: true });
      fs.mkdirSync(this.backupsDir, { recursive: true });
    }

    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');

    this.runMigrations();
    this.seedIfEmpty();
  }

  private runMigrations(): void {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        version INTEGER PRIMARY KEY,
        name TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );
    `);

    const applied = new Set(
      (this.db.prepare('SELECT version FROM schema_migrations').all() as Array<{ version: number }>).map(
        (r) => r.version
      )
    );

    const migrations: Array<{ version: number; name: string; sql: string }> = [
      {
        version: 1,
        name: 'initial_autocare_schema',
        sql: `
          CREATE TABLE IF NOT EXISTS vehicles (
            id TEXT PRIMARY KEY,
            make TEXT NOT NULL,
            model TEXT NOT NULL,
            trim TEXT NOT NULL DEFAULT '',
            model_year INTEGER NOT NULL,
            in_service_date TEXT,
            purchase_date TEXT NOT NULL,
            initial_mileage REAL NOT NULL DEFAULT 0,
            current_actual_mileage REAL NOT NULL DEFAULT 0,
            last_odometer_date TEXT NOT NULL,
            image_url TEXT,
            engine TEXT NOT NULL DEFAULT '',
            transmission TEXT NOT NULL DEFAULT '',
            vin TEXT NOT NULL DEFAULT '',
            license_plate TEXT NOT NULL DEFAULT '',
            purchase_price REAL NOT NULL DEFAULT 0,
            estimated_annual_depreciation_pct REAL NOT NULL DEFAULT 12,
            warranty_expiration TEXT,
            insurance_expiration TEXT,
            registration_expiration TEXT,
            mileage_prediction_mode TEXT NOT NULL DEFAULT 'weighted',
            manual_monthly_mileage REAL NOT NULL DEFAULT 1500,
            custom_prediction_months INTEGER NOT NULL DEFAULT 12,
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS maintenance_items (
            id TEXT PRIMARY KEY,
            vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            category TEXT NOT NULL,
            schedule_source TEXT NOT NULL DEFAULT 'manufacturer',
            interval_type TEXT NOT NULL DEFAULT 'both',
            interval_km REAL,
            interval_months INTEGER,
            last_service_date TEXT,
            last_service_mileage REAL,
            expected_parts_cost REAL NOT NULL DEFAULT 0,
            expected_labor_cost REAL NOT NULL DEFAULT 0,
            expected_additional_cost REAL NOT NULL DEFAULT 0,
            upcoming_override_cost REAL,
            custom_reminder_km REAL,
            custom_reminder_days INTEGER,
            is_active INTEGER NOT NULL DEFAULT 1,
            is_unresolved_issue INTEGER NOT NULL DEFAULT 0,
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS service_records (
            id TEXT PRIMARY KEY,
            vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            maintenance_item_id TEXT REFERENCES maintenance_items(id) ON DELETE SET NULL,
            maintenance_name TEXT NOT NULL,
            category TEXT NOT NULL,
            service_date TEXT NOT NULL,
            actual_mileage REAL NOT NULL,
            brand_part_number TEXT NOT NULL DEFAULT '',
            workshop TEXT NOT NULL DEFAULT '',
            parts_cost REAL NOT NULL DEFAULT 0,
            labor_cost REAL NOT NULL DEFAULT 0,
            additional_cost REAL NOT NULL DEFAULT 0,
            total_cost REAL NOT NULL DEFAULT 0,
            predicted_date_at_service TEXT,
            predicted_mileage_at_service REAL,
            estimated_cost_at_service REAL,
            notes TEXT NOT NULL DEFAULT '',
            attachment_name TEXT,
            attachment_data TEXT,
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS expenses (
            id TEXT PRIMARY KEY,
            vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            name TEXT NOT NULL,
            expense_group TEXT NOT NULL,
            category TEXT NOT NULL,
            amount REAL NOT NULL,
            date TEXT NOT NULL,
            odometer REAL,
            vendor TEXT NOT NULL DEFAULT '',
            payment_method TEXT NOT NULL DEFAULT 'Card',
            notes TEXT NOT NULL DEFAULT '',
            attachment_name TEXT,
            attachment_data TEXT,
            maintenance_item_id TEXT REFERENCES maintenance_items(id) ON DELETE SET NULL,
            service_record_id TEXT REFERENCES service_records(id) ON DELETE CASCADE,
            is_recurring INTEGER NOT NULL DEFAULT 0,
            recurrence_interval_months INTEGER,
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS odometer_readings (
            id TEXT PRIMARY KEY,
            vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            reading_date TEXT NOT NULL,
            mileage REAL NOT NULL,
            source TEXT NOT NULL DEFAULT 'manual',
            notes TEXT NOT NULL DEFAULT '',
            created_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS notification_logs (
            id TEXT PRIMARY KEY,
            vehicle_id TEXT NOT NULL REFERENCES vehicles(id) ON DELETE CASCADE,
            alert_key TEXT NOT NULL UNIQUE,
            title TEXT NOT NULL,
            body TEXT NOT NULL,
            severity TEXT NOT NULL,
            category TEXT NOT NULL,
            is_read INTEGER NOT NULL DEFAULT 0,
            triggered_at TEXT NOT NULL
          );

          CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
          );

          CREATE INDEX IF NOT EXISTS idx_maint_vehicle ON maintenance_items(vehicle_id);
          CREATE INDEX IF NOT EXISTS idx_sr_vehicle ON service_records(vehicle_id);
          CREATE INDEX IF NOT EXISTS idx_exp_vehicle ON expenses(vehicle_id);
          CREATE INDEX IF NOT EXISTS idx_odo_vehicle ON odometer_readings(vehicle_id);
        `,
      },
    ];

    const insertMig = this.db.prepare(
      'INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)'
    );

    const runTx = this.db.transaction(() => {
      for (const m of migrations) {
        if (!applied.has(m.version)) {
          this.db.exec(m.sql);
          insertMig.run(m.version, m.name, new Date().toISOString());
        }
      }
    });
    runTx();
  }

  private seedIfEmpty(): void {
    const countRow = this.db.prepare('SELECT COUNT(*) as c FROM vehicles').get() as { c: number };
    if (countRow.c > 0) return;

    const nowIso = '2026-11-29T08:00:00.000Z';

    const seedTx = this.db.transaction(() => {
      // Save default settings
      this.db
        .prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)')
        .run('settings', JSON.stringify(DEFAULT_SETTINGS));

      // 3 Realistic Vehicles with generated studio photography
      const vehicles: Vehicle[] = [
        {
          id: 'veh-lc300',
          make: 'Toyota',
          model: 'Land Cruiser',
          trim: 'GXR 3.5L Twin-Turbo',
          modelYear: 2023,
          inServiceDate: '2023-03-15',
          purchaseDate: '2023-03-15',
          initialMileage: 120,
          currentActualMileage: 64850,
          lastOdometerDate: '2026-11-18',
          imageUrl: '/src/assets/images/vehicle_land_cruiser_1795953049424.jpg',
          engine: '3.5L V6 Twin-Turbo (V35A-FTS)',
          transmission: '10-Speed Direct-Shift Automatic',
          vin: 'JTMCY7AJ9P4018472',
          licensePlate: 'KSA 4820 BDR',
          purchasePrice: 315000,
          estimatedAnnualDepreciationPct: 10,
          warrantyExpiration: '2027-03-15',
          insuranceExpiration: '2026-12-20',
          registrationExpiration: '2027-02-10',
          mileagePredictionMode: 'weighted',
          manualMonthlyMileage: 1550,
          customPredictionMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'veh-macan',
          make: 'Porsche',
          model: 'Macan S',
          trim: '2.9L Bi-Turbo AWD',
          modelYear: 2022,
          inServiceDate: null, // Demonstrates explicit Jan 1 model year approximation label
          purchaseDate: '2024-01-10',
          initialMileage: 21400,
          currentActualMileage: 54920,
          lastOdometerDate: '2026-11-12',
          imageUrl: '/src/assets/images/vehicle_porsche_macan_1795953049677.jpg',
          engine: '2.9L V6 Twin-Turbo (380 PS)',
          transmission: '7-Speed PDK Dual-Clutch',
          vin: 'WP1AB2A57NLB34910',
          licensePlate: 'KSA 9104 RYD',
          purchasePrice: 289000,
          estimatedAnnualDepreciationPct: 13,
          warrantyExpiration: '2026-12-15',
          insuranceExpiration: '2027-01-10',
          registrationExpiration: '2027-04-05',
          mileagePredictionMode: 'automatic',
          manualMonthlyMileage: 1000,
          customPredictionMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'veh-g80',
          make: 'Genesis',
          model: 'G80',
          trim: '3.5T Sport Prestige',
          modelYear: 2024,
          inServiceDate: '2024-05-01',
          purchaseDate: '2024-05-01',
          initialMileage: 45,
          currentActualMileage: 29400,
          lastOdometerDate: '2026-11-22',
          imageUrl: '/src/assets/images/vehicle_genesis_g80_1795953052249.jpg',
          engine: '3.5L V6 Twin-Turbo GDI',
          transmission: '8-Speed Automatic AWD',
          vin: 'KMTGA4SC0RU209831',
          licensePlate: 'KSA 7721 JDH',
          purchasePrice: 268000,
          estimatedAnnualDepreciationPct: 14,
          warrantyExpiration: '2029-05-01',
          insuranceExpiration: '2027-05-01',
          registrationExpiration: '2027-05-01',
          mileagePredictionMode: 'manual',
          manualMonthlyMileage: 980,
          customPredictionMonths: 12,
          createdAt: nowIso,
        },
      ];

      for (const v of vehicles) {
        this.insertVehicleRaw(v);
      }

      // Chronological odometer readings for Land Cruiser
      const lcReadings: Array<[string, number, OdometerReading['source'], string]> = [
        ['2023-03-15', 120, 'initial', 'Delivery odometer at dealership'],
        ['2023-09-12', 9980, 'service', '10,000 km first service'],
        ['2024-03-18', 19850, 'service', '20,000 km scheduled service'],
        ['2024-09-24', 30120, 'service', '30,000 km major fluid check'],
        ['2025-03-20', 39940, 'service', '40,000 km intermediate service'],
        ['2025-09-14', 49480, 'service', '50,000 km oil & brake service'],
        ['2026-02-28', 54700, 'manual', 'Monthly odometer check'],
        ['2026-05-15', 58100, 'service', '58,000 km oil & filter service'],
        ['2026-08-19', 61620, 'manual', 'Post-summer highway trip'],
        ['2026-11-18', 64850, 'manual', 'Latest verified reading'],
      ];
      lcReadings.forEach(([date, km, src, notes], idx) => {
        this.insertOdometerRaw({
          id: `odo-lc-${idx + 1}`,
          vehicleId: 'veh-lc300',
          readingDate: date,
          mileage: km,
          source: src,
          notes,
          createdAt: nowIso,
        });
      });

      // Chronological odometer readings for Macan S
      const macanReadings: Array<[string, number, OdometerReading['source'], string]> = [
        ['2024-01-10', 21400, 'initial', 'Certified Pre-Owned delivery'],
        ['2024-07-15', 27650, 'manual', 'Mid-year reading'],
        ['2025-01-20', 34200, 'service', 'Annual Porsche Center service'],
        ['2025-08-10', 41500, 'manual', 'Summer odometer check'],
        ['2026-02-05', 47800, 'service', '48,000 km PDK & brake inspection'],
        ['2026-07-18', 51900, 'manual', 'Mid-year log'],
        ['2026-11-12', 54920, 'manual', 'Latest verified reading'],
      ];
      macanReadings.forEach(([date, km, src, notes], idx) => {
        this.insertOdometerRaw({
          id: `odo-macan-${idx + 1}`,
          vehicleId: 'veh-macan',
          readingDate: date,
          mileage: km,
          source: src,
          notes,
          createdAt: nowIso,
        });
      });

      // Chronological odometer readings for Genesis G80
      const g80Readings: Array<[string, number, OdometerReading['source'], string]> = [
        ['2024-05-01', 45, 'initial', 'New vehicle delivery'],
        ['2024-11-05', 6200, 'manual', '6-month reading'],
        ['2025-05-12', 12450, 'service', 'First annual service'],
        ['2025-11-18', 18600, 'manual', '18-month check'],
        ['2026-05-10', 24150, 'service', 'Second annual service'],
        ['2026-11-22', 29400, 'manual', 'Latest verified reading'],
      ];
      g80Readings.forEach(([date, km, src, notes], idx) => {
        this.insertOdometerRaw({
          id: `odo-g80-${idx + 1}`,
          vehicleId: 'veh-g80',
          readingDate: date,
          mileage: km,
          source: src,
          notes,
          createdAt: nowIso,
        });
      });

      // Maintenance Items — Land Cruiser (covers Green >50%, Yellow 20-50%, Orange <20%, Red Overdue!)
      const lcMaint: MaintenanceItem[] = [
        {
          id: 'mi-lc-oil',
          vehicleId: 'veh-lc300',
          name: 'Engine Oil & Filter (0W-20 Synthetic)',
          category: 'Engine & Oil',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 10000,
          intervalMonths: 6,
          lastServiceDate: '2026-05-15',
          lastServiceMileage: 58100,
          expectedPartsCost: 260,
          expectedLaborCost: 75,
          expectedAdditionalCost: 20,
          upcomingOverrideCost: null,
          customReminderKm: 1000,
          customReminderDays: 14,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Full synthetic 0W-20 API SP + OEM oil filter 90915-YZZD4.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-air',
          vehicleId: 'veh-lc300',
          name: 'Engine Air Filter',
          category: 'Filters',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 20000,
          intervalMonths: 12,
          lastServiceDate: '2025-12-20',
          lastServiceMileage: 48200,
          expectedPartsCost: 115,
          expectedLaborCost: 30,
          expectedAdditionalCost: 0,
          upcomingOverrideCost: null,
          customReminderKm: 1500,
          customReminderDays: 20,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Inspect more often during sandstorm season.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-cabin',
          vehicleId: 'veh-lc300',
          name: 'Cabin Air Filter (HEPA Carbon)',
          category: 'Filters',
          scheduleSource: 'user',
          intervalType: 'both',
          intervalKm: 15000,
          intervalMonths: 12,
          lastServiceDate: '2026-05-15',
          lastServiceMileage: 58100,
          expectedPartsCost: 95,
          expectedLaborCost: 25,
          expectedAdditionalCost: 0,
          upcomingOverrideCost: null,
          customReminderKm: null,
          customReminderDays: null,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Activated charcoal filter for dust filtration.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-trans',
          vehicleId: 'veh-lc300',
          name: 'Transmission Fluid (10-Speed ATF WS)',
          category: 'Transmission & Drivetrain',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 60000,
          intervalMonths: 48,
          lastServiceDate: '2023-03-15',
          lastServiceMileage: 120,
          expectedPartsCost: 580,
          expectedLaborCost: 280,
          expectedAdditionalCost: 40,
          upcomingOverrideCost: null,
          customReminderKm: 2500,
          customReminderDays: 30,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Drain and fill with genuine Toyota ATF WS.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-brakes',
          vehicleId: 'veh-lc300',
          name: 'Front Brake Pads',
          category: 'Braking System',
          scheduleSource: 'user',
          intervalType: 'mileage',
          intervalKm: 35000,
          intervalMonths: null,
          lastServiceDate: '2025-03-20',
          lastServiceMileage: 39940,
          expectedPartsCost: 420,
          expectedLaborCost: 160,
          expectedAdditionalCost: 25,
          upcomingOverrideCost: null,
          customReminderKm: 2000,
          customReminderDays: null,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'OEM ceramic compound pads + rotor thickness check.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-spark',
          vehicleId: 'veh-lc300',
          name: 'Iridium Spark Plugs (Set of 6)',
          category: 'Ignition & Electrical',
          scheduleSource: 'manufacturer',
          intervalType: 'mileage',
          intervalKm: 80000,
          intervalMonths: null,
          lastServiceDate: '2023-03-15',
          lastServiceMileage: 120,
          expectedPartsCost: 480,
          expectedLaborCost: 220,
          expectedAdditionalCost: 0,
          upcomingOverrideCost: null,
          customReminderKm: 3000,
          customReminderDays: null,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Twin-turbo V6 requires Denso iridium plugs.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-battery',
          vehicleId: 'veh-lc300',
          name: '12V AGM Battery',
          category: 'Ignition & Electrical',
          scheduleSource: 'user',
          intervalType: 'time',
          intervalMonths: 24,
          intervalKm: null,
          lastServiceDate: '2025-07-10',
          lastServiceMileage: 45200,
          expectedPartsCost: 620,
          expectedLaborCost: 50,
          expectedAdditionalCost: 0,
          upcomingOverrideCost: null,
          customReminderKm: null,
          customReminderDays: 30,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'High-heat AGM specification.',
          createdAt: nowIso,
        },
        {
          id: 'mi-lc-tires',
          vehicleId: 'veh-lc300',
          name: 'Tire Rotation & 4-Wheel Alignment',
          category: 'Tires & Suspension',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 10000,
          intervalMonths: 6,
          lastServiceDate: '2026-10-15',
          lastServiceMileage: 63500,
          expectedPartsCost: 0,
          expectedLaborCost: 180,
          expectedAdditionalCost: 20,
          upcomingOverrideCost: null,
          customReminderKm: null,
          customReminderDays: null,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Cross-rotate and verify camber/toe.',
          createdAt: nowIso,
        },
      ];

      // Maintenance Items — Porsche Macan S
      const macanMaint: MaintenanceItem[] = [
        {
          id: 'mi-macan-oil',
          vehicleId: 'veh-macan',
          name: 'Engine Oil & Filter (Mobil 1 0W-30 C30)',
          category: 'Engine & Oil',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 15000,
          intervalMonths: 12,
          lastServiceDate: '2026-02-05',
          lastServiceMileage: 47800,
          expectedPartsCost: 620,
          expectedLaborCost: 320,
          expectedAdditionalCost: 40,
          upcomingOverrideCost: null,
          customReminderKm: 1500,
          customReminderDays: 21,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Porsche C30 approved synthetic oil.',
          createdAt: nowIso,
        },
        {
          id: 'mi-macan-pdk',
          vehicleId: 'veh-macan',
          name: 'PDK Dual-Clutch Fluid Service',
          category: 'Transmission & Drivetrain',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 60000,
          intervalMonths: 48,
          lastServiceDate: '2022-06-01',
          lastServiceMileage: 0,
          expectedPartsCost: 1150,
          expectedLaborCost: 650,
          expectedAdditionalCost: 80,
          upcomingOverrideCost: null,
          customReminderKm: 2500,
          customReminderDays: 30,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Critical PDK clutch fluid and pan filter replacement.',
          createdAt: nowIso,
        },
        {
          id: 'mi-macan-brakefluid',
          vehicleId: 'veh-macan',
          name: 'Brake Fluid Flush (DOT 4 LV)',
          category: 'Cooling & Fluids',
          scheduleSource: 'manufacturer',
          intervalType: 'time',
          intervalKm: null,
          intervalMonths: 24,
          lastServiceDate: '2025-01-20',
          lastServiceMileage: 34200,
          expectedPartsCost: 180,
          expectedLaborCost: 260,
          expectedAdditionalCost: 0,
          upcomingOverrideCost: null,
          customReminderKm: null,
          customReminderDays: 30,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Every 2 years per Porsche factory schedule.',
          createdAt: nowIso,
        },
      ];

      // Maintenance Items — Genesis G80
      const g80Maint: MaintenanceItem[] = [
        {
          id: 'mi-g80-oil',
          vehicleId: 'veh-g80',
          name: 'Engine Oil & Filter (0W-30 Full Synthetic)',
          category: 'Engine & Oil',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 10000,
          intervalMonths: 12,
          lastServiceDate: '2026-05-10',
          lastServiceMileage: 24150,
          expectedPartsCost: 290,
          expectedLaborCost: 110,
          expectedAdditionalCost: 20,
          upcomingOverrideCost: null,
          customReminderKm: 1000,
          customReminderDays: 14,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Covered under complimentary Genesis care until 50,000 km.',
          createdAt: nowIso,
        },
        {
          id: 'mi-g80-cabin',
          vehicleId: 'veh-g80',
          name: 'Cabin Air Filter',
          category: 'Filters',
          scheduleSource: 'manufacturer',
          intervalType: 'both',
          intervalKm: 15000,
          intervalMonths: 12,
          lastServiceDate: '2026-05-10',
          lastServiceMileage: 24150,
          expectedPartsCost: 120,
          expectedLaborCost: 40,
          expectedAdditionalCost: 0,
          upcomingOverrideCost: null,
          customReminderKm: null,
          customReminderDays: null,
          isActive: true,
          isUnresolvedIssue: false,
          notes: 'Dual-zone climate HEPA insert.',
          createdAt: nowIso,
        },
      ];

      for (const m of [...lcMaint, ...macanMaint, ...g80Maint]) {
        this.insertMaintenanceItemRaw(m);
      }

      // Immutable Historical Service Records (Land Cruiser + Macan + G80)
      const serviceRecords: ServiceRecord[] = [
        {
          id: 'sr-lc-1',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-oil',
          maintenanceName: 'Engine Oil & Filter (0W-20 Synthetic)',
          category: 'Engine & Oil',
          serviceDate: '2024-03-18',
          actualMileage: 19850,
          brandPartNumber: 'Toyota 0W-20 / 90915-YZZD4',
          workshop: 'Abdul Latif Jameel Service Center',
          partsCost: 245,
          laborCost: 70,
          additionalCost: 15,
          totalCost: 330,
          predictedDateAtService: '2024-03-15',
          predictedMileageAtService: 20000,
          estimatedCostAtService: 350,
          notes: '20,000 km scheduled oil & multi-point inspection.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-lc-2',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-oil',
          maintenanceName: 'Engine Oil & Filter (0W-20 Synthetic)',
          category: 'Engine & Oil',
          serviceDate: '2025-03-20',
          actualMileage: 39940,
          brandPartNumber: 'Toyota 0W-20 / 90915-YZZD4',
          workshop: 'Abdul Latif Jameel Service Center',
          partsCost: 265,
          laborCost: 80,
          additionalCost: 20,
          totalCost: 365,
          predictedDateAtService: '2025-03-18',
          predictedMileageAtService: 40000,
          estimatedCostAtService: 355,
          notes: '40,000 km oil change + underbody torque check.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-lc-3',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-brakes',
          maintenanceName: 'Front Brake Pads',
          category: 'Braking System',
          serviceDate: '2025-03-20',
          actualMileage: 39940,
          brandPartNumber: 'Toyota OEM 04465-60370',
          workshop: 'Abdul Latif Jameel Service Center',
          partsCost: 430,
          laborCost: 170,
          additionalCost: 20,
          totalCost: 620,
          predictedDateAtService: '2025-04-01',
          predictedMileageAtService: 40000,
          estimatedCostAtService: 605,
          notes: 'Replaced front pads at 3.5mm remaining; rotors machined clean.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-lc-4',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-battery',
          maintenanceName: '12V AGM Battery',
          category: 'Ignition & Electrical',
          serviceDate: '2025-07-10',
          actualMileage: 45200,
          brandPartNumber: 'Varta Silver Dynamic AGM 95Ah',
          workshop: 'Riyadh Auto Electric Specialists',
          partsCost: 640,
          laborCost: 50,
          additionalCost: 0,
          totalCost: 690,
          predictedDateAtService: '2025-07-01',
          predictedMileageAtService: 45000,
          estimatedCostAtService: 670,
          notes: 'Proactive replacement ahead of peak summer heat.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-lc-5',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-air',
          maintenanceName: 'Engine Air Filter',
          category: 'Filters',
          serviceDate: '2025-12-20',
          actualMileage: 48200,
          brandPartNumber: 'Toyota OEM 17801-51020',
          workshop: 'Petromin Express',
          partsCost: 120,
          laborCost: 30,
          additionalCost: 0,
          totalCost: 150,
          predictedDateAtService: '2025-12-10',
          predictedMileageAtService: 48000,
          estimatedCostAtService: 145,
          notes: 'Replaced dust-saturated filter after desert trip.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-lc-6',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-oil',
          maintenanceName: 'Engine Oil & Filter (0W-20 Synthetic)',
          category: 'Engine & Oil',
          serviceDate: '2026-05-15',
          actualMileage: 58100,
          brandPartNumber: 'Mobil 1 0W-20 / 90915-YZZD4',
          workshop: 'Petromin Express',
          partsCost: 285,
          laborCost: 85,
          additionalCost: 25,
          totalCost: 395,
          predictedDateAtService: '2026-05-05',
          predictedMileageAtService: 58000,
          estimatedCostAtService: 355,
          notes: '58,000 km full synthetic oil + filter.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-lc-7',
          vehicleId: 'veh-lc300',
          maintenanceItemId: 'mi-lc-tires',
          maintenanceName: 'Tire Rotation & 4-Wheel Alignment',
          category: 'Tires & Suspension',
          serviceDate: '2026-08-19',
          actualMileage: 61620,
          brandPartNumber: 'Hunter 3D Laser Alignment',
          workshop: 'Bridgestone Tire Pro Center',
          partsCost: 0,
          laborCost: 190,
          additionalCost: 20,
          totalCost: 210,
          predictedDateAtService: '2026-08-15',
          predictedMileageAtService: 61500,
          estimatedCostAtService: 200,
          notes: 'Balanced all 4 wheels and corrected front toe.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-macan-1',
          vehicleId: 'veh-macan',
          maintenanceItemId: 'mi-macan-oil',
          maintenanceName: 'Engine Oil & Filter (Mobil 1 0W-30 C30)',
          category: 'Engine & Oil',
          serviceDate: '2026-02-05',
          actualMileage: 47800,
          brandPartNumber: 'Mobil 1 ESP 0W-30 / 9A7-198-405-00',
          workshop: 'Porsche Centre Riyadh',
          partsCost: 650,
          laborCost: 340,
          additionalCost: 45,
          totalCost: 1035,
          predictedDateAtService: '2026-01-20',
          predictedMileageAtService: 48000,
          estimatedCostAtService: 980,
          notes: 'Annual oil service and factory diagnostic scan.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
        {
          id: 'sr-g80-1',
          vehicleId: 'veh-g80',
          maintenanceItemId: 'mi-g80-oil',
          maintenanceName: 'Engine Oil & Filter (0W-30 Full Synthetic)',
          category: 'Engine & Oil',
          serviceDate: '2026-05-10',
          actualMileage: 24150,
          brandPartNumber: 'Genesis OEM 26320-3N000',
          workshop: 'Al Wallan Genesis Service',
          partsCost: 280,
          laborCost: 100,
          additionalCost: 20,
          totalCost: 400,
          predictedDateAtService: '2026-05-01',
          predictedMileageAtService: 24000,
          estimatedCostAtService: 420,
          notes: '24,000 km scheduled annual service.',
          attachmentName: null,
          attachmentData: null,
          createdAt: nowIso,
        },
      ];

      for (const sr of serviceRecords) {
        this.insertServiceRecordRaw(sr);
      }

      // Comprehensive Expenses across Maintenance & Repairs (linked by serviceRecordId -> zero double counting), Operating, Ownership, Other
      const expenses: Expense[] = [
        // Linked maintenance expenses (1-to-1 with service records)
        ...serviceRecords.map((sr) => ({
          id: `exp-link-${sr.id}`,
          vehicleId: sr.vehicleId,
          name: sr.maintenanceName,
          expenseGroup: 'Maintenance & Repairs' as const,
          category: 'Scheduled Maintenance',
          amount: sr.totalCost,
          date: sr.serviceDate,
          odometer: sr.actualMileage,
          vendor: sr.workshop,
          paymentMethod: 'Credit Card',
          notes: sr.notes,
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: sr.maintenanceItemId,
          serviceRecordId: sr.id,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        })),
        // Land Cruiser operating, ownership & other expenses
        {
          id: 'exp-lc-ins-2025',
          vehicleId: 'veh-lc300',
          name: 'Comprehensive Motor Insurance (Tawuniya)',
          expenseGroup: 'Ownership Expenses',
          category: 'Insurance',
          amount: 5400,
          date: '2025-12-20',
          odometer: 48200,
          vendor: 'Tawuniya Insurance',
          paymentMethod: 'Bank Transfer',
          notes: 'Annual agency-repair comprehensive coverage.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: true,
          recurrenceIntervalMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-reg-2025',
          vehicleId: 'veh-lc300',
          name: 'Istimara Registration Renewal & MVPI',
          expenseGroup: 'Ownership Expenses',
          category: 'Vehicle Registration',
          amount: 415,
          date: '2026-02-10',
          odometer: 53900,
          vendor: 'Absher / Fahas MVPI',
          paymentMethod: 'SADAD',
          notes: 'Periodic vehicle inspection and registration fee.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: true,
          recurrenceIntervalMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-fuel-6',
          vehicleId: 'veh-lc300',
          name: '95 Octane Fuel Fill-ups (June)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 820,
          date: '2026-06-28',
          odometer: 59800,
          vendor: 'SASCO / Aldrees',
          paymentMethod: 'Mada Card',
          notes: 'Monthly fuel summary (4 full tanks).',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-fuel-7',
          vehicleId: 'veh-lc300',
          name: '95 Octane Fuel Fill-ups (July)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 890,
          date: '2026-07-29',
          odometer: 60950,
          vendor: 'SASCO',
          paymentMethod: 'Mada Card',
          notes: 'High A/C load summer driving.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-fuel-8',
          vehicleId: 'veh-lc300',
          name: '95 Octane Fuel Fill-ups (August)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 940,
          date: '2026-08-30',
          odometer: 62100,
          vendor: 'Aramco Station',
          paymentMethod: 'Mada Card',
          notes: 'Includes inter-city highway travel.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-fuel-9',
          vehicleId: 'veh-lc300',
          name: '95 Octane Fuel Fill-ups (September)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 785,
          date: '2026-09-28',
          odometer: 63050,
          vendor: 'Aldrees',
          paymentMethod: 'Mada Card',
          notes: 'City commute fuel.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-fuel-10',
          vehicleId: 'veh-lc300',
          name: '95 Octane Fuel Fill-ups (October)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 810,
          date: '2026-10-29',
          odometer: 64100,
          vendor: 'SASCO',
          paymentMethod: 'Mada Card',
          notes: 'Regular city & weekend driving.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-fuel-11',
          vehicleId: 'veh-lc300',
          name: '95 Octane Fuel Fill-ups (November)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 760,
          date: '2026-11-20',
          odometer: 64850,
          vendor: 'Aramco Station',
          paymentMethod: 'Mada Card',
          notes: 'Month-to-date fuel.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-detail',
          vehicleId: 'veh-lc300',
          name: 'Ceramic Paint Protection Refresh & Interior Detail',
          expenseGroup: 'Operating Expenses',
          category: 'Detailing',
          amount: 950,
          date: '2026-09-10',
          odometer: 62500,
          vendor: '3M Auto Care Studio',
          paymentMethod: 'Credit Card',
          notes: 'Annual ceramic top-coat + leather conditioning.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: true,
          recurrenceIntervalMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-wash',
          vehicleId: 'veh-lc300',
          name: 'Monthly Steam Wash Package',
          expenseGroup: 'Operating Expenses',
          category: 'Car Washing',
          amount: 160,
          date: '2026-11-05',
          odometer: 64400,
          vendor: 'CleanCar Mobile',
          paymentMethod: 'Apple Pay',
          notes: 'Bi-weekly wash subscription.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: true,
          recurrenceIntervalMonths: 1,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-repair',
          vehicleId: 'veh-lc300',
          name: 'Windshield Rock Chip Resin Repair',
          expenseGroup: 'Maintenance & Repairs',
          category: 'Unexpected Repairs',
          amount: 240,
          date: '2026-10-12',
          odometer: 63600,
          vendor: 'AutoGlass Pro',
          paymentMethod: 'Mada Card',
          notes: 'Highway gravel impact sealed before crack spread.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        {
          id: 'exp-lc-acc',
          vehicleId: 'veh-lc300',
          name: 'All-Weather Trunk Liner & 4K Dashcam',
          expenseGroup: 'Other Expenses',
          category: 'Accessories',
          amount: 1120,
          date: '2026-04-04',
          odometer: 56200,
          vendor: 'AutoTech Outfitters',
          paymentMethod: 'Credit Card',
          notes: 'Hardwired front/rear dashcam + custom rubber cargo mat.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        // Porsche Macan S Expenses
        {
          id: 'exp-macan-ins',
          vehicleId: 'veh-macan',
          name: 'Comprehensive Insurance (Bupa / Malath)',
          expenseGroup: 'Ownership Expenses',
          category: 'Insurance',
          amount: 6850,
          date: '2026-01-10',
          odometer: 46800,
          vendor: 'Malath Insurance',
          paymentMethod: 'Credit Card',
          notes: 'Agency repair coverage.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: true,
          recurrenceIntervalMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'exp-macan-fuel',
          vehicleId: 'veh-macan',
          name: '95 Octane Fuel (Oct–Nov)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 1180,
          date: '2026-11-12',
          odometer: 54920,
          vendor: 'Aramco Station',
          paymentMethod: 'Credit Card',
          notes: '2-month fuel total.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
        // Genesis G80 Expenses
        {
          id: 'exp-g80-ins',
          vehicleId: 'veh-g80',
          name: 'Comprehensive Motor Insurance',
          expenseGroup: 'Ownership Expenses',
          category: 'Insurance',
          amount: 4950,
          date: '2026-05-01',
          odometer: 24000,
          vendor: 'Al Rajhi Takaful',
          paymentMethod: 'Bank Transfer',
          notes: 'Annual agency comprehensive policy.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: true,
          recurrenceIntervalMonths: 12,
          createdAt: nowIso,
        },
        {
          id: 'exp-g80-fuel',
          vehicleId: 'veh-g80',
          name: '95 Octane Fuel (November)',
          expenseGroup: 'Operating Expenses',
          category: 'Fuel',
          amount: 540,
          date: '2026-11-22',
          odometer: 29400,
          vendor: 'SASCO',
          paymentMethod: 'Mada Card',
          notes: 'Monthly fuel spend.',
          attachmentName: null,
          attachmentData: null,
          maintenanceItemId: null,
          serviceRecordId: null,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt: nowIso,
        },
      ];

      for (const e of expenses) {
        this.insertExpenseRaw(e);
      }
    });

    seedTx();
  }

  // ---- Raw Row Mappers ----

  private mapVehicle(r: Record<string, unknown>): Vehicle {
    return {
      id: String(r.id),
      make: String(r.make),
      model: String(r.model),
      trim: String(r.trim ?? ''),
      modelYear: Number(r.model_year),
      inServiceDate: r.in_service_date ? String(r.in_service_date) : null,
      purchaseDate: String(r.purchase_date),
      initialMileage: Number(r.initial_mileage),
      currentActualMileage: Number(r.current_actual_mileage),
      lastOdometerDate: String(r.last_odometer_date),
      imageUrl: r.image_url ? String(r.image_url) : null,
      engine: String(r.engine ?? ''),
      transmission: String(r.transmission ?? ''),
      vin: String(r.vin ?? ''),
      licensePlate: String(r.license_plate ?? ''),
      purchasePrice: Number(r.purchase_price),
      estimatedAnnualDepreciationPct: Number(r.estimated_annual_depreciation_pct ?? 12),
      warrantyExpiration: r.warranty_expiration ? String(r.warranty_expiration) : null,
      insuranceExpiration: r.insurance_expiration ? String(r.insurance_expiration) : null,
      registrationExpiration: r.registration_expiration ? String(r.registration_expiration) : null,
      mileagePredictionMode: (r.mileage_prediction_mode as Vehicle['mileagePredictionMode']) ?? 'weighted',
      manualMonthlyMileage: Number(r.manual_monthly_mileage ?? 1500),
      customPredictionMonths: Number(r.custom_prediction_months ?? 12),
      createdAt: String(r.created_at),
    };
  }

  private mapMaintenanceItem(r: Record<string, unknown>): MaintenanceItem {
    return {
      id: String(r.id),
      vehicleId: String(r.vehicle_id),
      name: String(r.name),
      category: String(r.category),
      scheduleSource: (r.schedule_source as MaintenanceItem['scheduleSource']) ?? 'user',
      intervalType: (r.interval_type as MaintenanceItem['intervalType']) ?? 'both',
      intervalKm: r.interval_km !== null ? Number(r.interval_km) : null,
      intervalMonths: r.interval_months !== null ? Number(r.interval_months) : null,
      lastServiceDate: r.last_service_date ? String(r.last_service_date) : null,
      lastServiceMileage: r.last_service_mileage !== null ? Number(r.last_service_mileage) : null,
      expectedPartsCost: Number(r.expected_parts_cost ?? 0),
      expectedLaborCost: Number(r.expected_labor_cost ?? 0),
      expectedAdditionalCost: Number(r.expected_additional_cost ?? 0),
      upcomingOverrideCost: r.upcoming_override_cost !== null ? Number(r.upcoming_override_cost) : null,
      customReminderKm: r.custom_reminder_km !== null ? Number(r.custom_reminder_km) : null,
      customReminderDays: r.custom_reminder_days !== null ? Number(r.custom_reminder_days) : null,
      isActive: Boolean(r.is_active),
      isUnresolvedIssue: Boolean(r.is_unresolved_issue),
      notes: String(r.notes ?? ''),
      createdAt: String(r.created_at),
    };
  }

  private mapServiceRecord(r: Record<string, unknown>): ServiceRecord {
    return {
      id: String(r.id),
      vehicleId: String(r.vehicle_id),
      maintenanceItemId: r.maintenance_item_id ? String(r.maintenance_item_id) : null,
      maintenanceName: String(r.maintenance_name),
      category: String(r.category),
      serviceDate: String(r.service_date),
      actualMileage: Number(r.actual_mileage),
      brandPartNumber: String(r.brand_part_number ?? ''),
      workshop: String(r.workshop ?? ''),
      partsCost: Number(r.parts_cost ?? 0),
      laborCost: Number(r.labor_cost ?? 0),
      additionalCost: Number(r.additional_cost ?? 0),
      totalCost: Number(r.total_cost ?? 0),
      predictedDateAtService: r.predicted_date_at_service ? String(r.predicted_date_at_service) : null,
      predictedMileageAtService:
        r.predicted_mileage_at_service !== null ? Number(r.predicted_mileage_at_service) : null,
      estimatedCostAtService:
        r.estimated_cost_at_service !== null ? Number(r.estimated_cost_at_service) : null,
      notes: String(r.notes ?? ''),
      attachmentName: r.attachment_name ? String(r.attachment_name) : null,
      attachmentData: r.attachment_data ? String(r.attachment_data) : null,
      createdAt: String(r.created_at),
    };
  }

  private mapExpense(r: Record<string, unknown>): Expense {
    return {
      id: String(r.id),
      vehicleId: String(r.vehicle_id),
      name: String(r.name),
      expenseGroup: r.expense_group as Expense['expenseGroup'],
      category: String(r.category),
      amount: Number(r.amount),
      date: String(r.date),
      odometer: r.odometer !== null ? Number(r.odometer) : null,
      vendor: String(r.vendor ?? ''),
      paymentMethod: String(r.payment_method ?? 'Card'),
      notes: String(r.notes ?? ''),
      attachmentName: r.attachment_name ? String(r.attachment_name) : null,
      attachmentData: r.attachment_data ? String(r.attachment_data) : null,
      maintenanceItemId: r.maintenance_item_id ? String(r.maintenance_item_id) : null,
      serviceRecordId: r.service_record_id ? String(r.service_record_id) : null,
      isRecurring: Boolean(r.is_recurring),
      recurrenceIntervalMonths:
        r.recurrence_interval_months !== null ? Number(r.recurrence_interval_months) : null,
      createdAt: String(r.created_at),
    };
  }

  private mapOdometer(r: Record<string, unknown>): OdometerReading {
    return {
      id: String(r.id),
      vehicleId: String(r.vehicle_id),
      readingDate: String(r.reading_date),
      mileage: Number(r.mileage),
      source: (r.source as OdometerReading['source']) ?? 'manual',
      notes: String(r.notes ?? ''),
      createdAt: String(r.created_at),
    };
  }

  private mapNotification(r: Record<string, unknown>): NotificationLog {
    return {
      id: String(r.id),
      vehicleId: String(r.vehicle_id),
      alertKey: String(r.alert_key),
      title: String(r.title),
      body: String(r.body),
      severity: r.severity as NotificationLog['severity'],
      category: String(r.category),
      isRead: Boolean(r.is_read),
      triggeredAt: String(r.triggered_at),
    };
  }

  // ---- Insert Helpers ----

  private insertVehicleRaw(v: Vehicle): void {
    this.db
      .prepare(
        `INSERT INTO vehicles (
          id, make, model, trim, model_year, in_service_date, purchase_date,
          initial_mileage, current_actual_mileage, last_odometer_date, image_url,
          engine, transmission, vin, license_plate, purchase_price,
          estimated_annual_depreciation_pct, warranty_expiration, insurance_expiration,
          registration_expiration, mileage_prediction_mode, manual_monthly_mileage,
          custom_prediction_months, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        v.id,
        v.make,
        v.model,
        v.trim,
        v.modelYear,
        v.inServiceDate,
        v.purchaseDate,
        v.initialMileage,
        v.currentActualMileage,
        v.lastOdometerDate,
        v.imageUrl,
        v.engine,
        v.transmission,
        v.vin,
        v.licensePlate,
        v.purchasePrice,
        v.estimatedAnnualDepreciationPct,
        v.warrantyExpiration,
        v.insuranceExpiration,
        v.registrationExpiration,
        v.mileagePredictionMode,
        v.manualMonthlyMileage,
        v.customPredictionMonths,
        v.createdAt
      );
  }

  private insertMaintenanceItemRaw(m: MaintenanceItem): void {
    this.db
      .prepare(
        `INSERT INTO maintenance_items (
          id, vehicle_id, name, category, schedule_source, interval_type,
          interval_km, interval_months, last_service_date, last_service_mileage,
          expected_parts_cost, expected_labor_cost, expected_additional_cost,
          upcoming_override_cost, custom_reminder_km, custom_reminder_days,
          is_active, is_unresolved_issue, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        m.id,
        m.vehicleId,
        m.name,
        m.category,
        m.scheduleSource,
        m.intervalType,
        m.intervalKm,
        m.intervalMonths,
        m.lastServiceDate,
        m.lastServiceMileage,
        m.expectedPartsCost,
        m.expectedLaborCost,
        m.expectedAdditionalCost,
        m.upcomingOverrideCost,
        m.customReminderKm,
        m.customReminderDays,
        m.isActive ? 1 : 0,
        m.isUnresolvedIssue ? 1 : 0,
        m.notes,
        m.createdAt
      );
  }

  private insertServiceRecordRaw(s: ServiceRecord): void {
    this.db
      .prepare(
        `INSERT INTO service_records (
          id, vehicle_id, maintenance_item_id, maintenance_name, category,
          service_date, actual_mileage, brand_part_number, workshop,
          parts_cost, labor_cost, additional_cost, total_cost,
          predicted_date_at_service, predicted_mileage_at_service, estimated_cost_at_service,
          notes, attachment_name, attachment_data, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        s.id,
        s.vehicleId,
        s.maintenanceItemId,
        s.maintenanceName,
        s.category,
        s.serviceDate,
        s.actualMileage,
        s.brandPartNumber,
        s.workshop,
        s.partsCost,
        s.laborCost,
        s.additionalCost,
        s.totalCost,
        s.predictedDateAtService,
        s.predictedMileageAtService,
        s.estimatedCostAtService,
        s.notes,
        s.attachmentName,
        s.attachmentData,
        s.createdAt
      );
  }

  private insertExpenseRaw(e: Expense): void {
    this.db
      .prepare(
        `INSERT INTO expenses (
          id, vehicle_id, name, expense_group, category, amount, date,
          odometer, vendor, payment_method, notes, attachment_name, attachment_data,
          maintenance_item_id, service_record_id, is_recurring, recurrence_interval_months, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        e.id,
        e.vehicleId,
        e.name,
        e.expenseGroup,
        e.category,
        e.amount,
        e.date,
        e.odometer,
        e.vendor,
        e.paymentMethod,
        e.notes,
        e.attachmentName,
        e.attachmentData,
        e.maintenanceItemId,
        e.serviceRecordId,
        e.isRecurring ? 1 : 0,
        e.recurrenceIntervalMonths,
        e.createdAt
      );
  }

  private insertOdometerRaw(o: OdometerReading): void {
    this.db
      .prepare(
        `INSERT INTO odometer_readings (
          id, vehicle_id, reading_date, mileage, source, notes, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(o.id, o.vehicleId, o.readingDate, o.mileage, o.source, o.notes, o.createdAt);
  }

  // ---- Public CRUD & Transactional API ----

  public getFullState(): FullAppState {
    const vehicles = (
      this.db.prepare('SELECT * FROM vehicles ORDER BY created_at ASC').all() as Record<string, unknown>[]
    ).map((r) => this.mapVehicle(r));

    const maintenanceItems = (
      this.db.prepare('SELECT * FROM maintenance_items ORDER BY created_at ASC').all() as Record<
        string,
        unknown
      >[]
    ).map((r) => this.mapMaintenanceItem(r));

    const serviceRecords = (
      this.db
        .prepare('SELECT * FROM service_records ORDER BY service_date DESC, created_at DESC')
        .all() as Record<string, unknown>[]
    ).map((r) => this.mapServiceRecord(r));

    const expenses = (
      this.db.prepare('SELECT * FROM expenses ORDER BY date DESC, created_at DESC').all() as Record<
        string,
        unknown
      >[]
    ).map((r) => this.mapExpense(r));

    const odometerReadings = (
      this.db
        .prepare('SELECT * FROM odometer_readings ORDER BY reading_date ASC, mileage ASC')
        .all() as Record<string, unknown>[]
    ).map((r) => this.mapOdometer(r));

    const notificationLogs = (
      this.db
        .prepare('SELECT * FROM notification_logs ORDER BY triggered_at DESC LIMIT 200')
        .all() as Record<string, unknown>[]
    ).map((r) => this.mapNotification(r));

    const settings = this.getSettings();

    return {
      vehicles,
      maintenanceItems,
      serviceRecords,
      expenses,
      odometerReadings,
      notificationLogs,
      settings,
    };
  }

  public getSettings(): AppSettings {
    const row = this.db
      .prepare("SELECT value FROM app_settings WHERE key = 'settings'")
      .get() as { value: string } | undefined;
    if (!row) return DEFAULT_SETTINGS;
    try {
      const parsed = JSON.parse(row.value) as Partial<AppSettings>;
      return {
        ...DEFAULT_SETTINGS,
        ...parsed,
        notifications: { ...DEFAULT_SETTINGS.notifications, ...(parsed.notifications ?? {}) },
        dashboardWidgets: {
          ...DEFAULT_SETTINGS.dashboardWidgets,
          ...(parsed.dashboardWidgets ?? {}),
        },
      };
    } catch {
      return DEFAULT_SETTINGS;
    }
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const merged: AppSettings = {
      ...current,
      ...patch,
      notifications: { ...current.notifications, ...(patch.notifications ?? {}) },
      dashboardWidgets: { ...current.dashboardWidgets, ...(patch.dashboardWidgets ?? {}) },
    };
    this.db
      .prepare('INSERT OR REPLACE INTO app_settings (key, value) VALUES (?, ?)')
      .run('settings', JSON.stringify(merged));
    return merged;
  }

  // Vehicles
  public createVehicle(input: Omit<Vehicle, 'id' | 'createdAt'>): Vehicle {
    const vehicle: Vehicle = {
      ...input,
      id: `veh-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    const tx = this.db.transaction(() => {
      this.insertVehicleRaw(vehicle);
      // Seed initial odometer reading
      this.insertOdometerRaw({
        id: `odo-${crypto.randomUUID().slice(0, 8)}`,
        vehicleId: vehicle.id,
        readingDate: vehicle.purchaseDate,
        mileage: vehicle.initialMileage,
        source: 'initial',
        notes: 'Initial purchase odometer',
        createdAt: vehicle.createdAt,
      });
      if (
        vehicle.currentActualMileage > vehicle.initialMileage ||
        vehicle.lastOdometerDate !== vehicle.purchaseDate
      ) {
        this.insertOdometerRaw({
          id: `odo-${crypto.randomUUID().slice(0, 8)}`,
          vehicleId: vehicle.id,
          readingDate: vehicle.lastOdometerDate,
          mileage: vehicle.currentActualMileage,
          source: 'manual',
          notes: 'Current odometer at profile creation',
          createdAt: vehicle.createdAt,
        });
      }
    });
    tx();
    return vehicle;
  }

  public updateVehicle(id: string, patch: Partial<Vehicle>): Vehicle | null {
    const existingRow = this.db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!existingRow) return null;
    const existing = this.mapVehicle(existingRow);
    const updated: Vehicle = { ...existing, ...patch, id };

    this.db
      .prepare(
        `UPDATE vehicles SET
          make = ?, model = ?, trim = ?, model_year = ?, in_service_date = ?, purchase_date = ?,
          initial_mileage = ?, current_actual_mileage = ?, last_odometer_date = ?, image_url = ?,
          engine = ?, transmission = ?, vin = ?, license_plate = ?, purchase_price = ?,
          estimated_annual_depreciation_pct = ?, warranty_expiration = ?, insurance_expiration = ?,
          registration_expiration = ?, mileage_prediction_mode = ?, manual_monthly_mileage = ?,
          custom_prediction_months = ?
        WHERE id = ?`
      )
      .run(
        updated.make,
        updated.model,
        updated.trim,
        updated.modelYear,
        updated.inServiceDate,
        updated.purchaseDate,
        updated.initialMileage,
        updated.currentActualMileage,
        updated.lastOdometerDate,
        updated.imageUrl,
        updated.engine,
        updated.transmission,
        updated.vin,
        updated.licensePlate,
        updated.purchasePrice,
        updated.estimatedAnnualDepreciationPct,
        updated.warrantyExpiration,
        updated.insuranceExpiration,
        updated.registrationExpiration,
        updated.mileagePredictionMode,
        updated.manualMonthlyMileage,
        updated.customPredictionMonths,
        id
      );
    return updated;
  }

  public deleteVehicle(id: string): boolean {
    const info = this.db.prepare('DELETE FROM vehicles WHERE id = ?').run(id);
    return info.changes > 0;
  }

  // Maintenance Items
  public createMaintenanceItem(input: Omit<MaintenanceItem, 'id' | 'createdAt'>): MaintenanceItem {
    const item: MaintenanceItem = {
      ...input,
      id: `mi-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    this.insertMaintenanceItemRaw(item);
    return item;
  }

  public updateMaintenanceItem(
    id: string,
    patch: Partial<MaintenanceItem>
  ): MaintenanceItem | null {
    const row = this.db.prepare('SELECT * FROM maintenance_items WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    const existing = this.mapMaintenanceItem(row);
    const updated: MaintenanceItem = { ...existing, ...patch, id, vehicleId: existing.vehicleId };

    this.db
      .prepare(
        `UPDATE maintenance_items SET
          name = ?, category = ?, schedule_source = ?, interval_type = ?,
          interval_km = ?, interval_months = ?, last_service_date = ?, last_service_mileage = ?,
          expected_parts_cost = ?, expected_labor_cost = ?, expected_additional_cost = ?,
          upcoming_override_cost = ?, custom_reminder_km = ?, custom_reminder_days = ?,
          is_active = ?, is_unresolved_issue = ?, notes = ?
        WHERE id = ?`
      )
      .run(
        updated.name,
        updated.category,
        updated.scheduleSource,
        updated.intervalType,
        updated.intervalKm,
        updated.intervalMonths,
        updated.lastServiceDate,
        updated.lastServiceMileage,
        updated.expectedPartsCost,
        updated.expectedLaborCost,
        updated.expectedAdditionalCost,
        updated.upcomingOverrideCost,
        updated.customReminderKm,
        updated.customReminderDays,
        updated.isActive ? 1 : 0,
        updated.isUnresolvedIssue ? 1 : 0,
        updated.notes,
        id
      );
    return updated;
  }

  public deleteMaintenanceItem(id: string): boolean {
    const info = this.db.prepare('DELETE FROM maintenance_items WHERE id = ?').run(id);
    return info.changes > 0;
  }

  // Transactional Service Completion (Preserves immutable history, resets schedule, logs linked expense without double-counting, updates odometer)
  public logServiceCompletion(
    input: Omit<ServiceRecord, 'id' | 'createdAt' | 'totalCost'> & {
      paymentMethod?: string;
      syncExpense?: boolean;
    }
  ): { record: ServiceRecord; linkedExpense: Expense | null } {
    const totalCost = Math.round(
      ((input.partsCost || 0) + (input.laborCost || 0) + (input.additionalCost || 0)) * 100
    ) / 100;
    const createdAt = new Date().toISOString();
    const record: ServiceRecord = {
      id: `sr-${crypto.randomUUID().slice(0, 8)}`,
      vehicleId: input.vehicleId,
      maintenanceItemId: input.maintenanceItemId,
      maintenanceName: input.maintenanceName,
      category: input.category,
      serviceDate: input.serviceDate,
      actualMileage: input.actualMileage,
      brandPartNumber: input.brandPartNumber,
      workshop: input.workshop,
      partsCost: input.partsCost,
      laborCost: input.laborCost,
      additionalCost: input.additionalCost,
      totalCost,
      predictedDateAtService: input.predictedDateAtService,
      predictedMileageAtService: input.predictedMileageAtService,
      estimatedCostAtService: input.estimatedCostAtService,
      notes: input.notes,
      attachmentName: input.attachmentName,
      attachmentData: input.attachmentData,
      createdAt,
    };

    let linkedExpense: Expense | null = null;

    const tx = this.db.transaction(() => {
      // 1. Insert immutable service record
      this.insertServiceRecordRaw(record);

      // 2. Reset linked maintenance item's schedule baseline (and clear any one-time upcoming cost override + unresolved issue flag)
      if (record.maintenanceItemId) {
        const miRow = this.db
          .prepare('SELECT * FROM maintenance_items WHERE id = ?')
          .get(record.maintenanceItemId) as Record<string, unknown> | undefined;
        if (miRow) {
          const mi = this.mapMaintenanceItem(miRow);
          const shouldAdvance =
            !mi.lastServiceDate || record.serviceDate >= mi.lastServiceDate;
          if (shouldAdvance) {
            this.db
              .prepare(
                `UPDATE maintenance_items
                 SET last_service_date = ?, last_service_mileage = ?,
                     upcoming_override_cost = NULL, is_unresolved_issue = 0
                 WHERE id = ?`
              )
              .run(record.serviceDate, record.actualMileage, record.maintenanceItemId);
          }
        }
      }

      // 3. Create 1-to-1 linked expense record (prevents double counting via service_record_id FK)
      if (input.syncExpense !== false && totalCost > 0) {
        linkedExpense = {
          id: `exp-${crypto.randomUUID().slice(0, 8)}`,
          vehicleId: record.vehicleId,
          name: record.maintenanceName,
          expenseGroup: 'Maintenance & Repairs',
          category: 'Scheduled Maintenance',
          amount: totalCost,
          date: record.serviceDate,
          odometer: record.actualMileage,
          vendor: record.workshop || 'Service Workshop',
          paymentMethod: input.paymentMethod || 'Credit Card',
          notes: record.notes,
          attachmentName: record.attachmentName,
          attachmentData: record.attachmentData,
          maintenanceItemId: record.maintenanceItemId,
          serviceRecordId: record.id,
          isRecurring: false,
          recurrenceIntervalMonths: null,
          createdAt,
        };
        this.insertExpenseRaw(linkedExpense);
      }

      // 4. Update vehicle odometer & add reading if newer/higher
      const vRow = this.db
        .prepare('SELECT current_actual_mileage, last_odometer_date FROM vehicles WHERE id = ?')
        .get(record.vehicleId) as
        | { current_actual_mileage: number; last_odometer_date: string }
        | undefined;
      if (vRow) {
        this.insertOdometerRaw({
          id: `odo-${crypto.randomUUID().slice(0, 8)}`,
          vehicleId: record.vehicleId,
          readingDate: record.serviceDate,
          mileage: record.actualMileage,
          source: 'service',
          notes: `Logged with service: ${record.maintenanceName}`,
          createdAt,
        });
        if (
          record.actualMileage >= vRow.current_actual_mileage &&
          record.serviceDate >= vRow.last_odometer_date
        ) {
          this.db
            .prepare(
              'UPDATE vehicles SET current_actual_mileage = ?, last_odometer_date = ? WHERE id = ?'
            )
            .run(record.actualMileage, record.serviceDate, record.vehicleId);
        }
      }
    });

    tx();
    return { record, linkedExpense };
  }

  public updateServiceRecord(
    id: string,
    patch: Partial<ServiceRecord>
  ): ServiceRecord | null {
    const row = this.db.prepare('SELECT * FROM service_records WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    const existing = this.mapServiceRecord(row);
    const partsCost = patch.partsCost ?? existing.partsCost;
    const laborCost = patch.laborCost ?? existing.laborCost;
    const additionalCost = patch.additionalCost ?? existing.additionalCost;
    const totalCost = Math.round((partsCost + laborCost + additionalCost) * 100) / 100;
    const updated: ServiceRecord = {
      ...existing,
      ...patch,
      id,
      vehicleId: existing.vehicleId,
      partsCost,
      laborCost,
      additionalCost,
      totalCost,
    };

    const tx = this.db.transaction(() => {
      this.db
        .prepare(
          `UPDATE service_records SET
            maintenance_name = ?, category = ?, service_date = ?, actual_mileage = ?,
            brand_part_number = ?, workshop = ?, parts_cost = ?, labor_cost = ?,
            additional_cost = ?, total_cost = ?, notes = ?,
            attachment_name = ?, attachment_data = ?
           WHERE id = ?`
        )
        .run(
          updated.maintenanceName,
          updated.category,
          updated.serviceDate,
          updated.actualMileage,
          updated.brandPartNumber,
          updated.workshop,
          updated.partsCost,
          updated.laborCost,
          updated.additionalCost,
          updated.totalCost,
          updated.notes,
          updated.attachmentName,
          updated.attachmentData,
          id
        );
      // Keep linked expense in sync so financial totals stay exact
      this.db
        .prepare(
          `UPDATE expenses SET name = ?, amount = ?, date = ?, odometer = ?, vendor = ?, notes = ?
           WHERE service_record_id = ?`
        )
        .run(
          updated.maintenanceName,
          updated.totalCost,
          updated.serviceDate,
          updated.actualMileage,
          updated.workshop,
          updated.notes,
          id
        );
    });
    tx();
    return updated;
  }

  public deleteServiceRecord(id: string): boolean {
    // ON DELETE CASCADE also removes the 1-to-1 linked expense
    const info = this.db.prepare('DELETE FROM service_records WHERE id = ?').run(id);
    return info.changes > 0;
  }

  // Expenses
  public createExpense(input: Omit<Expense, 'id' | 'createdAt'>): Expense {
    // Prevent duplicate expense registration for the same service record
    if (input.serviceRecordId) {
      const existing = this.db
        .prepare('SELECT id FROM expenses WHERE service_record_id = ?')
        .get(input.serviceRecordId);
      if (existing) {
        throw new Error('An expense is already linked to this service record.');
      }
    }
    const expense: Expense = {
      ...input,
      id: `exp-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    const tx = this.db.transaction(() => {
      this.insertExpenseRaw(expense);
      if (expense.odometer !== null && expense.odometer > 0) {
        const vRow = this.db
          .prepare('SELECT current_actual_mileage, last_odometer_date FROM vehicles WHERE id = ?')
          .get(expense.vehicleId) as
          | { current_actual_mileage: number; last_odometer_date: string }
          | undefined;
        if (
          vRow &&
          expense.odometer > vRow.current_actual_mileage &&
          expense.date >= vRow.last_odometer_date
        ) {
          this.db
            .prepare(
              'UPDATE vehicles SET current_actual_mileage = ?, last_odometer_date = ? WHERE id = ?'
            )
            .run(expense.odometer, expense.date, expense.vehicleId);
        }
      }
    });
    tx();
    return expense;
  }

  public updateExpense(id: string, patch: Partial<Expense>): Expense | null {
    const row = this.db.prepare('SELECT * FROM expenses WHERE id = ?').get(id) as
      | Record<string, unknown>
      | undefined;
    if (!row) return null;
    const existing = this.mapExpense(row);
    const updated: Expense = { ...existing, ...patch, id, vehicleId: existing.vehicleId };
    this.db
      .prepare(
        `UPDATE expenses SET
          name = ?, expense_group = ?, category = ?, amount = ?, date = ?,
          odometer = ?, vendor = ?, payment_method = ?, notes = ?,
          attachment_name = ?, attachment_data = ?, maintenance_item_id = ?,
          is_recurring = ?, recurrence_interval_months = ?
         WHERE id = ?`
      )
      .run(
        updated.name,
        updated.expenseGroup,
        updated.category,
        updated.amount,
        updated.date,
        updated.odometer,
        updated.vendor,
        updated.paymentMethod,
        updated.notes,
        updated.attachmentName,
        updated.attachmentData,
        updated.maintenanceItemId,
        updated.isRecurring ? 1 : 0,
        updated.recurrenceIntervalMonths,
        id
      );
    return updated;
  }

  public deleteExpense(id: string): boolean {
    const info = this.db.prepare('DELETE FROM expenses WHERE id = ?').run(id);
    return info.changes > 0;
  }

  // Odometer Readings
  public createOdometerReading(
    input: Omit<OdometerReading, 'id' | 'createdAt'>
  ): OdometerReading {
    const reading: OdometerReading = {
      ...input,
      id: `odo-${crypto.randomUUID().slice(0, 8)}`,
      createdAt: new Date().toISOString(),
    };
    const tx = this.db.transaction(() => {
      this.insertOdometerRaw(reading);
      const latest = this.db
        .prepare(
          'SELECT reading_date, mileage FROM odometer_readings WHERE vehicle_id = ? ORDER BY reading_date DESC, mileage DESC LIMIT 1'
        )
        .get(reading.vehicleId) as { reading_date: string; mileage: number } | undefined;
      if (latest) {
        this.db
          .prepare(
            'UPDATE vehicles SET current_actual_mileage = ?, last_odometer_date = ? WHERE id = ?'
          )
          .run(latest.mileage, latest.reading_date, reading.vehicleId);
      }
    });
    tx();
    return reading;
  }

  public deleteOdometerReading(id: string): boolean {
    const row = this.db
      .prepare('SELECT vehicle_id FROM odometer_readings WHERE id = ?')
      .get(id) as { vehicle_id: string } | undefined;
    if (!row) return false;
    const tx = this.db.transaction(() => {
      this.db.prepare('DELETE FROM odometer_readings WHERE id = ?').run(id);
      const latest = this.db
        .prepare(
          'SELECT reading_date, mileage FROM odometer_readings WHERE vehicle_id = ? ORDER BY reading_date DESC, mileage DESC LIMIT 1'
        )
        .get(row.vehicle_id) as { reading_date: string; mileage: number } | undefined;
      if (latest) {
        this.db
          .prepare(
            'UPDATE vehicles SET current_actual_mileage = ?, last_odometer_date = ? WHERE id = ?'
          )
          .run(latest.mileage, latest.reading_date, row.vehicle_id);
      }
    });
    tx();
    return true;
  }

  // Notifications (Deduplicated via UNIQUE alert_key)
  public recordNotifications(
    candidates: Array<{
      vehicleId: string;
      alertKey: string;
      title: string;
      body: string;
      severity: NotificationLog['severity'];
      category: string;
    }>
  ): NotificationLog[] {
    const inserted: NotificationLog[] = [];
    const stmt = this.db.prepare(
      `INSERT OR IGNORE INTO notification_logs
       (id, vehicle_id, alert_key, title, body, severity, category, is_read, triggered_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`
    );
    const tx = this.db.transaction(() => {
      for (const c of candidates) {
        const id = `notif-${crypto.randomUUID().slice(0, 8)}`;
        const triggeredAt = new Date().toISOString();
        const res = stmt.run(
          id,
          c.vehicleId,
          c.alertKey,
          c.title,
          c.body,
          c.severity,
          c.category,
          triggeredAt
        );
        if (res.changes > 0) {
          inserted.push({
            id,
            vehicleId: c.vehicleId,
            alertKey: c.alertKey,
            title: c.title,
            body: c.body,
            severity: c.severity,
            category: c.category,
            isRead: false,
            triggeredAt,
          });
        }
      }
    });
    tx();
    return inserted;
  }

  public markNotificationRead(id: string): void {
    if (id === 'all') {
      this.db.prepare('UPDATE notification_logs SET is_read = 1').run();
    } else {
      this.db.prepare('UPDATE notification_logs SET is_read = 1 WHERE id = ?').run(id);
    }
  }

  // ---- Backup, Restore, Integrity & JSON Import/Export (Phase 11) ----

  public runIntegrityCheck(): { ok: boolean; messages: string[]; migrations: number; tables: Record<string, number> } {
    const res = this.db.pragma('integrity_check') as Array<{ integrity_check: string }>;
    const messages = res.map((r) => r.integrity_check);
    const ok = messages.length === 1 && messages[0] === 'ok';
    const migCount = (
      this.db.prepare('SELECT COUNT(*) as c FROM schema_migrations').get() as { c: number }
    ).c;

    const countOf = (table: string) =>
      (this.db.prepare(`SELECT COUNT(*) as c FROM ${table}`).get() as { c: number }).c;

    return {
      ok,
      messages,
      migrations: migCount,
      tables: {
        vehicles: countOf('vehicles'),
        maintenanceItems: countOf('maintenance_items'),
        serviceRecords: countOf('service_records'),
        expenses: countOf('expenses'),
        odometerReadings: countOf('odometer_readings'),
        notificationLogs: countOf('notification_logs'),
      },
    };
  }

  public async createBackup(label = 'manual'): Promise<BackupMetadata> {
    if (this.dbPath === ':memory:') {
      throw new Error('Cannot write SQLite file backup for an in-memory database.');
    }
    const safeLabel = label.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 24) || 'manual';
    const ts = new Date().toISOString().replace(/[:.]/g, '-');
    const filename = `autocare-${safeLabel}-${ts}.db`;
    const targetPath = path.resolve(this.backupsDir, filename);
    if (!targetPath.startsWith(this.backupsDir + path.sep)) {
      throw new Error('Invalid backup path.');
    }
    await this.db.backup(targetPath);
    const stats = fs.statSync(targetPath);
    this.updateSettings({ lastBackupAt: new Date().toISOString() });
    return {
      filename,
      sizeBytes: stats.size,
      createdAt: stats.mtime.toISOString(),
    };
  }

  public listBackups(): BackupMetadata[] {
    if (!fs.existsSync(this.backupsDir)) return [];
    return fs
      .readdirSync(this.backupsDir)
      .filter((f) => /^[a-zA-Z0-9._-]+\.db$/.test(f))
      .map((filename) => {
        const full = path.resolve(this.backupsDir, filename);
        const st = fs.statSync(full);
        return {
          filename,
          sizeBytes: st.size,
          createdAt: st.mtime.toISOString(),
        };
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  public restoreBackup(filename: string): void {
    if (this.dbPath === ':memory:') {
      throw new Error('Cannot restore file backup into an in-memory database.');
    }
    if (!/^[a-zA-Z0-9._-]+\.db$/.test(filename)) {
      throw new Error('Invalid backup filename.');
    }
    const sourcePath = path.resolve(this.backupsDir, filename);
    if (!sourcePath.startsWith(this.backupsDir + path.sep) || !fs.existsSync(sourcePath)) {
      throw new Error('Backup file not found.');
    }
    // Validate backup SQLite integrity before swapping
    const testDb = new Database(sourcePath, { readonly: true });
    try {
      const check = testDb.pragma('integrity_check') as Array<{ integrity_check: string }>;
      if (check[0]?.integrity_check !== 'ok') {
        throw new Error('Selected backup failed SQLite integrity check.');
      }
    } finally {
      testDb.close();
    }

    this.db.close();
    fs.copyFileSync(sourcePath, this.dbPath);
    for (const suffix of ['-wal', '-shm']) {
      if (fs.existsSync(this.dbPath + suffix)) {
        fs.unlinkSync(this.dbPath + suffix);
      }
    }
    this.db = new Database(this.dbPath);
    this.db.pragma('journal_mode = WAL');
    this.db.pragma('foreign_keys = ON');
    this.runMigrations();
  }

  public importFullJson(payload: FullAppState): void {
    if (!payload || !Array.isArray(payload.vehicles)) {
      throw new Error('Invalid AutoCare JSON backup structure: missing vehicles array.');
    }
    const tx = this.db.transaction(() => {
      this.db.exec(`
        DELETE FROM notification_logs;
        DELETE FROM odometer_readings;
        DELETE FROM expenses;
        DELETE FROM service_records;
        DELETE FROM maintenance_items;
        DELETE FROM vehicles;
      `);

      for (const v of payload.vehicles) this.insertVehicleRaw(v);
      for (const m of payload.maintenanceItems ?? []) this.insertMaintenanceItemRaw(m);
      for (const s of payload.serviceRecords ?? []) this.insertServiceRecordRaw(s);
      for (const e of payload.expenses ?? []) this.insertExpenseRaw(e);
      for (const o of payload.odometerReadings ?? []) this.insertOdometerRaw(o);
      if (payload.settings) {
        this.updateSettings(payload.settings);
      }
    });
    tx();
  }

  public close(): void {
    this.db.close();
  }
}
