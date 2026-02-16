# Navigation & Onboarding Audit Report

**Date:** 2026-02-16
**Scope:** Onboarding flow, navigation architecture, hooks, and utilities
**Auditor:** Code Audit (Automated)

---

## Executive Summary

The onboarding flow and navigation system are functional but contain several critical bugs, design inconsistencies, and UX issues that will confuse users and cause crashes under specific conditions. The most severe issues are: a navigation loop in PrivacyScreen, unreachable onboarding screens (Country, Features, Privacy), inconsistent progress indicators, and missing error feedback for database save failures.

---

## 1. CRITICAL BUGS

### 1.1 PrivacyScreen navigates to Profession, creating a loop
**Severity: Critical**
**File:** `src/screens/onboarding/PrivacyScreen.tsx`, line 19

```typescript
const handleContinue = () => {
    navigation.navigate('Profession');
};
```

The Privacy screen's "I Understand - Let's Begin" button navigates backward to the Profession screen instead of forward. This creates a navigation loop. If FeaturesScreen -> PrivacyScreen were reachable, pressing continue would send the user back into the middle of onboarding forever.

**Fix:** Change to `navigation.navigate('Profession')` to the correct next screen (likely `SetupComplete` or wherever the user should land after privacy acknowledgment), or remove PrivacyScreen entirely since it is currently unreachable.

---

### 1.2 CountryScreen navigates to CreditSystem, skipping Profession's save
**Severity: Critical**
**File:** `src/screens/onboarding/CountryScreen.tsx`, line 60

```typescript
const handleContinue = () => {
    if (selectedCountry) {
      navigation.navigate('CreditSystem');
    }
};
```

The CountryScreen is defined in the navigation types and OnboardingNavigator param list, but is never navigated to from any screen. The ProfessionScreen navigates directly to CreditSystem. This means:
- Country is never saved to the database
- The CountryScreen is dead code

More importantly, CountryScreen does not persist the selected country to the database at all -- there is no `userOperations.updateUser()` call. Even if it were reachable, the selection would be lost.

**Fix:** Either integrate CountryScreen into the flow (after Profession, before CreditSystem) and add database persistence, or remove it from the codebase entirely.

---

### 1.3 FeaturesScreen and PrivacyScreen are unreachable dead code
**Severity: Critical**
**File:** `src/navigation/OnboardingNavigator.tsx`

The OnboardingNavigator registers screens: Welcome -> Profession -> CreditSystem -> AnnualTarget -> CycleStartDate -> LicenseSetup -> SetupComplete.

But the navigation types define additional screens: Features, Privacy, Country. These screens exist in the codebase but are **never navigated to** from any reachable screen. They are completely orphaned.

The actual flow is:
```
Welcome -> Profession -> CreditSystem -> AnnualTarget -> CycleStartDate -> SetupComplete
```

LicenseSetup is also registered in the navigator but is only reachable from CycleStartDate if code were changed -- currently CycleStartDate navigates directly to SetupComplete (line 164).

**Fix:** Either remove the dead screens or wire them into the flow. If they are intentionally deferred, remove them from the navigator to avoid confusion.

---

### 1.4 LicenseSetupScreen is registered but unreachable
**Severity: High**
**File:** `src/screens/onboarding/CycleStartDateScreen.tsx`, line 164

CycleStartDateScreen navigates directly to `SetupComplete`:
```typescript
navigation.navigate('SetupComplete');
```

It never navigates to `LicenseSetup`, even though LicenseSetupScreen is registered in the OnboardingNavigator and has a fully functional UI with a floating license modal. The license sync question UI (`askAboutLicenseSync`, `licenseSyncSelected`) in CycleStartDateScreen computes state but never renders any visible UI for it -- the sync card animation references exist but there is no JSX rendering the sync question.

**Fix:** Either add navigation to LicenseSetup from CycleStartDateScreen, or render the license sync question UI in CycleStartDateScreen and then route accordingly.

