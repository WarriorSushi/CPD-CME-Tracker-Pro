import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Image,
  Animated,
  ScrollView
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { StackNavigationProp } from '@react-navigation/stack';

import { Card, Button, Input, LoadingSpinner, StandardHeader, SvgIcon } from '../../components';
import { theme, withAlpha } from '../../constants/theme';
import { useAppContext } from '../../contexts/AppContext';
import { useCycle } from '../../contexts/CycleContext';
import { CMEStackParamList } from '../../types/navigation';
import { CMEEntry } from '../../types';
import { getCreditUnit, getCreditPlural } from '../../utils/creditTerminology';
import { useSound } from '../../hooks/useSound';
import { databaseOperations } from '../../services/database';

type CMEHistoryScreenNavigationProp = StackNavigationProp<CMEStackParamList, 'CMEHistory'>;

interface Props {
  navigation: CMEHistoryScreenNavigationProp;
}

export const CMEHistoryScreen: React.FC<Props> = ({ navigation }) => {

  const insets = useSafeAreaInsets();
  const {
    recentCMEEntries,
    isLoadingCME,
    refreshCMEData,
    deleteCMEEntry,
    loadAllCMEEntries,
    user
  } = useAppContext();

  const { playEntryDelete, playSuccess, playError, playRefresh } = useSound();
  const { multiCycleEnabled, cycles } = useCycle();

  const [searchQuery, setSearchQuery] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [selectedYear, setSelectedYear] = useState<number>(new Date().getFullYear());
  const [allEntries, setAllEntries] = useState<CMEEntry[]>([]);
  const [isLoadingAll, setIsLoadingAll] = useState(false);
  const [showAllEntries, setShowAllEntries] = useState(false);
  const [selectedCycleFilter, setSelectedCycleFilter] = useState<number | null>(null);
  const [cycleFilteredEntries, setCycleFilteredEntries] = useState<CMEEntry[]>([]);

  const lastRefreshRef = useRef<number>(0);
  const REFRESH_DEBOUNCE_MS = 3000; // Debounce CME data refresh to 3 seconds

  // Animation values
  const fadeAnim = useRef(new Animated.Value(1)).current; // Start visible to prevent flash
  const slideAnim = useRef(new Animated.Value(30)).current;

  // Debounced refresh data when screen comes into focus (e.g., returning from edit)
  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastRefreshRef.current > REFRESH_DEBOUNCE_MS) {
        lastRefreshRef.current = now;

        const refreshAllData = async () => {
          await refreshCMEData();

          // If showing all entries, refresh them too
          if (showAllEntries) {
            try {
              const freshEntries = await loadAllCMEEntries();
              setAllEntries(freshEntries);
            } catch (error) {
      __DEV__ && console.error('Error refreshing all entries:', error);
            }
          }
        };

        refreshAllData();
      }

      // Entrance animation
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 30,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }, [refreshCMEData, showAllEntries, loadAllCMEEntries])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await playRefresh();
    await refreshCMEData();
    // If showing all entries, refresh them too
    if (showAllEntries) {
      const freshEntries = await loadAllCMEEntries();
      // DATABASE already sorts entries correctly - do NOT sort again
      setAllEntries(freshEntries);
    }
    setRefreshing(false);
  }, [refreshCMEData, showAllEntries, loadAllCMEEntries]);

  // Load all entries when user wants to see more
  const handleLoadAllEntries = useCallback(async () => {
    if (isLoadingAll) return;

    setIsLoadingAll(true);
    try {
      const entries = await loadAllCMEEntries();
      // DATABASE already sorts entries correctly - do NOT sort again
      setAllEntries(entries);
      setShowAllEntries(true);
    } catch (error) {
      __DEV__ && console.error('Error loading all entries:', error);
      Alert.alert('Error', 'Failed to load all entries. Please try again.');
    } finally {
      setIsLoadingAll(false);
    }
  }, [loadAllCMEEntries, isLoadingAll]);

  // Handle cycle filter changes
  const handleCycleFilterChange = async (cycleId: number | null) => {
    setSelectedCycleFilter(cycleId);

    if (cycleId === null) {
      // "All" is selected - clear cycle filter
      setCycleFilteredEntries([]);
    } else {
      // Fetch entries for the selected cycle
      try {
        const result = await databaseOperations.cycles.getEntriesForCycle(cycleId);
        if (result.success && result.data) {
          setCycleFilteredEntries(result.data);
        } else {
          __DEV__ && console.error('Failed to fetch cycle entries:', result.error);
          setCycleFilteredEntries([]);
        }
      } catch (error) {
        __DEV__ && console.error('Error fetching cycle entries:', error);
        setCycleFilteredEntries([]);
      }
    }
  };

  // Use appropriate entries based on cycle filter and whether we've loaded all
  const entriesToFilter = selectedCycleFilter !== null
    ? cycleFilteredEntries
    : (showAllEntries ? allEntries : recentCMEEntries);

  // DATABASE already sorts entries by date_attended DESC (newest first)

  // Filter entries based on search and year - DO NOT SORT (database already sorted correctly)
  const filteredEntries = entriesToFilter.filter(entry => {
    const matchesSearch = !searchQuery ||
      entry.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.provider.toLowerCase().includes(searchQuery.toLowerCase()) ||
      entry.category.toLowerCase().includes(searchQuery.toLowerCase());

    const entryYear = new Date(entry.dateAttended).getFullYear();
    const matchesYear = entryYear === selectedYear;

    return matchesSearch && matchesYear;
  });

  // Check if we need to show "Load More" button
  // Show if: not showing all entries AND there are recent entries displayed
  const canLoadMore = !showAllEntries && filteredEntries.length > 0;

  // Calculate total credits for filtered entries
  const totalCredits = filteredEntries.reduce((sum, entry) => sum + entry.creditsEarned, 0);

  // Get available years from entries we have loaded
  const availableYears = [...new Set(entriesToFilter.map(entry =>
    new Date(entry.dateAttended).getFullYear()
  ))].sort((a, b) => b - a);

  const handleDuplicateEntry = (entry: CMEEntry) => {
    try {
      // Navigate to AddCME with the entry's data pre-filled via ocrData params
      // Uses today's date instead of the original, and does NOT copy the certificate
      (navigation as any).navigate('AddCME', {
        ocrData: {
          title: entry.title,
          provider: entry.provider,
          date: new Date().toISOString(), // Today's date, not the original
          credits: entry.creditsEarned,
          category: entry.category,
          notes: entry.notes || undefined,
          // certificatePath intentionally omitted - duplicate is a fresh entry
        },
      });
    } catch (error) {
      __DEV__ && console.error('[ERROR] Error navigating to duplicate screen:', error);
      Alert.alert('Error', 'Failed to duplicate entry. Please try again.');
    }
  };

  const handleEditEntry = (entry: CMEEntry) => {
    try {

      (navigation as any).navigate('AddCME', { editEntry: entry });

    } catch (error) {
      __DEV__ && console.error('[ERROR] Error navigating to edit screen:', error);
      Alert.alert('Error', 'Failed to open edit screen. Please try again.');
    }
  };

  const handleDeleteEntry = (entry: CMEEntry) => {
    Alert.alert(
      'Delete Entry',
      `Are you sure you want to delete "${entry.title}"?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {

              const success = await deleteCMEEntry(entry.id);

              if (success) {
                // Play delete sound
                await playEntryDelete();

                // Update local state immediately for better UX
                if (showAllEntries) {
                  // Remove from allEntries if we're showing all
                  setAllEntries(prev => prev.filter(e => e.id !== entry.id));
                }

                // Also refresh the context data to ensure consistency
                await refreshCMEData();

                // Show success message
                Alert.alert('Success', 'Entry deleted successfully.');
                await playSuccess();
              } else {
      __DEV__ && console.error('[ERROR] Delete operation returned false');
                await playError();
                Alert.alert('Error', 'Failed to delete entry. Please try again.');
              }
            } catch (error) {
      __DEV__ && console.error('[ERROR] Error during delete operation:', error);
              await playError();
              Alert.alert('Error', 'An unexpected error occurred while deleting the entry.');
            }
          },
        },
      ]
    );
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Card variant="elevated" style={styles.emptyCard}>
        <View style={styles.emptyIconContainer}>
          <SvgIcon name="history" size={48} color={theme.colors.primary} />
        </View>
        <Text style={styles.emptyTitle}>No entries found</Text>
        <Text style={styles.emptySubtitle}>
          {searchQuery
            ? 'Try adjusting your search criteria'
            : 'Start tracking your continuing education by adding your first entry'
          }
        </Text>
        {!searchQuery && (
          <Button
            title="Add First Entry"
            onPress={() => (navigation as any).navigate('AddCME', {})}
            variant="primary"
            style={styles.emptyButton}
          />
        )}
      </Card>
    </View>
  );

  const renderEntry = useCallback(({ item }: { item: CMEEntry }) => (
    <Card variant="elevated" style={styles.entryCard}>
      <View style={styles.entryHeader}>
        <View style={styles.entryInfo}>
          <Text style={styles.entryTitle} numberOfLines={2}>
            {item.title}
          </Text>
          <Text style={styles.entryProvider} numberOfLines={1}>
            {item.provider}
          </Text>
          <View style={styles.entryMeta}>
            <Text style={styles.entryDate}>
              {new Date(item.dateAttended).toLocaleDateString()}
            </Text>
            <Text style={styles.entryCategory}>- {item.category}</Text>
          </View>
        </View>

        {/* Certificate Thumbnail */}
        {item.certificatePath && (
          <TouchableOpacity
            style={styles.certificateThumbnailContainer}
            onPress={() => {

              (navigation.getParent() as any).navigate('CertificateViewer', { imageUri: item.certificatePath });
            }}
            accessibilityRole="button"
            accessibilityLabel={`View certificate for ${item.title}`}
          >
            <Image
              source={{ uri: item.certificatePath }}
              style={styles.certificateThumbnail}
              resizeMode="cover"
              accessibilityLabel={`Certificate thumbnail for ${item.title}`}
            />
            <SvgIcon name="document" size={16} color={theme.colors.white} style={styles.certificateIcon} />
          </TouchableOpacity>
        )}

        <View style={styles.entryCredits} accessibilityLabel={`${item.creditsEarned} ${user?.creditSystem ? getCreditUnit(user.creditSystem) : 'credits'}`}>
          <Text style={styles.creditsValue}>{item.creditsEarned}</Text>
          <Text style={styles.creditsLabel}>{user?.creditSystem ? getCreditUnit(user.creditSystem) : 'Credits'}</Text>
        </View>
      </View>

      {item.notes && (
        <Text style={styles.entryNotes} numberOfLines={2}>
          {item.notes}
        </Text>
      )}

      <View style={styles.entryActions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.editButton]}
          onPress={() => {

            handleEditEntry(item);
          }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Edit ${item.title}`}
        >
          <Text style={styles.editButtonText}>Edit</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.duplicateButton]}
          onPress={() => {
            handleDuplicateEntry(item);
          }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Duplicate ${item.title}`}
        >
          <Text style={styles.duplicateButtonText}>Copy</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.deleteButton]}
          onPress={() => {

            handleDeleteEntry(item);
          }}
          activeOpacity={0.7}
          accessibilityRole="button"
          accessibilityLabel={`Delete ${item.title}`}
        >
          <Text style={styles.deleteButtonText}>Delete</Text>
        </TouchableOpacity>
      </View>
    </Card>
  ), [navigation, user, handleEditEntry, handleDeleteEntry, handleDuplicateEntry]);

  const renderYearButton = (year: number) => (
    <TouchableOpacity
      key={year}
      style={[
        styles.yearButton,
        selectedYear === year && styles.yearButtonActive
      ]}
      onPress={() => setSelectedYear(year)}
      accessibilityRole="button"
      accessibilityLabel={`Filter by year ${year}`}
      accessibilityState={{ selected: selectedYear === year }}
    >
      <Text style={[
        styles.yearButtonText,
        selectedYear === year && styles.yearButtonTextActive
      ]}>
        {year}
      </Text>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StandardHeader
        title="Education History"
        showBackButton={false}
      />

      <Animated.View
        style={[
          styles.content,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        {/* Sticky Search and Stats */}
        <View style={styles.controlsWrapper}>
          <Card variant="elevated" style={styles.controls}>
            {/* 1. Search bar */}
            <Input
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Search entries..."
              autoExpand={true}
              minLines={1}
              maxLines={2}
              style={styles.searchInput}
              accessibilityLabel="Search entries"
              accessibilityHint="Filter entries by title, provider, or category"
            />

            {/* Year Filter Pills - inline with search */}
            {availableYears.length > 1 && (
              <View style={styles.yearFilter}>
                <Text style={styles.yearFilterLabel}>Year:</Text>
                <View style={styles.yearButtons}>
                  {availableYears.map(renderYearButton)}
                </View>
              </View>
            )}

            {/* Cycle Filter Pills - only shown when multi-cycle is enabled */}
            {multiCycleEnabled && cycles.length > 0 && (
              <View style={styles.cycleFilter}>
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.cycleScrollContent}
                >
                  <Text style={styles.cycleFilterInlineLabel}>Cycle:</Text>
                  {/* "All" pill */}
                  <TouchableOpacity
                    style={[
                      styles.cyclePill,
                      selectedCycleFilter === null && styles.cyclePillActive,
                    ]}
                    onPress={() => handleCycleFilterChange(null)}
                    accessibilityRole="button"
                    accessibilityLabel="Show all cycles"
                    accessibilityState={{ selected: selectedCycleFilter === null }}
                  >
                    <Text
                      style={[
                        styles.cyclePillText,
                        selectedCycleFilter === null && styles.cyclePillTextActive,
                      ]}
                    >
                      All
                    </Text>
                  </TouchableOpacity>

                  {/* Cycle pills */}
                  {cycles.map((cycle) => (
                    <TouchableOpacity
                      key={cycle.id}
                      style={[
                        styles.cyclePill,
                        selectedCycleFilter === cycle.id && styles.cyclePillActive,
                      ]}
                      onPress={() => handleCycleFilterChange(cycle.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Filter by ${cycle.name}`}
                      accessibilityState={{ selected: selectedCycleFilter === cycle.id }}
                    >
                      <View
                        style={[styles.cycleDot, { backgroundColor: cycle.color }]}
                      />
                      <Text
                        style={[
                          styles.cyclePillText,
                          selectedCycleFilter === cycle.id && styles.cyclePillTextActive,
                        ]}
                      >
                        {cycle.name}
                      </Text>
                    </TouchableOpacity>
                  ))}
                </ScrollView>
              </View>
            )}

            {/* 2. Stats bar */}
            <View style={styles.statsCard}>
              <View style={styles.statsRow}>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{filteredEntries.length}</Text>
                  <Text style={styles.statLabel}>Entries</Text>
                </View>
                <View style={styles.statItem}>
                  <Text style={styles.statValue}>{totalCredits.toFixed(1)}</Text>
                  <Text style={styles.statLabel}>Total {user?.creditSystem ? getCreditPlural(user.creditSystem) : 'Credits'}</Text>
                </View>
                {user?.annualRequirement && (
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>
                      {((totalCredits / user.annualRequirement) * 100).toFixed(0)}%
                    </Text>
                    <Text style={styles.statLabel}>of Annual Goal</Text>
                  </View>
                )}
              </View>
            </View>
          </Card>
        </View>

        {/* Entries List */}
        <View style={{ flex: 1 }}>
      {isLoadingCME ? (
        <View style={styles.loadingContainer}>
          <LoadingSpinner size={40} />
          <Text style={styles.loadingText}>Loading your entries...</Text>
        </View>
      ) : (
        <View style={{ flex: 1 }}>
          <FlatList
          data={filteredEntries}
          renderItem={renderEntry}
          keyExtractor={(item) => item.id.toString()}
          contentContainerStyle={[styles.listContent, { paddingBottom: insets.bottom + 80 }]}
          showsVerticalScrollIndicator={false}
          initialNumToRender={5}
          maxToRenderPerBatch={3}
          windowSize={5}
          removeClippedSubviews={true}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
          ListEmptyComponent={renderEmptyState}
          ListFooterComponent={() =>
            canLoadMore ? (
              <View style={styles.loadMoreContainer}>
                <Button
                  title={isLoadingAll ? "Loading..." : "Load All Entries"}
                  onPress={handleLoadAllEntries}
                  disabled={isLoadingAll}
                  variant="secondary"
                  style={styles.loadMoreButton}
                />
                <Text style={styles.loadMoreText}>
                  Showing recent entries. Tap to load complete history.
                </Text>
              </View>
            ) : null
          }
        />
        </View>
      )}
        </View>

      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  content: {
    flex: 1,
    paddingHorizontal: theme.spacing[4],
    paddingTop: theme.spacing[1],
  },

  // Controls wrapper for sticky positioning
  controlsWrapper: {
    zIndex: 1,
  },

  // Controls - Search + Stats card
  controls: {
    paddingHorizontal: theme.spacing[3],
    paddingTop: theme.spacing[2],
    paddingBottom: theme.spacing[2],
    gap: theme.spacing[1],
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
    marginHorizontal: theme.spacing[1],
    marginBottom: theme.spacing[2],
    ...theme.shadows.card,
  },
  searchInput: {
    marginBottom: 0,
  },

  // Stats bar - prominent with primary blue
  statsCard: {
    paddingVertical: theme.spacing[1],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: theme.colors.primary,
    borderRadius: theme.borderRadius.base,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.bold,
    color: '#FFFFFF',
    marginBottom: 0,
  },
  statLabel: {
    fontSize: theme.typography.fontSize.micro,
    color: 'rgba(255, 255, 255, 0.85)',
    textAlign: 'center',
  },

  // Year Filter
  yearFilter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing[2],
  },
  yearFilterLabel: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.primary,
  },
  yearButtons: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    gap: theme.spacing[1],
  },
  yearButton: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: 2,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.gray.light,
    borderWidth: 1,
    borderColor: theme.colors.border.light,
  },
  yearButtonActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  yearButtonText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
    fontWeight: theme.typography.fontWeight.medium,
  },
  yearButtonTextActive: {
    color: '#FFFFFF',
  },

  // Cycle Filter
  cycleFilter: {
    marginTop: 0,
  },
  cycleFilterLabel: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
  },
  cycleFilterInlineLabel: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.primary,
    alignSelf: 'center',
    marginRight: theme.spacing[1],
  },
  cycleScrollContent: {
    paddingRight: theme.spacing[2],
  },
  cyclePill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: theme.spacing[2],
    paddingVertical: 2,
    borderRadius: theme.borderRadius.full,
    backgroundColor: theme.colors.gray.light,
    borderWidth: 1,
    borderColor: theme.colors.border.light,
    marginRight: theme.spacing[1],
    minHeight: 26,
  },
  cyclePillActive: {
    backgroundColor: theme.colors.primary,
    borderColor: theme.colors.primary,
  },
  cyclePillText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
    fontWeight: theme.typography.fontWeight.medium,
  },
  cyclePillTextActive: {
    color: '#FFFFFF',
  },
  cycleDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: theme.spacing[1],
  },

  // Loading
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing[5],
  },
  loadingText: {
    marginTop: theme.spacing[3],
    fontSize: theme.typography.fontSize.base,
    color: theme.colors.text.secondary,
  },

  // List
  listContent: {
    padding: theme.spacing[5],
    paddingTop: 0,
  },

  // Entry Cards
  entryCard: {
    marginBottom: theme.spacing[4],
    borderRadius: theme.borderRadius.lg,
  },
  entryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: theme.spacing[3],
  },
  certificateIcon: {
    position: 'absolute',
    bottom: 4,
    right: 4,
  },
  entryInfo: {
    flex: 1,
    marginRight: theme.spacing[3],
  },
  entryTitle: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
  },
  entryProvider: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing[2],
  },
  entryMeta: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  entryDate: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
  },
  entryCategory: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
    marginLeft: theme.spacing[2],
  },
  entryCredits: {
    alignItems: 'center',
  },
  creditsValue: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.primary,
  },
  creditsLabel: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
  },
  entryNotes: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    fontStyle: 'italic',
    marginBottom: theme.spacing[3],
  },

  // Actions
  entryActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing[3],
    borderTopWidth: 1,
    borderTopColor: theme.colors.border.light,
    paddingTop: theme.spacing[3],
  },
  actionButton: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
    borderRadius: theme.borderRadius.base,
    minWidth: 50,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButton: {
    backgroundColor: theme.colors.primary,
  },
  editButtonText: {
    fontSize: theme.typography.fontSize.xs,
    color: '#FFFFFF',
    fontWeight: theme.typography.fontWeight.medium,
  },
  duplicateButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.primary,
  },
  duplicateButtonText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.primary,
    fontWeight: theme.typography.fontWeight.medium,
  },
  deleteButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.error,
  },
  deleteButtonText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.error,
    fontWeight: theme.typography.fontWeight.medium,
  },

  // Empty State
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing[4],
  },
  emptyCard: {
    padding: theme.spacing[6],
    alignItems: 'center',
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg,
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: theme.colors.accent,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing[4],
  },
  emptyTitle: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    textAlign: 'center',
    marginBottom: theme.spacing[2],
  },
  emptySubtitle: {
    fontSize: theme.typography.fontSize.base,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: theme.spacing[6],
  },
  emptyButton: {
    minWidth: 150,
  },

  // Load more styles
  loadMoreContainer: {
    alignItems: 'center',
    padding: theme.spacing[4],
    marginTop: theme.spacing[2],
  },
  loadMoreButton: {
    minWidth: 200,
    marginBottom: theme.spacing[2],
  },
  loadMoreText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
  },

  // Certificate Thumbnail Styles
  certificateThumbnailContainer: {
    alignItems: 'center',
    marginHorizontal: theme.spacing[3],
  },
  certificateThumbnail: {
    width: 40,
    height: 40,
    borderRadius: theme.borderRadius.base,
    backgroundColor: theme.colors.gray.light,
    marginBottom: theme.spacing[1],
    borderWidth: 1,
    borderColor: theme.colors.border.light,
  },
});
