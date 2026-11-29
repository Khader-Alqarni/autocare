import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AppSettings,
  Expense,
  FullAppState,
  MaintenanceItem,
  MaintenanceProgress,
  NavSection,
  Vehicle,
} from './domain/types';
import {
  buildCalendarEvents,
  computeActualVsPredicted,
  computeExpenseAnalytics,
  computeHealthScore,
  computeMaintenanceProgress,
  computeMileageIntelligence,
  computeSmartRecommendations,
  computeTcoAnalytics,
  computeUpcomingForecast,
  evaluateNotificationTriggers,
  getUnifiedExpenses,
} from './domain/engines';
import { api } from './api/client';
import { todayIso } from './utils/formatters';
import { Layout } from './components/Layout';
import {
  ExpenseModal,
  LogServiceModal,
  MaintenanceItemModal,
  OdometerModal,
  VehicleModal,
} from './components/Modals';
import { DashboardView } from './views/DashboardView';
import { VehiclesView } from './views/VehiclesView';
import { MaintenanceView } from './views/MaintenanceView';
import { ServiceHistoryView } from './views/ServiceHistoryView';
import { UpcomingMaintenanceView } from './views/UpcomingMaintenanceView';
import { CalendarView } from './views/CalendarView';
import { ExpensesView } from './views/ExpensesView';
import { CostForecastView } from './views/CostForecastView';
import { MileageAnalyticsView } from './views/MileageAnalyticsView';
import { VehicleHealthView } from './views/VehicleHealthView';
import { AiInsightsView } from './views/AiInsightsView';
import { ReportsView } from './views/ReportsView';
import { SettingsView } from './views/SettingsView';

