import React, { useEffect } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  withSpring,
  withRepeat,
  withSequence,
  Easing,
  interpolate,
  useAnimatedProps,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, LinearGradient as SvgLinearGradient, Stop } from 'react-native-svg';
import { theme } from '../../constants/theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface SimpleProgressRingProps {
  size?: number;
  strokeWidth?: number;
  progress: number; // 0 to 1
  color?: string;
  backgroundColor?: string;
  duration?: number;
  children?: React.ReactNode;
}

export const SimpleProgressRing: React.FC<SimpleProgressRingProps> = ({
  size = 160,
  strokeWidth = 14,
  progress,
  color,
  backgroundColor,
  duration = 1500,
  children,
}) => {
  const ringColor = color || theme.colors.primary;
  const scaleValue = useSharedValue(1);
  const glowPulse = useSharedValue(0);
  const animatedProgress = useSharedValue(0);

  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;

  useEffect(() => {
    // Animate progress fill
    animatedProgress.value = withTiming(progress, {
      duration: duration,
      easing: Easing.bezier(0.25, 0.1, 0.25, 1),
    });

    // Subtle continuous glow pulse when there's progress
    if (progress > 0) {
      glowPulse.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 2000, easing: Easing.inOut(Easing.ease) }),
          withTiming(0, { duration: 2000, easing: Easing.inOut(Easing.ease) })
        ),
        -1, // infinite
        false
      );
    }

    // Celebration pulse when completed
    if (progress >= 0.99) {
      scaleValue.value = withSpring(1.04, { damping: 12, stiffness: 100 }, () => {
        scaleValue.value = withSpring(1, { damping: 12, stiffness: 100 });
      });
    }
  }, [progress]);

  // Animated container scale
  const containerStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scaleValue.value }],
  }));

  // Animated glow opacity
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(glowPulse.value, [0, 1], [0.15, 0.4]),
  }));

  // Animated progress arc
  const animatedProps = useAnimatedProps(() => {
    const strokeDashoffset = circumference * (1 - animatedProgress.value);
    return {
      strokeDashoffset,
    };
  });

  const percentage = Math.round(progress * 100);

  return (
    <Animated.View style={[styles.container, { width: size, height: size }, containerStyle]}>
      {/* Outer glow ring */}
      <Animated.View
        style={[
          styles.glowRing,
          {
            width: size + 24,
            height: size + 24,
            borderRadius: (size + 24) / 2,
            borderColor: ringColor,
          },
          glowStyle,
        ]}
      />

      {/* Soft shadow beneath the ring */}
      <View
        style={[
          styles.softShadow,
          {
            width: size - 8,
            height: size - 8,
            borderRadius: (size - 8) / 2,
          },
        ]}
      />

      {/* SVG Progress Ring */}
      <Svg width={size} height={size} style={styles.svg}>
        <Defs>
          {/* Gradient for the progress arc */}
          <SvgLinearGradient id="progressGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#60A5FA" stopOpacity="1" />
            <Stop offset="50%" stopColor={ringColor} stopOpacity="1" />
            <Stop offset="100%" stopColor="#1E40AF" stopOpacity="1" />
          </SvgLinearGradient>
          {/* Subtle gradient for the track */}
          <SvgLinearGradient id="trackGradient" x1="0%" y1="0%" x2="100%" y2="100%">
            <Stop offset="0%" stopColor="#E8ECF1" stopOpacity="0.6" />
            <Stop offset="100%" stopColor="#F1F3F6" stopOpacity="0.4" />
          </SvgLinearGradient>
        </Defs>

        {/* Background track circle */}
        <Circle
          cx={center}
          cy={center}
          r={radius}
          stroke="url(#trackGradient)"
          strokeWidth={strokeWidth}
          fill="none"
        />

        {/* Progress arc with gradient */}
        <AnimatedCircle
          cx={center}
          cy={center}
          r={radius}
          stroke="url(#progressGradient)"
          strokeWidth={strokeWidth}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          animatedProps={animatedProps}
          transform={`rotate(-90, ${center}, ${center})`}
        />
      </Svg>

      {/* Inner circle background for clean center */}
      <View
        style={[
          styles.innerCircle,
          {
            width: size - strokeWidth * 2 - 12,
            height: size - strokeWidth * 2 - 12,
            borderRadius: (size - strokeWidth * 2 - 12) / 2,
          },
        ]}
      />

      {/* Content in center */}
      <View
        style={styles.content}
        accessible={true}
        accessibilityLabel={`Progress: ${percentage}% complete`}
        accessibilityHint="Annual CME requirement progress"
        accessibilityRole="progressbar"
      >
        {children || (
          <View style={styles.defaultContent}>
            <Text style={styles.percentageNumber}>{percentage}</Text>
            <Text style={styles.percentSign}>%</Text>
            {progress >= 0.99 ? (
              <Text style={styles.completeText}>Complete!</Text>
            ) : (
              <Text style={styles.subtitleText}>completed</Text>
            )}
          </View>
        )}
      </View>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  glowRing: {
    position: 'absolute',
    borderWidth: 3,
    // The borderColor is set dynamically
  },
  softShadow: {
    position: 'absolute',
    backgroundColor: 'white',
    shadowColor: '#3B82F6',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 8,
  },
  svg: {
    position: 'absolute',
  },
  innerCircle: {
    position: 'absolute',
    backgroundColor: 'white',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 4,
    elevation: 1,
  },
  content: {
    position: 'absolute',
    justifyContent: 'center',
    alignItems: 'center',
  },
  defaultContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  percentageNumber: {
    fontSize: 42,
    fontWeight: '700',
    color: theme.colors.text.primary,
    letterSpacing: -1,
    lineHeight: 48,
  },
  percentSign: {
    fontSize: 16,
    fontWeight: '600',
    color: theme.colors.text.secondary,
    marginTop: -4,
  },
  subtitleText: {
    fontSize: 12,
    fontWeight: '500',
    color: theme.colors.text.secondary,
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  completeText: {
    fontSize: 13,
    color: theme.colors.success,
    fontWeight: '600',
    marginTop: 2,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
});

export default SimpleProgressRing;
