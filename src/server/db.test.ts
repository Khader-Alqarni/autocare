import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { AutoCareDatabase } from './db';

test('SQLite database initializes, runs migrations, seeds vehicles, and passes PRAGMA integrity_check', () => {
  const db = new AutoCareDatabase(':memory:');
  try {
    const integrity = db.runIntegrityCheck();
    assert.equal(integrity.ok, true);
    assert.ok(integrity.migrations >= 1);

    const state = db.getFullState();
    assert.equal(state.vehicles.length, 3);
    assert.ok(state.maintenanceItems.length >= 10);
    assert.ok(state.serviceRecords.length >= 8);
    assert.ok(state.expenses.length >= 15);
  } finally {
    db.close();
  }
});

test('CRUD vehicle isolation, transactional service completion without overwriting history, and duplicate expense prevention', () => {
  const db = new AutoCareDatabase(':memory:');
  try {
    const v = db.createVehicle({
      make: 'Lexus',
      model: 'RX 350',
      trim: 'F Sport',
      modelYear: 2024,
      inServiceDate: '2024-06-01',
      purchaseDate: '2024-06-01',
      initialMileage: 50,
      currentActualMileage: 12000,
      lastOdometerDate: '2026-11-01',
      imageUrl: null,
      engine: '2.4L Turbo',
      transmission: '8AT',
      vin: 'JTJTEST123456',
      licensePlate: 'KSA 1111 LEX',
      purchasePrice: 265000,
      estimatedAnnualDepreciationPct: 11,
      warrantyExpiration: '2028-06-01',
      insuranceExpiration: '2027-06-01',
      registrationExpiration: '2027-06-01',
      mileagePredictionMode: 'automatic',
      manualMonthlyMileage: 1000,
      customPredictionMonths: 12,
    });

    const mi = db.createMaintenanceItem({
      vehicleId: v.id,
      name: 'Engine Oil',
      category: 'Engine & Oil',
      scheduleSource: 'manufacturer',
      intervalType: 'both',
      intervalKm: 10000,
      intervalMonths: 6,
      lastServiceDate: '2025-11-01',
      lastServiceMileage: 5000,
      expectedPartsCost: 280,
      expectedLaborCost: 90,
      expectedAdditionalCost: 0,
      upcomingOverrideCost: 420,
      customReminderKm: 1000,
      customReminderDays: 14,
      isActive: true,
      isUnresolvedIssue: false,
      notes: '',
    });

    // Log first completion
    const first = db.logServiceCompletion({
      vehicleId: v.id,
      maintenanceItemId: mi.id,
      maintenanceName: 'Engine Oil',
      category: 'Engine & Oil',
      serviceDate: '2026-05-01',
      actualMileage: 10200,
      brandPartNumber: 'Lexus 0W-20',
      workshop: 'Lexus Center',
      partsCost: 290,
      laborCost: 110,
      additionalCost: 0,
      predictedDateAtService: '2026-05-01',
      predictedMileageAtService: 10000,
      estimatedCostAtService: 420,
      notes: '10k service',
      attachmentName: null,
      attachmentData: null,
    });
    assert.equal(first.record.totalCost, 400);
    assert.ok(first.linkedExpense);

    // Prevent duplicate expense for same service record
    assert.throws(() => {
      db.createExpense({
        vehicleId: v.id,
        name: 'Duplicate Oil',
        expenseGroup: 'Maintenance & Repairs',
        category: 'Scheduled Maintenance',
        amount: 400,
        date: '2026-05-01',
        odometer: 10200,
        vendor: 'Lexus Center',
        paymentMethod: 'Card',
        notes: '',
        attachmentName: null,
        attachmentData: null,
        maintenanceItemId: mi.id,
        serviceRecordId: first.record.id,
        isRecurring: false,
        recurrenceIntervalMonths: null,
      });
    });

    // Log second completion -> first record MUST remain untouched in history!
    db.logServiceCompletion({
      vehicleId: v.id,
      maintenanceItemId: mi.id,
      maintenanceName: 'Engine Oil',
      category: 'Engine & Oil',
      serviceDate: '2026-11-15',
      actualMileage: 20100,
      brandPartNumber: 'Lexus 0W-20',
      workshop: 'Lexus Center',
      partsCost: 310,
      laborCost: 120,
      additionalCost: 0,
      predictedDateAtService: '2026-11-01',
      predictedMileageAtService: 20200,
      estimatedCostAtService: 400,
      notes: '20k service',
      attachmentName: null,
      attachmentData: null,
    });

    const state = db.getFullState();
    const lexusRecords = state.serviceRecords.filter((r) => r.vehicleId === v.id);
    assert.equal(lexusRecords.length, 2);

    const updatedMi = state.maintenanceItems.find((m) => m.id === mi.id)!;
    assert.equal(updatedMi.lastServiceDate, '2026-11-15');
    assert.equal(updatedMi.lastServiceMileage, 20100);
    assert.equal(updatedMi.upcomingOverrideCost, null);

    // Deleting vehicle cascades cleanly without touching other vehicles
    assert.equal(db.deleteVehicle(v.id), true);
    const afterDelete = db.getFullState();
    assert.equal(afterDelete.vehicles.length, 3);
    assert.equal(afterDelete.serviceRecords.filter((r) => r.vehicleId === v.id).length, 0);
  } finally {
    db.close();
  }
});

test('SQLite backup and restore preserves full database state and deduplicates notifications', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'autocare-test-'));
  const dbPath = path.join(tmpDir, 'test.db');
  const db = new AutoCareDatabase(dbPath);
  try {
    const backup = await db.createBackup('unit');
    assert.ok(backup.sizeBytes > 0);

    // Add a vehicle after backup
    const added = db.createVehicle({
      make: 'BMW',
      model: 'X5',
      trim: 'xDrive40i',
      modelYear: 2025,
      inServiceDate: '2025-01-01',
      purchaseDate: '2025-01-01',
      initialMileage: 10,
      currentActualMileage: 4500,
      lastOdometerDate: '2026-11-01',
      imageUrl: null,
      engine: '3.0L I6',
      transmission: '8AT',
      vin: 'WBATEST001',
      licensePlate: 'BMW 400',
      purchasePrice: 360000,
      estimatedAnnualDepreciationPct: 14,
      warrantyExpiration: null,
      insuranceExpiration: null,
      registrationExpiration: null,
      mileagePredictionMode: 'automatic',
      manualMonthlyMileage: 1200,
      customPredictionMonths: 12,
    });
    assert.equal(db.getFullState().vehicles.length, 4);

    // Restore backup -> BMW should disappear cleanly, original 3 vehicles intact
    db.restoreBackup(backup.filename);
    const restored = db.getFullState();
    assert.equal(restored.vehicles.length, 3);
    assert.equal(restored.vehicles.find((v) => v.id === added.id), undefined);

    // Deduplicated notification recording
    const firstBatch = db.recordNotifications([
      {
        vehicleId: 'veh-lc300',
        alertKey: 'unique-alert-1',
        title: 'Test Alert',
        body: 'Body',
        severity: 'warning',
        category: 'Maintenance',
      },
    ]);
    const secondBatch = db.recordNotifications([
      {
        vehicleId: 'veh-lc300',
        alertKey: 'unique-alert-1',
        title: 'Test Alert',
        body: 'Body',
        severity: 'warning',
        category: 'Maintenance',
      },
    ]);
    assert.equal(firstBatch.length, 1);
    assert.equal(secondBatch.length, 0);
  } finally {
    db.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
