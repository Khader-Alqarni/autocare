import React, { useEffect, useState } from 'react';
import {
  EXPENSE_CATEGORIES,
  Expense,
  ExpenseGroup,
  IntervalType,
  MAINTENANCE_CATEGORIES,
  MaintenanceItem,
  MaintenanceProgress,
  MileagePredictionMode,
  ScheduleSource,
  ServiceRecord,
  Vehicle,
} from '../domain/types';
import { readFileAsDataUrl, todayIso } from '../utils/formatters';
import { INPUT_CLS, LABEL_CLS, ModalShell } from './UiPrimitives';

// ---------------------------------------------------------------------------
// 1. VEHICLE MODAL (Add / Edit)
// ---------------------------------------------------------------------------

export function VehicleModal({
  open,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  initial: Vehicle | null;
  onClose: () => void;
  onSave: (data: Omit<Vehicle, 'id' | 'createdAt'>) => Promise<void>;
}) {
  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [trim, setTrim] = useState('');
  const [modelYear, setModelYear] = useState('2024');
  const [inServiceDate, setInServiceDate] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(todayIso());
  const [initialMileage, setInitialMileage] = useState('0');
  const [currentActualMileage, setCurrentActualMileage] = useState('0');
  const [lastOdometerDate, setLastOdometerDate] = useState(todayIso());
  const [engine, setEngine] = useState('');
  const [transmission, setTransmission] = useState('');
  const [vin, setVin] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('0');
  const [depreciationPct, setDepreciationPct] = useState('12');
  const [warrantyExpiration, setWarrantyExpiration] = useState('');
  const [insuranceExpiration, setInsuranceExpiration] = useState('');
  const [registrationExpiration, setRegistrationExpiration] = useState('');
  const [predictionMode, setPredictionMode] = useState<MileagePredictionMode>('weighted');
  const [manualMonthly, setManualMonthly] = useState('1500');
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setMake(initial.make);
      setModel(initial.model);
      setTrim(initial.trim);
      setModelYear(String(initial.modelYear));
      setInServiceDate(initial.inServiceDate ?? '');
      setPurchaseDate(initial.purchaseDate);
      setInitialMileage(String(initial.initialMileage));
      setCurrentActualMileage(String(initial.currentActualMileage));
      setLastOdometerDate(initial.lastOdometerDate);
      setEngine(initial.engine);
      setTransmission(initial.transmission);
      setVin(initial.vin);
      setLicensePlate(initial.licensePlate);
      setPurchasePrice(String(initial.purchasePrice));
      setDepreciationPct(String(initial.estimatedAnnualDepreciationPct));
      setWarrantyExpiration(initial.warrantyExpiration ?? '');
      setInsuranceExpiration(initial.insuranceExpiration ?? '');
      setRegistrationExpiration(initial.registrationExpiration ?? '');
      setPredictionMode(initial.mileagePredictionMode);
      setManualMonthly(String(initial.manualMonthlyMileage));
      setImageUrl(initial.imageUrl);
    } else {
      setMake('');
      setModel('');
      setTrim('');
      setModelYear('2025');
      setInServiceDate('');
      setPurchaseDate(todayIso());
      setInitialMileage('0');
      setCurrentActualMileage('0');
      setLastOdometerDate(todayIso());
      setEngine('');
      setTransmission('');
      setVin('');
      setLicensePlate('');
      setPurchasePrice('');
      setDepreciationPct('12');
      setWarrantyExpiration('');
      setInsuranceExpiration('');
      setRegistrationExpiration('');
      setPredictionMode('weighted');
      setManualMonthly('1500');
      setImageUrl(null);
    }
  }, [open, initial]);

  const handleFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const { data } = await readFileAsDataUrl(file);
      setImageUrl(data);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!make.trim() || !model.trim()) {
      setError('Make and model are required.');
      return;
    }
    const yr = Number(modelYear);
    if (!yr || yr < 1950 || yr > 2035) {
      setError('Enter a valid model year between 1950 and 2035.');
      return;
    }
    const initKm = Number(initialMileage || 0);
    const currKm = Number(currentActualMileage || 0);
    if (currKm < initKm) {
      setError('Current odometer reading cannot be less than initial purchase mileage.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        make: make.trim(),
        model: model.trim(),
        trim: trim.trim(),
        modelYear: yr,
        inServiceDate: inServiceDate || null,
        purchaseDate,
        initialMileage: initKm,
        currentActualMileage: currKm,
        lastOdometerDate: lastOdometerDate || purchaseDate,
        imageUrl,
        engine: engine.trim(),
        transmission: transmission.trim(),
        vin: vin.trim(),
        licensePlate: licensePlate.trim(),
        purchasePrice: Number(purchasePrice || 0),
        estimatedAnnualDepreciationPct: Number(depreciationPct || 12),
        warrantyExpiration: warrantyExpiration || null,
        insuranceExpiration: insuranceExpiration || null,
        registrationExpiration: registrationExpiration || null,
        mileagePredictionMode: predictionMode,
        manualMonthlyMileage: Number(manualMonthly || 1500),
        customPredictionMonths: initial?.customPredictionMonths ?? 12,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title={initial ? `Edit ${initial.make} ${initial.model}` : 'Add New Vehicle'}
      subtitle="Store ownership profile, odometer baseline, technical specifications, and document expiry dates."
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-make" className={LABEL_CLS}>Make *</label>
            <input id="veh-make" required value={make} onChange={(e) => setMake(e.target.value)} placeholder="e.g. Lexus" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-model" className={LABEL_CLS}>Model *</label>
            <input id="veh-model" required value={model} onChange={(e) => setModel(e.target.value)} placeholder="e.g. RX 350" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-year" className={LABEL_CLS}>Model Year *</label>
            <input id="veh-year" type="number" required value={modelYear} onChange={(e) => setModelYear(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-trim" className={LABEL_CLS}>Trim / Edition</label>
            <input id="veh-trim" value={trim} onChange={(e) => setTrim(e.target.value)} placeholder="e.g. F Sport AWD" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-plate" className={LABEL_CLS}>License Plate</label>
            <input id="veh-plate" value={licensePlate} onChange={(e) => setLicensePlate(e.target.value)} placeholder="KSA 1234 ABC" className={`${INPUT_CLS} font-mono`} />
          </div>
          <div>
            <label htmlFor="veh-vin" className={LABEL_CLS}>VIN (Optional)</label>
            <input id="veh-vin" value={vin} onChange={(e) => setVin(e.target.value)} placeholder="17-char VIN" className={`${INPUT_CLS} font-mono`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="veh-engine" className={LABEL_CLS}>Engine</label>
            <input id="veh-engine" value={engine} onChange={(e) => setEngine(e.target.value)} placeholder="e.g. 2.4L Turbo I4" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-trans" className={LABEL_CLS}>Transmission</label>
            <input id="veh-trans" value={transmission} onChange={(e) => setTransmission(e.target.value)} placeholder="e.g. 8-Speed Automatic" className={INPUT_CLS} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
          <div>
            <label htmlFor="veh-purchase-date" className={LABEL_CLS}>Purchase Date *</label>
            <input id="veh-purchase-date" type="date" required value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-inservice" className={LABEL_CLS}>In-Service Date</label>
            <input id="veh-inservice" type="date" value={inServiceDate} onChange={(e) => setInServiceDate(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-price" className={LABEL_CLS}>Purchase Price (SAR)</label>
            <input id="veh-price" type="number" min="0" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="veh-depr" className={LABEL_CLS}>Annual Depr. (%)</label>
            <input id="veh-depr" type="number" min="0" max="50" step="0.5" value={depreciationPct} onChange={(e) => setDepreciationPct(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-init-km" className={LABEL_CLS}>Initial Purchase Mileage (km)</label>
            <input id="veh-init-km" type="number" min="0" value={initialMileage} onChange={(e) => setInitialMileage(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="veh-curr-km" className={LABEL_CLS}>Current Actual Odometer (km)</label>
            <input id="veh-curr-km" type="number" min="0" value={currentActualMileage} onChange={(e) => setCurrentActualMileage(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="veh-odo-date" className={LABEL_CLS}>Last Odometer Date</label>
            <input id="veh-odo-date" type="date" value={lastOdometerDate} onChange={(e) => setLastOdometerDate(e.target.value)} className={INPUT_CLS} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-warranty" className={LABEL_CLS}>Warranty Expiration</label>
            <input id="veh-warranty" type="date" value={warrantyExpiration} onChange={(e) => setWarrantyExpiration(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-insurance" className={LABEL_CLS}>Insurance Expiration</label>
            <input id="veh-insurance" type="date" value={insuranceExpiration} onChange={(e) => setInsuranceExpiration(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="veh-reg" className={LABEL_CLS}>Registration Expiration</label>
            <input id="veh-reg" type="date" value={registrationExpiration} onChange={(e) => setRegistrationExpiration(e.target.value)} className={INPUT_CLS} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="veh-pred-mode" className={LABEL_CLS}>Mileage Prediction Mode</label>
            <select id="veh-pred-mode" value={predictionMode} onChange={(e) => setPredictionMode(e.target.value as MileagePredictionMode)} className={INPUT_CLS}>
              <option value="weighted">Weighted Historical Avg</option>
              <option value="automatic">Automatic Historical Avg</option>
              <option value="manual">Manual Monthly Distance</option>
            </select>
          </div>
          <div>
            <label htmlFor="veh-manual-km" className={LABEL_CLS}>Manual Monthly KM</label>
            <input id="veh-manual-km" type="number" min="100" value={manualMonthly} onChange={(e) => setManualMonthly(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="veh-photo" className={LABEL_CLS}>Vehicle Image (Optional)</label>
            <input id="veh-photo" type="file" accept="image/png,image/jpeg,image/webp" onChange={handleFile} className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200" />
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white">
            {saving ? 'Saving...' : initial ? 'Save Vehicle' : 'Add Vehicle'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// 2. MAINTENANCE ITEM MODAL (Add / Edit)
// ---------------------------------------------------------------------------

export function MaintenanceItemModal({
  open,
  vehicle,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  vehicle: Vehicle;
  initial: MaintenanceItem | null;
  onClose: () => void;
  onSave: (data: Omit<MaintenanceItem, 'id' | 'createdAt'>) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [category, setCategory] = useState<string>(MAINTENANCE_CATEGORIES[0]);
  const [scheduleSource, setScheduleSource] = useState<ScheduleSource>('manufacturer');
  const [intervalType, setIntervalType] = useState<IntervalType>('both');
  const [intervalKm, setIntervalKm] = useState('10000');
  const [intervalMonths, setIntervalMonths] = useState('6');
  const [lastServiceDate, setLastServiceDate] = useState(todayIso());
  const [lastServiceMileage, setLastServiceMileage] = useState(String(vehicle.currentActualMileage));
  const [expectedPartsCost, setExpectedPartsCost] = useState('250');
  const [expectedLaborCost, setExpectedLaborCost] = useState('80');
  const [expectedAdditionalCost, setExpectedAdditionalCost] = useState('0');
  const [upcomingOverrideCost, setUpcomingOverrideCost] = useState('');
  const [isUnresolvedIssue, setIsUnresolvedIssue] = useState(false);
  const [notes, setNotes] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setName(initial.name);
      setCategory(initial.category);
      setScheduleSource(initial.scheduleSource);
      setIntervalType(initial.intervalType);
      setIntervalKm(initial.intervalKm !== null ? String(initial.intervalKm) : '');
      setIntervalMonths(initial.intervalMonths !== null ? String(initial.intervalMonths) : '');
      setLastServiceDate(initial.lastServiceDate ?? vehicle.purchaseDate);
      setLastServiceMileage(
        initial.lastServiceMileage !== null
          ? String(initial.lastServiceMileage)
          : String(vehicle.currentActualMileage)
      );
      setExpectedPartsCost(String(initial.expectedPartsCost));
      setExpectedLaborCost(String(initial.expectedLaborCost));
      setExpectedAdditionalCost(String(initial.expectedAdditionalCost));
      setUpcomingOverrideCost(
        initial.upcomingOverrideCost !== null ? String(initial.upcomingOverrideCost) : ''
      );
      setIsUnresolvedIssue(initial.isUnresolvedIssue);
      setNotes(initial.notes);
    } else {
      setName('');
      setCategory(MAINTENANCE_CATEGORIES[0]);
      setScheduleSource('user');
      setIntervalType('both');
      setIntervalKm('10000');
      setIntervalMonths('12');
      setLastServiceDate(todayIso());
      setLastServiceMileage(String(vehicle.currentActualMileage));
      setExpectedPartsCost('200');
      setExpectedLaborCost('80');
      setExpectedAdditionalCost('0');
      setUpcomingOverrideCost('');
      setIsUnresolvedIssue(false);
      setNotes('');
    }
  }, [open, initial, vehicle]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim()) {
      setError('Maintenance name is required.');
      return;
    }
    if ((intervalType === 'mileage' || intervalType === 'both') && (!intervalKm || Number(intervalKm) <= 0)) {
      setError('Provide a positive mileage interval in km.');
      return;
    }
    if ((intervalType === 'time' || intervalType === 'both') && (!intervalMonths || Number(intervalMonths) <= 0)) {
      setError('Provide a positive time interval in months.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        vehicleId: vehicle.id,
        name: name.trim(),
        category,
        scheduleSource,
        intervalType,
        intervalKm: intervalType === 'mileage' || intervalType === 'both' ? Number(intervalKm) : null,
        intervalMonths: intervalType === 'time' || intervalType === 'both' ? Number(intervalMonths) : null,
        lastServiceDate: lastServiceDate || null,
        lastServiceMileage: lastServiceMileage !== '' ? Number(lastServiceMileage) : null,
        expectedPartsCost: Number(expectedPartsCost || 0),
        expectedLaborCost: Number(expectedLaborCost || 0),
        expectedAdditionalCost: Number(expectedAdditionalCost || 0),
        upcomingOverrideCost: upcomingOverrideCost !== '' ? Number(upcomingOverrideCost) : null,
        customReminderKm: initial?.customReminderKm ?? null,
        customReminderDays: initial?.customReminderDays ?? null,
        isActive: initial?.isActive ?? true,
        isUnresolvedIssue,
        notes: notes.trim(),
      });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title={initial ? `Edit ${initial.name}` : 'Add Maintenance Item'}
      subtitle={`Configure service intervals and expected SAR costs for ${vehicle.modelYear} ${vehicle.make} ${vehicle.model}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mi-name" className={LABEL_CLS}>Maintenance Name *</label>
            <input id="mi-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Differential Oil" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="mi-cat" className={LABEL_CLS}>Category</label>
            <select id="mi-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
              {MAINTENANCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mi-source" className={LABEL_CLS}>Schedule Source</label>
            <select id="mi-source" value={scheduleSource} onChange={(e) => setScheduleSource(e.target.value as ScheduleSource)} className={INPUT_CLS}>
              <option value="manufacturer">Manufacturer Service Schedule</option>
              <option value="user">User-Defined Schedule</option>
            </select>
          </div>
          <div>
            <label htmlFor="mi-type" className={LABEL_CLS}>Interval Trigger Rule</label>
            <select id="mi-type" value={intervalType} onChange={(e) => setIntervalType(e.target.value as IntervalType)} className={INPUT_CLS}>
              <option value="both">Both Mileage & Time (Whichever comes first)</option>
              <option value="mileage">Mileage Only</option>
              <option value="time">Time Only</option>
              <option value="one_time">One-Time Service</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {(intervalType === 'mileage' || intervalType === 'both') && (
            <div>
              <label htmlFor="mi-km" className={LABEL_CLS}>Mileage Interval (km)</label>
              <input id="mi-km" type="number" min="500" value={intervalKm} onChange={(e) => setIntervalKm(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
            </div>
          )}
          {(intervalType === 'time' || intervalType === 'both') && (
            <div>
              <label htmlFor="mi-mo" className={LABEL_CLS}>Time Interval (months)</label>
              <input id="mi-mo" type="number" min="1" value={intervalMonths} onChange={(e) => setIntervalMonths(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="mi-last-date" className={LABEL_CLS}>Last Maintenance Date</label>
            <input id="mi-last-date" type="date" value={lastServiceDate} onChange={(e) => setLastServiceDate(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="mi-last-km" className={LABEL_CLS}>Last Maintenance Mileage (km)</label>
            <input id="mi-last-km" type="number" min="0" value={lastServiceMileage} onChange={(e) => setLastServiceMileage(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="mi-parts" className={LABEL_CLS}>Expected Parts (SAR)</label>
            <input id="mi-parts" type="number" min="0" value={expectedPartsCost} onChange={(e) => setExpectedPartsCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="mi-labor" className={LABEL_CLS}>Expected Labor (SAR)</label>
            <input id="mi-labor" type="number" min="0" value={expectedLaborCost} onChange={(e) => setExpectedLaborCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="mi-add" className={LABEL_CLS}>Additional (SAR)</label>
            <input id="mi-add" type="number" min="0" value={expectedAdditionalCost} onChange={(e) => setExpectedAdditionalCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="mi-override" className={LABEL_CLS}>Next Override (SAR)</label>
            <input id="mi-override" type="number" min="0" placeholder="Optional" value={upcomingOverrideCost} onChange={(e) => setUpcomingOverrideCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={isUnresolvedIssue}
            onChange={(e) => setIsUnresolvedIssue(e.target.checked)}
            className="rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          <span>Flag as unresolved maintenance issue (reflected in Maintenance Health Score)</span>
        </label>

        <div>
          <label htmlFor="mi-notes" className={LABEL_CLS}>Notes / Part Spec</label>
          <textarea id="mi-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={INPUT_CLS} />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white">
            {saving ? 'Saving...' : initial ? 'Save Changes' : 'Create Item'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// 3. LOG SERVICE COMPLETION MODAL
// ---------------------------------------------------------------------------

export function LogServiceModal({
  open,
  vehicle,
  progressTarget,
  maintenanceItems,
  onClose,
  onSave,
}: {
  open: boolean;
  vehicle: Vehicle;
  progressTarget: MaintenanceProgress | null;
  maintenanceItems: MaintenanceItem[];
  onClose: () => void;
  onSave: (
    data: Omit<ServiceRecord, 'id' | 'createdAt' | 'totalCost'> & {
      paymentMethod?: string;
      syncExpense?: boolean;
    }
  ) => Promise<void>;
}) {
  const [selectedItemId, setSelectedItemId] = useState<string>('');
  const [maintenanceName, setMaintenanceName] = useState('');
  const [category, setCategory] = useState<string>(MAINTENANCE_CATEGORIES[0]);
  const [serviceDate, setServiceDate] = useState(todayIso());
  const [actualMileage, setActualMileage] = useState(String(vehicle.currentActualMileage));
  const [brandPartNumber, setBrandPartNumber] = useState('');
  const [workshop, setWorkshop] = useState('');
  const [partsCost, setPartsCost] = useState('0');
  const [laborCost, setLaborCost] = useState('0');
  const [additionalCost, setAdditionalCost] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState('Credit Card');
  const [syncExpense, setSyncExpense] = useState(true);
  const [notes, setNotes] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setAttachmentName(null);
    setAttachmentData(null);
    setServiceDate(todayIso());
    setActualMileage(String(vehicle.currentActualMileage));
    setSyncExpense(true);
    if (progressTarget) {
      setSelectedItemId(progressTarget.item.id);
      setMaintenanceName(progressTarget.item.name);
      setCategory(progressTarget.item.category);
      setPartsCost(String(progressTarget.item.expectedPartsCost));
      setLaborCost(String(progressTarget.item.expectedLaborCost));
      setAdditionalCost(String(progressTarget.item.expectedAdditionalCost));
      setWorkshop('');
      setBrandPartNumber('');
      setNotes('');
    } else {
      setSelectedItemId('');
      setMaintenanceName('');
      setCategory(MAINTENANCE_CATEGORIES[0]);
      setPartsCost('0');
      setLaborCost('0');
      setAdditionalCost('0');
      setWorkshop('');
      setBrandPartNumber('');
      setNotes('');
    }
  }, [open, progressTarget, vehicle]);

  const handleSelectItem = (id: string) => {
    setSelectedItemId(id);
    const found = maintenanceItems.find((m) => m.id === id);
    if (found) {
      setMaintenanceName(found.name);
      setCategory(found.category);
      setPartsCost(String(found.expectedPartsCost));
      setLaborCost(String(found.expectedLaborCost));
      setAdditionalCost(String(found.expectedAdditionalCost));
    }
  };

  const handleAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await readFileAsDataUrl(file);
      setAttachmentName(res.name);
      setAttachmentData(res.data);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const totalCost =
    Number(partsCost || 0) + Number(laborCost || 0) + Number(additionalCost || 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!maintenanceName.trim() || !serviceDate) {
      setError('Service name and date are required.');
      return;
    }
    const km = Number(actualMileage);
    if (Number.isNaN(km) || km < 0) {
      setError('Provide a valid non-negative odometer reading.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        vehicleId: vehicle.id,
        maintenanceItemId: selectedItemId || null,
        maintenanceName: maintenanceName.trim(),
        category,
        serviceDate,
        actualMileage: km,
        brandPartNumber: brandPartNumber.trim(),
        workshop: workshop.trim(),
        partsCost: Number(partsCost || 0),
        laborCost: Number(laborCost || 0),
        additionalCost: Number(additionalCost || 0),
        predictedDateAtService: progressTarget?.nextScheduledDate ?? null,
        predictedMileageAtService: progressTarget?.nextScheduledMileage ?? null,
        estimatedCostAtService: progressTarget?.costStats.activeForecastCost ?? null,
        notes: notes.trim(),
        attachmentName,
        attachmentData,
        paymentMethod,
        syncExpense,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title="Log Completed Service"
      subtitle="Archives an immutable history record, resets the next maintenance schedule, and updates financial reports without double-counting."
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sr-link-item" className={LABEL_CLS}>Linked Maintenance Item</label>
            <select id="sr-link-item" value={selectedItemId} onChange={(e) => handleSelectItem(e.target.value)} className={INPUT_CLS}>
              <option value="">— Custom / One-Time Service —</option>
              {maintenanceItems.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="sr-name" className={LABEL_CLS}>Service Name *</label>
            <input id="sr-name" required value={maintenanceName} onChange={(e) => setMaintenanceName(e.target.value)} className={INPUT_CLS} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="sr-date" className={LABEL_CLS}>Service Date *</label>
            <input id="sr-date" type="date" required value={serviceDate} onChange={(e) => setServiceDate(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="sr-km" className={LABEL_CLS}>Actual Odometer (km) *</label>
            <input id="sr-km" type="number" min="0" required value={actualMileage} onChange={(e) => setActualMileage(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="sr-cat" className={LABEL_CLS}>Category</label>
            <select id="sr-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
              {MAINTENANCE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sr-workshop" className={LABEL_CLS}>Workshop / Service Center</label>
            <input id="sr-workshop" value={workshop} onChange={(e) => setWorkshop(e.target.value)} placeholder="e.g. Agency Service Center" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="sr-part" className={LABEL_CLS}>Brand & Part Number</label>
            <input id="sr-part" value={brandPartNumber} onChange={(e) => setBrandPartNumber(e.target.value)} placeholder="e.g. Mobil 1 / 90915-YZZD4" className={`${INPUT_CLS} font-mono`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label htmlFor="sr-parts" className={LABEL_CLS}>Parts Cost (SAR)</label>
            <input id="sr-parts" type="number" min="0" step="0.01" value={partsCost} onChange={(e) => setPartsCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="sr-labor" className={LABEL_CLS}>Labor Cost (SAR)</label>
            <input id="sr-labor" type="number" min="0" step="0.01" value={laborCost} onChange={(e) => setLaborCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="sr-add" className={LABEL_CLS}>Additional (SAR)</label>
            <input id="sr-add" type="number" min="0" step="0.01" value={additionalCost} onChange={(e) => setAdditionalCost(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <div className={LABEL_CLS}>Total Actual</div>
            <div className="px-3 py-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-sm font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
              {totalCost.toLocaleString()} SAR
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="sr-pay" className={LABEL_CLS}>Payment Method</label>
            <select id="sr-pay" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={INPUT_CLS}>
              <option value="Credit Card">Credit Card</option>
              <option value="Mada Card">Mada Card</option>
              <option value="Apple Pay">Apple Pay</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="Cash">Cash</option>
            </select>
          </div>
          <div>
            <label htmlFor="sr-att" className={LABEL_CLS}>Invoice Attachment (Image / PDF)</label>
            <input id="sr-att" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={handleAttachment} className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200" />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
          <input type="checkbox" checked={syncExpense} onChange={(e) => setSyncExpense(e.target.checked)} className="rounded border-slate-300 text-blue-700" />
          <span>Record linked expense entry automatically (1-to-1 link prevents double counting)</span>
        </label>

        <div>
          <label htmlFor="sr-notes" className={LABEL_CLS}>Service Notes</label>
          <textarea id="sr-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={INPUT_CLS} />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white">
            {saving ? 'Logging...' : 'Complete & Log Service'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// 4. EXPENSE MODAL (Add / Edit)
// ---------------------------------------------------------------------------

export function ExpenseModal({
  open,
  vehicle,
  maintenanceItems,
  initial,
  onClose,
  onSave,
}: {
  open: boolean;
  vehicle: Vehicle;
  maintenanceItems: MaintenanceItem[];
  initial: Expense | null;
  onClose: () => void;
  onSave: (data: Omit<Expense, 'id' | 'createdAt'>) => Promise<void>;
}) {
  const [name, setName] = useState('');
  const [expenseGroup, setExpenseGroup] = useState<ExpenseGroup>('Operating Expenses');
  const [category, setCategory] = useState('Fuel');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso());
  const [odometer, setOdometer] = useState(String(vehicle.currentActualMileage));
  const [vendor, setVendor] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Mada Card');
  const [maintenanceItemId, setMaintenanceItemId] = useState('');
  const [isRecurring, setIsRecurring] = useState(false);
  const [recurrenceMonths, setRecurrenceMonths] = useState('12');
  const [notes, setNotes] = useState('');
  const [attachmentName, setAttachmentName] = useState<string | null>(null);
  const [attachmentData, setAttachmentData] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError(null);
    if (initial) {
      setName(initial.name);
      setExpenseGroup(initial.expenseGroup);
      setCategory(initial.category);
      setAmount(String(initial.amount));
      setDate(initial.date);
      setOdometer(initial.odometer !== null ? String(initial.odometer) : '');
      setVendor(initial.vendor);
      setPaymentMethod(initial.paymentMethod);
      setMaintenanceItemId(initial.maintenanceItemId ?? '');
      setIsRecurring(initial.isRecurring);
      setRecurrenceMonths(String(initial.recurrenceIntervalMonths ?? 12));
      setNotes(initial.notes);
      setAttachmentName(initial.attachmentName);
      setAttachmentData(initial.attachmentData);
    } else {
      setName('');
      setExpenseGroup('Operating Expenses');
      setCategory('Fuel');
      setAmount('');
      setDate(todayIso());
      setOdometer(String(vehicle.currentActualMileage));
      setVendor('');
      setPaymentMethod('Mada Card');
      setMaintenanceItemId('');
      setIsRecurring(false);
      setRecurrenceMonths('12');
      setNotes('');
      setAttachmentName(null);
      setAttachmentData(null);
    }
  }, [open, initial, vehicle]);

  const handleGroupChange = (grp: ExpenseGroup) => {
    setExpenseGroup(grp);
    setCategory(EXPENSE_CATEGORIES[grp][0]);
  };

  const handleReceipt = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await readFileAsDataUrl(file);
      setAttachmentName(res.name);
      setAttachmentData(res.data);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!name.trim() || !amount || Number(amount) <= 0) {
      setError('Expense name and positive SAR amount are required.');
      return;
    }
    setSaving(true);
    try {
      await onSave({
        vehicleId: vehicle.id,
        name: name.trim(),
        expenseGroup,
        category,
        amount: Number(amount),
        date,
        odometer: odometer !== '' ? Number(odometer) : null,
        vendor: vendor.trim(),
        paymentMethod,
        notes: notes.trim(),
        attachmentName,
        attachmentData,
        maintenanceItemId: maintenanceItemId || null,
        serviceRecordId: initial?.serviceRecordId ?? null,
        isRecurring,
        recurrenceIntervalMonths: isRecurring ? Number(recurrenceMonths || 12) : null,
      });
      onClose();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title={initial ? 'Edit Expense' : 'Record Vehicle Expense'}
      subtitle={`Track fuel, insurance, repairs, detailing, tolls, or ownership costs in SAR for ${vehicle.make} ${vehicle.model}.`}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && (
          <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="exp-name" className={LABEL_CLS}>Expense Name *</label>
            <input id="exp-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. 95 Octane Full Tank" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="exp-amount" className={LABEL_CLS}>Amount (SAR) *</label>
            <input id="exp-amount" type="number" min="0.01" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="exp-group" className={LABEL_CLS}>Expense Group</label>
            <select id="exp-group" value={expenseGroup} onChange={(e) => handleGroupChange(e.target.value as ExpenseGroup)} className={INPUT_CLS}>
              {(Object.keys(EXPENSE_CATEGORIES) as ExpenseGroup[]).map((g) => (
                <option key={g} value={g}>{g}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="exp-cat" className={LABEL_CLS}>Category</label>
            <select id="exp-cat" value={category} onChange={(e) => setCategory(e.target.value)} className={INPUT_CLS}>
              {EXPENSE_CATEGORIES[expenseGroup].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label htmlFor="exp-date" className={LABEL_CLS}>Date *</label>
            <input id="exp-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="exp-odo" className={LABEL_CLS}>Odometer (km)</label>
            <input id="exp-odo" type="number" min="0" value={odometer} onChange={(e) => setOdometer(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
          </div>
          <div>
            <label htmlFor="exp-pay" className={LABEL_CLS}>Payment Method</label>
            <select id="exp-pay" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)} className={INPUT_CLS}>
              <option value="Mada Card">Mada Card</option>
              <option value="Credit Card">Credit Card</option>
              <option value="Apple Pay">Apple Pay</option>
              <option value="Bank Transfer">Bank Transfer</option>
              <option value="SADAD">SADAD</option>
              <option value="Cash">Cash</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="exp-vendor" className={LABEL_CLS}>Vendor / Service Center</label>
            <input id="exp-vendor" value={vendor} onChange={(e) => setVendor(e.target.value)} placeholder="e.g. Aramco Station" className={INPUT_CLS} />
          </div>
          <div>
            <label htmlFor="exp-maint" className={LABEL_CLS}>Related Maintenance Item (Optional)</label>
            <select id="exp-maint" value={maintenanceItemId} onChange={(e) => setMaintenanceItemId(e.target.value)} className={INPUT_CLS}>
              <option value="">— None —</option>
              {maintenanceItems.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
          <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
            <input type="checkbox" checked={isRecurring} onChange={(e) => setIsRecurring(e.target.checked)} className="rounded border-slate-300 text-blue-700" />
            <span>Recurring expense (projects into Calendar & Alerts)</span>
          </label>
          {isRecurring && (
            <div>
              <label htmlFor="exp-rec" className={LABEL_CLS}>Repeat Every (months)</label>
              <input id="exp-rec" type="number" min="1" max="60" value={recurrenceMonths} onChange={(e) => setRecurrenceMonths(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
            </div>
          )}
        </div>

        <div>
          <label htmlFor="exp-receipt" className={LABEL_CLS}>Receipt / Invoice Attachment</label>
          <input id="exp-receipt" type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={handleReceipt} className="block w-full text-xs text-slate-500 file:mr-2 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-medium file:bg-slate-100 dark:file:bg-slate-800 file:text-slate-700 dark:file:text-slate-200" />
        </div>

        <div>
          <label htmlFor="exp-notes" className={LABEL_CLS}>Notes</label>
          <textarea id="exp-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} className={INPUT_CLS} />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white">
            {saving ? 'Saving...' : initial ? 'Update Expense' : 'Add Expense'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}

// ---------------------------------------------------------------------------
// 5. ODOMETER READING MODAL
// ---------------------------------------------------------------------------

export function OdometerModal({
  open,
  vehicle,
  onClose,
  onSave,
}: {
  open: boolean;
  vehicle: Vehicle;
  onClose: () => void;
  onSave: (data: { vehicleId: string; readingDate: string; mileage: number; source: 'manual'; notes: string }) => Promise<void>;
}) {
  const [readingDate, setReadingDate] = useState(todayIso());
  const [mileage, setMileage] = useState(String(vehicle.currentActualMileage));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setReadingDate(todayIso());
    setMileage(String(vehicle.currentActualMileage));
    setNotes('');
  }, [open, vehicle]);

  const numericKm = Number(mileage || 0);
  const isDecreaseWarning =
    readingDate >= vehicle.lastOdometerDate && numericKm < vehicle.currentActualMileage;
  const isLargeJumpWarning = numericKm - vehicle.currentActualMileage > 10000;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!readingDate || Number.isNaN(numericKm) || numericKm < 0) return;
    setSaving(true);
    try {
      await onSave({
        vehicleId: vehicle.id,
        readingDate,
        mileage: numericKm,
        source: 'manual',
        notes: notes.trim(),
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalShell
      open={open}
      title="Add Actual Odometer Reading"
      subtitle={`Current verified odometer: ${vehicle.currentActualMileage.toLocaleString()} km (${vehicle.lastOdometerDate}).`}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        {isDecreaseWarning && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            Inconsistency Warning: This reading ({numericKm.toLocaleString()} km) is lower than the previous verified odometer ({vehicle.currentActualMileage.toLocaleString()} km). It will be flagged in Mileage Analytics.
          </div>
        )}
        {isLargeJumpWarning && (
          <div className="p-3 rounded-lg bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-800 dark:text-amber-300">
            Large Mileage Jump: +{(numericKm - vehicle.currentActualMileage).toLocaleString()} km above last verified reading. Please double-check digits.
          </div>
        )}

        <div>
          <label htmlFor="odo-date" className={LABEL_CLS}>Reading Date *</label>
          <input id="odo-date" type="date" required value={readingDate} onChange={(e) => setReadingDate(e.target.value)} className={INPUT_CLS} />
        </div>
        <div>
          <label htmlFor="odo-km" className={LABEL_CLS}>Actual Odometer (km) *</label>
          <input id="odo-km" type="number" min="0" required value={mileage} onChange={(e) => setMileage(e.target.value)} className={`${INPUT_CLS} font-mono tabular-nums`} />
        </div>
        <div>
          <label htmlFor="odo-notes" className={LABEL_CLS}>Notes</label>
          <input id="odo-notes" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. Monthly dashboard check" className={INPUT_CLS} />
        </div>

        <div className="flex items-center justify-end gap-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300">
            Cancel
          </button>
          <button type="submit" disabled={saving} className="px-5 py-2 text-sm font-medium rounded-lg bg-blue-700 hover:bg-blue-800 text-white">
            {saving ? 'Saving...' : 'Save Reading'}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