---

## 2. HIGH SEVERITY ISSUES

### 2.1 No user-visible error feedback on database save failures
**Severity: High**
**Files:** `ProfessionScreen.tsx`, `CreditSystemScreen.tsx`, `AnnualTargetScreen.tsx`, `CycleStartDateScreen.tsx`

All onboarding screens that save data to the database only log errors to the console in development mode:
```typescript
__DEV__ && console.error('Failed to save name:', result.error);
```

In production, if the database write fails, the user sees no feedback -- the button simply stops loading and nothing happens. The user is stuck with no indication of what went wrong.

**Fix:** Add `Alert.alert()` calls for failure cases so users know something went wrong and can retry, similar to how `SetupCompleteScreen` handles errors.

---

### 2.2 Inconsistent progress indicators across screens
**Severity: High**
**Files:** Multiple onboarding screens

The progress indicator shows different step counts across screens:

| Screen | currentStep | totalSteps | showTitle |
|--------|------------|------------|-----------|
| ProfessionScreen | 1 | 5 | false |
| CountryScreen (dead) | 2 | 6 | default |
| CreditSystemScreen | 2 | 5 | default |
| AnnualTargetScreen | 3 | 5 | false |
| CycleStartDateScreen | 4 | 5 | default |
| LicenseSetupScreen (dead) | 5 | 6 | default |

The total steps switches between 5 and 6 depending on which screens are included. The `showTitle` prop is inconsistently provided. This means if a user somehow reached all screens, the progress bar would appear to jump around.

**Fix:** Standardize all progress indicators to use the same `totalSteps` value. Since the actual reachable flow is 5 screens (Profession through CycleStartDate + SetupComplete), use `totalSteps={5}` consistently and add `showTitle={false}` uniformly.

---

### 2.3 PremiumButton awaits sound before calling onPress, blocking navigation
**Severity: High**
**File:** `src/components/common/OnboardingComponents.tsx`, lines 90-106

```typescript
const handlePress = useCallback(async () => {
    if (!canInteract) return;
    try {
      await playSoundForVariant(); // Blocks until sound plays
    } catch (error) { ... }
    try {
      await Promise.resolve(onPress());
    } catch (error) { ... }
}, ...);
```

The button `await`s the sound playback before executing `onPress`. If sound loading fails or takes a long time, navigation is delayed. While there is error handling, the `await` on the sound means the user perceives a lag between tap and navigation.

**Fix:** Fire sound playback without awaiting it. Change to:
```typescript
playSoundForVariant().catch(() => {}); // fire and forget
onPress();
```

---

### 2.4 Gesture navigation disabled globally in onboarding
**Severity: High**
**File:** `src/navigation/OnboardingNavigator.tsx`, line 23

```typescript
gestureEnabled: false,
```

Swipe-back gestures are disabled for ALL onboarding screens. While this prevents users from accidentally swiping back, it also removes a natural navigation pattern. Users who tap the "Back" button can go back, but swipe-to-go-back is blocked. On iOS this is especially jarring as users expect edge swipe navigation.

**Fix:** Enable gestures but keep them disabled only on the Welcome screen (where there is nothing to go back to) and SetupComplete (to prevent accidental exit). For intermediate screens, swipe-back is a natural and expected interaction.

---

### 2.5 CountryScreen uses different component library than other screens
**Severity: High**
**File:** `src/screens/onboarding/CountryScreen.tsx`

CountryScreen uses `Button`, `Card`, `Input` from the standard component library, while all other onboarding screens use `PremiumButton`, `PremiumCard`, and `AnimatedGradientBackground` from `OnboardingComponents`. CountryScreen also uses `theme.colors.background` directly instead of the animated gradient. This creates a visually jarring inconsistency if the screen were ever reachable.

Similarly, `LicenseSetupScreen`, `FeaturesScreen`, and `PrivacyScreen` all use the old `Button`, `Card` components rather than the Premium variants used in the active flow.

