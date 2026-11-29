import React, { useEffect, useState } from 'react';
import { Bell, CheckCircle2, Database, Download, RotateCcw, ShieldCheck, Upload } from 'lucide-react';
import { AppSettings, BackupMetadata, FullAppState, NotificationLog } from '../domain/types';
import { api } from '../api/client';
import { exportFullJsonBackup } from '../utils/exporters';
import { ConfirmDialog, INPUT_CLS } from '../components/UiPrimitives';

interface SettingsViewProps {
  state: FullAppState;
  settings: AppSettings;
  notifications: NotificationLog[];
  onUpdateSettings: (patch: Partial<AppSettings>) => Promise<void>;
  onStateReplaced: (nextState: FullAppState) => void;
  onTriggerTestNotification: () => void;
}

export function SettingsView({
  state,
  settings,
  notifications,
  onUpdateSettings,
  onStateReplaced,
  onTriggerTestNotification,
}: SettingsViewProps) {
  const [backups, setBackups] = useState<BackupMetadata[]>([]);
  const [integrity, setIntegrity] = useState<{
    ok: boolean;
    messages: string[];
    migrations: number;
    tables: Record<string, number>;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [restoreTarget, setRestoreTarget] = useState<BackupMetadata | null>(null);

  const loadBackupInfo = async () => {
    try {
      const res = await api.listBackups();
      setBackups(res.backups);
      setIntegrity(res.integrity);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  useEffect(() => {
    loadBackupInfo();
  }, []);

  const showToast = (msg: string) => {
    setError(null);
    setFeedback(msg);
    setTimeout(() => setFeedback(null), 5000);
  };

  const handleCreateBackup = async () => {
    setBusy(true);
    try {
      const meta = await api.createBackup('manual');
      await loadBackupInfo();
      showToast(`SQLite backup created: ${meta.filename} (${Math.round(meta.sizeBytes / 1024)} KB).`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleRestore = async (filename: string) => {
    setBusy(true);
    try {
      const res = await api.restoreBackup(filename);
      onStateReplaced(res.state);
      await loadBackupInfo();
      showToast(`Database restored from ${filename}.`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const handleJsonImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as FullAppState;
      const res = await api.importJson(parsed);
      onStateReplaced(res.state);
      await loadBackupInfo();
      showToast(`Imported JSON archive (${res.state.vehicles.length} vehicle(s)).`);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const requestDesktopNotifications = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      showToast('Native browser Notification API is unavailable in this environment; in-app Smart Alerts remain active.');
      return;
    }
    const perm = await Notification.requestPermission();
    showToast(`Desktop notification permission: ${perm}.`);
  };

  const notifCfg = settings.notifications;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Settings, Notifications & Local SQLite Management
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          All vehicle data is stored locally in SQLite with full offline reliability, integrity verification, and point-in-time backup & restore.
        </p>
      </div>

      {feedback && (
        <div className="p-3.5 rounded-xl border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/40 text-xs font-medium text-emerald-800 dark:text-emerald-300">
          {feedback}
        </div>
      )}
      {error && (
        <div className="p-3.5 rounded-xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/40 text-xs font-medium text-red-800 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Appearance & Core Preferences */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-5">
        <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
          Interface Theme & Application Preferences
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <div className="text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">Theme Mode</div>
            <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
              {(['light', 'dark'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onUpdateSettings({ theme: mode })}
                  className={`flex-1 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                    settings.theme === mode
                      ? 'bg-white dark:bg-[#131A26] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {mode} Theme
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor="set-ai" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Optional AI Insights Layer
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1.5">
              <input
                id="set-ai"
                type="checkbox"
                checked={settings.aiEnabled}
                onChange={(e) => onUpdateSettings({ aiEnabled: e.target.checked })}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>Enable AI-assisted briefings (disable for strict offline mode)</span>
            </label>
          </div>

          <div>
            <label htmlFor="set-autobak" className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-2">
              Automatic Local Backups
            </label>
            <label className="flex items-center gap-2.5 text-xs text-slate-700 dark:text-slate-300 cursor-pointer pt-1.5">
              <input
                id="set-autobak"
                type="checkbox"
                checked={settings.autoBackupEnabled}
                onChange={(e) => onUpdateSettings({ autoBackupEnabled: e.target.checked })}
                className="rounded border-slate-300 text-blue-700"
              />
              <span>Auto-snapshot SQLite database regularly</span>
            </label>
          </div>
        </div>
      </section>

      {/* Smart Notifications Configuration */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              Smart Desktop Notifications & Thresholds
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Deduplicated alert keys prevent duplicate notifications across restarts while preserving alert history.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={requestDesktopNotifications}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Bell className="w-3.5 h-3.5" />
              <span>Enable OS Permission</span>
            </button>
            <button
              type="button"
              onClick={onTriggerTestNotification}
              className="px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium whitespace-nowrap"
            >
              Evaluate Alerts Now
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="space-y-2.5 text-xs text-slate-700 dark:text-slate-300">
            <div className="font-semibold text-slate-900 dark:text-white">Maintenance Trigger Thresholds</div>
            {(
              [
                ['enabled', 'Enable Smart Notification Engine'],
                ['threshold50', 'Notify at 50% maintenance interval consumed'],
                ['threshold75', 'Notify at 75% maintenance interval consumed'],
                ['threshold90', 'Notify at 90% maintenance interval consumed'],
                ['onDue', 'Notify when maintenance becomes due'],
                ['onOverdue', 'Notify when maintenance becomes overdue'],
                ['systemTrayMode', 'Continue evaluating alerts when minimized / backgrounded'],
              ] as Array<[keyof AppSettings['notifications'], string]>
            ).map(([key, label]) => (
              <label key={key} className="flex items-center gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={Boolean(notifCfg[key])}
                  onChange={(e) =>
                    onUpdateSettings({
                      notifications: { ...notifCfg, [key]: e.target.checked },
                    })
                  }
                  className="rounded border-slate-300 text-blue-700"
                />
                <span>{label}</span>
              </label>
            ))}
          </div>

          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="exp-lead" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Document Expiry Lead (days)
                </label>
                <input
                  id="exp-lead"
                  type="number"
                  min="1"
                  max="180"
                  value={notifCfg.expirationLeadDays}
                  onChange={(e) =>
                    onUpdateSettings({
                      notifications: {
                        ...notifCfg,
                        expirationLeadDays: Math.max(1, Number(e.target.value || 30)),
                      },
                    })
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
              <div>
                <label htmlFor="rec-lead" className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                  Recurring Expense Lead (days)
                </label>
                <input
                  id="rec-lead"
                  type="number"
                  min="1"
                  max="90"
                  value={notifCfg.recurringLeadDays}
                  onChange={(e) =>
                    onUpdateSettings({
                      notifications: {
                        ...notifCfg,
                        recurringLeadDays: Math.max(1, Number(e.target.value || 14)),
                      },
                    })
                  }
                  className={`${INPUT_CLS} font-mono tabular-nums`}
                />
              </div>
            </div>
            <div className="p-3.5 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
              Recorded notification history: <span className="font-mono font-semibold text-slate-900 dark:text-white">{notifications.length}</span> unique alert(s) logged in SQLite.
            </div>
          </div>
        </div>
      </section>

      {/* SQLite Database Integrity, Backup & Restore */}
      <section className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white">
              SQLite Database Integrity, Backup & Restore
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Create point-in-time SQLite file backups, restore snapshots, verify PRAGMA integrity, or import/export portable JSON.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={handleCreateBackup}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-xs font-medium whitespace-nowrap"
            >
              <Database className="w-3.5 h-3.5" />
              <span>Create SQLite Backup</span>
            </button>
            <button
              type="button"
              onClick={() => exportFullJsonBackup(state)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Export JSON</span>
            </button>
            <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap">
              <Upload className="w-3.5 h-3.5" />
              <span>Import JSON</span>
              <input type="file" accept="application/json" onChange={handleJsonImport} className="hidden" />
            </label>
          </div>
        </div>

        {/* Integrity Report */}
        {integrity && (
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 text-xs">
            <div className="flex items-center gap-2.5">
              {integrity.ok ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ShieldCheck className="w-4 h-4 text-red-600" />
              )}
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  SQLite PRAGMA integrity_check: {integrity.ok ? 'PASSED (ok)' : 'FAILED'}
                </span>
                <span className="text-slate-500 dark:text-slate-400 ml-2 font-mono">
                  Schema v{integrity.migrations}
                </span>
              </div>
            </div>
            <div className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
              {integrity.tables.vehicles} vehicles · {integrity.tables.maintenanceItems} schedules ·{' '}
              {integrity.tables.serviceRecords} service logs · {integrity.tables.expenses} expenses ·{' '}
              {integrity.tables.odometerReadings} odometer readings
            </div>
          </div>
        )}

        {/* Backups Table */}
        <div className="border-t border-slate-200 dark:border-slate-800 pt-4">
          <div className="text-xs font-semibold text-slate-900 dark:text-white mb-3">
            Available Local SQLite Backups ({backups.length})
          </div>
          {backups.length === 0 ? (
            <div className="text-xs text-slate-400 py-4">
              No backup files created yet. Click &ldquo;Create SQLite Backup&rdquo; to snapshot your database.
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
              {backups.map((b) => (
                <div key={b.filename} className="py-2.5 flex items-center justify-between gap-4">
                  <div className="min-w-0">
                    <div className="font-mono font-medium text-slate-900 dark:text-white truncate">
                      {b.filename}
                    </div>
                    <div className="text-[11px] text-slate-400 font-mono tabular-nums">
                      {new Date(b.createdAt).toLocaleString()} · {(b.sizeBytes / 1024).toFixed(1)} KB
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setRestoreTarget(b)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 font-medium shrink-0"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Restore</span>
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <ConfirmDialog
        open={Boolean(restoreTarget)}
        title="Restore SQLite Database Backup"
        message={
          restoreTarget
            ? `Replace the active SQLite database with snapshot "${restoreTarget.filename}"? Any changes made after that backup will be overwritten.`
            : ''
        }
        confirmLabel="Restore Database"
        onCancel={() => setRestoreTarget(null)}
        onConfirm={async () => {
          if (restoreTarget) {
            await handleRestore(restoreTarget.filename);
            setRestoreTarget(null);
          }
        }}
      />
    </div>
  );
}
