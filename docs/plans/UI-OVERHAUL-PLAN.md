# UI Overhaul Plan - CME Tracker v4.0

**Date:** February 16, 2026
**Scope:** Complete visual redesign of all screens while preserving existing functionality
**Approach:** Incremental screen-by-screen overhaul, design system consolidation first

---

## 1. Design Philosophy

### Goals
- **Clear visual hierarchy** - Your eye should know where to look first on every screen
- **Consistent component language** - ONE button system, ONE card system, ONE interaction pattern
- **Premium feel** - Smooth animations, thoughtful spacing, confident color usage
- **Medical professional trust** - Clean, confident, not toylike - but not boring either

### Design Principles
1. **Consolidate, don't duplicate** - Merge two button systems into one, two card systems into one, two theme systems into one
2. **Warm, inviting palette** - Use the unused warm tokens (`#FFF5EE`, `#FFF7EC`) as the actual app background instead of cold `#FAFBFC`
3. **Primary is blue, accents are semantic** - Stop the blue-vs-purple confusion. Blue for primary actions, green/red/orange for status
4. **Progressive disclosure** - Dashboard shows summary, drill-down for detail
5. **White space is a feature** - More breathing room between sections, less card nesting

---

## 2. Design System Consolidation (Must Do First)

### 2.1 Merge Theme Systems
- Consolidate `tokens.ts` + `theme.ts` into a single `theme.ts` that is the sole source of truth
- Use the warm palette from tokens as actual backgrounds
- Remove the `hex()` no-op function from tokens

