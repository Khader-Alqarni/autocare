import React, { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { CalendarEvent } from '../domain/types';
import { formatDate, formatKm, formatSar } from '../utils/formatters';
import { ModalShell } from '../components/UiPrimitives';

interface CalendarViewProps {
  events: CalendarEvent[];
}

type CalendarScale = 'month' | 'quarter' | 'year';

const EVENT_TYPE_STYLE: Record<CalendarEvent['type'], { text: string; bg: string; label: string }> = {
  completed: {
    text: 'text-emerald-700 dark:text-emerald-300',
    bg: 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800',
    label: 'Completed Maintenance',
  },
  upcoming: {
    text: 'text-blue-700 dark:text-blue-300',
    bg: 'bg-blue-50 dark:bg-blue-950/40 border-blue-200 dark:border-blue-800',
    label: 'Upcoming Scheduled',
  },
  predicted: {
    text: 'text-indigo-700 dark:text-indigo-300',
    bg: 'bg-indigo-50 dark:bg-indigo-950/40 border-indigo-200 dark:border-indigo-800',
    label: 'Predicted by Mileage',
  },
  overdue: {
    text: 'text-red-700 dark:text-red-300',
    bg: 'bg-red-50 dark:bg-red-950/40 border-red-200 dark:border-red-800',
    label: 'Overdue Maintenance',
  },
  expiration: {
    text: 'text-amber-800 dark:text-amber-300',
    bg: 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800',
    label: 'Document Expiration',
  },
  recurring: {
    text: 'text-slate-700 dark:text-slate-200',
    bg: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
    label: 'Recurring Expense',
  },
};

const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export function CalendarView({ events }: CalendarViewProps) {
  const today = new Date();
  const [scale, setScale] = useState<CalendarScale>('month');
  const [year, setYear] = useState(today.getUTCFullYear());
  const [month, setMonth] = useState(today.getUTCMonth()); // 0-11
  const [selectedEvent, setSelectedEvent] = useState<CalendarEvent | null>(null);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, CalendarEvent[]>();
    for (const ev of events) {
      const k = ev.date.slice(0, 10);
      const list = map.get(k) ?? [];
      list.push(ev);
      map.set(k, list);
    }
    return map;
  }, [events]);

  const stepPrev = () => {
    if (scale === 'year') setYear((y) => y - 1);
    else if (scale === 'quarter') {
      const nextM = month - 3;
      if (nextM < 0) {
        setYear((y) => y - 1);
        setMonth(nextM + 12);
      } else setMonth(nextM);
    } else {
      if (month === 0) {
        setYear((y) => y - 1);
        setMonth(11);
      } else setMonth((m) => m - 1);
    }
  };

  const stepNext = () => {
    if (scale === 'year') setYear((y) => y + 1);
    else if (scale === 'quarter') {
      const nextM = month + 3;
      if (nextM > 11) {
        setYear((y) => y + 1);
        setMonth(nextM - 12);
      } else setMonth(nextM);
    } else {
      if (month === 11) {
        setYear((y) => y + 1);
        setMonth(0);
      } else setMonth((m) => m + 1);
    }
  };

  const renderMonthGrid = (y: number, m: number) => {
    const firstDay = new Date(Date.UTC(y, m, 1)).getUTCDay();
    const daysInMonth = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
    const cells: Array<number | null> = [];
    for (let i = 0; i < firstDay; i++) cells.push(null);
    for (let d = 1; d <= daysInMonth; d++) cells.push(d);

    return (
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-hidden">
        <div className="grid grid-cols-7 border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
            <div key={d} className="px-3 py-2 text-center">
              {d}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7 divide-x divide-y divide-slate-100 dark:divide-slate-800">
          {cells.map((day, idx) => {
            if (day === null) {
              return <div key={`empty-${idx}`} className="min-h-[104px] bg-slate-50/40 dark:bg-slate-900/20" />;
            }
            const iso = `${y}-${String(m + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
            const dayEvents = eventsByDate.get(iso) ?? [];
            return (
              <div key={iso} className="min-h-[104px] p-2 flex flex-col gap-1">
                <span className="font-mono tabular-nums text-xs font-medium text-slate-500 dark:text-slate-400">
                  {day}
                </span>
                <div className="space-y-1">
                  {dayEvents.slice(0, 3).map((ev) => {
                    const st = EVENT_TYPE_STYLE[ev.type];
                    return (
                      <button
                        key={ev.id}
                        type="button"
                        onClick={() => setSelectedEvent(ev)}
                        className={`w-full text-left px-1.5 py-1 rounded border text-[11px] font-medium truncate transition-opacity hover:opacity-85 ${st.bg} ${st.text}`}
                      >
                        {ev.title}
                      </button>
                    );
                  })}
                  {dayEvents.length > 3 && (
                    <div className="text-[10px] text-slate-400 px-1">
                      +{dayEvents.length - 3} more
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  const renderMonthSummaryCards = (monthsToShow: Array<{ y: number; m: number }>) => (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
      {monthsToShow.map(({ y, m }) => {
        const prefix = `${y}-${String(m + 1).padStart(2, '0')}`;
        const mEvents = events.filter((e) => e.date.startsWith(prefix));
        return (
          <div
            key={prefix}
            className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 flex flex-col"
          >
            <div className="flex items-center justify-between pb-2.5 mb-2.5 border-b border-slate-100 dark:border-slate-800">
              <span className="font-display text-sm font-semibold text-slate-900 dark:text-white">
                {MONTH_NAMES[m]} {y}
              </span>
              <span className="font-mono tabular-nums text-xs text-slate-400">
                {mEvents.length} events
              </span>
            </div>
            {mEvents.length === 0 ? (
              <div className="text-xs text-slate-400 py-4 text-center">No scheduled events</div>
            ) : (
              <div className="space-y-1.5">
                {mEvents.map((ev) => {
                  const st = EVENT_TYPE_STYLE[ev.type];
                  return (
                    <button
                      key={ev.id}
                      type="button"
                      onClick={() => setSelectedEvent(ev)}
                      className={`w-full text-left px-2.5 py-1.5 rounded-lg border text-xs flex items-center justify-between gap-2 ${st.bg} ${st.text}`}
                    >
                      <span className="truncate font-medium">{ev.title}</span>
                      <span className="font-mono tabular-nums text-[11px] shrink-0">
                        {ev.date.slice(8, 10)}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );

  const quarterStart = Math.floor(month / 3) * 3;
  const quarterMonths = [0, 1, 2].map((offset) => ({ y: year, m: quarterStart + offset }));
  const yearMonths = Array.from({ length: 12 }, (_, m) => ({ y: year, m }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
            Maintenance & Obligations Calendar
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Click any calendar event to inspect full service, expiration, or recurring expense details.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80">
            {(['month', 'quarter', 'year'] as CalendarScale[]).map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => setScale(s)}
                className={`px-3 py-1.5 text-xs font-medium rounded-md capitalize transition-colors ${
                  scale === s
                    ? 'bg-white dark:bg-[#131A26] text-slate-900 dark:text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {s}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={stepPrev}
              aria-label="Previous period"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26] text-slate-600 dark:text-slate-300"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-display text-sm font-semibold min-w-[140px] text-center">
              {scale === 'month'
                ? `${MONTH_NAMES[month]} ${year}`
                : scale === 'quarter'
                ? `Q${Math.floor(month / 3) + 1} ${year}`
                : `${year}`}
            </span>
            <button
              type="button"
              onClick={stepNext}
              aria-label="Next period"
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#131A26] text-slate-600 dark:text-slate-300"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Clean Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600 dark:text-slate-400">
        {(Object.keys(EVENT_TYPE_STYLE) as CalendarEvent['type'][]).map((k) => (
          <span key={k} className={`font-medium ${EVENT_TYPE_STYLE[k].text}`}>
            {EVENT_TYPE_STYLE[k].label}
          </span>
        ))}
      </div>

      {scale === 'month' && renderMonthGrid(year, month)}
      {scale === 'quarter' && renderMonthSummaryCards(quarterMonths)}
      {scale === 'year' && renderMonthSummaryCards(yearMonths)}

      {/* Event Inspection Modal */}
      <ModalShell
        open={Boolean(selectedEvent)}
        title={selectedEvent?.title || 'Event Details'}
        subtitle={
          selectedEvent
            ? `${EVENT_TYPE_STYLE[selectedEvent.type].label} · ${formatDate(selectedEvent.date)}`
            : ''
        }
        onClose={() => setSelectedEvent(null)}
        maxWidth="max-w-md"
      >
        {selectedEvent && (
          <div className="space-y-3 text-sm">
            <p className="text-slate-600 dark:text-slate-300 leading-relaxed">
              {selectedEvent.description}
            </p>
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Category</span>
                <span className="font-medium text-slate-900 dark:text-white">
                  {selectedEvent.category}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Date</span>
                <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                  {formatDate(selectedEvent.date)}
                </span>
              </div>
              {selectedEvent.mileage !== undefined && selectedEvent.mileage !== null && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Target / Actual Mileage</span>
                  <span className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {formatKm(selectedEvent.mileage)}
                  </span>
                </div>
              )}
              {selectedEvent.amount !== undefined && (
                <div className="flex justify-between">
                  <span className="text-slate-400">Amount / Estimate</span>
                  <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                    {formatSar(selectedEvent.amount)}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
