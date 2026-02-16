# Multi-Cycle Tracking Plan - CME Tracker

**Date:** February 16, 2026
**Scope:** User-definable multi-cycle credit tracking, toggleable from Settings
**Dependencies:** UI Overhaul (Phase A foundation must be done first)

---

## 1. Feature Overview

### What It Is
Medical professionals often need to track credits against multiple overlapping requirements simultaneously:
- **State Medical License:** 50 credits over 2 years (2025-2026)
- **DEA Registration:** 20 credits over 3 years (2024-2026)
- **Hospital Privileges:** 25 credits annually (2026)
- **Board Certification:** 100 credits over 5 years (2022-2026)

Multi-cycle tracking lets users define any number of custom tracking cycles with their own credit requirements and deadlines.

### Key Design Decisions
1. **Toggleable** - Off by default. Enable from Settings → "Tracking Cycles"
2. **User-definable** - Users create their own cycles (name, required credits, start/end dates)
3. **Non-destructive** - The existing single-cycle "annual requirement" continues to work. Multi-cycle is additive.
4. **Credit assignment** - Each CME entry can count toward one or more cycles
5. **No data migration needed** - New tables, existing data untouched

---

## 2. User Experience Flow

### 2.1 Enabling Multi-Cycle (Settings)
1. User goes to Settings → "Tracking Cycles" section
2. Sees toggle: "Track Multiple Cycles" (off by default)
3. Taps toggle → shows explanation modal: "Track credits against multiple requirements like license renewals, board certifications, and hospital privileges. Your existing annual goal will continue to work alongside custom cycles."
4. Toggle on → "Manage Cycles" button appears
5. Taps "Manage Cycles" → navigates to Cycle Management screen

### 2.2 Cycle Management Screen (New)
- List of user-defined cycles with progress bars
- "+ Add Cycle" button
- Each cycle card shows: name, progress (X/Y credits), date range, status badge
- Tap to edit, swipe to delete (with confirmation)
- The user's existing "annual requirement" is shown as a special system cycle (non-deletable)

### 2.3 Add/Edit Cycle Screen (New)
Form fields:
- **Cycle Name** (required) - e.g., "State Medical License", "Hospital CME", "Board Certification"
- **Required Credits** (required) - numeric, e.g., 50
- **Start Date** (required) - date picker
- **End Date** (required) - date picker (must be after start date)
- **Category Filter** (optional) - restrict which CME categories count toward this cycle
- **Notes** (optional) - e.g., "Must include 10 hours of ethics"
- **Color** (optional) - pick an accent color for the progress indicator

