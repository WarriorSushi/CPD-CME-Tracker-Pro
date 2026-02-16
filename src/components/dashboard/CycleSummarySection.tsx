import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';
import { Card } from '../common/Card';
import { SvgIcon } from '../common/SvgIcon';
import { theme, withAlpha } from '../../constants/theme';
import { TrackingCycle } from '../../types';
import { MainTabParamList } from '../../types/navigation';

type NavigationProp = StackNavigationProp<MainTabParamList>;

interface CycleSummarySectionProps {
  cycles: Array<TrackingCycle & { completedCredits: number }>;
  onCyclePress?: (cycleId: number) => void;
}

const MAX_VISIBLE_CYCLES = 4;

export const CycleSummarySection: React.FC<CycleSummarySectionProps> = ({
  cycles,
  onCyclePress,
}) => {
  const navigation = useNavigation<NavigationProp>();

  if (!cycles || cycles.length === 0) {
    return (
      <View style={styles.container}>
        <Card variant="elevated">
          <View style={styles.header}>
            <Text style={styles.title}>Tracking Goals</Text>
          </View>
          <Text style={styles.emptyText}>
            No tracking goals yet — Add one in Settings
          </Text>
        </Card>
      </View>
    );
  }

  // Calculate days remaining for each cycle
  const cyclesWithDays = cycles.map(cycle => {
    const now = new Date();
    const endDate = new Date(cycle.endDate);
    const daysRemaining = Math.max(
      0,
      Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
    );
    const percentage = cycle.requiredCredits > 0
      ? Math.min(100, (cycle.completedCredits / cycle.requiredCredits) * 100)
      : 0;

    return { ...cycle, daysRemaining, percentage };
  });

  // Sort by days remaining (most urgent first)
  const sortedCycles = [...cyclesWithDays].sort((a, b) => a.daysRemaining - b.daysRemaining);

  // Take only the first MAX_VISIBLE_CYCLES
  const visibleCycles = sortedCycles.slice(0, MAX_VISIBLE_CYCLES);
  const hasMore = sortedCycles.length > MAX_VISIBLE_CYCLES;

  const handleManage = () => {
    if (onCyclePress) {
      // Navigate to cycle management (using first cycle ID as trigger)
      onCyclePress(cycles[0].id);
    }
  };

  return (
    <View style={styles.container}>
      <Card variant="elevated">
        <View style={styles.header}>
          <Text style={styles.title}>Tracking Goals</Text>
          <TouchableOpacity
            onPress={handleManage}
            style={styles.manageButton}
            activeOpacity={0.7}
          >
            <Text style={styles.manageText}>Manage</Text>
            <SvgIcon name="chevron-right" size={14} color={theme.colors.primary} />
          </TouchableOpacity>
        </View>

        <View style={styles.cyclesList}>
          {visibleCycles.map((cycle, index) => (
            <View
              key={cycle.id}
              style={[
                styles.cycleRow,
                index < visibleCycles.length - 1 && styles.cycleRowBorder,
              ]}
            >
              <View style={styles.cycleHeader}>
                <View style={styles.cycleNameRow}>
                  <View
                    style={[
                      styles.colorDot,
                      { backgroundColor: cycle.color || theme.colors.primary },
                    ]}
                  />
                  <Text style={styles.cycleName} numberOfLines={1}>
                    {cycle.name}
                  </Text>
                </View>
                <View style={styles.cycleStats}>
                  <Text style={styles.creditsText}>
                    {cycle.completedCredits.toFixed(1)}/{cycle.requiredCredits.toFixed(0)}
                  </Text>
                  {cycle.daysRemaining < 30 && (
                    <View style={styles.urgentBadge}>
                      <Text style={styles.urgentBadgeText}>
                        {cycle.daysRemaining}d
                      </Text>
                    </View>
                  )}
                  <TouchableOpacity
                    onPress={() => navigation.navigate('AddCME')}
                    style={[
                      styles.addEntryButton,
                      { backgroundColor: cycle.color || theme.colors.primary },
                    ]}
                    activeOpacity={0.7}
                    hitSlop={{ top: 4, bottom: 4, left: 4, right: 4 }}
                  >
                    <Text style={styles.addEntryButtonText}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>

              {/* Progress bar */}
              <View style={styles.progressBarContainer}>
                <View
                  style={[
                    styles.progressBarFill,
                    {
                      width: `${cycle.percentage}%`,
                      backgroundColor: cycle.color || theme.colors.primary,
                    },
                  ]}
                />
              </View>
            </View>
          ))}
        </View>

        {hasMore && (
          <TouchableOpacity
            onPress={handleManage}
            style={styles.viewAllButton}
            activeOpacity={0.7}
          >
            <Text style={styles.viewAllText}>
              View all {sortedCycles.length} cycles
            </Text>
            <SvgIcon name="chevron-right" size={14} color={theme.colors.primary} />
          </TouchableOpacity>
        )}
      </Card>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing[4],
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing[3],
  },
  title: {
    fontSize: theme.typography.fontSize.xl,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
  },
  manageButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  manageText: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.primary,
  },
  emptyText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    paddingVertical: theme.spacing[3],
  },
  cyclesList: {
    gap: 0,
  },
  cycleRow: {
    paddingVertical: theme.spacing[2],
  },
  cycleRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: withAlpha(theme.colors.border.light, '40'),
  },
  cycleHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing[2],
  },
  cycleNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 8,
  },
  colorDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  cycleName: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.primary,
    flex: 1,
  },
  cycleStats: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  creditsText: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.secondary,
  },
  urgentBadge: {
    backgroundColor: withAlpha(theme.colors.warning, '20'),
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: theme.borderRadius.sm,
  },
  urgentBadgeText: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.warning,
  },
  addEntryButton: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 28,
    minHeight: 28,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.15,
    shadowRadius: 2,
    elevation: 2,
  },
  addEntryButtonText: {
    fontSize: 18,
    fontWeight: theme.typography.fontWeight.bold,
    lineHeight: 20,
    textAlign: 'center',
    color: theme.colors.white,
  },
  progressBarContainer: {
    height: 4,
    backgroundColor: withAlpha(theme.colors.border.light, '60'),
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  viewAllButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: theme.spacing[3],
    paddingVertical: theme.spacing[2],
  },
  viewAllText: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.primary,
  },
});
