// Consolidated Design System - CME Tracker v4.0
// Single source of truth for all design tokens, colors, typography, and spacing

// ─── Color Utilities ────────────────────────────────────────────────────────

/**
 * Safely apply alpha transparency to any color format (HSL or hex).
 * @param color - HSL string like 'hsl(212 100% 40%)' or hex like '#0066CC'
 * @param hexAlpha - Two-character hex alpha string (e.g., '40' = ~25%, '80' = ~50%, 'CC' = ~80%)
 * @returns A valid color string with alpha applied
 */
export const withAlpha = (color: string, hexAlpha: string): string => {
  const alpha = parseInt(hexAlpha, 16) / 255;

  // Handle HSL format: 'hsl(h s% l%)' → 'hsla(h, s%, l%, alpha)'
  const hslMatch = color.match(/^hsl\(\s*(\d+)\s+(\d+)%\s+(\d+)%\s*\)$/);
  if (hslMatch) {
    return `hsla(${hslMatch[1]}, ${hslMatch[2]}%, ${hslMatch[3]}%, ${alpha.toFixed(3)})`;
  }

  // Handle hex format: '#RRGGBB' → '#RRGGBBAA'
  if (color.startsWith('#')) {
    return color + hexAlpha;
  }

  // Fallback
  return color;
};

// ─── Raw Design Tokens ──────────────────────────────────────────────────────

export const tokens = {
  color: {
    // Brand colors
    primary:        'hsl(212 100% 40%)', // #0066CC
    primaryDark:    'hsl(212 100% 30%)', // #004A99
    primaryLight:   'hsl(212 60% 55%)',  // ~#3385D6
    primaryDisabled: 'hsl(212 30% 80%)',

    // Base colors
    white:          'hsl(0 0% 100%)',    // #FFFFFF
    black:          'hsl(0 0% 0%)',      // #000000

    // Warm app backgrounds (the actual palette)
    appBackground:  '#FFF5EE',           // Warm seashell - main screen background
    sectionBg:      '#FFF7EC',           // Slightly warmer - section backgrounds
    cardBg:         '#FBFBF9',           // Light warm gray - card backgrounds

    // Gray scale
    gray50:         'hsl(210 20% 98%)',  // #F9FAFB
    gray100:        'hsl(210 20% 96%)',  // #F3F4F6
    gray200:        'hsl(214 20% 89%)',  // #E5E7EB
    gray300:        'hsl(216 18% 72%)',  // #D1D5DB
    gray400:        'hsl(220 10% 62%)',  // #9CA3AF
    gray500:        'hsl(220 9% 46%)',   // #6B7280
    gray600:        'hsl(215 14% 34%)',  // #4B5563
    gray700:        'hsl(215 28% 24%)',  // #374151
    gray800:        'hsl(215 28% 14%)',  // #1F2937
    gray900:        'hsl(222 47% 11%)',  // #111827

    // Semantic
    selectedBg:     'hsl(212 65% 92%)',  // #E6F0FA
    success:        'hsl(158 64% 52%)',  // #10B981
    warningBg:      'hsl(33 100% 95%)', // #FFF7ED
    warningBorder:  'hsl(36 92% 50%)',  // #F59E0B
    warningText:    'hsl(26 91% 31%)',  // #92400E
    error:          'hsl(0 83% 57%)',   // #EF4444
    errorDisabled:  'hsl(0 30% 75%)',
    info:           'hsl(217 91% 60%)', // #3B82F6
  },

  radius: {
    card: 12,
    button: 8,
    chip: 999,
    small: 4,
    medium: 8,
    large: 16,
  },

  space: {
    0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24,
    7: 28, 8: 32, 10: 40, 12: 48, 16: 64, 20: 80,
  },

  fontSize: {
    micro: 10,   // Capsule labels (uppercase only)
    xs: 12,      // Caption
    sm: 14,      // Body
    base: 16,    // Heading 3 / form labels
    lg: 18,
    xl: 20,      // Heading 2
    xxl: 24,     // Heading 1
    xxxl: 30,    // Display
    xxxxl: 36,
  },

  fontWeight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
  },

  shadow: {
    card: {
      offset: { width: 0, height: 2 },
      radius: 6,
      opacity: 0.04,
      color: '#000',
    },
    elevated: {
      offset: { width: 0, height: 4 },
      radius: 10,
      opacity: 0.06,
      color: '#000',
    },
    ledge: {
      primary: {
        offset: { width: 0, height: 5 },
        radius: 0,
        opacity: 1,
        color: 'hsl(212 100% 30%)',
      },
      gray: {
        offset: { width: 0, height: 2 },
        radius: 0,
        opacity: 1,
        color: 'hsl(216 18% 72%)',
      },
      error: {
        offset: { width: 0, height: 2 },
        radius: 0,
        opacity: 1,
        color: 'hsl(0 83% 45%)',
      },
    },
  },
} as const;

// Legacy passthrough utility (kept for any remaining references)
export const hex = (hsl: string) => hsl;

// Type exports for tokens
export type ColorToken = keyof typeof tokens.color;
export type RadiusToken = keyof typeof tokens.radius;
export type SpaceToken = keyof typeof tokens.space;
export type FontSizeToken = keyof typeof tokens.fontSize;
export type FontWeightToken = keyof typeof tokens.fontWeight;

// Simple color getter
export const getColor = (colorName: ColorToken): string => {
  return tokens.color[colorName];
};

// ─── Semantic Theme ─────────────────────────────────────────────────────────

