import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Animated, Alert } from 'react-native';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { SvgIcon } from '../common/SvgIcon';
import { theme } from '../../constants/theme';
import { getCreditUnit } from '../../utils/creditTerminology';
import { LicenseRenewal, User } from '../../types';

interface LicensesSectionProps {
  licenses: LicenseRenewal[];
  user: User | null;
  licensesCardAnim: Animated.Value;
  licensesShadowAnim: Animated.Value;
  onAddLicense: () => void;
  onEditLicense: (license: LicenseRenewal) => void;
  onSetReminders: (license: LicenseRenewal) => void;
}

const LicensesSectionComponent: React.FC<LicensesSectionProps> = ({
  licenses,
  user,
  licensesCardAnim,
  licensesShadowAnim,
  onAddLicense,
  onEditLicense,
  onSetReminders,
}) => {
  // Helper function to calculate days between dates
  const calculateDaysUntil = (expirationDateString: string): number => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const expDate = new Date(expirationDateString);
    if (isNaN(expDate.getTime())) {
      __DEV__ && console.error('[ERROR] Invalid date string:', expirationDateString);
      return 0;
    }
    expDate.setHours(0, 0, 0, 0);

    const msPerDay = 1000 * 60 * 60 * 24;
    const diffMs = expDate.getTime() - today.getTime();
    return Math.ceil(diffMs / msPerDay);
  };

  const handleSetReminder = (license: LicenseRenewal) => {
    Alert.alert(
      'Set Reminder',
      `Would you like to set renewal reminders for ${license.licenseType}?\n\nRecommended reminder schedule:\n- 90 days before\n- 60 days before\n- 30 days before\n- 14 days before\n- 7 days before\n- 1 day before`,
      [
        { text: 'Later', style: 'cancel' },
        {
          text: 'Set Reminders',
          onPress: () => onSetReminders(license)
        }
      ]
    );
  };

  // Show ALL licenses, sorted by expiration date (most urgent first)
  const allLicenses = licenses
    .map(license => {
      const daysUntil = calculateDaysUntil(license.expirationDate);
      return { ...license, daysUntil };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil);

  return (
    <Animated.View
      style={[
        styles.sectionContainer,
        {
          opacity: licensesCardAnim,
          transform: [{
            translateY: licensesCardAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [20, 0],
            }),
          }],
        },
      ]}
    >
      <Card variant="elevated" style={styles.sectionCard}>
        <View style={styles.cardHeader}>
          <Text style={styles.cardHeaderTitle}>Your Licenses</Text>
          <Button
            title="+ Add"
            onPress={onAddLicense}
            variant="secondary"
            size="sm"
            style={styles.headerButton}
          />
        </View>

        {/* Compact License Cards */}
        {allLicenses.map((license, index) => {
          const { daysUntil } = license;
          let statusColor = theme.colors.success as string;
          let statusText = 'Active';

          if (daysUntil < 0) {
            statusColor = theme.colors.error as string;
            statusText = 'Expired';
          } else if (daysUntil <= 30) {
            statusColor = theme.colors.error as string;
            statusText = `${daysUntil}d left`;
          } else if (daysUntil <= 90) {
            statusColor = theme.colors.warning as string;
            statusText = `${daysUntil}d left`;
          } else {
            statusText = `${daysUntil}d left`;
          }

          return (
            <React.Fragment key={license.id}>
              {index > 0 && <View style={styles.licenseSeparator} />}
              <View style={styles.licenseRow}>
                {/* Left: status dot + info */}
                <View style={[styles.statusDot, { backgroundColor: statusColor }]} />
                <View style={styles.licenseInfo}>
                  <Text style={styles.licenseTitle} numberOfLines={1}>
                    {license.licenseType}
                  </Text>
                  <Text style={styles.licenseAuthority} numberOfLines={1}>
                    {license.issuingAuthority} - Exp: {new Date(license.expirationDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                  </Text>
                  {/* Compact progress bar if credits are tracked */}
                  {license.requiredCredits > 0 && (
                    <View style={styles.progressRow}>
                      <View style={styles.progressBarBg}>
                        <View
                          style={[
                            styles.progressBarFill,
                            {
                              width: `${Math.min((license.completedCredits / license.requiredCredits) * 100, 100)}%`,
                              backgroundColor: license.completedCredits >= license.requiredCredits ? theme.colors.success : theme.colors.primary
                            }
                          ]}
                        />
                      </View>
                      <Text style={styles.progressText}>
                        {license.completedCredits}/{license.requiredCredits} {user?.creditSystem ? getCreditUnit(user.creditSystem) : ''}
                      </Text>
                    </View>
                  )}
                </View>

                {/* Right: status badge + actions */}
                <View style={styles.licenseRight}>
                  <View style={[styles.statusBadge, { backgroundColor: statusColor }]}>
                    <Text style={styles.statusBadgeText}>{statusText}</Text>
                  </View>
                  <View style={styles.actionRow}>
                    <TouchableOpacity
                      onPress={() => onEditLicense(license)}
                      style={styles.actionBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Edit ${license.licenseType} license`}
                    >
                      <SvgIcon name="edit" size={14} color={theme.colors.text.secondary} />
                    </TouchableOpacity>
                    <TouchableOpacity
                      onPress={() => handleSetReminder(license)}
                      style={styles.actionBtn}
                      accessibilityRole="button"
                      accessibilityLabel={`Set reminder for ${license.licenseType}`}
                    >
                      <SvgIcon name="reminder" size={14} color={theme.colors.text.secondary} />
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            </React.Fragment>
          );
        })}
      </Card>
    </Animated.View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginHorizontal: 0,
    marginBottom: 16,
  },
  sectionCard: {
    padding: theme.spacing[4],
    backgroundColor: theme.colors.surface,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  cardHeaderTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: theme.colors.text.primary,
  },
  headerButton: {
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  licenseSeparator: {
    height: 1,
    backgroundColor: theme.colors.border.light,
  },
  licenseRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingVertical: 12,
    gap: 10,
  },
  statusDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 6,
  },
  licenseInfo: {
    flex: 1,
  },
  licenseTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: theme.colors.text.primary,
    marginBottom: 2,
  },
  licenseAuthority: {
    fontSize: 12,
    color: theme.colors.text.secondary,
    lineHeight: 16,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 6,
    gap: 8,
  },
  progressBarBg: {
    flex: 1,
    height: 4,
    backgroundColor: theme.colors.gray.light,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 2,
  },
  progressText: {
    fontSize: 10,
    color: theme.colors.text.secondary,
    minWidth: 48,
    textAlign: 'right',
  },
  licenseRight: {
    alignItems: 'flex-end',
    gap: 6,
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  statusBadgeText: {
    fontSize: 10,
    fontWeight: '600',
    color: theme.colors.white,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 8,
  },
  actionBtn: {
    padding: 4,
  },
});

// Memoized export to prevent unnecessary re-renders
export const LicensesSection = React.memo(LicensesSectionComponent);