**Fix:** Standardize all onboarding screens to use the same component library (PremiumButton, PremiumCard, AnimatedGradientBackground).

---

### 2.6 FloatingLicenseModal: handleAddLicenses has stale closure dependency
**Severity: High**
**File:** `src/screens/onboarding/LicenseSetupScreen.tsx`, line 29

```typescript
const handleAddLicenses = useCallback(() => {
    setTimeout(() => {
      setShowLicenseForm(true);
    }, 100);
}, [showLicenseForm]); // showLicenseForm is a dependency but never read
```

The `useCallback` lists `showLicenseForm` as a dependency, but the callback never reads `showLicenseForm`. This causes unnecessary re-creation of the callback whenever `showLicenseForm` changes. The `setTimeout` wrapping the state update is a code smell suggesting a race condition was being worked around.

**Fix:** Remove `showLicenseForm` from the dependency array and remove the unnecessary `setTimeout`.

---

## 3. MEDIUM SEVERITY ISSUES

### 3.1 Animated.Value shadow workaround is fragile
**Severity: Medium**
**Files:** All onboarding screens, `useDashboardAnimations.ts`

Every screen uses this pattern to avoid gray rectangle flash:
```typescript
setTimeout(() => {
    shadow1Anim.setValue(1);
}, 100);
```

Then attempts to use the value with `Number()` conversion:
```typescript
shadowOpacity: Number(shadow1Anim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.08] })),
```

The `Number()` call on `Animated.Value.interpolate()` returns `NaN` because `interpolate()` returns an `Animated.AnimatedInterpolation`, not a number. This means the `shadowOpacity` style is always `NaN`, which React Native treats as 0. The shadows are never actually applied through this mechanism. The cards only have shadows because the base `PremiumCard` styles include `shadowOpacity: 0.08` and `elevation: 4`.

**Fix:** Either remove the shadow animation mechanism entirely (since it does not work) or use `Animated.View` style with proper animated values that don't require `Number()` conversion.

---

### 3.2 Dimensions.get('window') called at module level
**Severity: Medium**
**Files:** `OnboardingComponents.tsx` (line 19), `MainTabNavigator.tsx` (line 14)

```typescript
const { width, height } = Dimensions.get('window');
```

Module-level `Dimensions.get()` captures the screen size at import time. If the device orientation changes or on foldable devices, these values become stale. The `useResponsiveLayout` hook correctly handles this with a listener, but these module-level constants bypass it.

**Fix:** Move dimension reads inside components or use the `useResponsiveLayout` hook.

---

### 3.3 FloatingLicenseModal uses Dimensions.get inside render
**Severity: Medium**
**File:** `src/components/onboarding/FloatingLicenseModal.tsx`, line 113

```typescript
if (!visible) {
    return null;
}
const { width: screenWidth, height: screenHeight } = Dimensions.get('window');
```

The dimensions are read after an early return, so they only update when the modal becomes visible. If the device rotates while the modal is closed, the next open will use correct dimensions. However, if the device rotates while the modal is open, the modal will not resize. Additionally, the modal calculates position manually instead of using React Native's built-in centering, making it fragile.

**Fix:** Use `useWindowDimensions()` hook at the top of the component (before any returns) for reactive dimension updates, or use flexbox centering instead of manual positioning.

---

### 3.4 AnimatedGradientBackground runs infinite loops without cleanup
**Severity: Medium**
**File:** `src/components/common/OnboardingComponents.tsx`, line 248

```typescript
Animated.loop(
    Animated.parallel([...])
).start();
```

The `Animated.loop()` is started but never stopped. The `useEffect` has no return cleanup function. While React Native generally handles this when the component unmounts, it is best practice to stop the animation explicitly to prevent potential memory leaks, especially on lower-end devices.

Similarly, `useDashboardAnimations.ts` line 97 starts a loop animation with `useNativeDriver: false` that never gets cleaned up.