### 2.2 Unified Button Component
Replace `Button` + `PremiumButton` with one `Button` component:
- **Variants:** `primary`, `secondary`, `outline`, `destructive`, `ghost`
- **Single border-radius:** 8px (compromise between old 5px and Premium's 16px)
- **Consistent ledge effect:** 4px bottom shadow on primary/destructive, 2px on secondary
- **Sizes:** `sm` (36px), `md` (44px), `lg` (52px)
- **Uses Reanimated** for all animations

### 2.3 Unified Card Component
Replace `Card` + `PremiumCard` with one `Card` component:
- **Variants:** `elevated` (shadow, no border), `outlined` (border, no shadow), `filled` (colored bg)
- **Single border-radius:** 12px
- **Consistent padding:** 16px default, 20px for feature cards
- **Optional press animation** (scale 0.98)

### 2.4 Remove AnimatedGradientBackground from most screens
- Keep it ONLY on Dashboard (hero screen)
- Other screens: use solid warm background (`#FFF5EE`) - cleaner, faster, distinct screen identity
- This alone will make screens feel less samey

---

## 3. Screen-by-Screen Redesign

### 3.1 Dashboard (Hero Screen)
**Current:** Wall of same-looking white cards stacked vertically
**New Design:**
- **Hero progress section** at top - larger, bolder, the clear focal point
  - Bigger progress ring (200px), bolder percentage text
  - 4 stat capsules in a 2x2 grid below the ring (keep the gradient tint, they work well)
  - Warm gradient background ONLY behind this section
- **Remove double-chevron scroll indicator** - replace with content peek (next section partially visible)
- **Quick actions row** - horizontal scrollable pills: "+ Add Entry", "Upload Certificate", "Add License"
- **License warnings** - keep current design but with more compact cards
- **Recent activity** - show 3-5 entries in a more compact list (single line per entry)
- **Licenses overview** - compact summary cards, not nested PremiumCards

### 3.2 CME History
**Current:** FlatList with Card variant="entry" (5px radius, bordered)
**New Design:**
- Remove AnimatedGradientBackground - use warm solid bg
- Sticky search bar at top with year filter pills inline
- Entry cards: unified Card component (12px radius), cleaner layout
- Stats bar: more prominent, use primary blue (not purple)
- Action buttons: icon-only with tooltips instead of text (Edit=pencil, Copy=copy, Delete=trash)
- Swipe-to-delete gesture on entry cards (optional enhancement)

### 3.3 Certificate Vault
**Current:** 2-column grid with cycling heights, tiny 9px button text
**New Design:**
- Remove AnimatedGradientBackground - warm solid bg
- Upload buttons: larger, clearer text (12px min), horizontal row with icons + labels
- Grid: true 2-column with consistent card heights, image preview with overlay info
- Better empty state illustration

### 3.4 Settings
**Current:** Many nested sections with inconsistent card treatments
**New Design:**
- Remove AnimatedGradientBackground - warm solid bg
- Grouped sections with section headers (like iOS Settings)
- Profile section: compact card with avatar + name + role inline
- Clean list items with consistent icon + label + value + chevron pattern
- Danger zone: simpler design, just red-tinted row items at bottom

### 3.5 Form Screens (AddCME, AddLicense, AddReminder)
**Current:** PremiumCard wrapped forms with purple-gradient PremiumButtons
**New Design:**
- Remove AnimatedGradientBackground - warm solid bg
- Form fields with updated Input component (cleaner borders, better focus states)
- Action buttons use unified Button component (blue primary, not purple gradient)
- Better date picker integration (modal on iOS)

### 3.6 Notification Settings
**Current:** Outlier - no gradient bg, uses Card not PremiumCard, no entrance animations
**New Design:**
- Align with new Settings pattern: warm solid bg, grouped sections
- Consistent card and toggle styling

### 3.7 Onboarding
**Current:** Hardcoded colors/sizes, purple gradient buttons, inconsistent with main app
**New Design:**
- Use the new unified theme tokens throughout
- Keep AnimatedGradientBackground (onboarding should feel special)
- Replace PremiumButton with unified Button (primary variant)
- Fix inconsistent naming (ProfessionScreen is actually name input)

---

## 4. Animation Overhaul

### 4.1 Simplify Entrance Animations
- Replace 15+ Animated.Value refs per screen with 2-3 Reanimated shared values
- Single stagger controller instead of manual setTimeout chains
- Remove all dead shadow animation code

### 4.2 Standard Transitions
- Screen enter: fade + slide up (20px) with spring, 300ms
- Card stagger: 80ms delay between cards (down from 150ms)
- Tab switch: keep current blob indicator (it works well)

### 4.3 Micro-interactions
- Button press: scale(0.97) + ledge disappear (keep current good pattern)
- Card press: scale(0.98) with spring
- Pull-to-refresh: keep current with sound

---

## 5. Typography Scale Update

### Standardize Sizes
- **Display:** 30px/700 - Progress percentage, hero numbers
- **Heading 1:** 24px/700 - Screen section titles
- **Heading 2:** 20px/600 - Card titles, section headers
- **Heading 3:** 16px/600 - Sub-headers, form labels
- **Body:** 14px/400 - Main content text
- **Body Small:** 13px/400 - Secondary content
- **Caption:** 12px/500 - Stat labels, metadata, badges
- **Micro:** 10px/600 - Capsule labels (uppercase only)

Remove all instances of 9px, 10px (except uppercase capsule labels), 11px text.

---

## 6. Color Palette Refinement

### Primary Palette
- **Primary:** `hsl(212 100% 40%)` (keep - strong blue)
- **Primary Dark:** `hsl(212 100% 30%)` (keep - header gradient)
- **Primary Light:** `hsl(212 80% 95%)` (new - light blue tint for selections)

### Background Palette (USE THE WARM TOKENS)
- **App Background:** `#FFF5EE` (warm seashell - from tokens, currently unused!)
- **Card Surface:** `#FFFFFF`
- **Section Background:** `#FFF7EC` (slightly warmer)
- **Accent Background:** `#F8FAFC` (cool accent for contrast)

### Semantic Colors (keep current)
- **Success:** `hsl(158 64% 52%)`
- **Warning:** `hsl(36 92% 50%)`
- **Error:** `hsl(0 83% 57%)`
- **Info:** `hsl(217 91% 60%)`

### Remove Confusion
- **No more purple gradient buttons** - primary is blue everywhere
- Purple only for stats/capsules accent where it adds variety
- `#667EEA` / `#764BA2` gradient removed from buttons

---

## 7. Implementation Order

### Phase A: Foundation (Do First)
1. Consolidate theme system (merge tokens.ts into theme.ts)
2. Build unified Button component (replace Button + PremiumButton)
3. Build unified Card component (replace Card + PremiumCard)
4. Update StandardHeader to use new theme tokens

### Phase B: Core Screens
5. Redesign Dashboard layout and hierarchy
6. Redesign CME History with new Card component
7. Redesign Settings with grouped sections
8. Redesign Certificate Vault

### Phase C: Form Screens
9. Update AddCME form with new Button/Card
10. Update AddLicense form
11. Update AddReminder form
12. Update ProfileEdit

### Phase D: Polish
13. Simplify animation system (replace Animated with Reanimated)
14. Update onboarding screens to use new theme
15. Align NotificationSettings with new patterns
16. Final consistency pass

---

## 8. Multi-Cycle Awareness

The UI overhaul must prepare for the upcoming multi-cycle tracking feature:
- Dashboard progress section should be designed to show multiple progress rings or a switchable view
- Settings needs a "Tracking Cycles" section that will house the toggle and cycle management
- The Card component needs to support a "compact" mode for showing multiple cycle summaries
- CME History filters may need a cycle filter alongside the year filter

---

## 9. Files Affected

### New Files
- None (consolidating into existing files)

### Major Rewrites
- `src/constants/theme.ts` - Consolidated theme system
- `src/components/common/Button.tsx` - Unified button
- `src/components/common/Card.tsx` - Unified card
- `src/screens/dashboard/DashboardScreen.tsx` - Layout redesign
- `src/screens/settings/SettingsScreen.tsx` - Grouped sections

### Moderate Updates
- `src/components/dashboard/ProgressCard.tsx`
- `src/components/dashboard/RecentEntriesSection.tsx`
- `src/components/dashboard/LicensesSection.tsx`
- `src/screens/cme/CMEHistoryScreen.tsx`
- `src/screens/vault/CertificateVaultScreen.tsx`
- `src/navigation/MainTabNavigator.tsx`
- All form screens (AddCME, AddLicense, AddReminder, ProfileEdit)
- All onboarding screens

### Minor Updates
- Component imports throughout (PremiumCard -> Card, PremiumButton -> Button)
- Style cleanup in all files

### Files to Delete
- `src/theme/tokens.ts` (merged into theme.ts, keep withAlpha utility)
- `src/components/common/PressableFX.tsx` (functionality merged into Button/Card)
