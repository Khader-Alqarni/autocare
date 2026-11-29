# AutoCare — Phased Development Progress Tracker

## Current Status
- **Current Phase**: Phase 12 – Final Quality Assurance & Release (Verified)
- **Completed Phases**: Phases 1 through 12
- **Pending Tasks**: None

## Architectural Decisions
- **Runtime & Storage**: Full-stack TypeScript application with Express + React + Vite and local SQLite persistence (`better-sqlite3` in WAL mode with foreign keys enforced at `./data/autocare.db`).
- **Separation of Concerns (MVVM-inspired)**:
  - `src/domain/types.ts` & `src/domain/engines.ts`: Pure deterministic calculation engines decoupled from React UI and database layers.
  - `src/server/db.ts` & `server.ts`: Parameterized SQLite repository, schema migrations, transactional mutations, and REST API endpoints.
  - `src/views/*` & `src/components/*`: Modular view components consuming computed ViewModel outputs.
- **Data Integrity**:
  - Historical `service_records` are never overwritten when resetting maintenance schedules.
  - 1-to-1 `service_record_id` linkage in `expenses` prevents double-counting maintenance expenses.
  - Multi-step service completions, vehicle creation, and JSON imports run inside atomic SQLite transactions.
- **Offline-First & Optional AI**: Core platform operates 100% offline. Optional Gemini AI (`gemini-4-hydrogen`) runs strictly server-side in read-only advisory mode and degrades gracefully when offline or disabled.

## Database Migration History
- **v1 (`initial_autocare_schema`)**: Created `schema_migrations`, `vehicles`, `maintenance_items`, `service_records`, `expenses`, `odometer_readings`, `notification_logs`, and `app_settings` with relational indexes and cascade deletes.

## Completed Phases Checklist
- [x] **Phase 1 – Architecture & Project Foundation**: SQLite setup, migrations, 13-section navigation shell, Light/Dark theme system (`@custom-variant dark`), design system.
- [x] **Phase 2 – Vehicle Profiles**: Full multi-vehicle CRUD, switching, odometer baselines, specs, warranty/insurance/registration expiry dates, studio imagery.
- [x] **Phase 3 – Maintenance Logging**: Categories, custom items, manufacturer vs. user schedules, immutable service history, invoice attachments.
- [x] **Phase 4 – Maintenance Calculation Engine**: Mileage-based, time-based, and combined ("whichever comes first") progress bars, Green/Yellow/Orange/Red thresholds, next service predictions.
- [x] **Phase 5 – Mileage Intelligence**: Chronological odometer log, automatic/manual/weighted modes, 3m/6m/12m rolling averages, rollback/spike anomaly warnings, Jan 1 model-year age approximation labeling.
- [x] **Phase 6 – Expense Management**: 4 expense groups (Maintenance & Repairs, Operating, Ownership, Other), SAR currency, recurring expenses, receipt attachments, interactive Recharts dashboard, duplicate prevention.
- [x] **Phase 7 – Cost Forecasting**: 4 forecasting methods (Manual, Historical Avg, Most Recent, Weighted Historical Avg), editable parts/labor/additional costs, one-time upcoming overrides, 30d/3m/6m/12m projections.
- [x] **Phase 8 – Analytics & Vehicle Health**: 0–100 Maintenance Health Score with transparent factor breakdown & non-mechanical disclaimer, TCO separating Cash Outlay vs. Non-Cash Depreciation, selectable-category Cost/KM calculator, Actual vs. Predicted accuracy, Smart Recommendations.
- [x] **Phase 9 – Notifications & Calendar**: Month/Quarter/Year Maintenance Calendar with event inspection modal, custom notification thresholds (50%/75%/90%/Due/Overdue + expirations + recurring), deduplicated SQLite alert log, OS Notification API integration.
- [x] **Phase 10 – AI Integration**: Optional server-side Gemini (`gemini-4-hydrogen`) briefing engine + always-on offline local diagnostics, strict read-only guarantee.
- [x] **Phase 11 – Reports & Backup**: Downloadable PDF executive reports (`jsPDF` + `autoTable`), multi-sheet Excel (`.xlsx`), CSV, JSON export/import, SQLite file backup & restore, `PRAGMA integrity_check`.
- [x] **Phase 12 – Final Quality Assurance & Release**: Automated unit tests (`src/domain/engines.test.ts`), SQLite integration tests (`src/server/db.test.ts`), TypeScript lint & production build, live browser verification.

## Automated Test Results
- `src/domain/engines.test.ts`: 6/6 tests passing (status thresholds, mileage intelligence & anomaly detection, combined intervals, all 4 cost forecasting methods + overrides, double-count prevention + TCO separation, health score + notifications).
- `src/server/db.test.ts`: 3/3 tests passing (migrations & `PRAGMA integrity_check`, vehicle isolation + transactional service history + duplicate expense blocking, SQLite backup/restore + notification deduplication).

## Known Issues
- None critical. Native Windows system tray binary packaging (Electron/Tauri wrapper) is outside the browser-hosted container runtime; web desktop shell implements native browser Notification API + background alert polling and local SQLite persistence on the server filesystem.
