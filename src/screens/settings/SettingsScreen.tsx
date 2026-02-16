import React, { useState, useCallback, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  RefreshControl,
  Alert,
  Image,
  Animated,
  Switch
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { CompositeNavigationProp } from '@react-navigation/native';
import { BottomTabNavigationProp } from '@react-navigation/bottom-tabs';
import { StackNavigationProp } from '@react-navigation/stack';

import { Card, Button, LoadingSpinner, StandardHeader, SvgIcon } from '../../components';
import { theme, withAlpha } from '../../constants/theme';
import { useAppContext } from '../../contexts/AppContext';
import { useOnboardingContext } from '../../contexts/OnboardingContext';
import { useCycle } from '../../contexts/CycleContext';
import { LicenseRenewal } from '../../types';
import { MainTabParamList, TabParamList } from '../../types/navigation';
import { APP_CONFIG } from '../../constants';
import { getCreditUnit } from '../../utils/creditTerminology';
import {
  exportCMEToCSV,
  exportLicensesToCSV,
  generateSummaryReport,
  createBackup,
  generateCMEEntriesPDF,
  generateSummaryPDF,
  generateLicenseRenewalPDF,
  createCompleteBackup,
  BackupOptions,
  BackupProgress
} from '../../utils/dataExport';
import {
  pickBackupFile,
  restoreFromJSONBackup,
  restoreFromZIPBackup,
  formatRestoreSummary,
} from '../../utils/dataRestore';
import { databaseOperations } from '../../services/database';
import { NotificationService } from '../../services/notifications';
import { soundManager } from '../../services/sound/SoundManager';
import { useSound } from '../../hooks/useSound';
import { checkForNewVersion, markVersionSeen, getCurrentVersion, getCurrentChangelog } from '../../utils/versionCheck';

type SettingsScreenNavigationProp = CompositeNavigationProp<
  BottomTabNavigationProp<TabParamList, 'Settings'>,
  StackNavigationProp<MainTabParamList>
>;

interface Props {
  navigation: SettingsScreenNavigationProp;
}

// ── Reusable list-row component ──────────────────────────────────────────────
interface SettingsRowProps {
  icon: any;
  iconColor?: string;
  label: string;
  value?: string;
  valueColor?: string;
  onPress?: () => void;
  rightElement?: React.ReactNode;
  disabled?: boolean;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  comingSoon?: boolean;
}

const SettingsRow: React.FC<SettingsRowProps> = ({
  icon,
  iconColor = theme.colors.primary,
  label,
  value,
  valueColor,
  onPress,
  rightElement,
  disabled,
  accessibilityLabel,
  accessibilityHint,
  comingSoon,
}) => {
  const content = (
    <View style={styles.rowInner}>
      <View style={[styles.rowIconWrap, { backgroundColor: withAlpha(iconColor, '18') }]}>
        <SvgIcon name={icon} size={18} color={iconColor} />
      </View>
      <View style={styles.rowBody}>
        <Text style={styles.rowLabel}>{label}</Text>
        {value != null && (
          <Text style={[styles.rowValue, valueColor ? { color: valueColor } : undefined]}>
            {value}
            {comingSoon && <Text style={styles.comingSoonText}> (Coming Soon)</Text>}
          </Text>
        )}
      </View>
      {rightElement ?? (onPress ? <SvgIcon name="chevron-right" size={16} color={theme.colors.gray[400]} /> : null)}
    </View>
  );

  if (onPress) {
    return (
      <TouchableOpacity
        onPress={onPress}
        disabled={disabled}
        style={[styles.rowTouch, disabled && { opacity: 0.5 }]}
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        accessibilityHint={accessibilityHint}
        accessibilityState={{ disabled }}
      >
        {content}
      </TouchableOpacity>
    );
  }

  return <View style={styles.rowTouch}>{content}</View>;
};

// ── Section header ───────────────────────────────────────────────────────────
const SectionHeader: React.FC<{ title: string }> = ({ title }) => (
  <Text style={styles.sectionHeader}>{title.toUpperCase()}</Text>
);

// ── Main component ───────────────────────────────────────────────────────────
export const SettingsScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const {
    user,
    licenses,
    recentCMEEntries,
    totalCredits,
    eventReminders,
    isLoadingLicenses,
    refreshLicenses,
    refreshUserData,
    refreshAllData,
    deleteLicense
  } = useAppContext();
  const { resetOnboarding, resetCompleteApp } = useOnboardingContext();
  const { multiCycleEnabled, toggleMultiCycle, cycles } = useCycle();

  const [refreshing, setRefreshing] = useState(false);
  const [showLicenseForm, setShowLicenseForm] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(soundManager.isAudioEnabled());
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const lastRefreshRef = useRef<number>(0);
  const REFRESH_DEBOUNCE_MS = 3000;

  const { playToggle, playSuccess, playError } = useSound();

  const fadeAnim = useRef(new Animated.Value(1)).current;
  const slideAnim = useRef(new Animated.Value(30)).current;

  // Debounced refresh data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastRefreshRef.current > REFRESH_DEBOUNCE_MS) {
        lastRefreshRef.current = now;
        refreshLicenses();
        refreshUserData();
      }

      checkForNewVersion().then(setShowWhatsNew);

      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 30,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }, [refreshLicenses, refreshUserData])
  );

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await Promise.all([refreshLicenses(), refreshUserData()]);
    setRefreshing(false);
  }, [refreshLicenses, refreshUserData]);

  const handleDismissWhatsNew = useCallback(async () => {
    setShowWhatsNew(false);
    await markVersionSeen();
  }, []);

  const handleResetOnboarding = async () => {
    Alert.alert(
      'Reset Onboarding',
      'This will reset only your onboarding settings and return you to the welcome screen. Your CME data will not be affected.',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Reset',
          style: 'destructive',
          onPress: async () => {
            const success = await resetOnboarding();
            if (!success) {
              Alert.alert('Error', 'Failed to reset onboarding. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleResetCompleteApp = async () => {
    Alert.alert(
      'DANGER: Reset Complete App',
      'This will permanently delete ALL your data including:\n\n- All CME entries\n- All certificates\n- All license information\n- All settings\n- User profile\n\nThis action CANNOT be undone!',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'I understand, DELETE ALL DATA',
          style: 'destructive',
          onPress: () => {
            Alert.alert(
              'FINAL WARNING',
              'Are you absolutely sure you want to delete ALL app data? This cannot be reversed.',
              [
                {
                  text: 'Cancel',
                  style: 'cancel',
                },
                {
                  text: 'YES, DELETE EVERYTHING',
                  style: 'destructive',
                  onPress: async () => {
                    const success = await resetCompleteApp();
                    if (!success) {
                      Alert.alert('Error', 'Failed to reset app completely. Please try again.');
                    }
                  },
                },
              ]
            );
          },
        },
      ]
    );
  };

  const handleDeleteLicense = (license: LicenseRenewal) => {
    Alert.alert(
      'Delete License',
      `Are you sure you want to delete the ${license.licenseType} license?`,
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const success = await deleteLicense(license.id);
            if (!success) {
              Alert.alert('Error', 'Failed to delete license. Please try again.');
            }
          },
        },
      ]
    );
  };

  const handleSetLicenseReminders = async (license: LicenseRenewal) => {
    try {
      const hasPermissions = await NotificationService.ensurePermissions();

      if (!hasPermissions) {
        Alert.alert(
          'Notifications Required',
          'Please enable notifications in Settings to receive license renewal reminders.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Settings',
              onPress: () => (navigation as any).navigate('NotificationSettings')
            }
          ]
        );
        return;
      }

      const currentSettings = await NotificationService.getSettings();
      const updatedSettings = {
        ...currentSettings,
        enabled: true,
        licenseReminders: {
          enabled: true,
          intervals: [90, 60, 30, 14, 7, 1]
        }
      };

      await NotificationService.updateSettings(updatedSettings);

      await NotificationService.refreshAllNotifications(
        user || undefined,
        licenses,
        eventReminders,
        totalCredits
      );

      await playSuccess();
      Alert.alert(
        'Reminders Set!',
        `You'll receive notifications for ${license.licenseType} renewal:\n\n- 90 days before\n- 60 days before\n- 30 days before\n- 14 days before\n- 7 days before\n- 1 day before\n\nYou can customize these in Settings > Notifications.`,
        [{ text: 'Got it!', style: 'default' }]
      );

    } catch (error) {
      __DEV__ && console.error('Error setting license reminders:', error);
      await playError();
      Alert.alert(
        'Error',
        'Failed to set license reminders. Please try again or check Settings > Notifications.',
        [{ text: 'OK', style: 'default' }]
      );
    }
  };

  const handleExportData = async () => {
    if (!user) {
      Alert.alert('Error', 'User data not loaded. Please try again.');
      return;
    }

    Alert.alert(
      'Export Data',
      'Choose your export format:',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'CSV Exports',
          onPress: () => showCSVExportOptions(),
        },
        {
          text: 'PDF Reports',
          onPress: () => showPDFExportOptions(),
        },
      ]
    );
  };

  const showCSVExportOptions = () => {
    Alert.alert(
      'CSV Export',
      'Select data to export as CSV:',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'CME Entries',
          onPress: async () => {
            setIsExporting(true);
            const allEntriesResult = await databaseOperations.cme.getAllEntries();
            const allEntries = allEntriesResult.success && allEntriesResult.data
              ? allEntriesResult.data
              : [];

            const success = await exportCMEToCSV(allEntries, user!);
            setIsExporting(false);

            if (success) {
              Alert.alert('Success', `${allEntries.length} CME entries exported to CSV!`);
            } else {
              Alert.alert('Error', 'Failed to export CME entries.');
            }
          },
        },
        {
          text: 'Licenses',
          onPress: async () => {
            setIsExporting(true);
            const success = await exportLicensesToCSV(licenses);
            setIsExporting(false);

            if (success) {
              Alert.alert('Success', `${licenses.length} licenses exported to CSV!`);
            } else {
              Alert.alert('Error', 'Failed to export licenses.');
            }
          },
        },
        {
          text: 'Summary (TXT)',
          onPress: async () => {
            setIsExporting(true);
            const allEntriesResult = await databaseOperations.cme.getAllEntries();
            const allEntries = allEntriesResult.success && allEntriesResult.data
              ? allEntriesResult.data
              : [];

            const success = await generateSummaryReport(user!, allEntries, licenses);
            setIsExporting(false);

            if (success) {
              Alert.alert('Success', 'Summary report generated!');
            } else {
              Alert.alert('Error', 'Failed to generate summary report.');
            }
          },
        },
      ]
    );
  };

  const showPDFExportOptions = () => {
    Alert.alert(
      'PDF Export',
      'Select report type:',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'CME Entries Report',
          onPress: async () => {
            setIsExporting(true);
            const allEntriesResult = await databaseOperations.cme.getAllEntries();
            const allEntries = allEntriesResult.success && allEntriesResult.data
              ? allEntriesResult.data
              : [];

            const result = await generateCMEEntriesPDF(allEntries, user!);
            setIsExporting(false);

            if (result.success) {
              Alert.alert('Success', result.message);
            } else {
              Alert.alert('Error', result.message);
            }
          },
        },
        {
          text: 'Professional Summary',
          onPress: async () => {
            setIsExporting(true);
            const allEntriesResult = await databaseOperations.cme.getAllEntries();
            const allEntries = allEntriesResult.success && allEntriesResult.data
              ? allEntriesResult.data
              : [];

            const result = await generateSummaryPDF(user!, allEntries, licenses);
            setIsExporting(false);

            if (result.success) {
              Alert.alert('Success', result.message);
            } else {
              Alert.alert('Error', result.message);
            }
          },
        },
        {
          text: 'License Renewal Report',
          onPress: async () => {
            if (licenses.length === 0) {
              Alert.alert('No Licenses', 'You have no licenses to include in the report.');
              return;
            }

            setIsExporting(true);
            const allEntriesResult = await databaseOperations.cme.getAllEntries();
            const allEntries = allEntriesResult.success && allEntriesResult.data
              ? allEntriesResult.data
              : [];

            const result = await generateLicenseRenewalPDF(user!, licenses, allEntries);
            setIsExporting(false);

            if (result.success) {
              Alert.alert('Success', result.message);
            } else {
              Alert.alert('Error', result.message);
            }
          },
        },
      ]
    );
  };

  const handleCreateBackup = async () => {
    if (!user) {
      Alert.alert('Error', 'User data not loaded. Please try again.');
      return;
    }

    showBackupOptionsModal();
  };

  const showBackupOptionsModal = () => {
    Alert.alert(
      'Create Backup',
      'Choose backup type:',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Data Only (JSON)',
          onPress: () => createBackupWithOptions({ includeCertificates: false }),
        },
        {
          text: 'Complete with Certificates (ZIP)',
          onPress: () => createBackupWithOptions({ includeCertificates: true }),
        },
      ]
    );
  };

  const createBackupWithOptions = async (options: BackupOptions) => {
    if (!user) return;

    setIsExporting(true);

    try {
      const allEntriesResult = await databaseOperations.cme.getAllEntries();
      const allEntries = allEntriesResult.success && allEntriesResult.data
        ? allEntriesResult.data
        : [];

      const certificatesResult = await databaseOperations.certificates.getAllCertificates();
      const certificates = certificatesResult.success && certificatesResult.data
        ? certificatesResult.data
        : [];

      let progressMessage = '';
      const onProgress = (progress: BackupProgress) => {
        progressMessage = progress.message;
        __DEV__ && console.log(`[Backup] ${progress.step}: ${progress.progress}% - ${progress.message}`);
      };

      const result = await createCompleteBackup(
        user,
        allEntries,
        licenses,
        certificates,
        options,
        onProgress
      );

      setIsExporting(false);

      if (result.success) {
        Alert.alert('Success', result.message);
      } else {
        Alert.alert('Error', result.message);
      }
    } catch (error) {
      setIsExporting(false);
      Alert.alert('Error', 'Failed to create backup. Please try again.');
      __DEV__ && console.error('Backup error:', error);
    }
  };

  const handleRestoreBackup = async () => {
    try {
      const file = await pickBackupFile();
      if (!file) return;

      Alert.alert(
        'Restore from Backup',
        `Import data from "${file.name}"?\n\nThis will import data from the backup. Existing data will be preserved -- only new entries will be added.`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Restore',
            onPress: async () => {
              setIsRestoring(true);

              try {
                let summary;

                if (file.type === 'zip') {
                  summary = await restoreFromZIPBackup(file.uri);
                } else {
                  summary = await restoreFromJSONBackup(file.uri);
                }

                await refreshAllData();

                const hasErrors = summary.errors.length > 0;
                const hasImports = summary.entriesImported > 0 || summary.licensesImported > 0 ||
                  summary.certificatesImported > 0 || summary.settingsUpdated;

                if (hasImports) {
                  await playSuccess();
                }

                const title = hasErrors
                  ? (hasImports ? 'Restore Completed with Issues' : 'Restore Failed')
                  : 'Restore Successful';

                Alert.alert(title, formatRestoreSummary(summary));
              } catch (error) {
                await playError();
                Alert.alert(
                  'Restore Failed',
                  error instanceof Error
                    ? error.message
                    : 'An unexpected error occurred while restoring the backup.'
                );
                __DEV__ && console.error('Restore error:', error);
              } finally {
                setIsRestoring(false);
              }
            },
          },
        ]
      );
    } catch (error) {
      if (error instanceof Error && error.message.includes('Unsupported file format')) {
        await playError();
        Alert.alert('Unsupported File', error.message);
      } else {
        __DEV__ && console.error('File picker error:', error);
      }
    }
  };

  const getExpirationStatus = (expirationDate: string) => {
    const today = new Date();
    const expDate = new Date(expirationDate);
    const daysUntilExpiry = Math.ceil((expDate.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

    if (daysUntilExpiry < 0) {
      return { status: 'expired', color: theme.colors.error, text: 'Expired' };
    } else if (daysUntilExpiry <= 30) {
      return { status: 'expiring', color: theme.colors.error, text: `${daysUntilExpiry} days left` };
    } else if (daysUntilExpiry <= 90) {
      return { status: 'warning', color: theme.colors.warning, text: `${daysUntilExpiry} days left` };
    } else {
      return { status: 'active', color: theme.colors.success, text: `${daysUntilExpiry} days left` };
    }
  };

  const renderLicenseCard = (license: LicenseRenewal) => {
    const expirationInfo = getExpirationStatus(license.expirationDate);

    return (
      <View key={license.id} style={styles.licenseCard}>
        <View style={styles.licenseHeader}>
          <View style={styles.licenseInfo}>
            <Text style={styles.licenseTitle}>{license.licenseType}</Text>
            <Text style={styles.licenseAuthority}>{license.issuingAuthority}</Text>
            {license.licenseNumber && (
              <Text style={styles.licenseNumber}>#{license.licenseNumber}</Text>
            )}
          </View>

          <View style={styles.licenseStatus}>
            <View style={[styles.statusBadge, { backgroundColor: expirationInfo.color }]}>
              <Text style={styles.statusText}>{expirationInfo.text}</Text>
            </View>
          </View>
        </View>

        <View style={styles.licenseDetails}>
          <Text style={styles.licenseDate}>
            Expires: {new Date(license.expirationDate).toLocaleDateString()}
          </Text>

          {license.requiredCredits > 0 && (
            <View style={styles.creditsInfo}>
              <Text style={styles.creditsText}>
                {user?.creditSystem ? getCreditUnit(user.creditSystem) : 'Credits'}: {license.completedCredits}/{license.requiredCredits}
              </Text>
              <View style={styles.creditsBar}>
                <View
                  style={[
                    styles.creditsProgress,
                    {
                      width: `${Math.min((license.completedCredits / license.requiredCredits) * 100, 100)}%`,
                      backgroundColor: license.completedCredits >= license.requiredCredits
                        ? theme.colors.success
                        : theme.colors.primary
                    }
                  ]}
                />
              </View>
            </View>
          )}
        </View>

        <View style={styles.licenseActions}>
          <TouchableOpacity
            style={[styles.actionButton, styles.remindButton]}
            onPress={() => handleSetLicenseReminders(license)}
            accessibilityRole="button"
            accessibilityLabel={`Set reminder for ${license.licenseType}`}
          >
            <Text style={styles.remindButtonText}>Remind Me</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.editButton]}
            onPress={() => {
              navigation.navigate('AddLicense', { editLicense: license });
            }}
            accessibilityRole="button"
            accessibilityLabel={`Edit ${license.licenseType} license`}
          >
            <Text style={styles.editButtonText}>Edit</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.actionButton, styles.deleteButton]}
            onPress={() => handleDeleteLicense(license)}
            accessibilityRole="button"
            accessibilityLabel={`Delete ${license.licenseType} license`}
          >
            <Text style={styles.deleteButtonText}>Delete</Text>
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StandardHeader
        title="Settings"
        showBackButton={false}
      />

      <Animated.View
        style={[
          styles.scrollWrap,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          {/* ── PROFILE ──────────────────────────────────────────── */}
          <SectionHeader title="Profile" />
          <Card variant="elevated" style={styles.card}>
            <View style={styles.profileRow}>
              <View style={styles.profilePictureContainer}>
                {user?.profilePicturePath ? (
                  <Image
                    source={{ uri: user.profilePicturePath }}
                    style={styles.profilePicture}
                    resizeMode="cover"
                  />
                ) : (
                  <View style={styles.profileIconWrap}>
                    <SvgIcon name="profile" size={28} color={theme.colors.primary} />
                  </View>
                )}
              </View>
              <View style={styles.profileInfo}>
                <Text style={styles.profileName}>
                  {user?.profileName || user?.profession || 'Healthcare Professional'}
                </Text>
                <Text style={styles.profileRole}>
                  {user?.profession || 'Profession not set'}
                  {user?.age && ` - ${user.age} years old`}
                </Text>
                {user && (
                  <Text style={styles.profileMeta}>
                    {user.creditSystem ? getCreditUnit(user.creditSystem) : 'Credits'} system  /  {user.annualRequirement || 0} annual goal
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={styles.profileEditBtn}
                onPress={() => (navigation as any).navigate('ProfileEdit')}
                accessibilityRole="button"
                accessibilityLabel="Edit profile"
              >
                <SvgIcon name="chevron-right" size={18} color={theme.colors.gray[400]} />
              </TouchableOpacity>
            </View>
          </Card>

          {/* ── WHAT'S NEW ───────────────────────────────────────── */}
          {showWhatsNew && (
            <>
              <SectionHeader title="What's New" />
              <Card variant="elevated" style={[styles.card, { borderColor: theme.colors.info, borderWidth: 1 }]}>
                <LinearGradient
                  colors={['#1e40af', '#3b82f6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.whatsNewBanner}
                >
                  <SvgIcon name="celebration" size={18} color={theme.colors.white} />
                  <Text style={styles.whatsNewTitle}>Version {getCurrentVersion()}</Text>
                </LinearGradient>
                <View style={styles.whatsNewBody}>
                  {getCurrentChangelog().map((item, index) => (
                    <View key={index} style={styles.changelogItem}>
                      <View style={styles.changelogBullet} />
                      <Text style={styles.changelogText}>{item}</Text>
                    </View>
                  ))}
                  <TouchableOpacity
                    style={styles.dismissButton}
                    onPress={handleDismissWhatsNew}
                    accessibilityRole="button"
                    accessibilityLabel="Dismiss what's new"
                  >
                    <Text style={styles.dismissButtonText}>Got it!</Text>
                  </TouchableOpacity>
                </View>
              </Card>
            </>
          )}

          {/* ── GENERAL ──────────────────────────────────────────── */}
          <SectionHeader title="General" />
          <Card variant="elevated" style={styles.card}>
            <SettingsRow
              icon="bell"
              label="Notifications"
              value="Reminders & Alerts"
              onPress={() => (navigation as any).navigate('NotificationSettings')}
              accessibilityHint="Configure reminders and alerts"
            />
            <View style={styles.rowDivider} />
            <SettingsRow
              icon="volume"
              label="Sound Effects"
              value={soundEnabled ? 'Enabled' : 'Disabled'}
              rightElement={
                <Switch
                  value={soundEnabled}
                  onValueChange={async (enabled) => {
                    await playToggle();
                    setSoundEnabled(enabled);
                    await soundManager.setEnabled(enabled);
                  }}
                  trackColor={{ false: theme.colors.gray.light, true: theme.colors.primary }}
                  thumbColor={theme.colors.white}
                  accessibilityRole="switch"
                  accessibilityLabel="Sound effects"
                  accessibilityState={{ checked: soundEnabled }}
                />
              }
            />
            <View style={styles.rowDivider} />
            <SettingsRow
              icon="theme"
              label="Theme"
              value="Light"
              comingSoon
            />
            <View style={styles.rowDivider} />
            <SettingsRow
              icon="sync"
              label="Auto Backup"
              value="Disabled"
              comingSoon
            />
          </Card>

          {/* ── TRACKING CYCLES ──────────────────────────────────── */}
          <SectionHeader title="Tracking Cycles" />
          <Card variant="elevated" style={styles.card}>
            <SettingsRow
              icon="target"
              label="Multi-Cycle Tracking"
              value={multiCycleEnabled
                ? `${cycles.length} cycle${cycles.length !== 1 ? 's' : ''} active`
                : 'Track credits against multiple requirements'}
              rightElement={
                <Switch
                  value={multiCycleEnabled}
                  onValueChange={async (enabled) => {
                    if (enabled) {
                      Alert.alert(
                        'Enable Multi-Cycle Tracking',
                        'Track credits against multiple requirements like license renewals, board certifications, and hospital privileges.\n\nYour existing annual goal will continue to work alongside custom cycles.',
                        [
                          { text: 'Cancel', style: 'cancel' },
                          {
                            text: 'Enable',
                            onPress: async () => {
                              await toggleMultiCycle(true);
                              await playSuccess();
                            },
                          },
                        ]
                      );
                    } else {
                      await toggleMultiCycle(false);
                    }
                  }}
                  trackColor={{ false: theme.colors.gray.light, true: theme.colors.primary }}
                  thumbColor={theme.colors.white}
                  accessibilityRole="switch"
                  accessibilityLabel="Multi-cycle tracking"
                  accessibilityState={{ checked: multiCycleEnabled }}
                />
              }
            />
            {multiCycleEnabled && (
              <>
                <View style={styles.rowDivider} />
                <SettingsRow
                  icon="list"
                  label="Manage Cycles"
                  value={`${cycles.length} cycle${cycles.length !== 1 ? 's' : ''} configured`}
                  onPress={() => (navigation as any).navigate('CycleManagement')}
                  accessibilityHint="View and manage tracking cycles"
                />
              </>
            )}
          </Card>

          {/* ── LICENSE MANAGEMENT ────────────────────────────────── */}
          <SectionHeader title="License Management" />
          <Card variant="elevated" style={styles.card}>
            <View style={styles.licenseHeaderRow}>
              <Text style={styles.licenseHeaderLabel}>
                {licenses.length} License{licenses.length !== 1 ? 's' : ''}
              </Text>
              <TouchableOpacity
                style={styles.addLicenseBtn}
                onPress={() => (navigation as any).navigate('AddLicense')}
                accessibilityRole="button"
                accessibilityLabel="Add license"
              >
                <Text style={styles.addLicenseBtnText}>+ Add</Text>
              </TouchableOpacity>
            </View>

            {licenses && licenses.length > 0 ? (
              licenses.map((license) => renderLicenseCard(license))
            ) : (
              <View style={styles.emptyLicenses}>
                <Text style={styles.emptyLicensesTitle}>No Licenses Added</Text>
                <Text style={styles.emptyLicensesSubtitle}>
                  Add your professional licenses to track renewal deadlines and receive reminders.
                </Text>
              </View>
            )}
          </Card>

          {/* ── DATA & BACKUP ────────────────────────────────────── */}
          <SectionHeader title="Data & Backup" />
          <Card variant="elevated" style={styles.card}>
            <SettingsRow
              icon="export"
              label="Export Data"
              value="CSV & PDF Reports"
              onPress={handleExportData}
              disabled={isExporting || isRestoring}
              accessibilityHint="Export CME data as CSV or reports"
            />
            <View style={styles.rowDivider} />
            <SettingsRow
              icon="backup"
              label="Create Backup"
              value="JSON or ZIP with certificates"
              onPress={handleCreateBackup}
              disabled={isExporting || isRestoring}
              accessibilityHint="Create a full backup of your data"
            />
            <View style={styles.rowDivider} />
            <SettingsRow
              icon="sync"
              label={isRestoring ? 'Restoring...' : 'Restore from Backup'}
              value="Import .json or .zip backup"
              onPress={handleRestoreBackup}
              disabled={isExporting || isRestoring}
              accessibilityHint="Import data from a JSON or ZIP backup file"
            />
          </Card>

          {/* ── ABOUT ────────────────────────────────────────────── */}
          <SectionHeader title="About" />
          <Card variant="elevated" style={styles.card}>
            <View style={styles.aboutRow}>
              <SvgIcon name="medical" size={32} color={theme.colors.primary} />
              <View style={styles.aboutInfo}>
                <Text style={styles.aboutAppName}>{APP_CONFIG.NAME}</Text>
                <Text style={styles.aboutVersion}>Version {APP_CONFIG.VERSION}</Text>
              </View>
            </View>
            <Text style={styles.aboutDescription}>
              Your personal CME tracking companion. Track continuing education,
              manage certificates, and stay compliant with renewal requirements.
            </Text>
          </Card>

          {/* ── DANGER ZONE ──────────────────────────────────────── */}
          <SectionHeader title="Danger Zone" />
          <Card variant="elevated" style={[styles.card, styles.dangerCard]}>
            <TouchableOpacity
              style={styles.dangerRow}
              onPress={handleResetOnboarding}
              accessibilityRole="button"
              accessibilityLabel="Reset onboarding"
              accessibilityHint="Warning: resets onboarding settings and returns to welcome screen"
            >
              <View style={[styles.rowIconWrap, { backgroundColor: withAlpha(theme.colors.error, '18') }]}>
                <SvgIcon name="sync" size={18} color={theme.colors.error} />
              </View>
              <View style={styles.rowBody}>
                <Text style={[styles.rowLabel, { color: theme.colors.error }]}>Reset Onboarding</Text>
                <Text style={styles.rowValue}>Return to welcome screen</Text>
              </View>
              <SvgIcon name="chevron-right" size={16} color={theme.colors.error} />
            </TouchableOpacity>
            <View style={styles.rowDivider} />
            <TouchableOpacity
              style={styles.dangerRow}
              onPress={handleResetCompleteApp}
              accessibilityRole="button"
              accessibilityLabel="Reset app"
              accessibilityHint="Warning: permanently deletes all data including entries, certificates, and settings"
            >
              <View style={[styles.rowIconWrap, { backgroundColor: withAlpha(theme.colors.error, '18') }]}>
                <SvgIcon name="warning" size={18} color={theme.colors.error} />
              </View>
              <View style={styles.rowBody}>
                <Text style={[styles.rowLabel, { color: theme.colors.error }]}>Delete All Data</Text>
                <Text style={styles.rowValue}>Permanently remove everything</Text>
              </View>
              <SvgIcon name="chevron-right" size={16} color={theme.colors.error} />
            </TouchableOpacity>
          </Card>

          {/* Bottom spacing for tab bar */}
          <View style={{ height: insets.bottom + 80 }} />
        </ScrollView>
      </Animated.View>
    </View>
  );
};

// ── Styles ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scrollWrap: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: theme.spacing[4],
    paddingTop: theme.spacing[2],
  },

  // ── Section header ──
  sectionHeader: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.gray[400],
    letterSpacing: 0.8,
    marginTop: theme.spacing[5],
    marginBottom: theme.spacing[2],
    marginLeft: theme.spacing[1],
  },

  // ── Card base ──
  card: {
    padding: 0,
    borderRadius: theme.borderRadius.lg,
    overflow: 'hidden',
  },

  // ── Reusable row ──
  rowTouch: {
    paddingVertical: theme.spacing[3],
    paddingHorizontal: theme.spacing[4],
  },
  rowInner: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowIconWrap: {
    width: 34,
    height: 34,
    borderRadius: theme.borderRadius.base,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: theme.spacing[3],
  },
  rowBody: {
    flex: 1,
  },
  rowLabel: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.primary,
  },
  rowValue: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: theme.colors.border.light,
    marginLeft: 34 + theme.spacing[3] + theme.spacing[4], // icon size + gap + padding
  },

  // ── Profile section ──
  profileRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing[4],
  },
  profilePictureContainer: {
    marginRight: theme.spacing[3],
  },
  profilePicture: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },
  profileIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: withAlpha(theme.colors.primary, '18'),
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
  },
  profileRole: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  profileMeta: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray[400],
    marginTop: 4,
  },
  profileEditBtn: {
    padding: theme.spacing[2],
  },

  // ── What's New ──
  whatsNewBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing[2],
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[3],
  },
  whatsNewTitle: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.white,
  },
  whatsNewBody: {
    padding: theme.spacing[4],
  },
  changelogItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: theme.spacing[2],
    paddingRight: theme.spacing[2],
  },
  changelogBullet: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: theme.colors.info,
    marginTop: 6,
    marginRight: theme.spacing[3],
    flexShrink: 0,
  },
  changelogText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.primary,
    lineHeight: 20,
    flex: 1,
  },
  dismissButton: {
    marginTop: theme.spacing[3],
    backgroundColor: theme.colors.info,
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[4],
    borderRadius: theme.borderRadius.base,
    alignItems: 'center',
    alignSelf: 'center',
  },
  dismissButtonText: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.white,
  },

  // ── Coming soon tag ──
  comingSoonText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray[400],
    fontWeight: theme.typography.fontWeight.normal,
    fontStyle: 'italic',
  },

  // ── License management ──
  licenseHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[3],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border.light,
  },
  licenseHeaderLabel: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.medium,
    color: theme.colors.text.secondary,
  },
  addLicenseBtn: {
    paddingVertical: theme.spacing[1],
    paddingHorizontal: theme.spacing[3],
    borderRadius: theme.borderRadius.base,
    backgroundColor: withAlpha(theme.colors.primary, '14'),
  },
  addLicenseBtnText: {
    fontSize: theme.typography.fontSize.sm,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.primary,
  },

  licenseCard: {
    padding: theme.spacing[4],
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: theme.colors.border.light,
  },
  licenseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing[3],
  },
  licenseInfo: {
    flex: 1,
    marginRight: theme.spacing[3],
  },
  licenseTitle: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
  },
  licenseAuthority: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing[1],
  },
  licenseNumber: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
  },
  licenseStatus: {
    alignItems: 'flex-end',
  },
  statusBadge: {
    paddingHorizontal: theme.spacing[2],
    paddingVertical: theme.spacing[1],
    borderRadius: theme.borderRadius.sm,
  },
  statusText: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.white,
  },
  licenseDetails: {
    flex: 1,
  },
  licenseDate: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing[2],
  },
  creditsInfo: {
    marginBottom: theme.spacing[2],
  },
  creditsText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[2],
  },
  creditsBar: {
    height: 4,
    backgroundColor: theme.colors.gray.light,
    borderRadius: 2,
    overflow: 'hidden',
  },
  creditsProgress: {
    height: '100%',
  },
  licenseActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: theme.spacing[2],
    marginTop: theme.spacing[2],
  },
  actionButton: {
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    borderRadius: theme.borderRadius.sm,
    minWidth: 60,
    alignItems: 'center',
  },
  remindButton: {
    backgroundColor: theme.colors.primary,
  },
  remindButtonText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
    fontWeight: theme.typography.fontWeight.medium,
  },
  editButton: {
    backgroundColor: theme.colors.emerald,
  },
  editButtonText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
    fontWeight: theme.typography.fontWeight.medium,
  },
  deleteButton: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: theme.colors.error,
  },
  deleteButtonText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.error,
    fontWeight: theme.typography.fontWeight.medium,
  },
  emptyLicenses: {
    alignItems: 'center',
    padding: theme.spacing[6],
  },
  emptyLicensesTitle: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[2],
    textAlign: 'center',
  },
  emptyLicensesSubtitle: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    lineHeight: 20,
  },

  // ── About ──
  aboutRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing[4],
    paddingBottom: theme.spacing[2],
  },
  aboutInfo: {
    marginLeft: theme.spacing[3],
  },
  aboutAppName: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
  },
  aboutVersion: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginTop: 2,
  },
  aboutDescription: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    lineHeight: 20,
    paddingHorizontal: theme.spacing[4],
    paddingBottom: theme.spacing[4],
  },

  // ── Danger zone ──
  dangerCard: {
    borderWidth: 1,
    borderColor: withAlpha(theme.colors.error, '30'),
  },
  dangerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: theme.spacing[3],
    paddingHorizontal: theme.spacing[4],
  },
});
