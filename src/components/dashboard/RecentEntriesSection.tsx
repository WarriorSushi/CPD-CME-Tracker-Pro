import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Image } from 'react-native';
import { Card } from '../common/Card';
import { SvgIcon } from '../common/SvgIcon';
import { theme } from '../../constants/theme';
import { getCreditUnit } from '../../utils/creditTerminology';
import { CMEEntry, User } from '../../types';

interface RecentEntriesSectionProps {
  recentEntries: CMEEntry[];
  user: User | null;
  recentCardAnim: Animated.Value;
  recentShadowAnim: Animated.Value;
  onViewAll: () => void;
  onViewCertificate: (certificatePath: string) => void;
}

const RecentEntriesSectionComponent: React.FC<RecentEntriesSectionProps> = ({
  recentEntries,
  user,
  recentCardAnim,
  recentShadowAnim,
  onViewAll,
  onViewCertificate,
}) => {
  if (recentEntries.length === 0) {
    return null;
  }

  const creditUnit = user?.creditSystem ? getCreditUnit(user.creditSystem) : 'Credits';

  return (
    <Animated.View
      style={[
        styles.recentSection,
        {
          opacity: recentCardAnim,
          transform: [{
            translateY: recentCardAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [20, 0],
            }),
          }],
        },
      ]}
    >
      <Card variant="elevated" style={styles.sectionCard}>
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Recent Activity</Text>
          <TouchableOpacity onPress={onViewAll} accessibilityRole="button" accessibilityLabel="View all entries">
            <Text style={styles.viewAllText}>View All</Text>
          </TouchableOpacity>
        </View>

        {recentEntries.map((entry, index) => (
          <React.Fragment key={entry.id}>
            {index > 0 && <View style={styles.separator} />}
            <TouchableOpacity
              style={styles.entryRow}
              onPress={() => {
                if (entry.certificatePath) {
                  onViewCertificate(entry.certificatePath);
                }
              }}
              disabled={!entry.certificatePath}
              accessibilityRole="button"
              accessibilityLabel={entry.certificatePath ? `View certificate for ${entry.title}` : entry.title}
              activeOpacity={entry.certificatePath ? 0.7 : 1}
            >
              {/* Small icon or thumbnail */}
              <View style={styles.entryIcon}>
                {entry.certificatePath ? (
                  <Image
                    source={{ uri: entry.certificatePath }}
                    style={styles.entryThumbnail}
                    resizeMode="cover"
                  />
                ) : (
                  <SvgIcon name="book" size={18} color={theme.colors.primary} />
                )}
              </View>

              {/* Title - takes up remaining space */}
              <Text style={styles.entryTitle} numberOfLines={1}>
                {entry.title}
              </Text>

              {/* Credits badge */}
              <Text style={styles.entryCredits}>
                {entry.creditsEarned} {creditUnit}
              </Text>

              {/* Date */}
              <Text style={styles.entryDate}>
                {new Date(entry.dateAttended).toLocaleDateString(undefined, {
                  month: 'short',
                  day: 'numeric',
                })}
              </Text>
            </TouchableOpacity>
          </React.Fragment>
        ))}
      </Card>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  recentSection: {
    marginHorizontal: 0,
    marginBottom: 16,
  },
  sectionCard: {
    padding: theme.spacing[4],
    backgroundColor: theme.colors.surface,
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.text.primary,
  },
  viewAllText: {
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.primary,
  },
  separator: {
    height: 1,
    backgroundColor: theme.colors.border.light,
    marginVertical: 0,
  },
  entryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    gap: 10,
  },
  entryIcon: {
    width: 32,
    height: 32,
    borderRadius: 6,
    backgroundColor: theme.colors.gray.light,
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  entryThumbnail: {
    width: 32,
    height: 32,
    borderRadius: 6,
  },
  entryTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
    color: theme.colors.text.primary,
  },
  entryCredits: {
    fontSize: 13,
    fontWeight: '600',
    color: theme.colors.primary,
    marginRight: 4,
  },
  entryDate: {
    fontSize: 12,
    color: theme.colors.text.secondary,
    minWidth: 48,
    textAlign: 'right',
  },
});

// Memoized export to prevent unnecessary re-renders
export const RecentEntriesSection = React.memo(RecentEntriesSectionComponent);
