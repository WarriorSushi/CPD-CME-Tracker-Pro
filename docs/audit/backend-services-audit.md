# CME Tracker Backend Services Audit Report

**Date:** 2026-02-16
**Scope:** Database layer, services, contexts (state management), data export, notifications, sound, thumbnails, backup/restore
**App Status:** Live on Google Play Store -- migration safety is paramount

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Database Schema & Migrations](#database-schema--migrations)
3. [Database Singleton & Operations](#database-singleton--operations)
4. [DatabaseUtils & AsyncMutex](#databaseutils--asyncmutex)
5. [Data Export (CSV, JSON, Reports)](#data-export)
6. [PDF Generator](#pdf-generator)
7. [ZIP Backup Service](#zip-backup-service)
8. [Data Integrity Service](#data-integrity-service)
9. [Notification System](#notification-system)
10. [OCR Service](#ocr-service)
11. [Thumbnail Service](#thumbnail-service)
12. [Document Edge Detection](#document-edge-detection)
13. [Sound System](#sound-system)
14. [Contexts (State Management)](#contexts)
15. [Cross-Cutting Concerns](#cross-cutting-concerns)
16. [Prioritized Fix List](#prioritized-fix-list)

---

## Executive Summary

The codebase is reasonably well-structured with good patterns (singleton DB, mutex for write serialization, retry logic, audit trails). However, there are several **critical** and **high** severity issues that could cause data loss or corruption for production users, particularly around database migration safety and the schema version comparison bug. The most urgent items are:

1. **CRITICAL:** Schema version comparison uses string comparison (`>=`) instead of numeric, causing migrations to silently skip.
2. **CRITICAL:** `updateUser` and `updateEntry` use truthy checks (`if (userData.profession)`) which silently drops falsy-but-valid values like `0` or empty strings being set intentionally.
3. **HIGH:** `resetAllData` closes the DB via `resetDatabaseForAppReset()` after running queries on the same connection, then the connection handle is stale for any subsequent callers who already held a reference.
4. **HIGH:** Notification listener subscriptions are never cleaned up (memory leak).
5. **HIGH:** Retry logic in contexts uses stale closure over `retryCount` state, causing retries to potentially repeat at the same delay.

---

## Database Schema & Migrations

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\database\schema.ts`

### CRITICAL: String-Based Schema Version Comparison

**Severity: CRITICAL**

On line 31, the code compares schema versions as strings:

```typescript
if (tableExists && currentVersion >= latestVersion) {
```

`currentVersion` is a string (`schemaVersion?.value || '0'`) and `latestVersion` is the string `'2'`. This works for single-digit versions but will **silently break** when version reaches `'10'` or higher because `'9' >= '10'` evaluates to `true` in JavaScript string comparison (comparing character codes). This means **future migrations would be skipped entirely**, silently corrupting the upgrade path.

**Fix:**
```typescript
const currentVersionNum = parseInt(currentVersion, 10) || 0;
const latestVersionNum = parseInt(latestVersion, 10);

if (tableExists && currentVersionNum >= latestVersionNum) {
  return;
}
```

Apply the same fix to line 257:
```typescript
if (currentVersionNum < latestVersionNum) {
```

### HIGH: No Transaction Wrapper Around Migration

**Severity: HIGH**

The `createTables` function performs many `ALTER TABLE` and `CREATE TABLE` statements without wrapping them in a transaction. If the app crashes or is killed mid-migration, the database can end up in a partially-migrated state with no way to recover. The `schema_version` may or may not have been updated, leaving users in a broken state.

**Fix:** Wrap the entire `createTables` body in `runInTransaction` from `DatabaseUtils.ts`. Also consider using `PRAGMA user_version` as the single source of truth (it already exists via `getDatabaseVersion`) instead of maintaining a parallel `schema_version` in `app_settings`.

### MEDIUM: Dual Version Tracking Is Confusing

**Severity: MEDIUM**

The code tracks schema version in two places:
- `PRAGMA user_version` (used by `setupDatabase` / `migrateDatabase`)
- `app_settings.schema_version` (used by `createTables`)

These can drift apart. `setupDatabase` calls `migrateDatabase` based on `PRAGMA user_version`, then calls `ensureTablesExist` which calls `createTables` which checks `app_settings.schema_version`. If only one is updated, migrations can run twice or be skipped.

**Fix:** Use a single versioning mechanism. `PRAGMA user_version` is the standard SQLite approach and should be the sole source of truth. Remove the `schema_version` from `app_settings` or make it purely informational.

### MEDIUM: `ALTER TABLE users ADD COLUMN requirement_period INTEGER NOT NULL DEFAULT 1`

**Severity: MEDIUM**

In `migrateDatabase` (line 291), the migration adds `requirement_period` with `NOT NULL DEFAULT 1`. SQLite allows adding NOT NULL columns with defaults via ALTER TABLE, but only if a default value is provided. This works, but if there are ever pre-existing rows with explicit NULLs in other columns and the app logic depends on `requirement_period` being present, the migration could fail silently on older SQLite versions.

**Fix:** Use `INTEGER DEFAULT 1` (without NOT NULL) to be safe, since the rest of the schema uses nullable patterns.

### LOW: Missing `audit_trail` Table in Schema

**Severity: LOW**

`AuditTrailService` is referenced extensively but its table creation is not visible in `schema.ts`. If the audit trail uses its own initialization, it should be documented. If it relies on `app_settings` or AsyncStorage, the dependency should be explicit.

---

## Database Singleton & Operations

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\database\singleton.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\database\operations.ts`

### HIGH: `resetAllData` Corrupts Database State

**Severity: HIGH**

In `settingsOperations.resetAllData` (operations.ts, line 961), the function:
1. Gets a DB handle via `getDatabase()`
2. Deletes all data within a transaction
3. Sets `PRAGMA user_version = 0`
4. Calls `resetDatabaseForAppReset()` which closes the DB and sets `db = null`

After step 4, any code that still holds the `db` reference from step 1 (or any concurrent operation) will be using a closed handle, causing Android NPEs. The mutex protects against concurrent writes, but read operations (`getEntryById`, `getTotalCredits`, `getEntriesInDateRange`, `getTotalCreditsInRange`) **do not use the mutex** and can run concurrently.

**Fix:** Either:
- Make all read operations also go through the mutex (currently some do, some do not -- inconsistency), OR
- Do not close the DB during reset; instead, just delete data and let the singleton continue with the same open handle.

### HIGH: Inconsistent Mutex Usage Across Operations

**Severity: HIGH**

Some operations use `dbMutex`:
- `userOperations.getCurrentUser` -- uses `runDatabaseRead`
- `userOperations.updateUser` -- uses `runDatabaseWrite`
- `cmeOperations.getAllEntries` -- uses `runDatabaseRead`
- `cmeOperations.addEntry` -- uses `runDatabaseWrite`
- `settingsOperations.setSetting` -- uses `runDatabaseWrite`

Others bypass it entirely:
- `cmeOperations.getEntryById` -- **no mutex**
- `cmeOperations.getTotalCredits` -- **no mutex**
- `cmeOperations.getEntriesInDateRange` -- **no mutex**
- `cmeOperations.getTotalCreditsInRange` -- **no mutex**
- `certificateOperations.getAllCertificates` -- **no mutex**
- `certificateOperations.addCertificate` -- **no mutex**
- `certificateOperations.deleteCertificate` -- **no mutex**
- `licenseOperations.getAllLicenses` -- **no mutex**
- `licenseOperations.addLicense` -- **no mutex**
- `licenseOperations.updateLicense` -- **no mutex**
- `settingsOperations.getSetting` -- **no mutex**

This inconsistency means:
- Concurrent reads/writes on certificates and licenses have no serialization
- If the DB handle becomes stale (during reset), unprotected operations will crash

**Fix:** Either protect all operations with the mutex (accepting the performance cost of serialized reads) or remove the mutex from reads (since SQLite supports concurrent reads with WAL mode). The current inconsistency is the worst of both worlds.

### MEDIUM: `updateUser` Silently Drops Falsy Values

**Severity: MEDIUM**

In `updateUser` (operations.ts line 201), the code uses:
```typescript
if (userData.profession) {
```

This check is truthy, meaning if a user wants to set `annualRequirement` to `0` (line 210: `if (userData.annualRequirement)`), or clear their `profession` to an empty string, the update is silently skipped. The same issue exists in `updateEntry` and `updateLicense`.

**Fix:** Use explicit `undefined` checks:
```typescript
if (userData.profession !== undefined) {
if (userData.annualRequirement !== undefined) {
```

### MEDIUM: `setSetting` Creates a Conflicting Table Schema

**Severity: MEDIUM**

In `settingsOperations.setSetting` (line 934), there is a defensive `CREATE TABLE IF NOT EXISTS app_settings` with `key TEXT PRIMARY KEY`, but the main schema in `schema.ts` creates the same table with `id INTEGER PRIMARY KEY AUTOINCREMENT` and `key TEXT UNIQUE NOT NULL`. If `setSetting` runs before `createTables`, the table will have a different schema than expected, causing potential issues with the `id` column and `INSERT OR IGNORE` in `createTables`.

**Fix:** Remove the defensive table creation from `setSetting`. The table should always exist after `setupDatabase` runs. If it does not, that is a bigger problem that should be surfaced as an error, not silently papered over.

### LOW: Non-Blocking Health Check Can Report Stale Status

**Severity: LOW**

In `singleton.ts` line 28, the health check is non-blocking (`testDatabaseHealthSafe(db).then(...)`) which means the function returns immediately even if the DB is unhealthy. The next call within the TTL window will assume the DB is healthy because `lastHealthOkAt` was not updated (the check is still running asynchronously). This is acceptable for performance but should be documented.

---

## DatabaseUtils & AsyncMutex

**File:** `C:\coding\cmetracker\app\cme-tracker\src\utils\DatabaseUtils.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\utils\AsyncMutex.ts`

### MEDIUM: `reject` Variable Is Never Called in AsyncMutex

**Severity: MEDIUM**

In `AsyncMutex.runExclusive` (line 22-23), `reject` is declared but never used. The `finally` block always calls `resolve!()`, even when the operation throws. This is actually **correct behavior** for a mutex (the lock should release on error so the next operation can proceed), but the unused `reject` variable is dead code that adds confusion.

**Fix:** Remove the `reject` declaration:
```typescript
let resolve: (value: void | PromiseLike<void>) => void;

this.mutex = new Promise<void>((res) => {
  resolve = res;
});
```

### MEDIUM: All DB Reads Are Serialized (Performance Bottleneck)

**Severity: MEDIUM**

`DatabaseMutex` serializes ALL database operations (reads, writes, init, cleanup) through a single queue. SQLite with WAL mode supports concurrent reads. Serializing reads unnecessarily limits throughput, especially during initial app load when user data, CME entries, certificates, and licenses are all loaded.

**Fix:** Consider using separate read/write locks, or enable WAL mode (`PRAGMA journal_mode=WAL`) and only serialize writes. Currently WAL mode is not explicitly enabled.

### LOW: Magic Timeouts in DatabaseUtils

**Severity: LOW**

`waitForPendingOperations` has a 100ms delay, `forceCleanupHandles` has a 200ms delay, and `deleteDatabaseSafe` has a 300ms delay. These are arbitrary and may not be sufficient on slow devices or excessive on fast ones.

**Fix:** Document why these values were chosen, or use exponential backoff with a maximum wait time instead.

---

## Data Export

**File:** `C:\coding\cmetracker\app\cme-tracker\src\utils\dataExport.ts`

### HIGH: CSV Export Does Not Escape Commas in Category Field

**Severity: HIGH**

In `exportCMEToCSV` (line 43), the `category` field is inserted without quoting:
```typescript
const category = entry.category;
```

If a category contains a comma (e.g., "Surgery, General"), the CSV output will be malformed. The same issue affects `dateAttended` and `creditsEarned` fields, though those are less likely to contain commas.

**Fix:**
```typescript
const category = `"${(entry.category || '').replace(/"/g, '""')}"`;
const dateAttended = `"${entry.dateAttended}"`;
```

### MEDIUM: Export Files Are Never Cleaned Up

**Severity: MEDIUM**

Every export operation (`exportCMEToCSV`, `exportLicensesToCSV`, `generateSummaryReport`, `createBackup`, etc.) creates files in `Paths.document` with timestamp-based names but never deletes them afterward. Over time, this accumulates stale export files on the user's device.

**Fix:** Delete the temporary file after sharing completes, or implement periodic cleanup:
```typescript
// After sharing
try {
  await FileSystem.deleteAsync(file.uri, { idempotent: true });
} catch (e) { /* ignore cleanup errors */ }
```

### MEDIUM: `file.write()` May Not Flush to Disk

**Severity: MEDIUM**

The new `expo-file-system` `File` API used in exports (`file.write(csvContent, { encoding: 'utf8' })`) is called synchronously without awaiting. If the write is asynchronous internally, the file may not be fully written before `Sharing.shareAsync` reads it.

**Fix:** Verify that `file.write()` is synchronous in the new API, or `await` it if it returns a Promise.

### LOW: `generateRecommendations` Uses `any` Types

**Severity: LOW**

The function signature uses `any` for `badgeStats` and `integrityResult` parameters (line 504). This bypasses TypeScript's type safety.

**Fix:** Import and use the proper types (`BadgeStatistics`, `IntegrityCheckResult`).

---

## PDF Generator

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\pdfGenerator.ts`

### HIGH: HTML Injection Vulnerability in PDF Generation

**Severity: HIGH**

User-controlled data (entry titles, provider names, notes, license numbers, user profile name) is interpolated directly into HTML templates without escaping:

```typescript
<td><strong>${entry.title}</strong></td>
<td>${entry.provider}</td>
```

If a user enters a title like `<script>alert('xss')</script>` or `<img src=x onerror=alert(1)>`, this HTML will be rendered by the PDF engine. While this is a local-only app (no remote data), it could still cause PDF rendering issues or unexpected behavior.

**Fix:** Create an `escapeHtml` utility:
```typescript
function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}
```

Apply it to all user-controlled interpolations.

### LOW: Generated PDF File Is Not Cleaned Up

**Severity: LOW**

`Print.printToFileAsync` creates a temp file, but it is never deleted after sharing.

---

## ZIP Backup Service

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\zipBackupService.ts`

### HIGH: ZIP Validation Is Insufficient for Restore

**Severity: HIGH**

`isValidBackupFile` for ZIP files (line 286-288) simply checks the file extension:
```typescript
if (fileName.endsWith('.zip')) {
  return { isValid: true, type: 'zip', message: 'Valid ZIP backup (certificates included)' };
}
```

This does not actually validate that the ZIP contains a valid `backup.json` or that the structure is correct. A user could select any random `.zip` file and the app would report it as valid.

**Fix:** Actually open and inspect the ZIP:
```typescript
if (fileName.endsWith('.zip')) {
  const zipContent = await FileSystem.readAsStringAsync(fileUri, {
    encoding: FileSystem.EncodingType.Base64,
  });
  const zip = await JSZip.loadAsync(zipContent, { base64: true });
  const hasBackupJson = zip.file('backup.json') !== null;
  if (hasBackupJson) {
    return { isValid: true, type: 'zip', message: 'Valid ZIP backup' };
  }
  return { isValid: false, type: 'zip', message: 'ZIP does not contain backup.json' };
}
```

### MEDIUM: No Backup Schema Version Validation on Restore

**Severity: MEDIUM**

`extractZipBackup` parses `backup.json` but does not validate:
- Whether the backup version is compatible with the current app version
- Whether required fields exist in `cmeEntries`, `licenses`, etc.
- Whether the data types match expectations

A backup from a future version or a manually edited file could inject invalid data.

**Fix:** Add version compatibility checking and basic schema validation before returning the parsed data.

### MEDIUM: Large Backups Could Cause OOM

**Severity: MEDIUM**

The ZIP service reads entire certificate files as base64 strings into memory and then adds them to the ZIP. For a user with many large certificates, this could exceed available memory on low-end Android devices.

**Fix:** Consider processing certificates in smaller batches or using streaming if JSZip supports it.

---

## Data Integrity Service

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\DataIntegrityService.ts`

### MEDIUM: N+1 Query Problem in Certificate Validation

**Severity: MEDIUM**

`validateCertificates` (line 137) loops through all certificates and calls `databaseOperations.cme.getEntryById(cert.cmeEntryId)` for each one. For 100 certificates, this is 100 individual database queries.

**Fix:** Fetch all CME entry IDs in a single query and check against a Set:
```typescript
const allEntryIds = new Set(
  (await databaseOperations.cme.getAllEntries()).data?.map(e => e.id) || []
);
for (const cert of certificates) {
  if (cert.cmeEntryId && !allEntryIds.has(cert.cmeEntryId)) {
    result.warnings.push(`Certificate ${cert.id}: Orphaned`);
    result.stats.orphanedCertificates++;
  }
}
```

### LOW: `autoFixIssues` Sets Negative Credits to 0 Without Confirmation

**Severity: LOW**

The auto-fix silently sets negative credits to 0. While the destructive orphan-certificate cleanup is correctly commented out, setting credits to 0 could still surprise users who entered data incorrectly and expected to fix it themselves.

**Fix:** Log these changes to the audit trail and consider requiring user confirmation.

### LOW: Certificate File Existence Not Checked

**Severity: LOW**

The integrity check validates that `filePath` is not empty but does not check if the file actually exists on disk. Certificates could reference deleted files.

**Fix:** Add a `FileSystem.getInfoAsync(cert.filePath)` check.

---

## Notification System

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\notifications\NotificationService.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\notifications\NotificationScheduler.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\notifications\NotificationStorage.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\notifications\NotificationPermissions.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\notifications\NotificationTypes.ts`

### HIGH: Notification Listeners Are Never Removed (Memory Leak)

**Severity: HIGH**

In `NotificationService.setupNotificationHandlers()` (line 103-134), two listeners are added:
```typescript
Notifications.addNotificationReceivedListener(notification => { ... });
Notifications.addNotificationResponseReceivedListener(response => { ... });
```

These subscriptions are never removed. If `initialize()` is called multiple times (e.g., due to hot reload or error recovery), duplicate listeners accumulate. Each listener holds a closure over `this`, preventing garbage collection.

**Fix:** Store the subscription objects and remove them during cleanup:
```typescript
private static receivedSubscription: any;
private static responseSubscription: any;

private static setupNotificationHandlers(): void {
  // Remove existing listeners first
  this.receivedSubscription?.remove();
  this.responseSubscription?.remove();

  this.receivedSubscription = Notifications.addNotificationReceivedListener(...);
  this.responseSubscription = Notifications.addNotificationResponseReceivedListener(...);
}
```

### MEDIUM: Notification Action Handlers Are Stubs

**Severity: MEDIUM**

All notification action handlers (lines 116-133) are empty stubs (`break;` with comments like `// Navigate to dashboard`). Users who tap notification actions will see no response.

**Fix:** Implement navigation handling, or at minimum, open the app to the relevant screen. Consider using a navigation ref pattern to trigger navigation from outside React components.

### MEDIUM: `refreshAllNotifications` Cancels Everything Then Re-Schedules

**Severity: MEDIUM**

Every refresh (line 261) cancels **all** scheduled notifications and re-creates them. On Android, this can cause brief gaps where notifications are missing if the app crashes between cancel and re-schedule. It also causes unnecessary churn on the OS notification scheduler.

**Fix:** Implement differential updates -- only cancel/reschedule notifications that actually changed.

### LOW: `isRefreshing` Flag Is Not Truly Atomic

**Severity: LOW**

The `isRefreshing` guard in `refreshAllNotifications` (line 238) is not truly safe against concurrent calls because JavaScript's single-threaded nature means the check-and-set is not atomic with respect to async operations. However, since JS is single-threaded, this is effectively safe in practice. The `try...finally` properly resets the flag.

### LOW: `ScheduledNotification.data` Is Typed as `any`

**Severity: LOW**

In `NotificationTypes.ts` line 15, `data: any` should use the `NotificationData` interface for type safety.

---

## OCR Service

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\ocrService.ts`

### LOW: Dead Code

**Severity: LOW**

The entire `OCRService` class is effectively dead code. The `extractText` method throws immediately, and all the private parsing methods are unreachable. The comment says "not implemented in Expo 54."

**Fix:** Either remove the dead code or gate it behind a feature flag. Keeping it adds maintenance burden and confusion. If the parsing logic is intended for future use, move it to a separate utility file.

---

## Thumbnail Service

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\thumbnailService.ts`

### MEDIUM: PDF Thumbnail Uses Invalid Base64 Data URI

**Severity: MEDIUM**

`generatePDFThumbnail` (line 102) tries to resize a 1x1 transparent PNG base64 data URI using `manipulateAsync`. The `expo-image-manipulator` may not support data URIs as input on all platforms, which would cause the thumbnail generation to fail silently.

**Fix:** Use a bundled placeholder PNG asset from the `assets/` directory instead of an inline data URI.

### LOW: Missing Path Separator

**Severity: LOW**

On lines 37, 99, 168: `${thumbnailsDir}${thumbnailFileName}` and `${thumbnailsDir}${file}` -- if `FILE_PATHS.THUMBNAILS` does not end with `/`, the path will be malformed (e.g., `thumbnailsthumb_123.jpg`).

**Fix:** Ensure path construction uses proper separators:
```typescript
const thumbnailPath = `${thumbnailsDir}/${thumbnailFileName}`;
```

Or ensure `FILE_PATHS.THUMBNAILS` always ends with `/`.

### LOW: `(fileInfo as any).size` Type Casting

**Severity: LOW**

Lines 68 and 129 use `(fileInfo as any).size` to access the file size. The `expo-file-system` info result type should include `size` when `exists` is true. This is a type workaround that could break if the API changes.

---

## Document Edge Detection

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\documentEdgeDetection.ts`

### MEDIUM: Uses Wrong Import for ImageManipulator

**Severity: MEDIUM**

Line 2 imports `ImageManipulator` from `expo-image-manipulator`, but the thumbnail service imports `manipulateAsync` from the same package. The APIs are different:
- `ImageManipulator.manipulateAsync(...)` (class-based)
- `manipulateAsync(...)` (function-based)

If the Expo SDK version changed the API, one of these patterns may be incorrect. Both should use the same import pattern for consistency.

**Fix:** Standardize on the function-based import or verify both work with the current Expo SDK version.

### LOW: Hardcoded Confidence Value

**Severity: LOW**

`processImageForDocumentDetection` returns `confidence: 0.85` regardless of actual detection quality. This could mislead users into thinking edge detection is working well when it is actually just resizing.

---

## Sound System

**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\sound\SoundManager.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\sound\SoundManagerFallback.ts`
**File:** `C:\coding\cmetracker\app\cme-tracker\src\services\sound\SoundGenerator.ts`

### MEDIUM: SoundManager Constructor Calls Async Without Awaiting

**Severity: MEDIUM**

The `SoundManager` constructor (line 36) calls `this.loadSettings()` which is async, but the constructor cannot await it. This means `this.isEnabled` and `this.globalVolume` may still be at their default values when `play()` is first called.

**Fix:** Move initialization to an explicit `async init()` method called from `SoundProvider.useEffect`, or accept that the first few sound calls may use default settings.

### LOW: SoundGenerator.ts Is Pure Configuration (No Runtime Code)

**Severity: LOW**

`SoundGenerator.ts` exports only configuration objects and instruction text. It is not used at runtime. It could be moved to a `docs/` or `scripts/` directory.

### LOW: Duplicate SoundType Definition

**Severity: LOW**

`SoundType` is defined identically in both `SoundManager.ts` and `SoundManagerFallback.ts`. Changes to one must be manually synchronized to the other.

**Fix:** Extract `SoundType` to a shared types file.

---

## Contexts

### AppContext.tsx

**File:** `C:\coding\cmetracker\app\cme-tracker\src\contexts\AppContext.tsx`

### HIGH: `refreshCMEData` References Stale `user` via Closure

**Severity: HIGH**

`refreshCMEData` (line 266) uses `user` from the component state, but the `useCallback` dependency array (line 369) is `[clearError]` -- it does not include `user`. This means `refreshCMEData` captures the initial `user` value (null) and never updates. The code works around this by also calling `getUserCached()` inside the function, but this is fragile.

The comment says "Remove user dependency to prevent unnecessary re-runs" -- this optimization breaks correctness. If the user changes their cycle dates, `refreshCMEData` will use stale dates until the function reference is recreated.

**Fix:** Include `user` in the dependency array, or redesign to always read user data from the cache inside the callback.

### MEDIUM: Retry Logic Uses Stale retryCount

**Severity: MEDIUM**

In `refreshCertificates` (AppContext line 427):
```typescript
if (certsRetryCount < MAX_RETRIES) {
  setTimeout(() => {
    setCertsRetryCount(prev => prev + 1);
    refreshCertificates();
  }, 1000 * (certsRetryCount + 1));
}
```

The `certsRetryCount` in the `setTimeout` callback captures the value at the time the callback was created, not when it executes. Since `setCertsRetryCount` is async (batched by React), the callback may use a stale count. The same issue exists in `LicenseContext` and `CertificateContext`.

**Fix:** Use a ref to track retry count, or use the functional updater to compute the delay inside the timeout.

### MEDIUM: `useBatchedStateUpdates` Delays State Updates

**Severity: MEDIUM**

The `useBatchedStateUpdates` hook (line 36) uses `setTimeout(..., 0)` to batch updates. In React 18, `setState` calls are already automatically batched. The additional `setTimeout` actually **delays** updates to the next macrotask, which can cause UI flickering or stale data being rendered for one frame.

**Fix:** Remove `useBatchedStateUpdates` and rely on React 18's automatic batching. If manual batching is needed, use `React.unstable_batchedUpdates` or `flushSync`.

### LOW: Missing `calculateProgress` Dependency

**Severity: LOW**

The `useEffect` on line 687:
```typescript
useEffect(() => {
  if (user && !isLoadingCME) {
    const progress = calculateProgress(user, totalCredits);
    setCurrentYearProgress(progress);
  }
}, [user, totalCredits, isLoadingCME]);
```

`calculateProgress` is not in the dependency array. Since it is wrapped in `useCallback` with empty deps, it is stable and this is safe, but ESLint would flag it.

### CMEContext.tsx

**File:** `C:\coding\cmetracker\app\cme-tracker\src\contexts\CMEContext.tsx`

### MEDIUM: `currentYearProgress` Calculated From Recent Entries Only

**Severity: MEDIUM**

`CMEContext.currentYearProgress` (line 52) is computed from `recentCMEEntries` (last 10 entries). But total credits should include ALL entries for the current year, not just the most recent 10. If a user has 15 entries, the progress will be based only on the last 10.

This is different from `AppContext.tsx` which separately fetches `getTotalCreditsInRange` for the accurate total. If both contexts are used, consumers get inconsistent progress data.

**Fix:** Fetch total credits separately via `getTotalCreditsInRange` or `getTotalCredits` instead of summing `recentCMEEntries`.

### LicenseContext.tsx

**File:** `C:\coding\cmetracker\app\cme-tracker\src\contexts\LicenseContext.tsx`

### MEDIUM: Infinite Retry Loop Risk

**Severity: MEDIUM**

The `refreshLicenses` function has `retryCount` as a dependency in `useCallback` (line 72). When retry logic increments `retryCount`, it triggers `refreshLicenses` to be recreated. The `useEffect` on line 184 depends on `refreshLicenses`, which means the effect re-runs, calling `refreshLicenses` again. If the DB is persistently broken, this creates a rapid retry loop.

**Fix:** Remove `refreshLicenses` from the `useEffect` dependency array (use `// eslint-disable-next-line` like in `CertificateContext`), or use a ref-based retry mechanism that does not trigger re-renders.

### SoundContext.tsx

**File:** `C:\coding\cmetracker\app\cme-tracker\src\contexts\SoundContext.tsx`

### MEDIUM: `isEnabled` and `globalVolume` Are Not Reactive

**Severity: MEDIUM**

`contextValue.isEnabled` (line 86) calls `soundManager.isAudioEnabled()` at render time, but if the user toggles sound off, the context value does not update because there is no state to trigger a re-render. Consumers of `useSoundContext()` will see stale `isEnabled` / `globalVolume` values.

**Fix:** Add `useState` hooks for `isEnabled` and `globalVolume` and update them in `setEnabled` / `setGlobalVolume`.

### OnboardingContext.tsx

**File:** `C:\coding\cmetracker\app\cme-tracker\src\contexts\OnboardingContext.tsx`

### MEDIUM: `completeOnboarding` Sets State Even on DB Failure

**Severity: MEDIUM**

On lines 67-70 and 76-80, if the database fails to persist `onboarding_completed = true`, the code sets `isOnboardingComplete = true` anyway. This means the user can proceed past onboarding, but on next app restart, they will be sent back to onboarding (because the DB still has `false`).

This is intentional (the comment says "Fallback: Set the state anyway and let the user continue"), but it creates a confusing UX where onboarding reappears after restart.

**Fix:** Consider showing an error toast/alert instead, or implement a retry mechanism specifically for this critical state transition.

### UserContext.tsx

**File:** `C:\coding\cmetracker\app\cme-tracker\src\contexts\UserContext.tsx`

This context is clean and well-implemented. The use of `getCachedUserSync` for immediate UI and async refresh is a good pattern.

No significant issues found.

---

## Cross-Cutting Concerns

### MEDIUM: No Data Encryption at Rest

**Severity: MEDIUM**

The CLAUDE.md requirements specify "Local data encryption at rest" and "Secure certificate file storage." However, the SQLite database is stored unencrypted, and certificate files are stored as plain files in the document directory. Anyone with physical access to the device (or a rooted device) can read all data.

**Fix:** Consider using `expo-secure-store` for sensitive fields (license numbers, personal data), or use SQLCipher for full database encryption. Certificate files could be stored in an encrypted container.

### MEDIUM: No Input Sanitization for SQL

**Severity: MEDIUM**

While the code uses parameterized queries (which prevents SQL injection), there is no input validation/sanitization for string lengths. A malicious or buggy import could insert extremely long strings into `title`, `provider`, or `notes` fields, potentially causing performance issues or crashes in the UI.

**Fix:** Add max-length validation in the database operations layer:
```typescript
if (entry.title.length > 500) {
  return { success: false, error: 'Title is too long (max 500 characters)' };
}
```

### LOW: `__DEV__` Guard on Error Logging

**Severity: LOW**

Many error handlers use `__DEV__ && console.error(...)`, which means errors are completely silent in production builds. While this reduces log noise, it also means production debugging is impossible. Consider using a structured logging service or at minimum logging critical errors (database failures, data corruption) even in production.

### LOW: No WAL Mode

**Severity: LOW**

The database does not explicitly enable WAL mode (`PRAGMA journal_mode=WAL`). WAL mode improves concurrent read performance and reduces lock contention on Android. Since the code already has the mutex infrastructure, adding WAL would allow safe concurrent reads.

**Fix:** Add to `initializeDatabase`:
```typescript
await db.execAsync('PRAGMA journal_mode=WAL;');
```

---

## Prioritized Fix List

### CRITICAL (Fix Before Next Release)

| # | Issue | File | Line(s) |
|---|-------|------|---------|
| 1 | String-based schema version comparison will break at version 10+ | schema.ts | 31, 257 |
| 2 | `updateUser`/`updateEntry`/`updateLicense` use truthy checks, silently dropping falsy values | operations.ts | 201, 210, 214, 482, 490, 823, 835 |

### HIGH (Fix Soon)

| # | Issue | File | Line(s) |
|---|-------|------|---------|
| 3 | `resetAllData` closes DB while operations may be in flight | operations.ts | 961-1001 |
| 4 | Inconsistent mutex usage -- some operations unprotected | operations.ts | Various |
| 5 | Notification listeners never removed (memory leak) | NotificationService.ts | 103-134 |
| 6 | CSV export does not escape commas in category field | dataExport.ts | 43 |
| 7 | HTML injection in PDF generation | pdfGenerator.ts | Various |
| 8 | ZIP validation accepts any `.zip` file as valid backup | zipBackupService.ts | 286-288 |
| 9 | `refreshCMEData` captures stale `user` closure | AppContext.tsx | 266, 369 |

### MEDIUM (Plan for Next Sprint)

| # | Issue | File | Line(s) |
|---|-------|------|---------|
| 10 | Dual version tracking (PRAGMA vs app_settings) | schema.ts | Throughout |
| 11 | No transaction around migrations | schema.ts | 16-268 |
| 12 | `setSetting` creates conflicting table schema | operations.ts | 934 |
| 13 | N+1 queries in certificate validation | DataIntegrityService.ts | 140-149 |
| 14 | Notification actions are stubs | NotificationService.ts | 116-133 |
| 15 | Cancel-all-then-reschedule notification refresh | NotificationService.ts | 261 |
| 16 | PDF thumbnail uses inline data URI | thumbnailService.ts | 102 |
| 17 | Missing path separators in thumbnail paths | thumbnailService.ts | 37, 99, 168 |
| 18 | SoundManager constructor async issue | SoundManager.ts | 36 |
| 19 | Export files never cleaned up | dataExport.ts | Various |
| 20 | `CMEContext.currentYearProgress` only uses last 10 entries | CMEContext.tsx | 52-104 |
| 21 | `LicenseContext` infinite retry loop risk | LicenseContext.tsx | 44-72, 184-186 |
| 22 | `SoundContext` isEnabled/globalVolume not reactive | SoundContext.tsx | 86-87 |
| 23 | `useBatchedStateUpdates` delays React 18 auto-batching | AppContext.tsx | 36-59 |
| 24 | No data encryption at rest | Cross-cutting | -- |
| 25 | No backup version compatibility validation | zipBackupService.ts | 351 |
| 26 | `ImageManipulator` import inconsistency | documentEdgeDetection.ts | 2 |

### LOW (Backlog)

| # | Issue | File | Line(s) |
|---|-------|------|---------|
| 27 | Unused `reject` in AsyncMutex | AsyncMutex.ts | 22-23 |
| 28 | Magic timeout values in DatabaseUtils | DatabaseUtils.ts | 87, 108, 144 |
| 29 | `ScheduledNotification.data` typed as `any` | NotificationTypes.ts | 15 |
| 30 | Dead OCR code | ocrService.ts | Entire file |
| 31 | `SoundType` duplicated across files | SoundManager.ts, SoundManagerFallback.ts | -- |
| 32 | `__DEV__` guard suppresses production error logging | Cross-cutting | Various |
| 33 | No WAL mode enabled | schema.ts | -- |
| 34 | `generateRecommendations` uses `any` types | dataExport.ts | 504 |
| 35 | Hardcoded edge detection confidence | documentEdgeDetection.ts | 64 |
| 36 | SoundGenerator.ts should be in docs/ | SoundGenerator.ts | -- |
| 37 | Certificate file existence not verified in integrity check | DataIntegrityService.ts | 137 |
| 38 | Non-blocking health check may report stale status | singleton.ts | 28 |
| 39 | Missing audit_trail table in schema.ts | schema.ts | -- |

---

## Summary Statistics

- **Critical:** 2 issues
- **High:** 7 issues
- **Medium:** 17 issues
- **Low:** 13 issues
- **Total:** 39 issues

The two critical issues should be addressed before any app update is pushed to the Play Store, as they directly impact data integrity for existing users. The high-priority items should follow shortly thereafter, particularly the notification memory leak and CSV data corruption risk.
