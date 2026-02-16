import React, { useCallback } from 'react';
import {
  TouchableOpacity,
  Text,
  StyleSheet,
  ActivityIndicator,
  ViewStyle,
  TextStyle,
  StyleProp,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  interpolate,
  interpolateColor,
  Easing,
} from 'react-native-reanimated';
import { theme, withAlpha } from '../../constants/theme';
import { ButtonProps } from '../../types';
import { HapticsUtils } from '../../utils/HapticsUtils';
import { useSound } from '../../hooks/useSound';

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

/**
 * Unified Button component - single button system for the entire app.
 *
 * Variants:
 *  - primary:     Blue fill, white text, 4px ledge shadow
 *  - secondary:   White fill, gray border, 2px ledge shadow
 *  - outline:     Transparent, gray border, 4px ledge
 *  - destructive: Red fill, white text, 4px ledge
 *  - ghost:       Transparent, no border, subtle press tint
 *
 * Sizes: sm (36px), md (44px, default), lg (52px)
 */
export const Button = React.memo<ButtonProps>(({
  title,
  onPress,
  variant = 'primary',
  size = 'md',
  disabled = false,
  loading = false,
  style,
  textStyle,
  enableSound = false,
  soundVolume,
  accessibilityLabel,
  accessibilityHint,
}) => {
  const pressAnimation = useSharedValue(0);
  const showDisabledStyles = disabled && !loading;
  const canInteract = !disabled && !loading;
  const { playButtonPress, playButtonTap } = useSound({ enabled: enableSound, volume: soundVolume });

  const handlePressIn = () => {
    if (!canInteract) return;
    // Haptic feedback
    switch (variant) {
      case 'destructive':
        HapticsUtils.warning();
        break;
      case 'primary':
        HapticsUtils.medium();
        break;
      default:
        HapticsUtils.light();
        break;
    }
    pressAnimation.value = withTiming(1, {
      duration: 100,
      easing: Easing.out(Easing.quad),
    });
  };

  const handlePressOut = () => {
    if (!canInteract) return;
    pressAnimation.value = withSpring(0, {
      damping: 12,
      stiffness: 200,
      mass: 0.8,
    });
  };

  const handlePress = useCallback(async () => {
    if (!canInteract) return;
    // Play sound
    if (enableSound) {
      try {
        if (variant === 'primary') {
          await playButtonPress();
        } else {
          await playButtonTap();
        }
      } catch { /* sound failure is non-critical */ }
    }
    try {
      await Promise.resolve(onPress());
    } catch (error) {
      __DEV__ && console.error('[Button] onPress error:', error);
    }
  }, [canInteract, enableSound, variant, playButtonPress, playButtonTap, onPress]);

  // Pre-calculate color strings outside worklet
  const colors = {
    primary: theme.colors.primary,
    primaryDark: theme.colors.primaryDark,
    gray100: theme.colors.gray[100],
    gray200: theme.colors.gray[200],
    gray300: theme.colors.gray[300],
    gray400: theme.colors.gray[400],
    gray600: theme.colors.gray[600],
    gray700: theme.colors.gray[700],
    error: theme.colors.error,
    white: theme.colors.white,
  };

  // Animated press style
  const animatedStyle = useAnimatedStyle(() => {
    if (disabled) return {};

    const ledgeHeight = variant === 'ghost' ? 0 : variant === 'secondary' ? 3 : 4;
    const travelDistance = ledgeHeight * 0.8;

    const translateY = interpolate(
      pressAnimation.value,
      [0, 1],
      [-1, travelDistance],
    );
    const borderBottomWidth = interpolate(
      pressAnimation.value,
      [0, 1],
      [ledgeHeight, 0],
    );
    const shadowOpacity = interpolate(
      pressAnimation.value,
      [0, 0.6, 1],
      [0.1, 0.05, 0],
    );

    let backgroundColor;
    let borderColor;

    switch (variant) {
      case 'primary':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          [colors.primary, colors.primaryDark],
        );
        break;
      case 'secondary':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          [colors.white, colors.gray100],
        );
        break;
      case 'outline':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          ['transparent', colors.gray100],
        );
        borderColor = colors.gray400;
        break;
      case 'destructive':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          [colors.error, colors.error],
        );
        break;
      case 'ghost':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          ['transparent', colors.gray100],
        );
        break;
      default:
        backgroundColor = colors.primary;
        break;
    }

    return {
      borderBottomWidth,
      transform: [{ translateY }],
      shadowOpacity,
      backgroundColor,
      ...(borderColor && { borderColor }),
    };
  });

  // Static base styles
  const getBaseStyle = (): ViewStyle => {
    const base: ViewStyle = {
      borderRadius: theme.borderRadius.base, // 8px
      alignItems: 'center',
      justifyContent: 'center',
      paddingHorizontal: theme.spacing[5],
    };

    // Size
    switch (size) {
      case 'sm':
        base.minHeight = 36;
        base.paddingHorizontal = theme.spacing[3];
        break;
      case 'lg':
        base.minHeight = 52;
        base.paddingHorizontal = theme.spacing[6];
        break;
      default: // md
        base.minHeight = 44;
        break;
    }

    // Shadow for non-ghost, non-outline
    if (variant !== 'ghost') {
      base.shadowColor = '#000';
      base.shadowOffset = { width: 0, height: 4 };
      base.shadowRadius = 0;
      base.elevation = 4;
      base.shadowOpacity = disabled ? 0.05 : 0.1;
    }

    return base;
  };

  const getVariantStyle = (): ViewStyle & { color: string } => {
    switch (variant) {
      case 'secondary':
        return {
          backgroundColor: showDisabledStyles ? colors.gray200 : colors.white,
          borderWidth: 1,
          borderColor: showDisabledStyles ? colors.gray300 : colors.gray300,
          borderBottomWidth: showDisabledStyles ? 1 : 3,
          borderBottomColor: showDisabledStyles ? colors.gray300 : colors.gray400,
          color: showDisabledStyles ? colors.gray600 : colors.gray700,
        };
      case 'outline':
        return {
          backgroundColor: 'transparent',
          borderWidth: 1,
          borderColor: showDisabledStyles ? colors.gray300 : colors.gray400,
          borderBottomWidth: showDisabledStyles ? 1 : 4,
          borderBottomColor: showDisabledStyles ? colors.gray300 : colors.gray400,
          color: showDisabledStyles ? colors.gray600 : theme.colors.text.primary,
        };
      case 'destructive':
        return {
          backgroundColor: showDisabledStyles ? colors.gray300 : colors.error,
          borderBottomWidth: showDisabledStyles ? 0 : 4,
          borderBottomColor: showDisabledStyles ? colors.gray400 : colors.error,
          color: showDisabledStyles ? colors.gray700 : colors.white,
        };
      case 'ghost':
        return {
          backgroundColor: 'transparent',
          color: showDisabledStyles ? colors.gray400 : theme.colors.text.secondary,
        };
      default: // primary
        return {
          backgroundColor: showDisabledStyles ? colors.gray300 : colors.primary,
          borderBottomWidth: showDisabledStyles ? 0 : 4,
          borderBottomColor: showDisabledStyles ? colors.gray400 : colors.primaryDark,
          color: showDisabledStyles ? colors.gray700 : colors.white,
        };
    }
  };

  const baseStyle = getBaseStyle();
  const variantStyle = getVariantStyle();

  const buttonStyle: StyleProp<ViewStyle> = [
    baseStyle,
    variantStyle,
    ...(Array.isArray(style) ? style : style ? [style] : []),
  ];

  const finalTextStyle: StyleProp<TextStyle> = [
    styles.text,
    size === 'sm' && styles.textSm,
    size === 'lg' && styles.textLg,
    { color: variantStyle.color },
    textStyle,
  ];

  return (
    <AnimatedTouchableOpacity
      style={[buttonStyle, animatedStyle]}
      onPress={handlePress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={!canInteract}
      activeOpacity={1}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: !canInteract, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variantStyle.color} />
      ) : (
        <Text style={finalTextStyle}>{title}</Text>
      )}
    </AnimatedTouchableOpacity>
  );
});

const styles = StyleSheet.create({
  text: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.semibold,
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  textSm: {
    fontSize: theme.typography.fontSize.xs,
  },
  textLg: {
    fontSize: theme.typography.fontSize.base,
  },
});
