import 'dotenv/config';
import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { AutoCareDatabase } from './src/server/db';
import { generateVehicleAiInsights } from './src/server/ai';

const DEFAULT_PORT = 3000;
const app = express();
app.use(express.json({ limit: '10mb' }));

let db: AutoCareDatabase;

// Safe attachment validator (allow only PNG/JPEG/WEBP/PDF data URLs up to ~4MB)
function sanitizeAttachment(
  name: unknown,
  data: unknown
): { attachmentName: string | null; attachmentData: string | null } {
  if (!data || typeof data !== 'string') {
    return { attachmentName: null, attachmentData: null };
  }
  const allowedPrefix = /^data:(image\/(png|jpeg|jpg|webp)|application\/pdf);base64,/i;
  if (!allowedPrefix.test(data) || data.length > 5_500_000) {
    throw new Error('Attachment must be a PNG, JPEG, WEBP, or PDF under 4 MB.');
  }
  return {
    attachmentName: typeof name === 'string' ? name.slice(0, 140) : 'attachment',
    attachmentData: data,
  };
}

function sanitizeImageUrl(url: unknown): string | null {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (
    trimmed.startsWith('/src/assets/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://') ||
    /^data:image\/(png|jpeg|jpg|webp);base64,/i.test(trimmed)
  ) {
    return trimmed;
  }
  return null;
}

// ---- API Routes ----

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', integrity: db.runIntegrityCheck() });
});

