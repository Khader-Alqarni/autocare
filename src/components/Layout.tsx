import React, { useState } from 'react';
import {
  Activity,
  Bell,
  CalendarDays,
  Car,
  ChevronDown,
  Clock,
  FileBarChart2,
  Gauge,
  History,
  LayoutDashboard,
  Menu,
  Moon,
  Plus,
  Receipt,
  Settings,
  Sparkles,
  Sun,
  TrendingUp,
  Wrench,
  X,
} from 'lucide-react';
import { NavSection, NotificationLog, ThemeMode, Vehicle } from '../domain/types';

export interface NavItemDef {
  id: NavSection;
  label: string;
  group: 'Overview' | 'Maintenance' | 'Financials & Analytics' | 'System';
  icon: React.ComponentType<{ className?: string }>;
}

export const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', group: 'Overview', icon: LayoutDashboard },
  { id: 'vehicles', label: 'My Vehicles', group: 'Overview', icon: Car },
  { id: 'maintenance', label: 'Maintenance', group: 'Maintenance', icon: Wrench },
  { id: 'service-history', label: 'Service History', group: 'Maintenance', icon: History },
  { id: 'upcoming', label: 'Upcoming Maintenance', group: 'Maintenance', icon: Clock },
  { id: 'calendar', label: 'Maintenance Calendar', group: 'Maintenance', icon: CalendarDays },
  { id: 'expenses', label: 'Vehicle Expenses', group: 'Financials & Analytics', icon: Receipt },
  { id: 'cost-forecast', label: 'Cost Forecast', group: 'Financials & Analytics', icon: TrendingUp },
  { id: 'mileage', label: 'Mileage Analytics', group: 'Financials & Analytics', icon: Gauge },
  { id: 'health', label: 'Vehicle Health', group: 'Financials & Analytics', icon: Activity },
  { id: 'ai-insights', label: 'AI Insights', group: 'System', icon: Sparkles },
  { id: 'reports', label: 'Reports', group: 'System', icon: FileBarChart2 },
  { id: 'settings', label: 'Settings', group: 'System', icon: Settings },
];

interface LayoutProps {
  activeSection: NavSection;
  onSelectSection: (s: NavSection) => void;
  vehicles: Vehicle[];
  activeVehicle: Vehicle | null;
  onSelectVehicle: (id: string) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  notifications: NotificationLog[];
  onMarkNotificationRead: (id: string) => void;
  primaryActionLabel: string;
  onPrimaryAction: () => void;
  children: React.ReactNode;
}