**Fix:** Store the animation reference and call `.stop()` in the cleanup function:
```typescript
useEffect(() => {
    const animation = Animated.loop(...);
    animation.start();
    return () => animation.stop();
}, []);
```

---

### 3.5 CycleStartDateScreen: askAboutLicenseSync state changes but renders nothing
**Severity: Medium**
**File:** `src/screens/onboarding/CycleStartDateScreen.tsx`

Lines 32-33 declare state for license sync:
```typescript
const [askAboutLicenseSync, setAskAboutLicenseSync] = useState(false);
const [licenseSyncSelected, setLicenseSyncSelected] = useState<boolean | null>(null);
```

And handlers at lines 176-182:
```typescript
const handleLicenseSyncYes = () => { setLicenseSyncSelected(true); };
const handleLicenseSyncNo = () => { setLicenseSyncSelected(false); };
```

But there is no JSX that renders a license sync question UI. The `syncCardAnim` is animated (lines 128-140) but never applied to any visible component. This is dead code that consumes state updates and animation resources for nothing.

**Fix:** Either implement the license sync UI or remove all related state, handlers, and animations.

---

### 3.6 useNavigationSounds creates a timeout that may not be cleared
**Severity: Medium**
**File:** `src/hooks/useNavigationSounds.ts`, lines 30-39

```typescript
const unsubscribe = navigation.addListener('state' as any, (e) => {
    const navigationTimeout = setTimeout(() => {
        if (enabled) { playNavigation(); }
    }, 50);
    return () => clearTimeout(navigationTimeout);
});
```

The `return () => clearTimeout(...)` inside the event listener callback has no effect. React Navigation event listeners do not use the return value as a cleanup. Each navigation event creates a new timeout that is never cleared. If navigation events fire rapidly, sounds will pile up.

**Fix:** Track the timeout externally and clear it on the next event:
```typescript
let lastTimeout: NodeJS.Timeout;
const unsubscribe = navigation.addListener('state' as any, () => {
    clearTimeout(lastTimeout);
    lastTimeout = setTimeout(() => { ... }, 50);
});
return () => { unsubscribe(); clearTimeout(lastTimeout); };
```

---

### 3.7 WelcomeScreen: App name says "Professional Tracker" not "CME Tracker"
**Severity: Medium**
**File:** `src/screens/onboarding/WelcomeScreen.tsx`, line 122

```typescript
<Text style={styles.appName}>Professional Tracker</Text>
```

The app name displayed to users does not match the project name ("CME Tracker" or "CPD & CME Tracker" as used in SetupCompleteScreen). This will confuse users who download "CME Tracker" from the Play Store but see "Professional Tracker" on the welcome screen.

**Fix:** Use a consistent app name across all screens.

---

### 3.8 NavigationContainer key forces full remount on onboarding completion
**Severity: Medium**
**File:** `src/navigation/AppNavigator.tsx`, lines 37-40

```typescript
const navigationKey = isOnboardingComplete ? 'main' : 'onboarding';
return (
    <NavigationContainer key={navigationKey}>
```

Changing the `key` prop forces React to unmount and remount the entire `NavigationContainer`. This causes a full navigation tree teardown and rebuild, which can produce a brief flash or blank screen. While the comment says this is intentional, the user experience of completing onboarding involves a jarring full-screen flash.

**Fix:** Consider using `navigation.reset()` or `CommonActions.reset()` instead of re-keying the NavigationContainer, or add a crossfade animation to mask the transition.

---

### 3.9 CMENavigator: AddCME screen is duplicated
**Severity: Medium**
**Files:** `src/navigation/CMENavigator.tsx`, `src/navigation/MainTabNavigator.tsx`

AddCME screen is registered in both the CMENavigator (as a child stack screen) and the MainTabNavigator (as a top-level modal). This means there are two different ways to navigate to AddCME, each with different transition animations and potentially different navigation states. If navigated to via the CME tab stack, the tab bar remains visible; if via the main stack, it slides up as a modal hiding the tab bar.

