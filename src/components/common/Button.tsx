import React from 'react';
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
import { theme } from '../../constants/theme';
import { ButtonProps } from '../../types';
import { HapticsUtils } from '../../utils/HapticsUtils';

const AnimatedTouchableOpacity = Animated.createAnimatedComponent(TouchableOpacity);

export const Button = React.memo<ButtonProps>(({
  title,
  onPress,
  variant = 'primary',
  size = 'medium',
  disabled = false,
  loading = false,
  style,
  textStyle,
  accessibilityLabel,
  accessibilityHint,
}) => {
  const pressAnimation = useSharedValue(0);
  const showDisabledStyles = disabled && !loading;

  const handlePressIn = () => {
    if (!disabled) { // No animation for disabled buttons
      // Add haptic feedback based on button variant
      switch (variant) {
        case 'destructive':
          HapticsUtils.warning();
          break;
        case 'primary':
          HapticsUtils.medium();
          break;
        case 'outline':
          HapticsUtils.light();
          break;
        default:
          HapticsUtils.light();
          break;
      }
      
      pressAnimation.value = withTiming(1, { 
        duration: 100, 
        easing: Easing.out(Easing.quad) 
      });
    }
  };

  const handlePressOut = () => {
    if (!disabled) { // No animation for disabled buttons
      pressAnimation.value = withSpring(0, {
        damping: 12,
        stiffness: 200,
        mass: 0.8,
      });
    }
  };

  // Pre-calculate colors outside animation context
  const colors = {
    primary: theme.colors.primary,
    primaryDark: theme.colors.primaryDark,
    gray100: theme.colors.gray[100],
    gray300: theme.colors.gray[300],
    gray400: theme.colors.gray[400],
    gray600: theme.colors.gray[600],
    gray700: theme.colors.gray[700],
    error: theme.colors.error,
    white: theme.colors.white,
  };

  // Enhanced tactile animation with color interpolation and reduced travel
  const animatedStyle = useAnimatedStyle(() => {
    // Skip animations entirely for disabled buttons
    if (disabled) {
      return {};
    }
    
    const ledgeHeight = variant === 'outline' ? 5 : 5; // All buttons get 5px ledge
    const travelDistance = ledgeHeight * 0.8; // Reduced travel distance
    
    // Position with bounce-back overtravel
    const translateY = interpolate(
      pressAnimation.value, 
      [0, 1], 
      [-1, travelDistance] // Start slightly above resting, travel down with overtravel
    );
    
    // Ledge shadow (border-bottom) disappears on press
    const borderBottomWidth = interpolate(pressAnimation.value, [0, 1], [ledgeHeight, 0]);
    
    // Shadow fades faster than movement for depth illusion
    const shadowOpacity = interpolate(pressAnimation.value, [0, 0.6, 1], [0.1, 0.05, 0]);
    
    // Color interpolation based on variant
    let backgroundColor, borderColor;
    
    switch (variant) {
      case 'primary':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          [colors.primary, colors.primaryDark]
        );
        break;
        
      case 'outline':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          ['transparent', colors.gray100]
        );
        borderColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          [colors.gray400, colors.gray400] // Keep darker ledge color consistent
        );
        break;
        
      case 'destructive':
        backgroundColor = interpolateColor(
          pressAnimation.value,
          [0, 1],
          [colors.error, colors.error] 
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

  const getBaseStyle = (): ViewStyle => {
    const baseStyle: ViewStyle = {
      borderRadius: theme.borderRadius.base, // Standardized to 5px
      alignItems: 'center',
      justifyContent: 'center',
      minHeight: 48,
      paddingHorizontal: theme.spacing[5],
    };

    // Add shadow/elevation for non-outline buttons
    if (variant !== 'outline') {
      baseStyle.shadowColor = '#000';
      baseStyle.shadowOffset = { width: 0, height: 4 };
      baseStyle.shadowRadius = 0;
      baseStyle.elevation = 4;
      
      // Disabled buttons get faint flat shadow, no ledge
      if (disabled) {
        baseStyle.shadowOpacity = 0.05; // Faint shadow
      } else {
        baseStyle.shadowOpacity = 0.1; // Normal shadow
      }
    }

    // Size variations
    if (size === 'small') {
      baseStyle.minHeight = 40;
      baseStyle.paddingHorizontal = theme.spacing[3];
    } else if (size === 'large') {
      baseStyle.minHeight = 56;
      baseStyle.paddingHorizontal = theme.spacing[6];
    }

    return baseStyle;
  };

  const getVariantStyle = (): ViewStyle & TextStyle => {
    switch (variant) {
      case 'outline':
        return {
          backgroundColor: 'transparent',
          borderColor: showDisabledStyles ? colors.gray300 : colors.gray400,
          borderWidth: 1,
          borderBottomWidth: showDisabledStyles ? 1 : 6, // Remove ledge when disabled
          borderBottomColor: showDisabledStyles ? colors.gray300 : colors.gray400,
          color: showDisabledStyles ? colors.gray600 : theme.colors.text.primary,
        };
      case 'destructive':
        return {
          backgroundColor: showDisabledStyles ? colors.gray300 : colors.error,
          borderBottomWidth: showDisabledStyles ? 0 : 5, // Remove ledge when disabled
          borderBottomColor: showDisabledStyles ? colors.gray400 : colors.error,
          color: showDisabledStyles ? colors.gray700 : colors.white,
        };
      default: // primary
        return {
          backgroundColor: showDisabledStyles ? colors.gray300 : colors.primary,
          borderBottomWidth: showDisabledStyles ? 0 : 5, // Remove ledge when disabled
          borderBottomColor: showDisabledStyles ? colors.gray400 : colors.primaryDark,
          color: showDisabledStyles ? colors.gray700 : colors.white,
        };
    }
  };

  const baseStyle = getBaseStyle();
  const variantStyle = getVariantStyle();

  const buttonStyle: StyleProp<ViewStyle> = [
    styles.button,
    baseStyle,
    variantStyle,
    // Removed disabled opacity fade - using proper disabled colors instead
    ...(Array.isArray(style) ? style : style ? [style] : []),
  ];

  const finalTextStyle: StyleProp<TextStyle> = [
    styles.text,
    { color: variantStyle.color },
    // Color is now handled in getVariantStyle for disabled state
    textStyle,
  ];

  return (
    <AnimatedTouchableOpacity
      style={[buttonStyle, animatedStyle]}
      onPress={disabled || loading ? undefined : onPress}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      disabled={disabled || loading}
      activeOpacity={1}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
    >
      {loading ? (
        <ActivityIndicator size="small" color={variantStyle.color as string} />
      ) : (
        <Text style={finalTextStyle}>{title}</Text>
      )}
    </AnimatedTouchableOpacity>
  );
});

const styles = StyleSheet.create({
  button: {
    // Base button styles handled by getBaseStyle
  },
  text: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    textAlign: 'center',
  },
  // Removed opacity-based disabled styling - using proper HSL colors instead
});


