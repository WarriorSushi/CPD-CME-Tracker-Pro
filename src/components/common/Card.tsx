import React, { useRef } from 'react';
import {
  View,
  ViewStyle,
  StyleSheet,
  Text,
  TextStyle,
  TouchableOpacity,
  Animated,
  StyleProp,
} from 'react-native';
import { theme } from '../../constants/theme';

/**
 * Unified Card component - single card system for the entire app.
 *
 * Variants:
 *  - elevated:  Shadow-based depth, no border (default)
 *  - outlined:  1px border, subtle shadow
 *  - filled:    Colored/tinted background, no border
 *  - selected:  Primary border highlight with stronger shadow
 *  - success:   Success color border
 */
export interface CardProps {
  children: React.ReactNode;
  variant?: 'elevated' | 'outlined' | 'filled' | 'selected' | 'success';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  compact?: boolean;
}

export const Card = React.memo<CardProps>(({
  children,
  variant = 'elevated',
  onPress,
  style,
  compact = false,
}) => {
  const scaleAnim = useRef(new Animated.Value(1)).current;

  const handlePressIn = () => {
    if (!onPress) return;
    Animated.spring(scaleAnim, {
      toValue: 0.98,
      tension: 40,
      friction: 8,
      useNativeDriver: true,
    }).start();
  };

  const handlePressOut = () => {
    if (!onPress) return;
    Animated.spring(scaleAnim, {
      toValue: 1,
      tension: 40,
      friction: 8,
      useNativeDriver: true,
    }).start();
  };

  const getVariantStyles = (): ViewStyle => {
    switch (variant) {
      case 'outlined':
        return {
          backgroundColor: theme.colors.card,
          borderWidth: 1,
          borderColor: theme.colors.border.light,
          ...theme.shadows.small,
        };
      case 'filled':
        return {
          backgroundColor: theme.colors.sectionBg,
          borderWidth: 0,
        };
      case 'selected':
        return {
          backgroundColor: theme.colors.card,
          borderWidth: 2,
          borderColor: theme.colors.primary,
          ...theme.shadows.cardElevated,
        };
      case 'success':
        return {
          backgroundColor: theme.colors.card,
          borderWidth: 2,
          borderColor: theme.colors.success,
          ...theme.shadows.small,
        };
      default: // elevated
        return {
          backgroundColor: theme.colors.card,
          borderWidth: 0,
          ...theme.shadows.card,
        };
    }
  };

  const cardContent = (
    <Animated.View
      style={[
        styles.base,
        compact && styles.compact,
        getVariantStyles(),
        { transform: [{ scale: scaleAnim }] },
        style,
      ]}
    >
      {children}
    </Animated.View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        onPressIn={handlePressIn}
        onPressOut={handlePressOut}
        activeOpacity={1}
        accessibilityRole="button"
      >
        {cardContent}
      </TouchableOpacity>
    );
  }

  return cardContent;
});

// Card title sub-component
export interface CardTitleProps {
  children: React.ReactNode;
  variant?: 'default' | 'selected' | 'success';
  style?: StyleProp<TextStyle>;
}

export const CardTitle: React.FC<CardTitleProps> = ({
  children,
  variant = 'default',
  style,
}) => {
  const titleColor = {
    default: theme.colors.text.primary,
    selected: theme.colors.primary,
    success: theme.colors.success,
  }[variant];

  const titleWeight = variant === 'default'
    ? theme.typography.fontWeight.medium
    : theme.typography.fontWeight.semibold;

  return (
    <Text style={[styles.title, { color: titleColor, fontWeight: titleWeight }, style]}>
      {children}
    </Text>
  );
};

const styles = StyleSheet.create({
  base: {
    borderRadius: theme.borderRadius.lg, // 12px
    padding: theme.layout.cardPadding,    // 16px
  },
  compact: {
    padding: theme.spacing[3],            // 12px
  },
  title: {
    fontSize: theme.typography.fontSize.base,
    lineHeight: 20,
  },
});
