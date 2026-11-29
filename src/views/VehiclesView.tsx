import React, { useState } from 'react';
import { Check, Edit2, Trash2 } from 'lucide-react';
import { MileageIntelligence, Vehicle } from '../domain/types';
import { formatDate, formatKm, formatSar } from '../utils/formatters';
import { ConfirmDialog, EmptyState, VehicleImage } from '../components/UiPrimitives';

interface VehiclesViewProps {
  vehicles: Vehicle[];
  activeVehicleId: string | null;
  mileageByVehicle: Record<string, MileageIntelligence>;
  onSelectVehicle: (id: string) => void;
  onAddVehicle: () => void;
  onEditVehicle: (v: Vehicle) => void;
  onDeleteVehicle: (id: string) => Promise<void>;
}

export function VehiclesView({
  vehicles,
  activeVehicleId,
  mileageByVehicle,
  onSelectVehicle,
  onAddVehicle,
  onEditVehicle,
  onDeleteVehicle,
}: VehiclesViewProps) {
  const [confirmDelete, setConfirmDelete] = useState<Vehicle | null>(null);

  if (vehicles.length === 0) {
    return (
      <EmptyState
        title="No Vehicles in Your Garage"
        description="Add your first vehicle profile to start tracking maintenance intervals, mileage intelligence, and SAR ownership expenses."
        actionLabel="Add First Vehicle"
        onAction={onAddVehicle}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-slate-900 dark:text-white">
          My Garage ({vehicles.length})
        </h2>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          Each vehicle maintains completely isolated maintenance schedules, service logs, odometer trends, and expense ledgers.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {vehicles.map((v) => {
          const intel = mileageByVehicle[v.id];
          const isActive = v.id === activeVehicleId;
          return (
            <div
              key={v.id}
              className={`rounded-xl border bg-white dark:bg-[#131A26] overflow-hidden transition-colors ${
                isActive
                  ? 'border-blue-600 dark:border-blue-500 ring-1 ring-blue-600/20'
                  : 'border-slate-200 dark:border-slate-800'
              }`}
            >
              <div className="relative h-52 bg-slate-900">
                <VehicleImage
                  src={v.imageUrl}
                  alt={`${v.modelYear} ${v.make} ${v.model}`}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 via-slate-950/45 to-transparent p-5 flex items-end justify-between gap-4">
                  <div>
                    <h3 className="font-display text-lg font-bold text-white">
                      {v.modelYear} {v.make} {v.model}
                    </h3>
                    <div className="text-xs text-slate-200 mt-0.5">
                      {v.trim || v.engine} · {v.licensePlate || 'No Plate'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectVehicle(v.id)}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-blue-600 text-white'
                        : 'bg-white/95 text-slate-900 hover:bg-white'
                    }`}
                  >
                    {isActive && <Check className="w-3.5 h-3.5" />}
                    <span>{isActive ? 'Active Vehicle' : 'Switch To'}</span>
                  </button>
                </div>
              </div>

              <div className="p-6 space-y-5">
                {/* Odometer & Purchase Row */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="text-[11px] text-slate-400">Actual Odometer</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {formatKm(v.currentActualMileage)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Estimated Current</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-blue-700 dark:text-blue-400 mt-0.5">
                      {formatKm(intel?.estimatedCurrentMileage ?? v.currentActualMileage)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Purchase Price</div>
                    <div className="font-mono tabular-nums text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                      {formatSar(v.purchasePrice)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-400">Vehicle Age</div>
                    <div className="text-xs font-medium text-slate-800 dark:text-slate-200 mt-0.5">
                      {intel?.vehicleAgeLabel ?? `${v.modelYear}`}
                    </div>
                  </div>
                </div>

                {/* Specs & Compliance */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-2 gap-x-6 text-xs">
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Engine</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium text-right truncate">
                      {v.engine || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Transmission</span>
                    <span className="text-slate-800 dark:text-slate-200 font-medium text-right truncate">
                      {v.transmission || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">VIN</span>
                    <span className="font-mono text-slate-700 dark:text-slate-300 text-right truncate">
                      {v.vin || '—'}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Purchased</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDate(v.purchaseDate)} ({formatKm(v.initialMileage)})
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Warranty Expiry</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDate(v.warrantyExpiration)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Insurance Expiry</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDate(v.insuranceExpiration)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Registration Expiry</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {formatDate(v.registrationExpiration)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span className="text-slate-400">Depreciation Model</span>
                    <span className="font-mono tabular-nums text-slate-700 dark:text-slate-300">
                      {v.estimatedAnnualDepreciationPct}% / year
                    </span>
                  </div>
                </div>

                {/* Actions */}
                <div className="pt-4 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2.5">
                  <button
                    type="button"
                    onClick={() => onEditVehicle(v)}
                    aria-label={`Edit ${v.make} ${v.model}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Edit Profile</span>
                  </button>
                  <button
                    type="button"
                    disabled={vehicles.length <= 1}
                    onClick={() => setConfirmDelete(v)}
                    aria-label={`Delete ${v.make} ${v.model}`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-red-200 dark:border-red-900/60 text-xs font-medium text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-40"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title="Delete Vehicle Profile"
        message={
          confirmDelete
            ? `Are you sure you want to permanently delete ${confirmDelete.modelYear} ${confirmDelete.make} ${confirmDelete.model} and all of its isolated maintenance schedules, service logs, odometer readings, and expenses?`
            : ''
        }
        confirmLabel="Delete Vehicle"
        onCancel={() => setConfirmDelete(null)}
        onConfirm={async () => {
          if (confirmDelete) {
            await onDeleteVehicle(confirmDelete.id);
            setConfirmDelete(null);
          }
        }}
      />
    </div>
  );
}