**Fix:** Use a single registration point for AddCME. If it should always be a modal, remove it from CMENavigator and only use the MainTabNavigator registration.

---

## 4. LOW SEVERITY ISSUES

### 4.1 Onboarding is 5+ screens -- may cause drop-off
**Severity: Low (UX)**

The current reachable flow is: Welcome -> Profession (name entry) -> CreditSystem -> AnnualTarget -> CycleStartDate -> SetupComplete. That is 6 screens, and CycleStartDate + AnnualTarget each require multiple selections. For a first-time user, this is a lot of setup before seeing the app.

**Recommendation:** Consider combining CreditSystem + AnnualTarget into a single screen, or making some steps optional/skippable. Many apps now use 3 screens max for onboarding.

---

### 4.2 ProfessionScreen asks for name but is called "Profession"
**Severity: Low (UX/naming)**
**File:** `src/screens/onboarding/ProfessionScreen.tsx`

The screen is named "Profession" in the navigator and types, but it asks "What should we call you?" -- it collects the user's name, not their profession. The country screen (if reachable) would have been the next logical step, followed by actual profession selection, but neither exists in the flow.

**Fix:** Rename to `NameScreen` or add actual profession selection to this screen.

---

### 4.3 useOnboardingStatus: setTimeout for recheck is fragile
**Severity: Low**
**File:** `src/hooks/useOnboardingStatus.ts`, line 44

```typescript
setTimeout(() => checkOnboardingStatus(), 100);
```

After successfully completing onboarding, a 100ms timeout triggers a recheck. This is a workaround for state synchronization issues but is inherently fragile. If the database write takes more than 100ms, the recheck could read stale data.

**Fix:** Use a proper state management pattern (context update, event emitter) instead of polling with setTimeout.

---

### 4.4 useImagePicker: console.error without __DEV__ guard
**Severity: Low**
**File:** `src/hooks/useImagePicker.ts`, lines 60, 106, etc.

```typescript
console.error('Failed to request camera permission:', error);
```

Unlike other files that use `__DEV__ && console.error(...)`, this hook logs errors unconditionally, which will appear in production builds.

**Fix:** Add `__DEV__` guards or use the `Logger` utility.

---

### 4.5 Logger.error has double-guarded dead code
**Severity: Low**
**File:** `src/utils/Logger.ts`, lines 34-41

```typescript
static error(message: string, error?: any) {
    if (IS_DEVELOPMENT) {
      __DEV__ && console.error(`[ERROR] ${message}`, error);
    } else {
      __DEV__ && console.error(message, error); // unreachable: __DEV__ is false in prod
    }
}
```

The `else` branch checks `__DEV__` which is `false` when `IS_DEVELOPMENT` is `false`, making the entire else branch dead code. Production errors are silently swallowed.

**Fix:** In the else branch, send to a crash reporting service or at minimum `console.error` without the `__DEV__` guard.

---

### 4.6 Logger.debug and Logger.info have empty function bodies
**Severity: Low**
**File:** `src/utils/Logger.ts`

```typescript
static debug(message: string, ...args: any[]) {
    if (IS_DEVELOPMENT) {
      // empty
    }
}
```

These methods do nothing even in development. They appear to be stubs that were never implemented.

**Fix:** Add `console.log` calls inside the development guard, or remove the methods if they are not needed.

---

### 4.7 HapticsUtils: heavy() and medium() both use Light impact
**Severity: Low**
**File:** `src/utils/HapticsUtils.ts`

All haptic methods (light, medium, heavy, success, warning, error) have been reduced to either `selectionAsync()` or `Light` impact. There is no differentiation between action severities. This defeats the purpose of having multiple methods.

**Fix:** If the intent is to reduce haptic intensity, use a graduated scale: `selection` for light, `Light` for medium, `Medium` for heavy. Or document that all haptics are intentionally uniform.

---

