import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { theme, withAlpha } from '../../constants/theme';
import { SvgIcon } from '../common/SvgIcon';
import { useCycle } from '../../contexts/CycleContext';

interface CycleSelectorProps {
  selectedCycleIds: number[];
  onSelectionChange: (cycleIds: number[]) => void;
}

export const CycleSelector: React.FC<CycleSelectorProps> = ({
  selectedCycleIds,
  onSelectionChange,
}) => {
  const { multiCycleEnabled, cycles } = useCycle();

  // Don't render if multi-cycle is disabled or no cycles exist
  if (!multiCycleEnabled || cycles.length === 0) {
    return null;
  }

  // Filter to only show active cycles
  const activeCycles = cycles.filter((cycle) => cycle.isActive);

  if (activeCycles.length === 0) {
    return null;
  }

  const toggleCycle = (cycleId: number) => {
    const isSelected = selectedCycleIds.includes(cycleId);
    if (isSelected) {
      // Remove from selection
      onSelectionChange(selectedCycleIds.filter((id) => id !== cycleId));
    } else {
      // Add to selection
      onSelectionChange([...selectedCycleIds, cycleId]);
    }
  };

  const formatDateRange = (startDate: string, endDate: string): string => {
    const start = new Date(startDate);
    const end = new Date(endDate);
    const startStr = start.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    const endStr = end.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return `${startStr} - ${endStr}`;
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>Count toward cycles</Text>
      <ScrollView
        style={styles.cycleList}
        showsVerticalScrollIndicator={false}
        nestedScrollEnabled={true}
      >
        {activeCycles.map((cycle) => {
          const isSelected = selectedCycleIds.includes(cycle.id);

          return (
            <TouchableOpacity
              key={cycle.id}
              style={[
                styles.cycleRow,
                isSelected && styles.cycleRowSelected,
              ]}
              onPress={() => toggleCycle(cycle.id)}
              activeOpacity={0.7}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: isSelected }}
              accessibilityLabel={`${cycle.name} cycle, ${isSelected ? 'selected' : 'not selected'}`}
            >
              {/* Checkbox */}
              <View style={[styles.checkbox, isSelected && styles.checkboxSelected]}>
                {isSelected && (
                  <SvgIcon name="check" size={14} color={theme.colors.white} />
                )}
              </View>

              {/* Color dot */}
              <View style={[styles.colorDot, { backgroundColor: cycle.color }]} />

              {/* Cycle info */}
              <View style={styles.cycleInfo}>
                <Text style={styles.cycleName} numberOfLines={1}>
                  {cycle.name}
                </Text>
                <Text style={styles.cycleDateRange} numberOfLines={1}>
                  {formatDateRange(cycle.startDate, cycle.endDate)}
                </Text>
              </View>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    marginBottom: theme.spacing[4],
  },
  label: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[2],
  },
  cycleList: {
    maxHeight: 200, // Limit height for scrolling if many cycles
  },
  cycleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.base,
    backgroundColor: theme.colors.gray[50],
    marginBottom: theme.spacing[2],
    borderWidth: 1,
    borderColor: theme.colors.border.light,
  },
  cycleRowSelected: {
    backgroundColor: withAlpha(theme.colors.primary, '20'),
    borderColor: theme.colors.primary,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: theme.colors.gray[400],
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: theme.spacing[3],
  },
  checkboxSelected: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  colorDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    marginRight: theme.spacing[2],
  },
  cycleInfo: {
    flex: 1,
  },
  cycleName: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.primary,
    marginBottom: 2,
  },
  cycleDateRange: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
  },
});