app.get('/api/state', (_req, res) => {
  try {
    res.json(db.getFullState());
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

// Vehicles
app.post('/api/vehicles', (req, res) => {
  try {
    const b = req.body ?? {};
    if (!b.make || !b.model || !b.modelYear || !b.purchaseDate) {
      res.status(400).json({ error: 'Make, model, model year, and purchase date are required.' });
      return;
    }
    const created = db.createVehicle({
      make: String(b.make).trim(),
      model: String(b.model).trim(),
      trim: String(b.trim ?? '').trim(),
      modelYear: Number(b.modelYear),
      inServiceDate: b.inServiceDate ? String(b.inServiceDate) : null,
      purchaseDate: String(b.purchaseDate),
      initialMileage: Math.max(0, Number(b.initialMileage ?? 0)),
      currentActualMileage: Math.max(0, Number(b.currentActualMileage ?? b.initialMileage ?? 0)),
      lastOdometerDate: String(b.lastOdometerDate || b.purchaseDate),
      imageUrl: sanitizeImageUrl(b.imageUrl),
      engine: String(b.engine ?? '').trim(),
      transmission: String(b.transmission ?? '').trim(),
      vin: String(b.vin ?? '').trim(),
      licensePlate: String(b.licensePlate ?? '').trim(),
      purchasePrice: Math.max(0, Number(b.purchasePrice ?? 0)),
      estimatedAnnualDepreciationPct: Math.max(
        0,
        Math.min(50, Number(b.estimatedAnnualDepreciationPct ?? 12))
      ),
      warrantyExpiration: b.warrantyExpiration ? String(b.warrantyExpiration) : null,
      insuranceExpiration: b.insuranceExpiration ? String(b.insuranceExpiration) : null,
      registrationExpiration: b.registrationExpiration ? String(b.registrationExpiration) : null,
      mileagePredictionMode: b.mileagePredictionMode || 'weighted',
      manualMonthlyMileage: Math.max(100, Number(b.manualMonthlyMileage ?? 1500)),
      customPredictionMonths: Math.max(3, Math.min(36, Number(b.customPredictionMonths ?? 12))),
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/vehicles/:id', (req, res) => {
  try {
    const patch = { ...(req.body ?? {}) };
    if ('imageUrl' in patch) {
      patch.imageUrl = sanitizeImageUrl(patch.imageUrl);
    }
    const updated = db.updateVehicle(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/vehicles/:id', (req, res) => {
  try {
    const ok = db.deleteVehicle(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Vehicle not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Maintenance Items
app.post('/api/maintenance-items', (req, res) => {
  try {
    const b = req.body ?? {};
    if (!b.vehicleId || !b.name || !b.category) {
      res.status(400).json({ error: 'Vehicle, maintenance name, and category are required.' });
      return;
    }
    const created = db.createMaintenanceItem({
      vehicleId: String(b.vehicleId),
      name: String(b.name).trim(),
      category: String(b.category).trim(),
      scheduleSource: b.scheduleSource === 'manufacturer' ? 'manufacturer' : 'user',
      intervalType: b.intervalType || 'both',
      intervalKm: b.intervalKm !== null && b.intervalKm !== '' && b.intervalKm !== undefined ? Number(b.intervalKm) : null,
      intervalMonths:
        b.intervalMonths !== null && b.intervalMonths !== '' && b.intervalMonths !== undefined
          ? Number(b.intervalMonths)
          : null,
      lastServiceDate: b.lastServiceDate ? String(b.lastServiceDate) : null,
      lastServiceMileage:
        b.lastServiceMileage !== null && b.lastServiceMileage !== '' && b.lastServiceMileage !== undefined
          ? Number(b.lastServiceMileage)
          : null,
      expectedPartsCost: Math.max(0, Number(b.expectedPartsCost ?? 0)),
      expectedLaborCost: Math.max(0, Number(b.expectedLaborCost ?? 0)),
      expectedAdditionalCost: Math.max(0, Number(b.expectedAdditionalCost ?? 0)),
      upcomingOverrideCost:
        b.upcomingOverrideCost !== null &&
        b.upcomingOverrideCost !== '' &&
        b.upcomingOverrideCost !== undefined
          ? Math.max(0, Number(b.upcomingOverrideCost))
          : null,
      customReminderKm:
        b.customReminderKm !== null && b.customReminderKm !== '' && b.customReminderKm !== undefined
          ? Number(b.customReminderKm)
          : null,
      customReminderDays:
        b.customReminderDays !== null && b.customReminderDays !== '' && b.customReminderDays !== undefined
          ? Number(b.customReminderDays)
          : null,
      isActive: b.isActive !== false,
      isUnresolvedIssue: Boolean(b.isUnresolvedIssue),
      notes: String(b.notes ?? '').trim(),
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/maintenance-items/:id', (req, res) => {
  try {
    const updated = db.updateMaintenanceItem(req.params.id, req.body ?? {});
    if (!updated) {
      res.status(404).json({ error: 'Maintenance item not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/maintenance-items/:id', (req, res) => {
  try {
    const ok = db.deleteMaintenanceItem(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Maintenance item not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Service Records (Transactional completion)
app.post('/api/service-records', (req, res) => {
  try {
    const b = req.body ?? {};
    if (!b.vehicleId || !b.maintenanceName || !b.serviceDate || b.actualMileage === undefined) {
      res.status(400).json({ error: 'Vehicle, service name, date, and mileage are required.' });
      return;
    }
    const { attachmentName, attachmentData } = sanitizeAttachment(
      b.attachmentName,
      b.attachmentData
    );
    const result = db.logServiceCompletion({
      vehicleId: String(b.vehicleId),
      maintenanceItemId: b.maintenanceItemId ? String(b.maintenanceItemId) : null,
      maintenanceName: String(b.maintenanceName).trim(),
      category: String(b.category || 'General Inspection').trim(),
      serviceDate: String(b.serviceDate),
      actualMileage: Math.max(0, Number(b.actualMileage)),
      brandPartNumber: String(b.brandPartNumber ?? '').trim(),
      workshop: String(b.workshop ?? '').trim(),
      partsCost: Math.max(0, Number(b.partsCost ?? 0)),
      laborCost: Math.max(0, Number(b.laborCost ?? 0)),
      additionalCost: Math.max(0, Number(b.additionalCost ?? 0)),
      predictedDateAtService: b.predictedDateAtService ? String(b.predictedDateAtService) : null,
      predictedMileageAtService:
        b.predictedMileageAtService !== null && b.predictedMileageAtService !== undefined
          ? Number(b.predictedMileageAtService)
          : null,
      estimatedCostAtService:
        b.estimatedCostAtService !== null && b.estimatedCostAtService !== undefined
          ? Number(b.estimatedCostAtService)
          : null,
      notes: String(b.notes ?? '').trim(),
      attachmentName,
      attachmentData,
      paymentMethod: String(b.paymentMethod || 'Credit Card'),
      syncExpense: b.syncExpense !== false,
    });
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/service-records/:id', (req, res) => {
  try {
    const b = req.body ?? {};
    const patch = { ...b };
    if ('attachmentData' in b) {
      const att = sanitizeAttachment(b.attachmentName, b.attachmentData);
      patch.attachmentName = att.attachmentName;
      patch.attachmentData = att.attachmentData;
    }
    const updated = db.updateServiceRecord(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Service record not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/service-records/:id', (req, res) => {
  try {
    const ok = db.deleteServiceRecord(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Service record not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Expenses
app.post('/api/expenses', (req, res) => {
  try {
    const b = req.body ?? {};
    if (!b.vehicleId || !b.name || !b.expenseGroup || !b.category || !b.date) {
      res.status(400).json({ error: 'Vehicle, name, group, category, and date are required.' });
      return;
    }
    const { attachmentName, attachmentData } = sanitizeAttachment(
      b.attachmentName,
      b.attachmentData
    );
    const created = db.createExpense({
      vehicleId: String(b.vehicleId),
      name: String(b.name).trim(),
      expenseGroup: b.expenseGroup,
      category: String(b.category).trim(),
      amount: Math.max(0, Number(b.amount ?? 0)),
      date: String(b.date),
      odometer:
        b.odometer !== null && b.odometer !== '' && b.odometer !== undefined
          ? Math.max(0, Number(b.odometer))
          : null,
      vendor: String(b.vendor ?? '').trim(),
      paymentMethod: String(b.paymentMethod || 'Card').trim(),
      notes: String(b.notes ?? '').trim(),
      attachmentName,
      attachmentData,
      maintenanceItemId: b.maintenanceItemId ? String(b.maintenanceItemId) : null,
      serviceRecordId: b.serviceRecordId ? String(b.serviceRecordId) : null,
      isRecurring: Boolean(b.isRecurring),
      recurrenceIntervalMonths:
        b.isRecurring && b.recurrenceIntervalMonths ? Number(b.recurrenceIntervalMonths) : null,
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.put('/api/expenses/:id', (req, res) => {
  try {
    const b = req.body ?? {};
    const patch = { ...b };
    if ('attachmentData' in b) {
      const att = sanitizeAttachment(b.attachmentName, b.attachmentData);
      patch.attachmentName = att.attachmentName;
      patch.attachmentData = att.attachmentData;
    }
    const updated = db.updateExpense(req.params.id, patch);
    if (!updated) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/expenses/:id', (req, res) => {
  try {
    const ok = db.deleteExpense(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Expense not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Odometer readings
app.post('/api/odometer', (req, res) => {
  try {
    const b = req.body ?? {};
    if (!b.vehicleId || !b.readingDate || b.mileage === undefined) {
      res.status(400).json({ error: 'Vehicle, reading date, and mileage are required.' });
      return;
    }
    const created = db.createOdometerReading({
      vehicleId: String(b.vehicleId),
      readingDate: String(b.readingDate),
      mileage: Math.max(0, Number(b.mileage)),
      source: b.source || 'manual',
      notes: String(b.notes ?? '').trim(),
    });
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.delete('/api/odometer/:id', (req, res) => {
  try {
    const ok = db.deleteOdometerReading(req.params.id);
    if (!ok) {
      res.status(404).json({ error: 'Reading not found.' });
      return;
    }
    res.json({ deleted: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Notifications
app.post('/api/notifications/sync', (req, res) => {
  try {
    const candidates = Array.isArray(req.body?.candidates) ? req.body.candidates : [];
    const inserted = db.recordNotifications(candidates);
    res.json({ inserted });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/notifications/:id/read', (req, res) => {
  try {
    db.markNotificationRead(req.params.id);
    res.json({ ok: true });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Settings
app.put('/api/settings', (req, res) => {
  try {
    const updated = db.updateSettings(req.body ?? {});
    res.json(updated);
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Backups, Restore, Integrity & JSON Import
app.get('/api/backups', (_req, res) => {
  try {
    res.json({ backups: db.listBackups(), integrity: db.runIntegrityCheck() });
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/backups', async (req, res) => {
  try {
    const label = typeof req.body?.label === 'string' ? req.body.label : 'manual';
    const meta = await db.createBackup(label);
    res.status(201).json(meta);
  } catch (err) {
    res.status(500).json({ error: (err as Error).message });
  }
});

app.post('/api/backups/restore', (req, res) => {
  try {
    const filename = String(req.body?.filename ?? '');
    db.restoreBackup(filename);
    res.json({ restored: true, state: db.getFullState() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

app.post('/api/import-json', (req, res) => {
  try {
    db.importFullJson(req.body);
    res.json({ imported: true, state: db.getFullState() });
  } catch (err) {
    res.status(400).json({ error: (err as Error).message });
  }
});

// Optional AI Insights (Server-side Gemini API proxy, read-only)
app.post('/api/ai/insights', async (req, res) => {
  try {
    const settings = db.getSettings();
    if (!settings.aiEnabled) {
      res.status(403).json({
        error: 'AI Insights is currently disabled in Settings (Offline Mode active).',
      });
      return;
    }
    const reportType = req.body?.reportType || 'comprehensive';
    const vehicleSummary = req.body?.vehicleSummary || {};
    const result = await generateVehicleAiInsights({ reportType, vehicleSummary });
    res.json(result);
  } catch (err) {
    res.status(503).json({ error: (err as Error).message });
  }
});

export interface StartServerOptions {
  port?: number;
  host?: string;
  dbPath?: string;
  distDir?: string;
  isProd?: boolean;
}

// Mount Vite in dev or static dist in production
export async function startAutoCareServer(options: StartServerOptions = {}): Promise<{
  server: http.Server;
  port: number;
  db: AutoCareDatabase;
  close: () => Promise<void>;
}> {
  const isProd = options.isProd ?? process.env.NODE_ENV === 'production';
  const port = options.port ?? DEFAULT_PORT;
  const host = options.host ?? '0.0.0.0';
  const dbPath =
    options.dbPath ??
    (process.env.AUTOCARE_DATA_DIR ? path.join(process.env.AUTOCARE_DATA_DIR, 'autocare.db') : undefined);

  db = new AutoCareDatabase(dbPath);

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = options.distDir ?? path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distPath, 'index.html'));
    });
  }

  return new Promise((resolve, reject) => {
    const server = app.listen(port, host, () => {
      const address = server.address();
      const boundPort = typeof address === 'object' && address ? address.port : port;
      console.log(`AutoCare server listening on http://${host === '0.0.0.0' ? 'localhost' : host}:${boundPort}`);
      resolve({
        server,
        port: boundPort,
        db,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => {
              try {
                db.db.close();
              } catch {
                // ignore already closed
              }
              resClose();
            });
          }),
      });
    });
    server.on('error', reject);
  });
}

const isDirectExecution = (() => {
  try {
    const currentFile = fileURLToPath(import.meta.url);
    return Boolean(process.argv[1] && path.resolve(process.argv[1]) === path.resolve(currentFile));
  } catch {
    return false;
  }
})();

if (isDirectExecution && process.env.AUTOCARE_EMBEDDED !== 'true') {
  startAutoCareServer().catch((err) => {
    console.error('Failed to start AutoCare server:', err);
    process.exit(1);
  });
}