### 4.8 FloatingLicenseModal: e.preventDefault() on React Native TouchableOpacity
**Severity: Low**
**File:** `src/components/onboarding/FloatingLicenseModal.tsx`, line 137

```typescript
onPress={(e) => {
    e.preventDefault();
    handleClose();
}}
```

`e.preventDefault()` is a web API that has no effect in React Native. The inner `TouchableOpacity` with `e.stopPropagation()` (line 159) also has no effect in React Native since event propagation works differently.

**Fix:** Remove the `e.preventDefault()` and `e.stopPropagation()` calls. Use React Native's gesture system or simply rely on the `activeOpacity={1}` and separate press handlers.

---

### 4.9 WelcomeScreen has no progress indicator
**Severity: Low (UX)**

The WelcomeScreen is the first screen but shows no progress indicator, while all subsequent screens show one. Users have no sense of how many steps are ahead when they tap "Get Started."

**Recommendation:** Either add a progress indicator to WelcomeScreen (step 0 of N), or show "5 quick steps to get started" text so users know what to expect.

---

### 4.10 AnnualTargetScreen: outlineWidth is not a valid React Native style
**Severity: Low**
**File:** `src/screens/onboarding/AnnualTargetScreen.tsx`, line 583

```typescript
customTileInput: {
    ...
    outlineWidth: 0,
}
```

`outlineWidth` is a web CSS property, not a valid React Native style property. It will be silently ignored on mobile but may cause a warning.

**Fix:** Remove `outlineWidth: 0`.

---

## 5. FIRST-TIME USER EXPERIENCE ANALYSIS

### What works well:
1. The animated gradient background creates a premium feel
2. The staggered card animations provide visual polish
3. Button pressed states give good tactile feedback
4. Credit system selection with clear descriptions helps users choose correctly
5. Quick-select options for annual targets reduce friction

### What would confuse a new user:
1. **App name inconsistency** -- Play Store says "CME Tracker", welcome screen says "Professional Tracker"
2. **"Profession" screen asks for name** -- users expect to select their profession (Doctor, Nurse, etc.)
3. **No profession selection exists** -- a medical professional expects to identify their specialty
4. **No skip option on most screens** -- users cannot skip optional configuration
5. **Cycle start date is confusing** -- many users may not know when their CME cycle started
6. **No explanation of what "cycle" means** -- the screen assumes domain knowledge
7. **6 screens before seeing the app** -- high friction leads to onboarding abandonment

