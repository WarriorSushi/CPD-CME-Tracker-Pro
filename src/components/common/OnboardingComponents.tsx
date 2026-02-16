import React, { useEffect, useRef } from 'react';
import {
  View,
  StyleSheet,
  Animated,
  Dimensions,
  ViewStyle,
  StyleProp,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { theme } from '../../constants/theme';

// Re-export unified components as PremiumButton/PremiumCard for backwards compat
import { Button } from './Button';
import { Card, CardProps } from './Card';
import { ButtonProps } from '../../types';

const { width } = Dimensions.get('window');

/**
 * PremiumButton - backwards-compatible wrapper around unified Button.
 * Maps old PremiumButton API to new Button API.
 */
interface PremiumButtonProps {
  title: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  enableSound?: boolean;
  soundVolume?: number;
  accessibilityLabel?: string;
  accessibilityHint?: string;
}

export const PremiumButton: React.FC<PremiumButtonProps> = ({
  variant = 'primary',
  enableSound = true,
  ...props
}) => {
  // Map old variants to new unified variants
  const mappedVariant: ButtonProps['variant'] =
    variant === 'ghost' ? 'ghost' :
    variant === 'secondary' ? 'secondary' :
    'primary';

  return (
    <Button
      {...props}
      variant={mappedVariant}
      enableSound={enableSound}
      size="lg"
    />
  );
};

/**
 * PremiumCard - backwards-compatible wrapper around unified Card.
 */
interface PremiumCardProps {
  children: React.ReactNode;
  selected?: boolean;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
}

export const PremiumCard: React.FC<PremiumCardProps> = ({
  selected = false,
  ...props
}) => {
  return (
    <Card
      {...props}
      variant={selected ? 'selected' : 'elevated'}
    />
  );
};

/**
 * AnimatedGradientBackground - warm mesh gradient with floating orbs.
 * Used ONLY on Dashboard (hero screen) and Onboarding.
 */
export const AnimatedGradientBackground: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const animation1 = useRef(new Animated.Value(0)).current;
  const animation2 = useRef(new Animated.Value(0)).current;
  const animation3 = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.loop(
      Animated.parallel([
        Animated.sequence([
          Animated.timing(animation1, {
            toValue: 1,
            duration: 8000,
            useNativeDriver: true,
          }),
          Animated.timing(animation1, {
            toValue: 0,
            duration: 8000,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(animation2, {
            toValue: 1,
            duration: 10000,
            delay: 1000,
            useNativeDriver: true,
          }),
          Animated.timing(animation2, {
            toValue: 0,
            duration: 10000,
            useNativeDriver: true,
          }),
        ]),
        Animated.sequence([
          Animated.timing(animation3, {
            toValue: 1,
            duration: 12000,
            delay: 2000,
            useNativeDriver: true,
          }),
          Animated.timing(animation3, {
            toValue: 0,
            duration: 12000,
            useNativeDriver: true,
          }),
        ]),
      ])
    ).start();
  }, []);

  return (
    <View style={StyleSheet.absoluteFillObject}>
      {/* Base gradient - warm blue tones (no purple) */}
      <LinearGradient
        colors={['#EBF4FF', '#E0EEFF', '#DBEAFE']}
        style={StyleSheet.absoluteFillObject}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
      />

      {/* Animated gradient orbs */}
      <Animated.View
        style={[
          styles.gradientOrb,
          {
            transform: [
              {
                translateX: animation1.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-100, 100],
                }),
              },
              {
                translateY: animation1.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-50, 50],
                }),
              },
              {
                scale: animation1.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [1, 1.2, 1],
                }),
              },
            ],
            opacity: 0.6,
          },
        ]}
      >
        <LinearGradient
          colors={['rgba(59, 130, 246, 0.2)', 'rgba(37, 99, 235, 0.1)']}
          style={styles.orb}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.gradientOrb2,
          {
            transform: [
              {
                translateX: animation2.interpolate({
                  inputRange: [0, 1],
                  outputRange: [50, -100],
                }),
              },
              {
                translateY: animation2.interpolate({
                  inputRange: [0, 1],
                  outputRange: [100, -100],
                }),
              },
              {
                scale: animation2.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [1, 1.3, 1],
                }),
              },
            ],
            opacity: 0.5,
          },
        ]}
      >
        <LinearGradient
          colors={['rgba(14, 165, 233, 0.15)', 'rgba(59, 130, 246, 0.08)']}
          style={styles.orb}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
      </Animated.View>

      <Animated.View
        style={[
          styles.gradientOrb3,
          {
            transform: [
              {
                translateX: animation3.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-50, 150],
                }),
              },
              {
                translateY: animation3.interpolate({
                  inputRange: [0, 1],
                  outputRange: [50, -50],
                }),
              },
              {
                scale: animation3.interpolate({
                  inputRange: [0, 0.5, 1],
                  outputRange: [1, 1.1, 1],
                }),
              },
            ],
            opacity: 0.5,
          },
        ]}
      >
        <LinearGradient
          colors={['rgba(59, 130, 246, 0.18)', 'rgba(96, 165, 250, 0.1)']}
          style={styles.orb}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
        />
      </Animated.View>

      <View style={StyleSheet.absoluteFillObject} pointerEvents="box-none">
        {children}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  gradientOrb: {
    position: 'absolute',
    top: '10%',
    left: '10%',
  },
  gradientOrb2: {
    position: 'absolute',
    bottom: '20%',
    right: '10%',
  },
  gradientOrb3: {
    position: 'absolute',
    top: '50%',
    right: '30%',
  },
  orb: {
    width: width * 0.8,
    height: width * 0.8,
    borderRadius: width * 0.4,
  },
});
