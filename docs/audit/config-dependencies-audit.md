# CME Tracker - Configuration & Dependencies Audit Report

**Audit Date:** 2026-02-16
**App Version:** 3.1.0 (package.json) / 3.1.1 (app.json)
**Expo SDK:** 54.0.22
**React Native:** 0.81.5
**Platform:** Android (Live on Google Play Store)

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Version Mismatch Issues](#version-mismatch-issues)
3. [Expo SDK & React Native Version](#expo-sdk--react-native-version)
4. [Dependency Audit](#dependency-audit)
5. [Build Configuration (EAS)](#build-configuration-eas)
6. [App Configuration (app.json)](#app-configuration-appjson)
7. [TypeScript Configuration](#typescript-configuration)
8. [App Entry Point & Architecture](#app-entry-point--architecture)
9. [Performance Configuration](#performance-configuration)
10. [Security Concerns](#security-concerns)
11. [Play Store Compliance](#play-store-compliance)
12. [Theme & Design System Architecture](#theme--design-system-architecture)
13. [Scripts & Build Tooling](#scripts--build-tooling)
14. [Recommended Action Plan](#recommended-action-plan)

---

## Executive Summary

The CME Tracker app is built on Expo SDK 54 with React Native 0.81.5, which is the current stable Expo release. The app is generally well-configured for production, with several notable issues that range from critical security concerns to low-priority housekeeping items. The most urgent issues are: a missing `ErrorBoundary` wrapper in the root `App.tsx`, a service account key file that may not be gitignored, a version mismatch between `package.json` and `app.json`, and an unused dependency (`react-native-worklets`) adding to bundle size.

**Issue Count by Severity:**
- Critical: 3
- High: 7
- Medium: 9
- Low: 8

---

## Version Mismatch Issues

### [CRITICAL] CVE-001: Version Mismatch Between package.json and app.json

**Files:** `package.json` (line 3), `app.json` (line 7)

- `package.json` declares version `3.1.0`
- `app.json` declares version `3.1.1`

These should always be in sync. The `app.json` version is what gets submitted to the Play Store, while `package.json` is used by `APP_CONFIG.VERSION` in `src/constants/index.ts` (line 10). This means the version displayed in the app's settings screen may differ from the Play Store listing.

**Fix:** Synchronize both files to the same version. Consider using `expo.version` from `app.json` as the single source of truth, or use a build script to keep them in sync.

---

## Expo SDK & React Native Version

### [LOW] SDK-001: Expo SDK 54 is Current but SDK 55 Beta is Available

**File:** `package.json` (line 21)

- **Current:** Expo SDK 54.0.22 (latest stable: 54.0.33)
- **Available:** SDK 55 beta (React Native 0.83.1, React 19.2.0)

SDK 54 is the current stable release and is fully supported. However:
1. The installed version (54.0.22) is behind the latest patch (54.0.33). Patch updates typically contain bug fixes and should be applied.
2. SDK 54 is the **final release to include Legacy Architecture support**. The app already has `newArchEnabled: true`, so this is not a concern.

**Recommendation:** Update to `expo@54.0.33` for the latest bug fixes. No urgent need to move to SDK 55 beta.

```bash
npx expo install expo@latest
```

### [LOW] SDK-002: React and React Native at Latest for SDK 54

React 19.1.0 and React Native 0.81.5 are the correct versions for Expo SDK 54. No issues here.

---

## Dependency Audit

### [HIGH] DEP-001: Unused Dependency - `react-native-worklets`

**File:** `package.json` (line 46), `babel.config.js` (line 7)

`react-native-worklets` (v0.5.1) is listed as a dependency and its Babel plugin is configured, but **no source file in `src/` imports from it**. This package:
- Adds unnecessary native code to the build
- Increases bundle size
- Requires a Babel plugin that slows compilation
- May introduce compatibility issues during SDK upgrades

**Fix:** Remove the dependency and its Babel plugin:
```bash
npm uninstall react-native-worklets
```
Then remove `'react-native-worklets/plugin'` from `babel.config.js`.

### [MEDIUM] DEP-002: Unused Dependency - `expo-audio`

**File:** `package.json` (line 23)

`expo-audio` is only imported in `src/services/sound/SoundManager.ts`. Verify this feature is actually used in the production app. If sound is a minor feature, it adds unnecessary native module overhead.

**Action:** Verify usage. If sound is essential, keep it. If not, consider removing.

### [MEDIUM] DEP-003: `@react-native-community/slider` Minimal Usage

**File:** `package.json` (line 15)

Only imported in `src/screens/settings/SoundSettingsScreen.tsx`. If sound settings is a rarely-used feature, this native dependency adds weight. Consider if it could be replaced with a pure JS implementation.

### [MEDIUM] DEP-004: Navigation Stack Choice - `@react-navigation/stack` vs `@react-navigation/native-stack`

**File:** `package.json` (line 19)

The app uses `@react-navigation/stack` (JS-based stack navigator) which is used across 19 files. The native stack navigator (`@react-navigation/native-stack`) provides better performance by using native navigation primitives. However, migration would be a significant effort given the widespread usage.

**Recommendation:** For new navigators, prefer `@react-navigation/native-stack`. Consider gradual migration for existing navigators.

### [LOW] DEP-005: Missing Linting & Formatting Dependencies

**File:** `package.json` devDependencies (lines 48-52)

The project only has 3 dev dependencies:
- `@babel/core`
- `@types/react`
- `typescript`

Missing common development tooling:
- No ESLint configuration
- No Prettier configuration
- No testing framework (Jest, React Native Testing Library)
- No `@types/react-native` (though this is typically provided by Expo)

**Recommendation:** Add at minimum ESLint and Prettier for code quality enforcement, and Jest for testing.

### [LOW] DEP-006: Missing `@react-navigation/native` Type Definitions

No `@types/react-navigation` or explicit type packages for navigation. This is generally handled by the packages themselves, but verify TypeScript autocompletion works correctly.

### [MEDIUM] DEP-007: `expo-camera` Plugin Without Proper Configuration

**File:** `app.json` (line 61)

`expo-camera` is listed as a plugin but without configuration options. For Play Store compliance, the camera permission rationale should be included in the plugin configuration for Android, not just iOS `infoPlist`.

### [LOW] DEP-008: `@react-native-picker/picker` Usage

Used in only 2 files (`AddCMEScreen.tsx` and `ModernDatePicker.tsx`). This is a reasonable usage level for a native picker component, but note that Expo recommends `expo-picker` or community alternatives.

---

## Build Configuration (EAS)

### [CRITICAL] EAS-001: Service Account Key File Not Gitignored

**File:** `eas.json` (line 48), `.gitignore`

The `eas.json` references `./play-store-service-account.json` for Android submission, but `.gitignore` does **not** include this file pattern. If this file is committed to version control, it would expose Google Play Store service account credentials.

**Fix:** Add to `.gitignore` immediately:
```
# Service account keys
play-store-service-account.json
*.json.bak
```

Verify the file has not already been committed:
```bash
git log --all --full-history -- play-store-service-account.json
```

### [HIGH] EAS-002: iOS Submit Configuration Has Placeholder Values

**File:** `eas.json` (lines 53-56)

The iOS submission config contains placeholder values:
- `appleId: "your-apple-id@example.com"`
- `ascAppId: "1234567890"`
- `appleTeamId: "ABCDEFGHIJ"`

While the app is currently Android-only, these placeholder values should either be removed or replaced with real values. Leaving them can cause confusion and accidental submission failures.

**Fix:** Remove the iOS submit section or populate with real values when ready for iOS launch.

### [MEDIUM] EAS-003: `appVersionSource` Set to `remote`

**File:** `eas.json` (line 3)

The `appVersionSource: "remote"` setting means version tracking is managed by EAS servers. This is fine for automated builds, but combined with the version mismatch in CVE-001, it could lead to confusion about which version is canonical.

### [HIGH] EAS-004: Missing `android.enableProguard` in Build Properties

**File:** `app.json` (lines 63-72)

The `expo-build-properties` plugin does not enable ProGuard/R8 for release builds. Enabling ProGuard provides:
- Code shrinking (smaller APK)
- Code obfuscation (harder to reverse-engineer)
- Resource shrinking

**Fix:** Add ProGuard configuration:
```json
["expo-build-properties", {
  "android": {
    "compileSdkVersion": 35,
    "targetSdkVersion": 35,
    "buildToolsVersion": "35.0.0",
    "enableProguard": true,
    "enableEdgeToEdge": true
  }
}]
```

### [LOW] EAS-005: No EAS Update Configuration

The project does not configure EAS Update (over-the-air updates). For a live Play Store app, OTA updates allow shipping JS-only bug fixes without going through Play Store review.

**Recommendation:** Consider adding EAS Update for faster bug fix deployment:
```json
{
  "updates": {
    "url": "https://u.expo.dev/04009717-ff8e-4534-a8e0-ab7f0868f861"
  },
  "runtimeVersion": {
    "policy": "sdkVersion"
  }
}
```

---

## App Configuration (app.json)

### [HIGH] APP-001: Deprecated Storage Permissions for Android 13+

**File:** `app.json` (lines 38-39)

The app declares `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` permissions. These permissions are deprecated on Android 13 (API 33) and above. Since the app targets SDK 35, these permissions have **no effect** on Android 13+ devices and will show as unused in the Play Store console.

For Android 13+, you should use:
- `READ_MEDIA_IMAGES` (for image access)
- `READ_MEDIA_VIDEO` (for video access)
- `MANAGE_EXTERNAL_STORAGE` (for broad file access, requires justification)

However, since the app uses `expo-file-system` and `expo-image-picker` which handle their own scoped storage, these permissions may not be needed at all. Expo manages these internally.

**Fix:** Remove the deprecated permissions. If specific media access is needed, add the Android 13+ equivalents:
```json
"permissions": [
  "android.permission.CAMERA",
  "android.permission.WAKE_LOCK",
  "android.permission.VIBRATE",
  "android.permission.RECEIVE_BOOT_COMPLETED"
]
```

### [HIGH] APP-002: Blocking `INTERNET` Permission Has Side Effects

**File:** `app.json` (lines 45-49)

The app blocks `INTERNET`, `ACCESS_NETWORK_STATE`, and `ACCESS_WIFI_STATE` permissions. While this aligns with the offline-first privacy approach, there are implications:

1. **EAS Update will not work** if you add it later (requires INTERNET)
2. **Expo error reporting** will not function
3. **expo-notifications** may not work for scheduled notifications on some devices that use Google Play Services
4. Some libraries may crash silently when attempting network operations

**Recommendation:** This is intentional per the app's privacy policy but should be documented as a known constraint. If EAS Update is ever needed, INTERNET must be unblocked.

### [MEDIUM] APP-003: Missing `splash.image` Adaptive Spec

**File:** `app.json` (lines 12-16)

The splash screen uses `resizeMode: "contain"` with a white background. For Android 12+, the system splash screen (SplashScreen API) expects an adaptive icon format. Consider adding `android.splash` configuration for the new splash screen API.

### [MEDIUM] APP-004: `assetBundlePatterns` Set to `**/*`

**File:** `app.json` (line 18)

Bundling all assets (`**/*`) includes everything in the project directory. This can accidentally bundle unnecessary files (scripts, docs, test data) into the production binary, increasing app size.

**Fix:** Be specific about asset directories:
```json
"assetBundlePatterns": [
  "assets/**/*"
]
```

### [MEDIUM] APP-005: Missing Android Adaptive Icon Monochrome Layer

**File:** `app.json` (lines 33-36)

The adaptive icon configuration lacks a `monochromeImage` property. Android 13+ supports themed/monochrome icons which appear on devices with themed icon support. Without this, the app icon may look inconsistent on devices using material themed icons.

**Fix:**
```json
"adaptiveIcon": {
  "foregroundImage": "./assets/logo.png",
  "monochromeImage": "./assets/logo-monochrome.png",
  "backgroundColor": "#ffffff"
}
```

---

## TypeScript Configuration

### [HIGH] TS-001: Minimal TypeScript Configuration

**File:** `tsconfig.json`

The entire tsconfig is:
```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "jsx": "react-jsx"
  }
}
```

While `strict: true` is good, the configuration is missing several recommended options:

```json
{
  "extends": "expo/tsconfig.base",
  "compilerOptions": {
    "strict": true,
    "jsx": "react-jsx",
    "noUncheckedIndexedAccess": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "forceConsistentCasingInFileNames": true,
    "exactOptionalPropertyTypes": true,
    "baseUrl": ".",
    "paths": {
      "@/*": ["src/*"],
      "@components/*": ["src/components/*"],
      "@screens/*": ["src/screens/*"],
      "@services/*": ["src/services/*"],
      "@utils/*": ["src/utils/*"],
      "@hooks/*": ["src/hooks/*"],
      "@constants/*": ["src/constants/*"],
      "@types/*": ["src/types/*"]
    }
  }
}
```

The path aliases would significantly improve import readability across the 30+ files that currently use deep relative imports like `../../constants/theme`.

### [MEDIUM] TS-002: Loose Typing in Navigation Types

**File:** `src/types/navigation.ts` (line 39)

```typescript
AddLicense: { editLicense?: any } | undefined;
```

Using `any` for `editLicense` defeats TypeScript's type safety. This should use the `LicenseRenewal` type defined in `src/types/index.ts`.

**Fix:**
```typescript
AddLicense: { editLicense?: LicenseRenewal } | undefined;
```

---

## App Entry Point & Architecture

### [CRITICAL] ARCH-001: No ErrorBoundary Wrapping the Root App Component

**File:** `App.tsx`

The `App.tsx` component renders the entire application tree without an `ErrorBoundary` wrapper:

```tsx
export default function App() {
  return (
    <SafeAreaProvider>
      <OnboardingProvider>
        <AppProvider>
          <StatusBar style="auto" />
          <AppNavigator />
          <OfflineIndicator />
        </AppProvider>
      </OnboardingProvider>
    </SafeAreaProvider>
  );
}
```

The `ErrorBoundary` component exists at `src/components/common/ErrorBoundary.tsx` but is only used inside `DashboardScreen.tsx`. If any context provider (`OnboardingProvider`, `AppProvider`) or the navigation container throws an unhandled error, the app will crash to a white/black screen with no recovery mechanism.

**Fix:**
```tsx
import { ErrorBoundary } from './src/components/common/ErrorBoundary';

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider>
        <OnboardingProvider>
          <AppProvider>
            <StatusBar style="auto" />
            <AppNavigator />
            <OfflineIndicator />
          </AppProvider>
        </OnboardingProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
```

### [HIGH] ARCH-002: Missing `GestureHandlerRootView` Wrapper

**File:** `App.tsx`

The app uses `react-native-gesture-handler` (v2.28.0) but does not wrap the app with `<GestureHandlerRootView>`. This is required for gesture-based navigation (stack navigator swipe-back) and any gesture-based interactions to work correctly on the New Architecture.

From the [React Navigation docs](https://reactnavigation.org/docs/getting-started/), `GestureHandlerRootView` must wrap the entire app.

**Fix:**
```tsx
import { GestureHandlerRootView } from 'react-native-gesture-handler';

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <SafeAreaProvider>
          ...
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
```

### [MEDIUM] ARCH-003: `OfflineIndicator` Component Returns Null

**File:** `src/components/common/OfflineIndicator.tsx`

The `OfflineIndicator` component renders nothing (`return null`), yet it is still imported and rendered in `App.tsx`. This is dead code that should be removed to reduce confusion.

**Fix:** Remove the import and usage from `App.tsx`, and delete the component file if no longer needed.

### [MEDIUM] ARCH-004: Phantom Theme Import in `index.ts`

**File:** `index.ts` (line 4)

```typescript
import './src/constants/theme';
```

This import is marked as "CRITICAL" to ensure the theme is initialized before components load. However, `src/constants/theme.ts` exports a plain object (`const theme = { ... }`), which does not have side effects that require eager initialization. This import is unnecessary and adds confusion.

**Fix:** Remove the import from `index.ts`. The theme is already imported on-demand by each component that needs it.

### [MEDIUM] ARCH-005: Dual Theme System Creates Confusion

**Files:** `src/constants/theme.ts`, `src/theme/tokens.ts`, `src/theme/index.tsx`

The app has two parallel theme systems:
1. **Legacy theme** (`src/constants/theme.ts`) - Used by 30+ component files, provides a deeply nested object with `theme.colors.gray[600]` accessor pattern
2. **New token system** (`src/theme/tokens.ts`) - Provides flat tokens with `getColor('gray600')` accessor pattern

The legacy theme file is marked `// LEGACY: ... MIGRATE TO NEW THEME SYSTEM` but is still the primary system used across the codebase. The `color-migration.js` script exists but the migration is incomplete.

**Recommendation:** Either complete the migration to the token system or commit to the legacy theme and remove the dual system. Having both increases maintenance burden and cognitive load.

---

## Performance Configuration

### [HIGH] PERF-001: New Architecture Enabled - Verify Compatibility

**File:** `app.json` (line 10)

```json
"newArchEnabled": true
```

New Architecture (Fabric + TurboModules) is enabled. While this is the future direction, ensure all native modules are compatible. Key packages to verify:
- `@react-native-community/datetimepicker` - Verify Fabric support
- `@react-native-community/slider` - Verify Fabric support
- `@react-native-picker/picker` - Verify Fabric support
- `react-native-svg` - Generally has Fabric support

If any of these lack Fabric support, they will use the compatibility layer which may cause performance regressions.

### [MEDIUM] PERF-002: No Bundle Analyzer Configuration

There is no way to analyze the JavaScript bundle size. For a production app, knowing your bundle composition is critical.

**Recommendation:** Add `npx expo-bundle-analyzer` to the build process or as a script.

### [LOW] PERF-003: Console Statements in Production

**File:** Multiple files across `src/` (88 occurrences in 20 files)

There are 88 instances of `console.log`, `console.warn`, `console.error`, or `__DEV__` checks across the codebase. While many are guarded by `__DEV__`, the `remove-debug-code.js` script suggests some unguarded console statements may persist.

The `remove-debug-code.js` script exists but does not appear to be run as part of the build process (not in `package.json` scripts).

**Fix:** Add a pre-build script:
```json
"scripts": {
  "prebuild:android": "node scripts/remove-debug-code.js",
  "build:android": "npx eas-cli build --platform android --profile production"
}
```

Or better, rely on Babel's `transform-remove-console` plugin for production builds.

---

## Security Concerns

### [HIGH] SEC-001: Hardcoded EAS Project ID

**File:** `app.json` (lines 77-79)

```json
"extra": {
  "eas": {
    "projectId": "04009717-ff8e-4534-a8e0-ab7f0868f861"
  }
}
```

The EAS project ID is committed in `app.json`. While this is standard practice for Expo projects, it should be verified that no other sensitive keys (API keys, signing keys) are exposed elsewhere.

### [MEDIUM] SEC-002: No `.env` File Pattern in `.gitignore`

**File:** `.gitignore`

While `.env*.local` is gitignored, the base `.env` file pattern is not. If a `.env` file is ever added, it could be accidentally committed.

**Fix:** Add to `.gitignore`:
```
.env
.env.*
!.env.example
```

### [MEDIUM] SEC-003: `remove-debug-code.js` Removes TODO Comments

**File:** `scripts/remove-debug-code.js` (lines 33-38)

The script removes all TODO comments except those containing "PRODUCTION". This could inadvertently remove important development context. TODO removal should be a conscious decision, not automated.

---

## Play Store Compliance

### [HIGH] PS-001: Target SDK 35 Meets Current Requirements

**File:** `app.json` (line 69)

The app targets Android SDK 35 (Android 15), which meets the current Google Play requirement (API 35 required for new apps and updates as of August 31, 2025). This is properly configured.

**Status:** Compliant.

### [MEDIUM] PS-002: Missing Privacy Policy URL in app.json

**File:** `app.json`

There is no `privacyPolicyUrl` field in `app.json`. While the privacy screen exists in the onboarding flow, the Play Store requires a privacy policy URL that is accessible outside the app. Consider embedding the URL in the app configuration.

### [MEDIUM] PS-003: Missing Data Safety Section Considerations

The app blocks internet access and stores all data locally, which is excellent for privacy. However, the Play Store Data Safety form requires you to declare:
- What data is collected (CME entries, certificates, license info)
- Whether data is stored locally only
- Whether data can be exported

Ensure the Data Safety form accurately reflects the offline-only architecture.

### [LOW] PS-004: `versionCode` is 4, Appears Low

**File:** `app.json` (line 32)

The `versionCode` is 4, but with `autoIncrement: true` in `eas.json`, this should be automatically managed. Verify that the actual versionCode submitted to Play Store is higher than the last published version.

### [LOW] PS-005: Missing `android.intentFilters` for Deep Linking

If the app ever needs to support deep links (e.g., opening certificate files), `intentFilters` should be configured. Not critical for current functionality.

---

## Theme & Design System Architecture

### [MEDIUM] THEME-001: HSL Color Values May Have Compatibility Issues

**File:** `src/theme/tokens.ts`

Colors are defined using CSS HSL syntax without commas:
```typescript
primary: 'hsl(212 100% 40%)',
```

React Native supports HSL colors, but the space-separated syntax (CSS Level 4) may not be universally supported across all React Native rendering paths. The traditional comma-separated format `hsl(212, 100%, 40%)` has broader compatibility.

**Recommendation:** Test thoroughly on older Android versions. Consider using hex values or comma-separated HSL for maximum compatibility.

### [LOW] THEME-002: Hardcoded Colors in AppNavigator

**File:** `src/navigation/AppNavigator.tsx` (lines 53-73)

The `AppNavigator` loading screen has hardcoded hex colors with comments referencing theme values:
```typescript
backgroundColor: '#FAFBFC', // theme.colors.background - hardcoded to avoid load-time issues
```

This creates a maintenance burden as theme changes will not propagate to this screen.

### [LOW] THEME-003: Mixed Color Systems in Legacy Theme

**File:** `src/constants/theme.ts` (lines 46-56)

The legacy theme mixes HSL token references with hardcoded hex values:
```typescript
background: '#FAFBFC',  // hardcoded hex
surface: '#FFFFFF',     // hardcoded hex
purple: '#8B5CF6',      // hardcoded hex
```

These should use the token system for consistency.

---

## Scripts & Build Tooling

### [LOW] SCRIPT-001: Color Migration Script Has Stale Output

**File:** `scripts/colors-unknown.txt`

Contains a reference to `/mnt/c/cmetracker/...` (WSL path), indicating the script was run from WSL. The script output is outdated and references only `#000` in a file that may no longer exist in that form.

### [LOW] SCRIPT-002: No Pre-commit Hooks or CI/CD Configuration

There are no pre-commit hooks (husky, lint-staged) or CI/CD configuration files. For a production Play Store app, automated checks before commits and a CI pipeline would prevent regressions.

---

## Recommended Action Plan

### Immediate (Before Next Release)

| Priority | Issue | Action |
|----------|-------|--------|
| CRITICAL | CVE-001 | Sync `package.json` and `app.json` versions |
| CRITICAL | EAS-001 | Add `play-store-service-account.json` to `.gitignore` |
| CRITICAL | ARCH-001 | Wrap root `App.tsx` with `ErrorBoundary` |
| HIGH | ARCH-002 | Add `GestureHandlerRootView` wrapper to `App.tsx` |
| HIGH | DEP-001 | Remove unused `react-native-worklets` dependency |
| HIGH | APP-001 | Remove deprecated `READ/WRITE_EXTERNAL_STORAGE` permissions |

### Short-term (Next Sprint)

| Priority | Issue | Action |
|----------|-------|--------|
| HIGH | EAS-002 | Remove or fix iOS submit placeholder values |
| HIGH | EAS-004 | Enable ProGuard for production builds |
| HIGH | TS-001 | Enhance `tsconfig.json` with stricter options and path aliases |
| MEDIUM | ARCH-003 | Remove dead `OfflineIndicator` component |
| MEDIUM | ARCH-004 | Remove unnecessary theme import from `index.ts` |
| MEDIUM | APP-004 | Restrict `assetBundlePatterns` to `assets/**/*` |

### Medium-term (Next Month)

| Priority | Issue | Action |
|----------|-------|--------|
| HIGH | PERF-001 | Verify all native modules support New Architecture |
| MEDIUM | TS-002 | Replace `any` type in `AddLicense` navigation params |
| MEDIUM | DEP-004 | Evaluate migration to `@react-navigation/native-stack` |
| MEDIUM | ARCH-005 | Resolve dual theme system - complete token migration or commit to legacy |
| MEDIUM | APP-005 | Add monochrome adaptive icon layer |
| MEDIUM | THEME-001 | Verify HSL compatibility or switch to comma-separated format |

### Long-term (Next Quarter)

| Priority | Issue | Action |
|----------|-------|--------|
| LOW | DEP-005 | Add ESLint, Prettier, and Jest to dev dependencies |
| LOW | SDK-001 | Update Expo SDK to latest patch, evaluate SDK 55 when stable |
| LOW | EAS-005 | Evaluate EAS Update for OTA bug fixes (requires unblocking INTERNET) |
| LOW | SCRIPT-002 | Set up CI/CD pipeline and pre-commit hooks |
| LOW | PERF-003 | Automate console statement removal in build pipeline |

---

## References

- [Expo SDK 54 Changelog](https://expo.dev/changelog/sdk-54)
- [Expo SDK 55 Beta Announcement](https://expo.dev/changelog/sdk-55-beta)
- [Google Play Target API Level Requirements](https://support.google.com/googleplay/android-developer/answer/11926878)
- [Meet Google Play's target API level requirement](https://developer.android.com/google/play/requirements/target-sdk)
- [Expo SDK Upgrade Walkthrough](https://docs.expo.dev/workflow/upgrading-expo-sdk-walkthrough/)
- [expo npm versions](https://www.npmjs.com/package/expo?activeTab=versions)
