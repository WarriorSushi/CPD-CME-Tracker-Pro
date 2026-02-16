import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import { Card, Button, StandardHeader, SvgIcon } from '../../components';
import { theme, withAlpha } from '../../constants/theme';
import { useCycle } from '../../contexts/CycleContext';

interface Props {
  navigation: any;
}

export const CycleManagementScreen: React.FC<Props> = ({ navigation }) => {
  const { cyclesWithProgress, isLoading, refreshCycles, deleteCycle } = useCycle();
  const [refreshing, setRefreshing] = useState(false);

  // Refresh data when screen comes into focus
  useFocusEffect(
    React.useCallback(() => {
      refreshCycles();
    }, [refreshCycles])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshCycles();
    setRefreshing(false);
  };

  const handleEditCycle = (cycle: any) => {
    navigation.navigate('AddCycle', { editCycle: cycle });
  };

  const handleDeleteCycle = (cycle: any) => {
    Alert.alert(
      'Delete Cycle',
      `Are you sure you want to delete "${cycle.name}"? This will not delete your CME entries.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const result = await deleteCycle(cycle.id);
            if (!result.success) {
              Alert.alert('Error', result.error || 'Failed to delete cycle');
            }
          },
        },
      ]
    );
  };

  const calculateDaysRemaining = (endDate: string): number => {
    const end = new Date(endDate);
    const now = new Date();
    const diff = end.getTime() - now.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  };

  const formatDateRange = (startDate: string, endDate: string): string => {
    const start = new Date(startDate);
    const end = new Date(endDate);

    const formatDate = (date: Date) => {
      const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
      return `${months[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
    };

    return `${formatDate(start)} - ${formatDate(end)}`;
  };

  const renderEmptyState = () => (
    <View style={styles.emptyContainer}>
      <View style={styles.emptyIconContainer}>
        <SvgIcon name="target" size={64} color={theme.colors.gray[300]} />
      </View>
      <Text style={styles.emptyTitle}>Create your first tracking cycle</Text>
      <Text style={styles.emptySubtitle}>
        Track multiple requirement periods, like state licenses or specialty certifications
      </Text>
      <Button
        title="Add Cycle"
        variant="primary"
        onPress={() => navigation.navigate('AddCycle')}
        style={styles.emptyButton}
      />
    </View>
  );

  const renderCycleCard = (cycle: any) => {
    const daysRemaining = calculateDaysRemaining(cycle.endDate);
    const progressPercent = cycle.percentage || 0;

    return (
      <Card
        key={cycle.id}
        variant="elevated"
        style={styles.cycleCard}
        onPress={() => handleEditCycle(cycle)}
      >
        {/* Colored accent bar */}
        <View style={[styles.accentBar, { backgroundColor: cycle.color }]} />

        <View style={styles.cardContent}>
          {/* Header */}
          <View style={styles.cardHeader}>
            <Text style={styles.cycleName} numberOfLines={1}>
              {cycle.name}
            </Text>
            <TouchableOpacity
              onPress={(e) => {
                e.stopPropagation();
                handleDeleteCycle(cycle);
              }}
              style={styles.deleteButton}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
            >
              <SvgIcon name="delete" size={20} color={theme.colors.error} />
            </TouchableOpacity>
          </View>

          {/* Date range */}
          <Text style={styles.dateRange}>{formatDateRange(cycle.startDate, cycle.endDate)}</Text>

          {/* Progress bar */}
          <View style={styles.progressContainer}>
            <View style={styles.progressBarBackground}>
              <View
                style={[
                  styles.progressBarFill,
                  {
                    width: `${Math.min(100, progressPercent)}%`,
                    backgroundColor: cycle.color,
                  },
                ]}
              />
            </View>
          </View>

          {/* Progress text */}
          <View style={styles.progressTextContainer}>
            <Text style={styles.progressText}>
              {cycle.completedCredits.toFixed(1)} / {cycle.requiredCredits} credits (
              {progressPercent.toFixed(0)}%)
            </Text>
            <View style={styles.daysRemainingBadge}>
              <Text style={styles.daysRemainingText}>{daysRemaining} days left</Text>
            </View>
          </View>
        </View>
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <StandardHeader title="Tracking Cycles" onBackPress={() => navigation.goBack()} />

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            colors={[theme.colors.primary]}
            tintColor={theme.colors.primary}
          />
        }
      >
        {cyclesWithProgress.length === 0 ? (
          renderEmptyState()
        ) : (
          <>
            {cyclesWithProgress.map(renderCycleCard)}
            <View style={styles.bottomSpacer} />
          </>
        )}
      </ScrollView>

      {cyclesWithProgress.length > 0 && (
        <View style={styles.addButtonContainer}>
          <Button
            title="Add Cycle"
            variant="primary"
            onPress={() => navigation.navigate('AddCycle')}
            style={styles.addButton}
          />
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollView: {
    flex: 1,
  },
  scrollContent: {
    padding: theme.spacing[4],
  },
  cycleCard: {
    marginBottom: theme.spacing[3],
    overflow: 'hidden',
    position: 'relative',
  },
  accentBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 4,
  },
  cardContent: {
    paddingLeft: theme.spacing[3],
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: theme.spacing[1],
  },
  cycleName: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
    flex: 1,
  },
  deleteButton: {
    padding: theme.spacing[1],
  },
  dateRange: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing[3],
  },
  progressContainer: {
    marginBottom: theme.spacing[2],
  },
  progressBarBackground: {
    height: 8,
    backgroundColor: theme.colors.gray[200],
    borderRadius: theme.borderRadius.full,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: theme.borderRadius.full,
  },
  progressTextContainer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    fontWeight: theme.typography.fontWeight.medium,
  },
  daysRemainingBadge: {
    backgroundColor: withAlpha(theme.colors.info, '18'),
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
    borderRadius: theme.borderRadius.base,
  },
  daysRemainingText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.info,
    fontWeight: theme.typography.fontWeight.semibold,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: theme.spacing[12],
  },
  emptyIconContainer: {
    marginBottom: theme.spacing[4],
  },
  emptyTitle: {
    fontSize: theme.typography.fontSize.xl,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[2],
    textAlign: 'center',
  },
  emptySubtitle: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    marginBottom: theme.spacing[6],
    paddingHorizontal: theme.spacing[6],
    lineHeight: 20,
  },
  emptyButton: {
    minWidth: 200,
  },
  addButtonContainer: {
    padding: theme.spacing[4],
    paddingBottom: theme.spacing[6],
    backgroundColor: theme.colors.background,
    borderTopWidth: 1,
    borderTopColor: theme.colors.border.light,
  },
  addButton: {
    width: '100%',
  },
  bottomSpacer: {
    height: theme.spacing[4],
  },
});