export default function App() {
  const [state, setState] = useState<FullAppState | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [activeSection, setActiveSection] = useState<NavSection>('dashboard');
  const [activeVehicleId, setActiveVehicleId] = useState<string | null>(null);

  // Modals
  const [vehicleModalOpen, setVehicleModalOpen] = useState(false);
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [maintModalOpen, setMaintModalOpen] = useState(false);
  const [editingMaint, setEditingMaint] = useState<MaintenanceItem | null>(null);
  const [logServiceOpen, setLogServiceOpen] = useState(false);
  const [logServiceTarget, setLogServiceTarget] = useState<MaintenanceProgress | null>(null);
  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [odometerModalOpen, setOdometerModalOpen] = useState(false);

  const loadState = useCallback(async () => {
    try {
      setLoadError(null);
      const data = await api.getState();
      setState(data);
      setActiveVehicleId((prev) =>
        prev && data.vehicles.some((v) => v.id === prev) ? prev : data.vehicles[0]?.id ?? null
      );
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadState();
  }, [loadState]);

  // Apply Tailwind dark class cleanly whenever theme changes
  useEffect(() => {
    if (!state) return;
    const root = document.documentElement;
    if (state.settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [state?.settings.theme]);

  const refDate = todayIso();

  const activeVehicle = useMemo(() => {
    if (!state || state.vehicles.length === 0) return null;
    return state.vehicles.find((v) => v.id === activeVehicleId) ?? state.vehicles[0];
  }, [state, activeVehicleId]);

  // Precompute mileage intelligence for all vehicles
  const mileageByVehicle = useMemo(() => {
    if (!state) return {};
    const out: Record<string, ReturnType<typeof computeMileageIntelligence>> = {};
    for (const v of state.vehicles) {
      const readings = state.odometerReadings.filter((r) => r.vehicleId === v.id);
      out[v.id] = computeMileageIntelligence(v, readings, refDate);
    }
    return out;
  }, [state, refDate]);

  // Active vehicle derived domain models
  const activeDerived = useMemo(() => {
    if (!state || !activeVehicle) return null;
    const mileageIntel = mileageByVehicle[activeVehicle.id];
    const items = state.maintenanceItems.filter((m) => m.vehicleId === activeVehicle.id);
    const records = state.serviceRecords.filter((s) => s.vehicleId === activeVehicle.id);
    const rawExpenses = state.expenses.filter((e) => e.vehicleId === activeVehicle.id);
    const unifiedExpenses = getUnifiedExpenses(activeVehicle.id, state.expenses, state.serviceRecords);
    const readings = state.odometerReadings.filter((r) => r.vehicleId === activeVehicle.id);

    const progressList = items.map((item) =>
      computeMaintenanceProgress(
        item,
        activeVehicle,
        mileageIntel,
        records,
        state.settings.forecastMethod,
        refDate
      )
    );
    const forecast = computeUpcomingForecast(progressList);
    const expenseAnalytics = computeExpenseAnalytics(
      unifiedExpenses,
      forecast.next12Months,
      mileageIntel.ownershipMonths,
      mileageIntel.totalDrivenSincePurchase
    );
    const tco = computeTcoAnalytics(activeVehicle, unifiedExpenses, mileageIntel, [
      'Maintenance & Repairs',
      'Operating Expenses',
      'Ownership Expenses',
      'Other Expenses',
    ]);
    const healthScore = computeHealthScore(progressList, records);
    const recommendations = computeSmartRecommendations(progressList, records, refDate);
    const actualVsPredicted = computeActualVsPredicted(records, mileageIntel);
    const calendarEvents = buildCalendarEvents(
      activeVehicle,
      progressList,
      records,
      rawExpenses,
      refDate
    );

    return {
      mileageIntel,
      items,
      records,
      rawExpenses,
      unifiedExpenses,
      readings,
      progressList,
      forecast,
      expenseAnalytics,
      tco,
      healthScore,
      recommendations,
      actualVsPredicted,
      calendarEvents,
    };
  }, [state, activeVehicle, mileageByVehicle, refDate]);

  // Evaluate and deduplicate smart notifications across all vehicles
  const syncSmartNotifications = useCallback(async () => {
    if (!state || !state.settings.notifications.enabled) return;
    const candidates = state.vehicles.flatMap((v) => {
      const mIntel = mileageByVehicle[v.id];
      if (!mIntel) return [];
      const vItems = state.maintenanceItems.filter((m) => m.vehicleId === v.id);
      const vRecords = state.serviceRecords.filter((s) => s.vehicleId === v.id);
      const vExpenses = state.expenses.filter((e) => e.vehicleId === v.id);
      const vProg = vItems.map((it) =>
        computeMaintenanceProgress(it, v, mIntel, vRecords, state.settings.forecastMethod, refDate)
      );
      return evaluateNotificationTriggers(v, vProg, vExpenses, state.settings, refDate);
    });

    if (candidates.length === 0) return;
    try {
      const res = await api.syncNotifications(candidates);
      if (res.inserted.length > 0) {
        setState((prev) =>
          prev
            ? {
                ...prev,
                notificationLogs: [...res.inserted, ...prev.notificationLogs],
              }
            : prev
        );
        // Dispatch native OS notification when granted
        if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
          res.inserted.slice(0, 3).forEach((n) => {
            new Notification(`AutoCare: ${n.title}`, { body: n.body });
          });
        }
      }
    } catch {
      // Ignore transient notification sync errors
    }
  }, [state, mileageByVehicle, refDate]);

  useEffect(() => {
    if (!state) return;
    const timer = setTimeout(() => {
      syncSmartNotifications();
    }, 600);
    return () => clearTimeout(timer);
    // Run when vehicle/maintenance counts or notification settings change
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    state?.vehicles.length,
    state?.maintenanceItems.length,
    state?.serviceRecords.length,
    state?.settings.notifications.enabled,
  ]);

  // Mutation handlers
  const handleUpdateSettings = async (patch: Partial<AppSettings>) => {
    const updated = await api.updateSettings(patch);
    setState((prev) => (prev ? { ...prev, settings: updated } : prev));
  };

  const handleToggleTheme = () => {
    if (!state) return;
    handleUpdateSettings({ theme: state.settings.theme === 'dark' ? 'light' : 'dark' });
  };

  const handleSaveVehicle = async (data: Omit<Vehicle, 'id' | 'createdAt'>) => {
    if (editingVehicle) {
      await api.updateVehicle(editingVehicle.id, data);
    } else {
      const created = await api.createVehicle(data);
      setActiveVehicleId(created.id);
    }
    await loadState();
  };

  const handleDeleteVehicle = async (id: string) => {
    await api.deleteVehicle(id);
    await loadState();
  };

  const handleSaveMaintItem = async (data: Omit<MaintenanceItem, 'id' | 'createdAt'>) => {
    if (editingMaint) {
      await api.updateMaintenanceItem(editingMaint.id, data);
    } else {
      await api.createMaintenanceItem(data);
    }
    await loadState();
  };

  const handleDeleteMaintItem = async (id: string) => {
    await api.deleteMaintenanceItem(id);
    await loadState();
  };

  const handleLogService = async (
    data: Parameters<typeof api.logServiceRecord>[0]
  ) => {
    await api.logServiceRecord(data);
    await loadState();
  };

  const handleDeleteServiceRecord = async (id: string) => {
    await api.deleteServiceRecord(id);
    await loadState();
  };

  const handleSaveExpense = async (data: Omit<Expense, 'id' | 'createdAt'>) => {
    if (editingExpense) {
      await api.updateExpense(editingExpense.id, data);
    } else {
      await api.createExpense(data);
    }
    await loadState();
  };

  const handleDeleteExpense = async (id: string) => {
    await api.deleteExpense(id);
    await loadState();
  };

  const handleAddOdometer = async (data: {
    vehicleId: string;
    readingDate: string;
    mileage: number;
    source: 'manual';
    notes: string;
  }) => {
    await api.createOdometerReading(data);
    await loadState();
  };

  const handleDeleteOdometer = async (id: string) => {
    await api.deleteOdometerReading(id);
    await loadState();
  };

  const handleMarkNotificationRead = async (id: string) => {
    await api.markNotificationRead(id);
    setState((prev) =>
      prev
        ? {
            ...prev,
            notificationLogs: prev.notificationLogs.map((n) =>
              id === 'all' || n.id === id ? { ...n, isRead: true } : n
            ),
          }
        : prev
    );
  };

  // Context-aware top bar primary action
  const primaryAction = useMemo(() => {
    switch (activeSection) {
      case 'vehicles':
        return {
          label: 'Add Vehicle',
          run: () => {
            setEditingVehicle(null);
            setVehicleModalOpen(true);
          },
        };
      case 'maintenance':
        return {
          label: 'Add Maintenance',
          run: () => {
            setEditingMaint(null);
            setMaintModalOpen(true);
          },
        };
      case 'expenses':
        return {
          label: 'Add Expense',
          run: () => {
            setEditingExpense(null);
            setExpenseModalOpen(true);
          },
        };
      case 'mileage':
        return {
          label: 'Add Reading',
          run: () => setOdometerModalOpen(true),
        };
      default:
        return {
          label: 'Log Service',
          run: () => {
            setLogServiceTarget(null);
            setLogServiceOpen(true);
          },
        };
    }
  }, [activeSection]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] text-slate-600 dark:text-slate-300">
        <div className="text-center space-y-2">
          <div className="font-display text-xl font-bold text-slate-900 dark:text-white">
            AutoCare
          </div>
          <div className="text-xs text-slate-400">Initializing local SQLite workspace...</div>
        </div>
      </div>
    );
  }

  if (loadError || !state) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0F17] p-6">
        <div className="max-w-md w-full rounded-xl border border-red-200 dark:border-red-900 bg-white dark:bg-[#131A26] p-6 space-y-3">
          <h1 className="font-display text-lg font-bold text-red-700 dark:text-red-400">
            Unable to Connect to AutoCare Local Database
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-300">{loadError}</p>
          <button
            type="button"
            onClick={loadState}
            className="px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium"
          >
            Retry Connection
          </button>
        </div>
      </div>
    );
  }

  return (
    <Layout
      activeSection={activeSection}
      onSelectSection={setActiveSection}
      vehicles={state.vehicles}
      activeVehicle={activeVehicle}
      onSelectVehicle={setActiveVehicleId}
      theme={state.settings.theme}
      onToggleTheme={handleToggleTheme}
      notifications={state.notificationLogs}
      onMarkNotificationRead={handleMarkNotificationRead}
      primaryActionLabel={primaryAction.label}
      onPrimaryAction={primaryAction.run}
    >
      {activeSection === 'vehicles' && (
        <VehiclesView
          vehicles={state.vehicles}
          activeVehicleId={activeVehicle?.id ?? null}
          mileageByVehicle={mileageByVehicle}
          onSelectVehicle={(id) => {
            setActiveVehicleId(id);
            setActiveSection('dashboard');
          }}
          onAddVehicle={() => {
            setEditingVehicle(null);
            setVehicleModalOpen(true);
          }}
          onEditVehicle={(v) => {
            setEditingVehicle(v);
            setVehicleModalOpen(true);
          }}
          onDeleteVehicle={handleDeleteVehicle}
        />
      )}

      {activeVehicle && activeDerived && (
        <>
          {activeSection === 'dashboard' && (
            <DashboardView
              vehicle={activeVehicle}
              mileageIntel={activeDerived.mileageIntel}
              progressList={activeDerived.progressList}
              forecast={activeDerived.forecast}
              expenseAnalytics={activeDerived.expenseAnalytics}
              healthScore={activeDerived.healthScore}
              widgets={state.settings.dashboardWidgets}
              onUpdateWidgets={(w) => handleUpdateSettings({ dashboardWidgets: w })}
              onNavigate={setActiveSection}
              onLogService={(p) => {
                setLogServiceTarget(p);
                setLogServiceOpen(true);
              }}
              onAddOdometer={() => setOdometerModalOpen(true)}
            />
          )}

          {activeSection === 'maintenance' && (
            <MaintenanceView
              progressList={activeDerived.progressList}
              onAddItem={() => {
                setEditingMaint(null);
                setMaintModalOpen(true);
              }}
              onEditItem={(item) => {
                setEditingMaint(item);
                setMaintModalOpen(true);
              }}
              onDeleteItem={handleDeleteMaintItem}
              onLogService={(p) => {
                setLogServiceTarget(p);
                setLogServiceOpen(true);
              }}
            />
          )}

          {activeSection === 'service-history' && (
            <ServiceHistoryView
              records={activeDerived.records}
              onLogNewService={() => {
                setLogServiceTarget(null);
                setLogServiceOpen(true);
              }}
              onDeleteRecord={handleDeleteServiceRecord}
            />
          )}

          {activeSection === 'upcoming' && (
            <UpcomingMaintenanceView
              progressList={activeDerived.progressList}
              forecast={activeDerived.forecast}
              onLogService={(p) => {
                setLogServiceTarget(p);
                setLogServiceOpen(true);
              }}
            />
          )}

          {activeSection === 'calendar' && (
            <CalendarView events={activeDerived.calendarEvents} />
          )}

          {activeSection === 'expenses' && (
            <ExpensesView
              vehicles={state.vehicles}
              activeVehicle={activeVehicle}
              allExpenses={state.expenses}
              allServiceRecords={state.serviceRecords}
              upcomingForecast12m={activeDerived.forecast.next12Months}
              ownershipMonths={activeDerived.mileageIntel.ownershipMonths}
              totalKmDriven={activeDerived.mileageIntel.totalDrivenSincePurchase}
              onAddExpense={() => {
                setEditingExpense(null);
                setExpenseModalOpen(true);
              }}
              onEditExpense={(exp) => {
                setEditingExpense(exp);
                setExpenseModalOpen(true);
              }}
              onDeleteExpense={handleDeleteExpense}
            />
          )}

          {activeSection === 'cost-forecast' && (
            <CostForecastView
              forecastMethod={state.settings.forecastMethod}
              progressList={activeDerived.progressList}
              forecast={activeDerived.forecast}
              onChangeForecastMethod={(m) => handleUpdateSettings({ forecastMethod: m })}
              onUpdateItemCosts={async (id, patch) => {
                await api.updateMaintenanceItem(id, patch);
                await loadState();
              }}
            />
          )}

          {activeSection === 'mileage' && (
            <MileageAnalyticsView
              vehicle={activeVehicle}
              mileageIntel={activeDerived.mileageIntel}
              readings={activeDerived.readings}
              onAddReading={() => setOdometerModalOpen(true)}
              onDeleteReading={handleDeleteOdometer}
              onUpdateMileageConfig={async (patch) => {
                await api.updateVehicle(activeVehicle.id, patch);
                await loadState();
              }}
            />
          )}

          {activeSection === 'health' && (
            <VehicleHealthView
              vehicle={activeVehicle}
              unifiedExpenses={activeDerived.unifiedExpenses}
              mileageIntel={activeDerived.mileageIntel}
              healthScore={activeDerived.healthScore}
              recommendations={activeDerived.recommendations}
              actualVsPredicted={activeDerived.actualVsPredicted}
            />
          )}

          {activeSection === 'ai-insights' && (
            <AiInsightsView
              aiEnabled={state.settings.aiEnabled}
              onToggleAi={(enabled) => handleUpdateSettings({ aiEnabled: enabled })}
              vehicle={activeVehicle}
              mileageIntel={activeDerived.mileageIntel}
              progressList={activeDerived.progressList}
              forecast={activeDerived.forecast}
              expenseAnalytics={activeDerived.expenseAnalytics}
              tco={activeDerived.tco}
              healthScore={activeDerived.healthScore}
              recommendations={activeDerived.recommendations}
            />
          )}

          {activeSection === 'reports' && (
            <ReportsView
              state={state}
              activeVehicle={activeVehicle}
              forecastMethod={state.settings.forecastMethod}
            />
          )}

          {activeSection === 'settings' && (
            <SettingsView
              state={state}
              settings={state.settings}
              notifications={state.notificationLogs}
              onUpdateSettings={handleUpdateSettings}
              onStateReplaced={(next) => {
                setState(next);
                setActiveVehicleId(next.vehicles[0]?.id ?? null);
              }}
              onTriggerTestNotification={syncSmartNotifications}
            />
          )}
        </>
      )}

      {/* Global Modals */}
      <VehicleModal
        open={vehicleModalOpen}
        initial={editingVehicle}
        onClose={() => setVehicleModalOpen(false)}
        onSave={handleSaveVehicle}
      />

      {activeVehicle && activeDerived && (
        <>
          <MaintenanceItemModal
            open={maintModalOpen}
            vehicle={activeVehicle}
            initial={editingMaint}
            onClose={() => setMaintModalOpen(false)}
            onSave={handleSaveMaintItem}
          />
          <LogServiceModal
            open={logServiceOpen}
            vehicle={activeVehicle}
            progressTarget={logServiceTarget}
            maintenanceItems={activeDerived.items}
            onClose={() => setLogServiceOpen(false)}
            onSave={handleLogService}
          />
          <ExpenseModal
            open={expenseModalOpen}
            vehicle={activeVehicle}
            maintenanceItems={activeDerived.items}
            initial={editingExpense}
            onClose={() => setExpenseModalOpen(false)}
            onSave={handleSaveExpense}
          />
          <OdometerModal
            open={odometerModalOpen}
            vehicle={activeVehicle}
            onClose={() => setOdometerModalOpen(false)}
            onSave={handleAddOdometer}
          />
        </>
      )}
    </Layout>
  );
}
