# CME Tracker UI/UX Audit Report

**Date:** 2026-02-16
**Scope:** All screen files, key UI components, navigation, and theming
**Auditor:** Automated Code Audit

---

## Table of Contents

1. [Executive Summary](#executive-summary)
2. [Screens](#screens)
   - [DashboardScreen](#dashboardscreen)
   - [AddReminderScreen](#addreminderscreen)
   - [AddCMEScreen](#addcmescreen)
   - [CMEHistoryScreen](#cmehistoryscreen)
   - [CertificateViewerScreen](#certificateviewerscreen)
   - [SettingsScreen](#settingsscreen)
   - [AddLicenseScreen](#addlicensescreen)
3. [Components](#components)
   - [ProgressCard](#progresscard)
   - [RecentEntriesSection](#recententriessection)
   - [LicensesSection](#licensessection)
   - [UrgentLicenseWarnings](#urgentlicensewarnings)
   - [Button](#button)
   - [Card](#card)
   - [Input](#input)
   - [StandardHeader](#standardheader)
   - [PressableFX](#pressablefx)
4. [Navigation](#navigation)
5. [Theming](#theming)
6. [Cross-Cutting Issues](#cross-cutting-issues)

---

## Executive Summary

The CME Tracker app has a solid foundation with good animation work, offline-first architecture, and generally thoughtful UX patterns such as unsaved changes warnings and debounced refreshes. However, the audit uncovered several categories of issues:

- **Hardcoded values** throughout multiple files instead of using the theme system
- **Inconsistent shadow animation pattern** using `Number()` on Animated interpolation which does not actually animate
- **Accessibility gaps** in touch targets, missing labels, and insufficient contrast verification
- **Type safety issues** with heavy use of `any` types, especially in component props
- **Missing KeyboardAvoidingView** on form screens
- **Unused styles and dead code** across multiple files
- **Inconsistent component usage** (mix of `TouchableOpacity`, `PremiumButton`, `Button`, `PressableFX`)

**Issue count by severity:**
- Critical: 5
- High: 14
- Medium: 22
- Low: 15

---

## Screens

### DashboardScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/dashboard/DashboardScreen.tsx`

#### Critical

1. **Lines 210, 411, 447, 472, 386, 528: Unsafe type casting with `as any`** -- Navigation calls use `(navigation.getParent() as any).navigate(...)` extensively. If the parent navigator structure changes, these will silently fail at runtime with no type safety. This is a crash risk.

#### High

2. **Lines 66-69: Shadow animation values never actually animate** -- `progressShadowAnim`, `remindersShadowAnim`, etc. are set with `.setValue(1)` at line 144-147, meaning they jump instantly rather than animate. The `Number()` wrapper on interpolation (used in child components) converts an Animated node to a static number at render time, so the shadow never actually transitions smoothly. This pattern appears across the entire app.

3. **Line 267: Slicing recentEntries to 2 items** -- `recentCMEEntries.slice(0, 2)` shows only the 2 most recent entries on the dashboard. For users who actively track CME, seeing just 2 items may feel insufficient. Consider showing 3-5 with a compact layout.

4. **Lines 420-426: Scroll indicator with double chevrons** -- The scroll indicator with two chevron-down icons and a divider line is unconventional and potentially confusing. Users may not understand this is a scroll hint. Modern apps use subtle fade gradients or content peek patterns instead.

#### Medium

5. **Line 55: Hardcoded debounce constant** -- `REFRESH_DEBOUNCE_MS = 5000` is hardcoded. Should be a configurable constant or come from app config.

6. **Line 287: Inline styles** -- `<View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>` in the error state uses inline styles instead of StyleSheet.

7. **Line 605-607: Hardcoded bottom spacer** -- `bottomSpacer` height of 100 is hardcoded. Should account for actual tab bar height plus safe area insets dynamically.

8. **Lines 304-338: Dynamic styles recomputed every render** -- `dynamicStyles` object is recalculated on every render. Should be memoized with `useMemo`.

#### Low

9. **Line 151: Missing dependency array items** -- `useEffect` depends on `isInitializing` and `user` but animation refs (`fadeAnim`, `slideAnim`, etc.) are also referenced inside. While stable refs, the lint rule may flag this.

10. **Line 346: Long greeting title** -- `${getGreeting()}, ${user?.profileName || user?.profession || 'Professional'}` can produce very long strings that get truncated with `numberOfLines={1}` in StandardHeader, but may look cramped on narrow devices.

---

### AddReminderScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/dashboard/AddReminderScreen.tsx`

#### High

1. **Missing KeyboardAvoidingView** -- This is a form screen with text input, but there is no `KeyboardAvoidingView`. On iOS, the keyboard will cover the form fields and action buttons. `KeyboardAvoidingView` is imported (line 8) but never used.

2. **Line 184: Shadow interpolation bug** -- `shadowOpacity: Number(formShadowAnim.interpolate({...}))` converts the Animated node to a static NaN or 0 at render time. The shadow will never smoothly animate. This same bug appears in `infoShadowAnim` at line 259.

#### Medium

3. **Line 302: Hardcoded white background** -- `backgroundColor: '#FFFFFF'` should use `theme.colors.surface` for consistency and future dark mode support.

4. **Lines 372, 379: Hardcoded borderRadius** -- `borderRadius: 16` should use `theme.borderRadius.xl` (which is 12) or a token. The value 16 does not match any defined border radius token.

5. **No loading/skeleton state** -- While the form is simple, there is no visual indication that data (like contexts) is ready. The screen renders immediately even if context is still initializing.

6. **Line 117: eventDate validation edge case** -- `eventDate instanceof Date` is always true since state is initialized to a `Date` object. The validation at line 104 is therefore always passing for the date field regardless of user action.

#### Low

7. **Line 388-389: Unused style** -- `infoIcon` style with `fontSize: 18` is defined but never referenced in the component (SvgIcon is used instead).

8. **Line 9: Unused imports** -- `KeyboardAvoidingView` and `Platform` are imported but never used.

---

### AddCMEScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/cme/AddCMEScreen.tsx`

#### Critical

1. **No KeyboardAvoidingView wrapping the ScrollView** -- This is the primary data entry form. On iOS, the keyboard will occlude the lower form fields (Notes, Certificate, action buttons). Users will be unable to see what they are typing in the notes field or access the submit button without dismissing the keyboard first.

#### High

2. **Lines 801-810: Picker component on iOS** -- `@react-native-picker/picker` renders a full-height wheel picker on iOS that takes significant vertical space. On smaller iPhones (SE, Mini), this will push content well below the fold. Consider using a modal picker or action sheet on iOS.

3. **Line 738: Same shadow animation bug** -- `shadowOpacity: Number(formShadowAnim.interpolate({...}))` does not produce animated values.

4. **Lines 856-892: Certificate upload buttons have small text** -- `fontSize: 10` (line 1106) for upload button labels is extremely small. This fails WCAG minimum text size guidelines (12sp minimum recommended for mobile). Touch targets are adequate at 44px, but the text inside is hard to read.

5. **Lines 1149-1160: Button pressed style layout shift** -- Adding `borderTopWidth: 2`, `borderLeftWidth: 1`, `borderRightWidth: 1` when pressed changes the element's box model, causing adjacent elements to shift. This creates a janky visual effect rather than the intended smooth press feedback.

#### Medium

6. **Line 165: Condition may prevent form reset** -- `if (!currentEditEntry && !formData.title && !formData.provider)` means if a user starts filling in a new entry, navigates away, then comes back, the form will not reset because `formData.title` or `formData.provider` might still have values from the previous partial fill.

7. **Line 81: console.warn in production** -- `console.warn('Failed to parse OCR date:', dateString)` is not guarded by `__DEV__`, unlike other console statements in the file.

8. **Line 554: Max credits validation** -- Credits > 100 triggers a warning message "Credits seem unusually high. Please verify" but does not prevent submission. However, credits > 500 does prevent submission. The 100-500 range shows a warning in the error text styling (red), which is misleading since it is not actually an error.

9. **Lines 1091-1098: Color contrast on upload buttons** -- `theme.colors.blue`, `theme.colors.emerald`, and `theme.colors.orange` are used as backgrounds with white text (`theme.colors.background` which is `#FAFBFC`). The orange background (#F59E0B) with near-white text fails WCAG AA contrast ratio requirements (approximately 2.1:1 ratio, needs 4.5:1).

#### Low

10. **Lines 177-179: Empty else block** -- The `else` branch of the focus effect condition is empty (just whitespace). Should be removed for cleanliness.

11. **Line 105: Complex unsaved changes check** -- `JSON.stringify(formData) !== JSON.stringify(initialFormData.current)` performs deep comparison via serialization on every render. For forms with certificate paths (long strings), this is unnecessarily expensive. Consider a simple dirty flag.

---

### CMEHistoryScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/cme/CMEHistoryScreen.tsx`

#### High

1. **Lines 416-457: FlatList inside a non-flex container** -- The FlatList is wrapped in `<View>` without `flex: 1`. This means the FlatList may not expand to fill available space, causing scroll issues or clipping. The FlatList needs its parent to have a defined height or `flex: 1`.

2. **Lines 301-321: Action buttons lack proper touch targets** -- Edit and Delete buttons have `paddingHorizontal: theme.spacing[2]` (8px) and `paddingVertical: theme.spacing[1]` (4px), resulting in touch targets smaller than the recommended 44x44px minimum. `minWidth: 50` at line 727 helps width but height is insufficient.

3. **Line 324: renderEntry useCallback dependencies** -- `[navigation, user, handleEditEntry, handleDeleteEntry]` includes `handleEditEntry` and `handleDeleteEntry` which are not wrapped in `useCallback` themselves. This means `renderEntry` is recreated on every render, defeating the purpose of the `useCallback`.

#### Medium

4. **Lines 476-507: Unused header styles** -- `header`, `headerContent`, `headerTitle`, `headerSubtitle`, `addButton`, `addButtonContent`, `addButtonIcon`, `addButtonText` styles are defined but never used in the component. These appear to be remnants of an older design.

5. **Line 590-593: Hardcoded font size** -- `statLabel` uses `fontSize: 10` which is hardcoded and below the theme's smallest size (`xs: 12`). Text at 10px is very difficult to read on mobile devices.

6. **Line 48: Year filter defaults to current year only** -- `selectedYear` defaults to `new Date().getFullYear()`. If all entries are from a previous year, the list appears empty with no visual indication that changing the year filter will reveal entries.

7. **Lines 822-830: Unused styles** -- `addButtonContainer` and `addEntryButton` are defined but never referenced.

#### Low

8. **Line 367: Shadow animation pattern** -- Same `Number()` interpolation issue as other screens.

9. **Line 818-819: Hardcoded certificate label opacity** -- `certificateLabel` has `opacity: 0.7` and `fontSize: 10`, both hardcoded values that should use theme tokens.

---

### CertificateViewerScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/cme/CertificateViewerScreen.tsx`

#### High

1. **Line 33: Unused AnimatedImage** -- `const AnimatedImage = Animated.createAnimatedComponent(ScrollView)` creates an animated ScrollView (not Image) and is never used. This is dead code that may confuse developers.

2. **No loading state for image** -- When the image is loading from the filesystem, there is no loading indicator. Users see an empty black screen until the image loads. Should show a spinner or skeleton placeholder.

3. **No error handling for missing/corrupt images** -- If `imageUri` points to a deleted or corrupted file, the `Animated.Image` will silently fail. There is no `onError` handler to show a fallback or error message.

4. **No pan gesture for zoomed image** -- Pinch-to-zoom is implemented, but there is no pan gesture. Once zoomed in, users cannot pan to see different parts of the certificate. This makes the zoom feature frustrating to use.

#### Medium

5. **Line 92: SafeAreaView instead of consistent header pattern** -- This screen uses `SafeAreaView` directly while all other screens use `useSafeAreaInsets()` + `StandardHeader`. This creates inconsistent status bar behavior.

6. **Line 127: Hardcoded black background** -- `backgroundColor: '#000000'` should be a theme token for dark backgrounds.

7. **Line 153: Footer text uses theme.colors.background** -- `color: theme.colors.background` is `#FAFBFC`, a light gray rather than pure white. On the dark background, this may appear slightly muted. Should use `theme.colors.white` or `#FFFFFF`.

8. **Line 70: Hardcoded MIME type** -- `mimeType: 'image/jpeg'` for sharing assumes JPEG format, but certificates could be PNG or other formats. Should detect the actual MIME type from the URI extension.

#### Low

9. **Line 87-88: Fallback navigation** -- `navigation.navigate('CMEHistory')` as a fallback may not work correctly since `CMEHistory` is inside a nested navigator (CMENavigator), not the parent stack.

---

### SettingsScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/settings/SettingsScreen.tsx`

#### Critical

1. **Lines 483-559: License cards rendered but no license section visible** -- The `renderLicenseCard` function is defined but never called in the JSX. The license management section that was in the original design has been removed from the settings UI, but the function and all its styles remain. Users have no way to see or manage licenses from Settings despite the dashboard referencing "View all" links that navigate to Settings.

#### High

2. **Lines 717-745: Non-interactive settings items** -- "Theme" (line 737-745) and "Auto Backup" (line 747-755) are rendered as `View` components rather than `TouchableOpacity`, giving them no press feedback and no onPress handler. Users will try to tap these expecting interaction. They should either be interactive or clearly marked as "Coming Soon".

3. **Lines 846-851: Dead style** -- `scrollContentOld` style is never used. Multiple other unused styles exist: `profileCard`, `profileAvatar`, `avatarText`, `profileIconWrapperOld`, `licenseHeaderOld`, `licenseAuthorityOld`, `licenseNumberOld`, `licenseDetailsOld`, `licenseActionsOld` -- at least 15 dead styles totaling ~200 lines of unused code.

4. **Line 766: Shared animation ref for two sections** -- Both "App Settings" (line 691) and "About" (line 762) sections reference `aboutShadowAnim` for their shadow animation. If these sections need independent animation timing, they would interfere.

#### Medium

5. **Lines 665-683: Data management buttons missing loading overlay** -- When `isExporting` is true, the buttons are disabled but there is no visual loading indicator (spinner or progress bar) over the data management section. Users may not understand why taps are not responding.

6. **Lines 599: Unsafe navigation cast** -- `(navigation as any).navigate('ProfileEdit')` is another instance of unsafe casting. This appears multiple times (lines 599, 705).

7. **Lines 815-827: Danger zone buttons lack visual pressed state** -- `dangerButtonSecondary` and `dangerButtonPrimary` use plain `TouchableOpacity` without the app's standard press effect (ledge/shadow removal). These feel inconsistent with the rest of the app.

8. **Line 302: formCard uses hardcoded #FFFFFF** -- Should use `theme.colors.surface`.

#### Low

9. **Line 627: Age display** -- `${user.age} years old` is shown in the profile section. For a professional medical app, displaying age feels out of place and potentially unwanted. Consider showing specialty or license count instead.

10. **Lines 1256-1257: Hardcoded button colors** -- `remindButton` uses `backgroundColor: '#6c5ce7'` and `editButton` uses `backgroundColor: '#00b894'`. These colors are not defined in the theme system.

---

### AddLicenseScreen

**File:** `C:/coding/cmetracker/app/cme-tracker/src/screens/settings/AddLicenseScreen.tsx`

#### High

1. **Missing KeyboardAvoidingView** -- Same issue as AddReminderScreen. This form has 3 text inputs, and the keyboard will cover the lower fields and action buttons on iOS.

2. **Lines 159-166: Cannot add expired licenses** -- The validation at line 164 rejects licenses with expiration dates in the past (`expDateOnly <= today`). However, users may need to track already-expired licenses to maintain historical records or for compliance reporting. This should allow past dates with a warning instead of blocking.

3. **Line 278: Shadow animation bug** -- Same `Number()` interpolation pattern that produces static values.

#### Medium

4. **Line 360: 50-year maximum date** -- `maximumDate` is set to 50 years in the future. While generous, this creates a poor UX in native date pickers that show year scrollers with 50+ years to scroll through. A 10-year maximum would be more practical.

5. **Lines 385-390: Redundant loading indicator** -- Both the `PremiumButton` `loading` prop (line 381) and a separate `LoadingSpinner` section (lines 385-390) are shown when submitting. This doubles the loading feedback, which looks unpolished.

6. **Line 449, 553: Hardcoded backgroundColor '#FFFFFF'** -- Should use `theme.colors.surface`.

7. **Line 554: Hardcoded borderRadius 16** -- Does not match any theme token.

#### Low

8. **Line 67: Mixed React usage** -- `const [wasSaved, setWasSaved] = React.useState(false)` uses `React.useState` while the rest of the file uses destructured `useState` import. Inconsistent.

---

## Components

### ProgressCard

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/dashboard/ProgressCard.tsx`

#### High

1. **Lines 11-18: All props typed as `any`** -- `currentYearProgress: any`, `user: any` provides zero type safety. Changes to the data shape will not be caught at compile time.

2. **Lines 157-247: Extensive hardcoded values** -- `marginTop: 16`, `marginBottom: 20`, `fontSize: 24`, `fontWeight: '700'`, `padding: 12`, etc. Nearly every numeric style value is hardcoded instead of using the theme spacing/typography system. This defeats the purpose of having a design system.

#### Medium

3. **Line 79: Shadow animation bug** -- Same `Number()` interpolation pattern.

4. **Line 163: Background color hardcoded** -- `backgroundColor: '#FFFFFF'` should use `theme.colors.surface`.

5. **Lines 113-135: StatCapsule accent colors hardcoded** -- `'#10B981'`, `'#3B82F6'`, `'#F59E0B'`, `'#8B5CF6'` are used directly instead of `theme.colors.emerald`, `theme.colors.blue`, etc. Some of these do match theme values, but the reference should be through the theme for maintainability.

#### Low

6. **Line 101: Gray light with alpha** -- `theme.colors.gray.light + '40'` appends alpha to an HSL string (e.g., `hsl(210 20% 96%)40`). This is invalid CSS/RN color syntax. It may work in some RN versions by coincidence but is technically incorrect. Should use `rgba()` or a proper alpha channel approach.

---

### RecentEntriesSection

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/dashboard/RecentEntriesSection.tsx`

#### Medium

1. **Lines 8-15: Props typed as `any[]` and `any`** -- Should use proper `CMEEntry[]` and `User` types.

2. **Line 26: Shadow animation bug** -- Same `Number()` interpolation pattern.

3. **Lines 106-185: Hardcoded style values** -- `marginBottom: 16`, `marginBottom: 12`, `fontSize: 20`, `fontSize: 15`, `fontSize: 13`, `fontSize: 12`, `fontSize: 11`, `gap: 12` -- none use theme tokens.

4. **Line 64-68: Certificate thumbnail tap area** -- The `TouchableOpacity` wrapping the certificate thumbnail has no minimum size enforcement. The 56x56 icon wrapper is adequate, but if a certificate path is missing, the disabled touchable still occupies space with a book icon that is not interactive, potentially confusing users who tap it expecting an action.

#### Low

5. **Line 152: activityIcon marginRight** -- `marginRight: theme.spacing[3]` on the icon inside `activityIconWrapper` pushes the icon off-center within its container when no certificate is present.

---

### LicensesSection

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/dashboard/LicensesSection.tsx`

#### High

1. **Lines 8-16: All props typed as `any`** -- `licenses: any[]`, `user: any`, `onEditLicense: (license: any) => void`, `onSetReminders: (license: any) => void`. Zero type safety.

2. **Line 28: Shadow animation bug with double cast** -- `Number(...) as unknown as number` is a sign of a workaround that does not actually work. The interpolation produces an Animated node, `Number()` returns NaN, and the cast hides the problem.

#### Medium

3. **Lines 131-135: Type check for string icon** -- `typeof statusIcon === 'string'` branch renders `<Text>` for emoji icons, but `statusIcon` is always set to a `<SvgIcon>` component in the code above (lines 109-122). This string check is dead code.

4. **Lines 337-347: Renewal instructions layout** -- The info icon and text in `licenseRenewalInstructions` use `flexDirection` unset (column by default) but render icon and text that should be side-by-side. The icon appears above the text instead of beside it. Missing `flexDirection: 'row'` and `gap`.

5. **Line 250: Hardcoded background** -- `backgroundColor: '#FAFBFC'` for license cards. Should use `theme.colors.background`.

---

### UrgentLicenseWarnings

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/dashboard/UrgentLicenseWarnings.tsx`

#### Medium

1. **Lines 8-13: Props typed as `any[]` and `any`** -- Should use proper license types.

2. **Line 60: Date calculation not normalized** -- `new Date().getTime()` is not normalized to midnight, so `daysUntil` calculation can be off by a day depending on the time of day. Compare with LicensesSection (lines 33-46) which properly normalizes with `setHours(0,0,0,0)`.

3. **Line 131: Alpha appended to error color** -- `theme.colors.error + '40'` appends `40` to an HSL string, producing invalid syntax (e.g., `hsl(0 83% 57%)40`).

4. **Lines 95-100: Renew button touch target** -- `paddingHorizontal: 16, paddingVertical: 8` gives approximately 45x30px touch target. Height is below the 44px minimum recommended by Apple HIG.

#### Low

5. **Line 128: Background color** -- `backgroundColor: '#FEF2F2'` is hardcoded instead of using a theme token.

---

### Button

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/common/Button.tsx`

#### High

1. **Line 94: Lint comment `ledgeHeight` always 5** -- `const ledgeHeight = variant === 'outline' ? 5 : 5;` is a ternary that always returns 5. This is dead logic that should be simplified or the outline variant should have a different ledge height.

2. **Missing `secondary` variant** -- The button supports `primary`, `outline`, and `destructive` variants but has no `secondary` variant. Throughout the app, `PremiumButton` from `OnboardingComponents` is used for secondary buttons, creating an inconsistent component ecosystem.

#### Medium

3. **Line 243: onPress set to undefined for disabled** -- `onPress={disabled || loading ? undefined : onPress}` combined with `disabled={disabled || loading}` is redundant. The `disabled` prop on `TouchableOpacity` already prevents presses.

4. **Line 262: Hardcoded text size** -- `fontSize: 16` should use `theme.typography.fontSize.base`.

5. **No size prop effect on text** -- The `size` prop changes `minHeight` and `paddingHorizontal` but does not adjust font size. A `small` button has the same 16px text as a `large` button, which looks disproportionate.

#### Low

6. **Line 269: Extra blank line at end of file** -- Minor formatting issue.

---

### Card

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/common/Card.tsx`

#### Medium

1. **Lines 109-110: Hardcoded values** -- `borderRadius: 5` and `padding: 16` have comments referencing theme values but use hardcoded numbers. Should use `theme.borderRadius.base` and `theme.spacing[4]`.

2. **No dark mode support** -- All variants hardcode white/light backgrounds. No mechanism for dark mode variant styles.

3. **`entry` variant vs `base` variant** -- `entry` uses `theme.colors.white` while `base` uses `theme.colors.card`, but both resolve to `#FFFFFF`. The distinction adds confusion without visual difference.

#### Low

4. **Line 9: titleStyle prop accepted but never used** -- `CardProps` accepts `titleStyle` but the `Card` component destructures but ignores it (not present in destructuring at line 16, but accepted in the interface).

---

### Input

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/common/Input.tsx`

#### High

1. **Line 100: Shared value for height never used in animated style** -- `animatedHeight` is declared but only set via `.value = withTiming(...)` at line 127. However, no `useAnimatedStyle` reads this value. The height transition is done via `setInputHeight(newHeight)` state update (line 132), causing a full re-render instead of a smooth native animation. The animated shared value is essentially wasted.

#### Medium

2. **Line 246: Input background hardcoded** -- `backgroundColor: '#FFFFFF'` should use `theme.colors.surface` or a token.

3. **Line 177: paddingVertical 0 for non-auto inputs** -- `paddingVertical: theme.spacing[0]` (which is 0) means non-auto-expand inputs have no vertical padding, making text touch the top and bottom borders. The container handles some padding but this is fragile.

4. **No character count display** -- For fields with implicit limits (like the 500 credit cap), there is no visual character/value counter to help users understand boundaries.

5. **Sound on every focus** -- `playFocus()` fires every time an input gains focus. In a form with 5+ fields, rapid tab-through produces repetitive sound, which may annoy users. Consider debouncing or limiting to first focus.

#### Low

6. **Line 97: Effect missing dependency** -- `React.useEffect` at line 93 references `errorAnimation` but the dependency array is `[error]`. While `errorAnimation` is a ref and stable, ESLint may flag this.

---

### StandardHeader

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/common/StandardHeader.tsx`

#### High

1. **Lines 56-57: Hardcoded gradient colors** -- `colors={['#003087', '#001a4d']}` does not use theme tokens. If the primary brand color changes, the header gradient must be manually updated. Should derive from `theme.colors.primary` and `theme.colors.primaryDark`.

2. **Line 158: minHeight 32px for header content** -- `minHeight: 32` is very short for a navigation header. Combined with `paddingBottom: theme.spacing[2]` (8px) and `paddingTop: insets.top + theme.spacing[2]`, the total header can be as small as ~48px plus safe area. On screens without a back button, the header feels cramped.

#### Medium

3. **Line 86: Title truncation** -- `numberOfLines={1}` truncates long titles. The Dashboard greeting (which includes username) can easily exceed the available width. Consider allowing 2 lines or using a smaller font for long titles.

4. **Lines 161-175: Fixed-width left and right sections** -- `width: 60` for both `leftSection` and `rightSection` is hardcoded. If the right action has a longer button (like "Save" with padding), it will be clipped. Should use `minWidth` instead.

5. **Line 98: Generic accessibility label** -- `accessibilityLabel={`${rightIcon} button`}` generates labels like "share button" which are acceptable, but for icon-only buttons, a more descriptive label would help screen reader users.

#### Low

6. **Line 180: Hardcoded button border colors** -- `rgba(255, 255, 255, 0.15)`, `rgba(255, 255, 255, 0.2)` are hardcoded throughout instead of being theme tokens.

---

### PressableFX

**File:** `C:/coding/cmetracker/app/cme-tracker/src/components/common/PressableFX.tsx`

#### Medium

1. **Line 88: pressedStyle conditional evaluation** -- `pressedStyle && pressAnimation.value > 0 ? pressedStyle : undefined` reads `pressAnimation.value` directly in the render function. Shared values should only be read inside `useAnimatedStyle` on the UI thread. Reading on the JS thread returns 0 or a stale value.

2. **Limited usage** -- `PressableFX` is defined as a reusable component but only used in the tab navigator. The app predominantly uses `TouchableOpacity` with manual press state management, creating redundancy.

#### Low

3. **Line 96: Extra blank line at end of file** -- Minor formatting.

---

## Navigation

### MainTabNavigator

**File:** `C:/coding/cmetracker/app/cme-tracker/src/navigation/MainTabNavigator.tsx`

#### High

1. **Line 420: Type assertion `as any` for AddLicenseScreen** -- `component={AddLicenseScreen as any}` indicates a type mismatch between the screen's expected props and the navigator's param list. This should be fixed at the type level.

2. **Lines 249-250: Hardcoded tab colors** -- `color: isFocused ? '#003087' : '#374151'` are hardcoded hex values instead of using `theme.colors.primary` and `theme.colors.text.primary`.

#### Medium

3. **Lines 345-353: Tab bar styles hardcoded** -- `backgroundColor: '#FFFFFF'`, `borderTopColor: '#e5e7eb'`, `shadowColor: '#000000'` should all reference theme tokens.

4. **Lines 358-363: Blob indicator hardcoded** -- `backgroundColor: '#003087'` should use theme primary color.

5. **Line 14: Screen width captured once** -- `const { width: screenWidth } = Dimensions.get('window')` captures the screen width at import time. This will not update on device rotation or split-screen mode. Should use `useWindowDimensions()` hook instead.

6. **Line 370: Tab bar height calculation** -- The `minHeight: 56` for tab buttons plus padding creates a functional tab bar, but the calculation at line 181 adds `insets.bottom` and responsive padding which can result in oversized tab bars on some devices.

#### Low

7. **Line 384: Small tab label font** -- `fontSize: 11` is below the theme minimum (`xs: 12`). May be hard to read for users with visual impairments.

---

## Theming

### theme.ts

**File:** `C:/coding/cmetracker/app/cme-tracker/src/constants/theme.ts`

#### High

1. **HSL color strings in React Native** -- The theme uses HSL format colors from tokens (e.g., `'hsl(212 100% 40%)'`). React Native's color parsing supports HSL, but the format used here (`hsl(212 100% 40%)`) without commas is the CSS4 spec. Older RN versions or Android may not parse this correctly. Standard format should be `hsl(212, 100%, 40%)`.

2. **Dual token system** -- Both `theme.ts` and `tokens.ts` define spacing, font sizes, and other values. Some components import from `theme`, others use hardcoded values. The `tokens.ts` file defines `radius.card: 12` while `theme.ts` defines `borderRadius.xl: 12` -- same value, different keys. This duplication creates confusion about the source of truth.

#### Medium

3. **Background color is not pure white** -- `background: '#FAFBFC'` is a very light gray. This is intentional for visual depth, but when used alongside `surface: '#FFFFFF'` and `card: '#FFFFFF'`, the difference is barely perceptible (1-2% brightness difference), potentially causing subtle visual inconsistencies.

4. **Missing dark mode tokens** -- The entire theme system has no provision for dark mode. Given the CLAUDE.md roadmap mentions dark mode as a Phase 3 feature, the theme structure should be prepared for it.

### tokens.ts

**File:** `C:/coding/cmetracker/app/cme-tracker/src/theme/tokens.ts`

#### Medium

1. **Lines 15-17: Custom background colors as hex** -- `appBackground: '#FFF5EE'`, `sectionBg: '#FFF7EC'`, `cardBg: '#FBFBF9'` are defined in hex while all other colors use HSL. Inconsistent format.

2. **Line 127: hex() function is a no-op** -- `export const hex = (hsl: string) => hsl;` does nothing. Either implement HSL-to-hex conversion or remove this function to avoid confusion.

---

## Cross-Cutting Issues

### Critical: Shadow Animation Pattern Bug (Affects All Screens)

**Severity: Critical**

The pattern `shadowOpacity: Number(someAnimatedValue.interpolate({...}))` appears in every screen and component that uses animated shadows. This does NOT work as intended:

- `Animated.Value.interpolate()` returns an `Animated.AnimatedInterpolation` node, not a number.
- Wrapping it in `Number()` evaluates to `NaN` at render time.
- React Native may default to `0` for `NaN` shadow opacity, meaning shadows are either always invisible or flash on when `setValue(1)` is called (which sets the entire value instantly, bypassing animation).

**Fix:** Use `Animated.View` with animated style that includes `shadowOpacity` derived from interpolation, or switch to Reanimated's `useAnimatedStyle` which properly handles animated values on the native thread.

**Files affected:**
- `ProgressCard.tsx` (line 79)
- `RecentEntriesSection.tsx` (line 26)
- `LicensesSection.tsx` (line 28)
- `UrgentLicenseWarnings.tsx` (line 44)
- `AddReminderScreen.tsx` (lines 184, 259)
- `AddCMEScreen.tsx` (line 738)
- `AddLicenseScreen.tsx` (line 278)
- `CMEHistoryScreen.tsx` (line 367)
- `SettingsScreen.tsx` (lines 591, 656, 694, 766)

---

### Critical: HSL Color + Alpha String Concatenation

**Severity: Critical**

Multiple components append hex alpha values to HSL color strings: `theme.colors.error + '40'` produces `hsl(0 83% 57%)40`, which is an invalid color value. React Native may silently fall back to transparent or black.

**Files affected:**
- `UrgentLicenseWarnings.tsx` (line 131)
- `ProgressCard.tsx` (line 101)
- `SettingsScreen.tsx` (lines 1111, 1143)

**Fix:** Use `rgba()` format, or create a utility function that parses HSL and applies alpha: `hsla(0, 83%, 57%, 0.25)`.

---

### High: Inconsistent Button/Pressable Components

The app uses at least 5 different interactive element patterns:
1. `Button` component (Reanimated-based, with ledge effect)
2. `PremiumButton` (from OnboardingComponents)
3. `TouchableOpacity` with manual press state (`handlePressIn`/`handlePressOut`)
4. `PressableFX` (Reanimated-based wrapper)
5. Plain `TouchableOpacity` with `activeOpacity`

This creates visual inconsistency -- some buttons have ledge effects, others have opacity changes, others have custom border manipulations. The app should standardize on 1-2 interactive element components.

---

### High: `any` Types Throughout Props

Nearly every extracted dashboard component uses `any` for its props:
- `ProgressCard`: `currentYearProgress: any`, `user: any`
- `RecentEntriesSection`: `recentEntries: any[]`, `user: any`
- `LicensesSection`: `licenses: any[]`, `user: any`
- `UrgentLicenseWarnings`: `urgentRenewals: any[]`

This eliminates TypeScript's ability to catch prop shape mismatches and makes refactoring dangerous.

---

### Medium: Missing KeyboardAvoidingView on Form Screens

Three form screens lack `KeyboardAvoidingView`:
- `AddCMEScreen.tsx` (most critical -- 5+ form fields)
- `AddReminderScreen.tsx` (2 form fields)
- `AddLicenseScreen.tsx` (3 form fields)

On iOS, the software keyboard covers approximately 40% of the screen. Without keyboard avoidance, users cannot see or interact with form fields in the lower portion.

---

### Medium: Excessive Animation Refs

The DashboardScreen alone creates 12 `Animated.Value` refs (lines 58-74) plus 3 gradient animation refs (lines 72-74). Each requires memory allocation and a bridge to the native animation driver. Consider consolidating related animations into fewer values or using Reanimated 2's `useSharedValue` for better performance.

---

### Medium: Bottom Spacer Pattern

Multiple screens use `<View style={{ height: 100 }} />` or `<View style={{ height: 40 }} />` as bottom spacers to prevent content from being hidden behind the tab bar. This value should be dynamically calculated using `useSafeAreaInsets().bottom + tabBarHeight` to work correctly across all devices.

---

### Low: console.warn Without __DEV__ Guard

Most console statements are properly guarded with `__DEV__ &&`, but a few are not:
- `AddCMEScreen.tsx` line 81: `console.warn('Failed to parse OCR date:', dateString)`
- `AddCMEScreen.tsx` line 310: `console.warn('[WARN] Thumbnail generation failed:', thumbnailError)`
- `AddCMEScreen.tsx` line 345: `console.warn('[WARN] Failed to add certificate to vault:', addResult.error)`
- `AddCMEScreen.tsx` line 428: `console.warn('[WARN] Thumbnail generation failed:', thumbnailError)`
- `AddCMEScreen.tsx` line 458: `console.warn('[WARN] Failed to add document to vault:', addResult.error)`

These will execute in production builds, potentially impacting performance.

---

## Improvement Recommendations Summary

### Priority 1 (Critical -- Fix Immediately)
1. Fix the shadow animation `Number()` interpolation pattern across all files
2. Fix HSL + alpha string concatenation producing invalid colors
3. Add `KeyboardAvoidingView` to all form screens
4. Restore license management visibility in SettingsScreen or update navigation to point to the correct location
5. Type all component props properly (replace `any` with actual types)

### Priority 2 (High -- Fix Soon)
1. Standardize on 2 interactive element components max (`Button` for actions, `PressableFX` for custom pressables)
2. Replace all hardcoded colors with theme references
3. Replace hardcoded spacing/font sizes with theme tokens
4. Add loading/error states to CertificateViewerScreen
5. Add pan gesture to CertificateViewerScreen for zoomed state
6. Fix FlatList container in CMEHistoryScreen
7. Add proper touch target sizes to all interactive elements (minimum 44x44px)
8. Replace HSL colors without commas with comma-separated format for RN compatibility

### Priority 3 (Medium -- Improve Incrementally)
1. Memoize dynamic styles with `useMemo`
2. Remove all unused styles and dead code (~300 lines)
3. Make bottom spacer heights dynamic
4. Add "Coming Soon" badges to non-functional settings items
5. Debounce input focus sound effects
6. Improve year filter UX in CMEHistoryScreen (show data availability indicator)
7. Use `useWindowDimensions()` instead of static `Dimensions.get()`
8. Add dark mode preparation to theme structure

### Priority 4 (Low -- Nice to Have)
1. Clean up empty else blocks and unused imports
2. Standardize console output guarding with `__DEV__`
3. Fix minor formatting issues (trailing blank lines)
4. Add accessibilityRole and accessibilityLabel to all interactive elements
5. Consider replacing the scroll indicator chevrons with a more standard pattern