### 2.4 Dashboard Integration
When multi-cycle is enabled:
- The main progress ring shows the **primary cycle** (user's annual requirement)
- Below the main progress card, a new "Cycles" section shows compact progress bars for each custom cycle
- Each mini-bar: cycle name, X/Y credits, colored progress bar, days remaining
- Tap any cycle → drill down to a filtered view of entries counting toward that cycle

### 2.5 Entry Assignment
When adding/editing a CME entry with multi-cycle enabled:
- After the existing category picker, show a "Count toward cycles" multi-select
- Checkboxes for each active cycle
- Default: all cycles checked (credit counts everywhere unless user restricts)
- This determines which cycles the entry's credits accumulate toward

### 2.6 History Filter
When multi-cycle is enabled:
- Add a cycle filter dropdown alongside the existing year filter
- "All Cycles" (default), then each named cycle
- Filtering by cycle shows only entries assigned to that cycle

---

## 3. Database Schema

### New Tables

```sql
-- Custom tracking cycles
CREATE TABLE tracking_cycles (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    required_credits REAL NOT NULL,
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    category_filter TEXT,          -- JSON array of category names, null = all
    color TEXT DEFAULT '#3B82F6',  -- Hex accent color
    notes TEXT,
    is_active INTEGER DEFAULT 1,  -- 0 = archived/completed
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
);

-- Junction table: which entries count toward which cycles
CREATE TABLE cycle_entries (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    cycle_id INTEGER NOT NULL,
    entry_id INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (cycle_id) REFERENCES tracking_cycles(id) ON DELETE CASCADE,
    FOREIGN KEY (entry_id) REFERENCES cme_entries(id) ON DELETE CASCADE,
    UNIQUE(cycle_id, entry_id)
);
```

### App Settings Addition
```sql
INSERT INTO app_settings (key, value) VALUES ('multi_cycle_enabled', 'false');
```

### Migration
- Schema version bump (current → current+1)
- CREATE TABLE tracking_cycles
- CREATE TABLE cycle_entries
- INSERT default setting
- No existing data affected

---

## 4. Data Layer

### New Database Operations
```typescript
// Cycle CRUD
createCycle(cycle: Omit<TrackingCycle, 'id'>): Promise<Result<number>>
updateCycle(id: number, cycle: Partial<TrackingCycle>): Promise<Result<void>>
deleteCycle(id: number): Promise<Result<void>>
getCycles(activeOnly?: boolean): Promise<Result<TrackingCycle[]>>
getCycleById(id: number): Promise<Result<TrackingCycle>>

// Cycle-Entry assignments
assignEntryToCycles(entryId: number, cycleIds: number[]): Promise<Result<void>>
removeEntryFromCycle(entryId: number, cycleId: number): Promise<Result<void>>
getEntriesForCycle(cycleId: number): Promise<Result<CMEEntry[]>>
getCyclesForEntry(entryId: number): Promise<Result<TrackingCycle[]>>
getCycleProgress(cycleId: number): Promise<Result<{ completed: number; required: number }>>
```

### New Types
```typescript
interface TrackingCycle {
  id: number;
  name: string;
  requiredCredits: number;
  startDate: string;      // ISO date
  endDate: string;        // ISO date
  categoryFilter?: string[]; // null = all categories
  color: string;          // hex color
  notes?: string;
  isActive: boolean;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface CycleProgress {
  cycle: TrackingCycle;
  completedCredits: number;
  percentage: number;
  daysRemaining: number;
  status: 'on_track' | 'behind' | 'completed' | 'overdue';
}
```

---

## 5. Context Layer

### Option A: Extend AppContext
Add to AppContext:
- `multiCycleEnabled: boolean`
- `cycles: TrackingCycle[]`
- `cycleProgress: CycleProgress[]`
- `refreshCycles(): Promise<void>`

### Option B: New CycleContext (Preferred)
Create `CycleContext` with:
- Isolated state management for cycles
- Only loaded when `multi_cycle_enabled` is true
- Wraps cycle DB operations
- Provides `useCycleContext()` hook

---

## 6. New Screens & Components

### New Screens
1. **CycleManagementScreen** - List/manage all cycles
2. **AddCycleScreen** - Create/edit a cycle (form)

### New Components
1. **CycleProgressBar** - Compact horizontal progress bar with label
2. **CycleSummaryCard** - Dashboard mini-card for each cycle
3. **CycleSelector** - Multi-select checkboxes for entry assignment
4. **CycleFilter** - Dropdown for history filtering

### Modified Screens
1. **DashboardScreen** - Add cycles summary section
2. **SettingsScreen** - Add "Tracking Cycles" toggle + management link
3. **AddCMEScreen** - Add cycle assignment multi-select
4. **CMEHistoryScreen** - Add cycle filter

---

## 7. Implementation Order

### Step 1: Database & Types
- Add TrackingCycle type to types/index.ts
- Add migration for new tables
- Add database operations

### Step 2: Context & Settings
- Create CycleContext
- Add multi_cycle_enabled setting
- Add Settings toggle UI

### Step 3: Cycle Management
- Build CycleManagementScreen
- Build AddCycleScreen
- Register in navigation

### Step 4: Dashboard Integration
- Build CycleProgressBar component
- Build CycleSummaryCard component
- Add cycles section to Dashboard

### Step 5: Entry Assignment
- Build CycleSelector component
- Integrate into AddCMEScreen
- Auto-assign new entries when cycles have no category filter

### Step 6: History Integration
- Build CycleFilter component
- Add to CMEHistoryScreen
- Filter entries by cycle

### Step 7: Polish
- Notifications for cycle deadlines
- Export includes cycle data
- Backup/restore includes cycles

---

## 8. UI/UX Considerations

### When Multi-Cycle is OFF (Default)
- App looks and works exactly as it does today
- No mention of cycles anywhere
- Single annual progress ring on dashboard

### When Multi-Cycle is ON
- Dashboard: main progress ring stays, new compact cycles section appears below
- AddCME form: new "Count toward" section at bottom (after category, before notes)
- History: new filter dropdown
- Settings: "Tracking Cycles" section with manage button

### Transition UX
- First enable: show brief tutorial/explanation
- Suggest creating first cycle based on existing licenses (pre-fill from license data)
- Allow disable at any time (cycles hidden but data preserved)

---

## 9. Edge Cases

1. **No cycles defined but feature enabled** → Show empty state with "Create your first cycle"
2. **Entry date outside all cycle ranges** → Entry not counted in any cycle (warn user)
3. **Cycle deleted with assigned entries** → CASCADE delete from cycle_entries, entries themselves preserved
4. **Category filter changes** → Existing assignments unchanged, only new auto-assignments affected
5. **Credits > required** → Show as 100%+ with "complete" badge
6. **Overlapping cycles** → Fully supported, same entry can count in multiple cycles
7. **Feature disabled after use** → Cycles hidden but data preserved in DB. Re-enable shows everything.
8. **Backup/restore** → Include tracking_cycles and cycle_entries tables

---

## 10. Files Affected

### New Files
- `src/contexts/CycleContext.tsx`
- `src/screens/cycles/CycleManagementScreen.tsx`
- `src/screens/cycles/AddCycleScreen.tsx`
- `src/components/cycles/CycleProgressBar.tsx`
- `src/components/cycles/CycleSummaryCard.tsx`
- `src/components/cycles/CycleSelector.tsx`
- `src/components/cycles/CycleFilter.tsx`

### Modified Files
- `src/services/database/schema.ts` (migration)
- `src/services/database/operations.ts` (new CRUD)
- `src/types/index.ts` (new types)
- `src/types/navigation.ts` (new screens)
- `src/navigation/MainTabNavigator.tsx` (register screens)
- `src/screens/dashboard/DashboardScreen.tsx` (cycles section)
- `src/screens/settings/SettingsScreen.tsx` (toggle + link)
- `src/screens/cme/AddCMEScreen.tsx` (cycle assignment)
- `src/screens/cme/CMEHistoryScreen.tsx` (cycle filter)
- `src/utils/dataExport.ts` (include cycle data)
- `src/utils/dataRestore.ts` (restore cycle data)