export function Layout({
  activeSection,
  onSelectSection,
  vehicles,
  activeVehicle,
  onSelectVehicle,
  theme,
  onToggleTheme,
  notifications,
  onMarkNotificationRead,
  primaryActionLabel,
  onPrimaryAction,
  children,
}: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [notifDrawerOpen, setNotifDrawerOpen] = useState(false);

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const activeNav = NAV_ITEMS.find((n) => n.id === activeSection) ?? NAV_ITEMS[0];
  const groups: NavItemDef['group'][] = [
    'Overview',
    'Maintenance',
    'Financials & Analytics',
    'System',
  ];

  const renderSidebarNav = (closeMobile?: () => void) => (
    <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5" aria-label="Main navigation">
      {groups.map((grp) => (
        <div key={grp}>
          <div className="px-3 mb-1.5 text-[11px] font-medium text-slate-400 dark:text-slate-500">
            {grp}
          </div>
          <div className="space-y-0.5">
            {NAV_ITEMS.filter((n) => n.group === grp).map((item) => {
              const Icon = item.icon;
              const isActive = item.id === activeSection;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectSection(item.id);
                    closeMobile?.();
                  }}
                  aria-current={isActive ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-[13.5px] font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-blue-700 text-white'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/80 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </nav>
  );

  return (
    <div className="min-h-screen flex bg-slate-50 dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col w-64 shrink-0 border-r border-slate-200 dark:border-slate-800 bg-white dark:bg-[#101622] sticky top-0 h-screen">
        <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
          <button
            type="button"
            onClick={() => onSelectSection('dashboard')}
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            AutoCare
          </button>
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
            className="p-2 rounded-lg text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800 hover:text-slate-900 dark:hover:text-white transition-colors"
          >
            {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>
        </div>

        {/* Active Vehicle Selector */}
        <div className="px-3 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800">
          <label
            htmlFor="sidebar-vehicle-select"
            className="block px-1 text-[11px] font-medium text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Active Vehicle
          </label>
          <div className="relative">
            <select
              id="sidebar-vehicle-select"
              value={activeVehicle?.id ?? ''}
              onChange={(e) => onSelectVehicle(e.target.value)}
              className="w-full appearance-none rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] pl-3 pr-8 py-2 text-xs font-medium text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600/40"
            >
              {vehicles.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.modelYear} {v.make} {v.model}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2" />
          </div>
          {activeVehicle && (
            <div className="px-1 mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono tabular-nums truncate">
              {activeVehicle.licensePlate || 'No Plate'} ·{' '}
              {activeVehicle.currentActualMileage.toLocaleString()} km
            </div>
          )}
        </div>

        {renderSidebarNav()}
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/50"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[82vw] flex flex-col bg-white dark:bg-[#101622] border-r border-slate-200 dark:border-slate-800 h-full">
            <div className="h-14 px-4 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="font-display text-lg font-bold">AutoCare</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                aria-label="Close navigation menu"
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="px-3 pt-3 pb-2 border-b border-slate-200 dark:border-slate-800">
              <select
                aria-label="Active Vehicle"
                value={activeVehicle?.id ?? ''}
                onChange={(e) => onSelectVehicle(e.target.value)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0B0F17] px-3 py-2 text-xs font-medium text-slate-900 dark:text-slate-100"
              >
                {vehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.modelYear} {v.make} {v.model}
                  </option>
                ))}
              </select>
            </div>
            {renderSidebarNav(() => setMobileMenuOpen(false))}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Workspace Top Bar */}
        <header className="h-16 sticky top-0 z-30 bg-white/95 dark:bg-[#101622]/95 backdrop-blur-sm border-b border-slate-200 dark:border-slate-800 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="lg:hidden p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="text-slate-400 dark:text-slate-500 hidden sm:inline whitespace-nowrap">
                {activeNav.group}
              </span>
              <span className="text-slate-300 dark:text-slate-700 hidden sm:inline">/</span>
              <h1 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                {activeNav.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setNotifDrawerOpen((v) => !v)}
              aria-label={`Notifications (${unreadCount} unread)`}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-mono font-semibold flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={onPrimaryAction}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>{primaryActionLabel}</span>
            </button>
          </div>
        </header>

        {/* Notification Center Popover */}
        {notifDrawerOpen && (
          <div
            className="fixed right-4 top-20 z-40 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] shadow-xl overflow-hidden"
            role="region"
            aria-label="Notification Center"
          >
            <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <span className="text-sm font-semibold text-slate-900 dark:text-white">
                Smart Alerts ({notifications.length})
              </span>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={() => onMarkNotificationRead('all')}
                    className="text-xs font-medium text-blue-700 dark:text-blue-400 hover:underline whitespace-nowrap"
                  >
                    Mark all read
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setNotifDrawerOpen(false)}
                  aria-label="Close notifications"
                  className="p-1 rounded text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="max-h-96 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
              {notifications.length === 0 ? (
                <div className="px-4 py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  No alerts recorded yet. Active thresholds are evaluated automatically.
                </div>
              ) : (
                notifications.slice(0, 20).map((n) => (
                  <div
                    key={n.id}
                    className={`px-4 py-3 flex items-start justify-between gap-3 ${
                      n.isRead ? 'opacity-70' : 'bg-blue-50/40 dark:bg-blue-950/20'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 text-xs font-semibold">
                        <span
                          className={
                            n.severity === 'overdue'
                              ? 'text-red-600 dark:text-red-400'
                              : n.severity === 'urgent'
                              ? 'text-orange-600 dark:text-orange-400'
                              : n.severity === 'warning'
                              ? 'text-amber-600 dark:text-amber-400'
                              : 'text-blue-700 dark:text-blue-400'
                          }
                        >
                          {n.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 leading-relaxed">
                        {n.body}
                      </p>
                      <div className="text-[11px] text-slate-400 dark:text-slate-500 mt-1 font-mono tabular-nums">
                        {n.category} · {n.triggeredAt.slice(0, 10)}
                      </div>
                    </div>
                    {!n.isRead && (
                      <button
                        type="button"
                        onClick={() => onMarkNotificationRead(n.id)}
                        className="text-[11px] font-medium text-blue-700 dark:text-blue-400 hover:underline shrink-0"
                      >
                        Read
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
