import React, { useMemo, useState } from 'react';
import { FileText, Search, Trash2 } from 'lucide-react';
import { ServiceRecord } from '../domain/types';
import { formatDate, formatKm, formatSar } from '../utils/formatters';
import { ConfirmDialog, EmptyState, INPUT_CLS, ModalShell } from '../components/UiPrimitives';

interface ServiceHistoryViewProps {
  records: ServiceRecord[];
  onLogNewService: () => void;
  onDeleteRecord: (id: string) => Promise<void>;
}

export function ServiceHistoryView({
  records,
  onLogNewService,
  onDeleteRecord,
}: ServiceHistoryViewProps) {
  const [search, setSearch] = useState('');
  const [previewRecord, setPreviewRecord] = useState<ServiceRecord | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<ServiceRecord | null>(null);

  const filtered = useMemo(() => {
    if (!search.trim()) return records;
    const q = search.toLowerCase();
    return records.filter(
      (r) =>
        r.maintenanceName.toLowerCase().includes(q) ||
        r.workshop.toLowerCase().includes(q) ||
        r.brandPartNumber.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
    );
  }, [records, search]);

  const totalSpent = filtered.reduce((s, r) => s + r.totalCost, 0);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          Service History ({records.length})
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Immutable archive of completed services, workshops, OEM part numbers, and invoices. Updating schedules never overwrites past records.
        </p>
      </div>

      {/* Summary & Search */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="relative flex-1 min-w-[240px] max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search service history"
            placeholder="Filter by item, workshop, or part number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className={`${INPUT_CLS} pl-9`}
          />
        </div>
        <div className="text-xs text-slate-500 dark:text-slate-400">
          Showing <span className="font-mono font-semibold text-slate-900 dark:text-white">{filtered.length}</span>{' '}
          records · Total actual spend:{' '}
          <span className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
            {formatSar(totalSpent)}
          </span>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title="No Completed Service Records"
          description="Log your completed vehicle services to track historical cost averages, workshop quality, and warranty compliance."
          actionLabel="Log First Service"
          onAction={onLogNewService}
        />
      ) : (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131A26] overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="px-5 py-3">Date</th>
                <th className="px-5 py-3">Service & Part Spec</th>
                <th className="px-5 py-3">Workshop</th>
                <th className="px-5 py-3 text-right">Odometer</th>
                <th className="px-5 py-3 text-right">Parts / Labor</th>
                <th className="px-5 py-3 text-right">Total (SAR)</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {filtered.map((r) => (
                <tr key={r.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                  <td className="px-5 py-3.5 font-mono tabular-nums text-xs text-slate-600 dark:text-slate-300 whitespace-nowrap">
                    {formatDate(r.serviceDate)}
                  </td>
                  <td className="px-5 py-3.5">
                    <div className="font-medium text-slate-900 dark:text-white">{r.maintenanceName}</div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      {r.category}
                      {r.brandPartNumber ? ` · ${r.brandPartNumber}` : ''}
                    </div>
                  </td>
                  <td className="px-5 py-3.5 text-xs text-slate-600 dark:text-slate-300">
                    {r.workshop || '—'}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300 whitespace-nowrap">
                    {formatKm(r.actualMileage)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums text-xs text-slate-500 dark:text-slate-400 whitespace-nowrap">
                    {formatSar(r.partsCost)} / {formatSar(r.laborCost)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white whitespace-nowrap">
                    {formatSar(r.totalCost)}
                  </td>
                  <td className="px-5 py-3.5 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      {r.attachmentData && (
                        <button
                          type="button"
                          onClick={() => setPreviewRecord(r)}
                          aria-label={`View invoice for ${r.maintenanceName}`}
                          className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-blue-700 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                        >
                          <FileText className="w-3.5 h-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(r)}
                        aria-label={`Delete service record ${r.maintenanceName}`}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Invoice Attachment Modal */}
      <ModalShell
        open={Boolean(previewRecord)}
        title={previewRecord?.attachmentName || 'Invoice Attachment'}
        subtitle={
          previewRecord
            ? `${previewRecord.maintenanceName} · ${formatDate(previewRecord.serviceDate)} · ${formatSar(previewRecord.totalCost)}`
            : ''
        }
        onClose={() => setPreviewRecord(null)}
      >
        {previewRecord?.attachmentData?.startsWith('data:image/') ? (
          <img
            src={previewRecord.attachmentData}
            alt={previewRecord.attachmentName || 'Invoice'}
            className="w-full rounded-lg border border-slate-200 dark:border-slate-800"
          />
        ) : previewRecord?.attachmentData ? (
          <div className="space-y-3 text-sm">
            <p className="text-slate-600 dark:text-slate-300">
              PDF invoice attached: <span className="font-mono">{previewRecord.attachmentName}</span>
            </p>
            <a
              href={previewRecord.attachmentData}
              download={previewRecord.attachmentName || 'invoice.pdf'}
              className="inline-flex px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-medium"
            >
              Download Invoice PDF
            </a>
          </div>
        ) : null}
      </ModalShell>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Service Record"
        message={
          confirmDelete
            ? `Delete the service record for "${confirmDelete.maintenanceName}" on ${formatDate(confirmDelete.serviceDate)}? Its linked expense record (if any) will also be removed.`
            : ''
        }
        confirmLabel="Delete Record"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await onDeleteRecord(confirmDelete.id);
            setConfirmDelete(null);
          }
        }}
      />
    </div>
  );
}