export const theme = {
  colors: {
    // Primary
    primary: tokens.color.primary,
    primaryDark: tokens.color.primaryDark,
    primaryLight: tokens.color.primaryLight,

    // Secondary
    secondary: tokens.color.success,
    secondaryDark: 'hsl(158 64% 42%)',
    secondaryLight: 'hsl(158 64% 62%)',

    // Base
    white: tokens.color.white,
    black: tokens.color.black,

    // Gray scale
    gray: {
      50: tokens.color.gray50,
      100: tokens.color.gray100,
      200: tokens.color.gray200,
      300: tokens.color.gray300,
      400: tokens.color.gray400,
      500: tokens.color.gray500,
      600: tokens.color.gray600,
      700: tokens.color.gray700,
      800: tokens.color.gray800,
      900: tokens.color.gray900,
      light: tokens.color.gray100,
      medium: tokens.color.gray400,
      dark: tokens.color.gray600,
    },

    // Semantic
    success: tokens.color.success,
    warning: tokens.color.warningBorder,
    error: tokens.color.error,
    info: tokens.color.info,

    // Backgrounds - Warm palette
    background: tokens.color.appBackground,  // #FFF5EE warm seashell
    surface: '#FFFFFF',
    card: '#FFFFFF',
    accent: '#F8FAFC',
    sectionBg: tokens.color.sectionBg,       // #FFF7EC slightly warmer

    // Modern accent colors
    purple: '#8B5CF6',
    blue: '#3B82F6',
    emerald: '#10B981',
    orange: '#F59E0B',

    // Text
    text: {
      primary: tokens.color.gray900,
      secondary: tokens.color.gray500,
      disabled: tokens.color.gray400,
      inverse: tokens.color.white,
    },

    // Button
    button: {
      primary: tokens.color.primary,
      primaryPressed: tokens.color.primaryDark,
      secondary: tokens.color.gray100,
      secondaryPressed: tokens.color.gray200,
      disabled: tokens.color.gray200,
      text: tokens.color.white,
      textSecondary: tokens.color.gray700,
      textDisabled: tokens.color.gray400,
    },

    // Border
    border: {
      light: tokens.color.gray200,
      medium: tokens.color.gray300,
      dark: tokens.color.gray400,
    },
  },

  typography: {
    fontFamily: {
      regular: 'System',
      medium: 'System',
      bold: 'System',
    },
    fontSize: {
      micro: 10,   // Capsule labels (uppercase only)
      xs: 12,      // Caption, metadata, badges
      sm: 14,      // Body text
      base: 16,    // Sub-headers, form labels
      lg: 18,
      xl: 20,      // Card titles, section headers
      xxl: 24,     // Screen section titles
      xxxl: 30,    // Display, hero numbers
      xxxxl: 36,
    },
    fontWeight: {
      normal: '400' as const,
      medium: '500' as const,
      semibold: '600' as const,
      bold: '700' as const,
    },
    lineHeight: {
      tight: 1.2,
      normal: 1.5,
      relaxed: 1.625,
    },
  },

  spacing: {
    0: 0, 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24,
    8: 32, 10: 40, 12: 48, 16: 64, 20: 80, 24: 96,
  },

  borderRadius: {
    none: 0,
    sm: 4,
    small: 4,
    base: 8,     // Unified button radius (was 5px)
    md: 8,
    medium: 8,
    lg: 12,      // Unified card radius
    xl: 12,
    xxl: 16,
    full: 9999,
  },

  shadows: {
    button: {
      unpressed: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 5 },
        shadowOpacity: 0.15,
        shadowRadius: 0,
        elevation: 5,
      },
      pressed: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.1,
        shadowRadius: 0,
        elevation: 1,
      },
    },
    small: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 1 },
      shadowOpacity: 0.05,
      shadowRadius: 2,
      elevation: 1,
    },
    medium: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 6,
      elevation: 4,
    },
    large: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 10 },
      shadowOpacity: 0.15,
      shadowRadius: 15,
      elevation: 10,
    },
    // Card shadow variants
    card: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 3,
    },
    cardElevated: {
      shadowColor: '#000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.1,
      shadowRadius: 12,
      elevation: 6,
    },
  },

  animation: {
    duration: {
      fast: 200,
      medium: 300,
      slow: 500,
    },
    easing: {
      easeOut: 'ease-out',
      easeIn: 'ease-in',
      easeInOut: 'ease-in-out',
    },
  },

  layout: {
    screenPadding: 20,
    cardPadding: 16,
    featureCardPadding: 20,
    buttonHeight: 48,
    inputHeight: 48,
    headerHeight: 60,
    tabBarHeight: 80,
  },

  progress: {
    background: tokens.color.gray200,
    fill: tokens.color.primary,
    text: tokens.color.gray700,
  },
} as const;

export type Theme = typeof theme;
export const getTheme = () => theme;

// ─── Common Styles ──────────────────────────────────────────────────────────

export const commonStyles = {
  container: {
    flex: 1,
    backgroundColor: tokens.color.appBackground,
    padding: 20,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 3,
  },
  button: {
    height: 48,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  input: {
    height: 48,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: tokens.color.gray200,
    paddingHorizontal: 16,
    fontSize: 16,
    backgroundColor: tokens.color.white,
  },
  text: {
    primary: {
      color: tokens.color.gray900,
      fontSize: 16,
      fontWeight: '400',
    },
    secondary: {
      color: tokens.color.gray500,
      fontSize: 14,
      fontWeight: '400',
    },
    heading: {
      color: tokens.color.gray900,
      fontSize: 24,
      fontWeight: '700',
    },
  },
} as const;