### Estimated drop-off risk:
- Welcome -> Name: Low (simple action)
- Name -> Credit System: Medium (users may not understand credit systems)
- Credit System -> Annual Target: Medium (requires specific knowledge)
- Annual Target -> Cycle Start Date: High (many users won't know this)
- Cycle Start Date -> Setup Complete: Low (finish line is visible)

---

## 6. RETURNING USER / APP UPDATE EXPERIENCE

### Current behavior:
- The `useOnboardingStatus` hook checks a single database setting (`ONBOARDING_COMPLETED`)
- If the setting is `'true'`, the user goes directly to the main app
- The NavigationContainer re-keys based on onboarding status, causing a full remount

### Potential issues:
1. **No migration path** -- if new onboarding screens are added in an update, existing users skip them entirely. There is no version-based onboarding that shows only new features.
2. **App reset goes through full onboarding again** -- the Settings screen can reset onboarding, but there is no "quick setup" path for users who already know the app.
3. **No data validation on return** -- the app does not check if required user data (credit system, annual target) is actually present. If the database is corrupted, the user will see the main app with no configuration.

**Fix:** Add a startup check that validates required user data exists (credit system, annual requirement, cycle dates). If any are missing, route the user to the specific missing step rather than the full onboarding flow.

---

## 7. SUMMARY OF RECOMMENDATIONS (Prioritized)

### Must Fix (Critical/High):
1. Remove or wire up dead screens (Country, Features, Privacy) -- currently confusing the codebase
2. Fix LicenseSetupScreen being unreachable from the flow
3. Add user-visible error feedback (Alert) when database saves fail
4. Standardize progress indicators (same totalSteps across all screens)
5. Fix PremiumButton sound blocking by making sound fire-and-forget
6. Fix NavigationContainer key causing flash on onboarding completion

### Should Fix (Medium):
7. Remove broken shadow animation mechanism (Number() on Animated.Value)
8. Clean up dead state/code in CycleStartDateScreen (license sync UI)
9. Fix AnimatedGradientBackground animation loop cleanup
10. Fix useNavigationSounds timeout leak
11. Move Dimensions.get() calls from module level into components
12. Remove duplicate AddCME screen registration
13. Fix inconsistent app naming ("Professional Tracker" vs "CME Tracker")

### Nice to Have (Low):
14. Rename ProfessionScreen to NameScreen or add actual profession selection
15. Add skip options to optional onboarding steps
16. Consider combining screens to reduce onboarding to 3-4 steps
17. Fix Logger.error dead code in production path
18. Add __DEV__ guards to useImagePicker console.error calls
19. Remove web-only CSS properties (outlineWidth)
20. Add startup data validation for returning users

---

## 8. FILES REFERENCED

| File | Issues Found |
|------|-------------|
| `src/screens/onboarding/WelcomeScreen.tsx` | #3.7, #4.9 |
| `src/screens/onboarding/ProfessionScreen.tsx` | #2.1, #2.2, #4.2 |
| `src/screens/onboarding/CountryScreen.tsx` | #1.2, #2.2, #2.5 |
| `src/screens/onboarding/CreditSystemScreen.tsx` | #2.1, #2.2, #3.1 |
| `src/screens/onboarding/AnnualTargetScreen.tsx` | #2.1, #2.2, #3.1, #4.10 |
| `src/screens/onboarding/CycleStartDateScreen.tsx` | #1.4, #2.1, #3.1, #3.5 |
| `src/screens/onboarding/LicenseSetupScreen.tsx` | #1.4, #2.5, #2.6 |
| `src/screens/onboarding/FeaturesScreen.tsx` | #1.3, #2.5 |
| `src/screens/onboarding/PrivacyScreen.tsx` | #1.1, #1.3, #2.5 |
| `src/screens/onboarding/SetupCompleteScreen.tsx` | (reference implementation for error handling) |
| `src/components/onboarding/FloatingLicenseModal.tsx` | #3.3, #4.8 |
| `src/components/common/OnboardingComponents.tsx` | #2.3, #3.2, #3.4 |
| `src/navigation/AppNavigator.tsx` | #3.8 |
| `src/navigation/OnboardingNavigator.tsx` | #1.3, #2.4 |
| `src/navigation/MainTabNavigator.tsx` | #3.2, #3.9 |
| `src/navigation/CMENavigator.tsx` | #3.9 |
| `src/types/navigation.ts` | #1.3 |
| `src/hooks/useOnboardingStatus.ts` | #4.3 |
| `src/hooks/useImagePicker.ts` | #4.4 |
| `src/hooks/useNavigationSounds.ts` | #3.6 |
| `src/hooks/useSound.ts` | (no issues) |
| `src/hooks/useFormValidation.ts` | (no issues) |
| `src/hooks/useResponsiveLayout.ts` | (no issues, good implementation) |
| `src/hooks/useDashboardAnimations.ts` | #3.4 |
| `src/hooks/useUnsavedChanges.ts` | (no issues, well implemented) |
| `src/utils/creditTerminology.ts` | (no issues) |
| `src/utils/AnimationUtils.ts` | (no issues) |
| `src/utils/HapticsUtils.ts` | #4.7 |
| `src/utils/GlobalErrorHandler.ts` | (no issues) |
| `src/utils/Logger.ts` | #4.5, #4.6 |
| `src/utils/dashboardHelpers.ts` | (no issues) |
| `src/utils/fileSystemCompat.ts` | (no issues) |
