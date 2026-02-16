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
import { AnimatedGradientBackground, PremiumButton, PremiumCard } from '../../components/common/OnboardingComponents';
import { theme } from '../../constants/theme';
import { useAppContext } from '../../contexts/AppContext';
import { useOnboardingContext } from '../../contexts/OnboardingContext';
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

  const [refreshing, setRefreshing] = useState(false);
  const [showLicenseForm, setShowLicenseForm] = useState(false);
  const [isExporting, setIsExporting] = useState(false);
  const [isRestoring, setIsRestoring] = useState(false);
  const [soundEnabled, setSoundEnabled] = useState(soundManager.isAudioEnabled());
  const [showWhatsNew, setShowWhatsNew] = useState(false);
  const lastRefreshRef = useRef<number>(0);
  const REFRESH_DEBOUNCE_MS = 3000; // Debounce settings refresh to 3 seconds
  
  const { playToggle, playSuccess, playError } = useSound();
  
  // Premium animation values
  const fadeAnim = useRef(new Animated.Value(1)).current; // Start visible to prevent flash
  const slideAnim = useRef(new Animated.Value(30)).current;
  const profileCardAnim = useRef(new Animated.Value(1)).current; // Start visible
  const licensesCardAnim = useRef(new Animated.Value(1)).current; // Start visible
  const dataCardAnim = useRef(new Animated.Value(1)).current; // Start visible
  const aboutCardAnim = useRef(new Animated.Value(1)).current; // Start visible
  
  // Shadow animations (start with subtle shadow to prevent flash)
  const profileShadowAnim = useRef(new Animated.Value(0)).current;
  const licensesShadowAnim = useRef(new Animated.Value(0)).current;
  const dataShadowAnim = useRef(new Animated.Value(0)).current;
  const aboutShadowAnim = useRef(new Animated.Value(0)).current;

  // Debounced refresh data when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      const now = Date.now();
      if (now - lastRefreshRef.current > REFRESH_DEBOUNCE_MS) {
        lastRefreshRef.current = now;
        refreshLicenses();
        refreshUserData();
      }

      // Check if there is a new version to highlight
      checkForNewVersion().then(setShowWhatsNew);
      
      // Premium entrance animations - only animate slide since cards start visible
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 30,
        friction: 8,
        useNativeDriver: true,
      }).start(() => {
        // Add shadows after slide animation finishes (using setValue to avoid conflicts)
        setTimeout(() => {
          profileShadowAnim.setValue(1);
          licensesShadowAnim.setValue(1);
          dataShadowAnim.setValue(1);
          aboutShadowAnim.setValue(1);
        }, 100);
      });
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
            if (success) {

              // Don't show alert - let the automatic navigation to onboarding happen
              // The AppNavigator will automatically switch to OnboardingNavigator when isOnboardingComplete becomes false
            } else {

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
            // Double confirmation for complete reset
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
                    if (success) {

                      // Don't show alert - let the automatic navigation to onboarding happen
                      // The AppNavigator will automatically switch to OnboardingNavigator when isOnboardingComplete becomes false
                    } else {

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

    // Show backup options modal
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
      // Get ALL entries and certificates for complete backup
      const allEntriesResult = await databaseOperations.cme.getAllEntries();
      const allEntries = allEntriesResult.success && allEntriesResult.data
        ? allEntriesResult.data
        : [];

      const certificatesResult = await databaseOperations.certificates.getAllCertificates();
      const certificates = certificatesResult.success && certificatesResult.data
        ? certificatesResult.data
        : [];

      // Track progress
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
      // Step 1: Let user pick a file
      const file = await pickBackupFile();
      if (!file) return; // User cancelled

      // Step 2: Confirm with user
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

                // Refresh all app data after successful import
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
      // Handle file picker errors (not cancellation)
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
      <Card key={license.id} style={styles.licenseCard}>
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
      </Card>
    );
  };

  return (
    <View style={styles.container}>
      <AnimatedGradientBackground />
      
      <StandardHeader
        title="Settings"
        showBackButton={false}
      />

      <Animated.View 
        style={[
          styles.scrollContent,
          {
            opacity: fadeAnim,
            transform: [{ translateY: slideAnim }],
          },
        ]}
      >
        <ScrollView 
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
          }
        >
          {/* User Profile Card */}
          <View style={styles.sectionContainer}>
            <PremiumCard style={[
              styles.sectionCard,
              {
                                shadowOpacity: 0.08,
              }
            ]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderTitle}>Profile</Text>
              <PremiumButton
                title="Edit"
                onPress={() => {
                  (navigation as any).navigate('ProfileEdit');
                }}
                variant="secondary"
                style={styles.headerButton}
              />
            </View>
            
            <View style={styles.cardContent}>
              <View style={styles.profileHeader}>
                <View style={styles.profilePictureContainer}>
                  {user?.profilePicturePath ? (
                    <Image 
                      source={{ uri: user.profilePicturePath }}
                      style={styles.profilePicture}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={styles.profileIconWrapper}>
                      <SvgIcon name="profile" size={36} color="#1e40af" />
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
                </View>
              </View>
              
              {user ? (
                <View style={styles.profileStats}>
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{user.creditSystem ? getCreditUnit(user.creditSystem) : 'Credits'}</Text>
                    <Text style={styles.statLabel}>System</Text>
                  </View>
                  <View style={styles.statDivider} />
                  <View style={styles.statItem}>
                    <Text style={styles.statValue}>{user.annualRequirement || 0}</Text>
                    <Text style={styles.statLabel}>Annual Goal</Text>
                  </View>
                </View>
              ) : (
                <LoadingSpinner size={20} />
              )}
            </View>
            </PremiumCard>
          </View>

          {/* What's New Section - shown after update */}
          {showWhatsNew && (
            <View style={styles.sectionContainer}>
              <PremiumCard style={[styles.sectionCard, styles.whatsNewCard]}>
                <LinearGradient
                  colors={['#1e40af', '#3b82f6']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                  style={styles.cardHeader}
                >
                  <View style={styles.whatsNewHeaderRow}>
                    <SvgIcon name="celebration" size={20} color={theme.colors.white} />
                    <Text style={styles.whatsNewHeaderTitle}>What's New in v{getCurrentVersion()}</Text>
                  </View>
                </LinearGradient>
                <View style={styles.cardContent}>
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
              </PremiumCard>
            </View>
          )}

          {/* Data Management Section */}
          <View style={styles.sectionContainer}>
            <PremiumCard style={[
              styles.sectionCard,
              {
                                shadowOpacity: 0.08,
              }
            ]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderTitle}>Data Management</Text>
            </View>
            
            <View style={styles.cardContent}>
              <View style={styles.modernButtonGrid}>
                <TouchableOpacity
                  style={styles.modernActionButton}
                  onPress={handleExportData}
                  disabled={isExporting || isRestoring}
                  accessibilityRole="button"
                  accessibilityLabel="Export data"
                  accessibilityHint="Export CME data as CSV or reports"
                  accessibilityState={{ disabled: isExporting || isRestoring }}
                >
                  <SvgIcon name="export" size={28} color="#1e40af" />
                  <Text style={styles.modernActionText}>Export Data</Text>
                  <Text style={styles.modernActionSubtext}>CSV & Reports</Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.modernActionButton}
                  onPress={handleCreateBackup}
                  disabled={isExporting || isRestoring}
                  accessibilityRole="button"
                  accessibilityLabel="Create backup"
                  accessibilityHint="Create a full backup of your data"
                  accessibilityState={{ disabled: isExporting || isRestoring }}
                >
                  <SvgIcon name="backup" size={28} color="#1e40af" />
                  <Text style={styles.modernActionText}>Create Backup</Text>
                  <Text style={styles.modernActionSubtext}>Full Backup</Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                style={[styles.restoreButton, (isExporting || isRestoring) && styles.restoreButtonDisabled]}
                onPress={handleRestoreBackup}
                disabled={isExporting || isRestoring}
                accessibilityRole="button"
                accessibilityLabel="Restore from backup"
                accessibilityHint="Import data from a JSON or ZIP backup file"
                accessibilityState={{ disabled: isExporting || isRestoring }}
              >
                <SvgIcon name="sync" size={22} color={isRestoring ? '#9ca3af' : '#1e40af'} />
                <View style={styles.restoreButtonTextContainer}>
                  <Text style={[styles.restoreButtonText, isRestoring && styles.restoreButtonTextDisabled]}>
                    {isRestoring ? 'Restoring...' : 'Restore from Backup'}
                  </Text>
                  <Text style={styles.restoreButtonSubtext}>Import .json or .zip backup</Text>
                </View>
                <SvgIcon name="chevron-right" size={16} color="#9ca3af" />
              </TouchableOpacity>
            </View>
            </PremiumCard>
          </View>

          {/* License Management Section */}
          <View style={styles.sectionContainer}>
            <PremiumCard style={[
              styles.sectionCard,
              {
                                shadowOpacity: 0.08,
              }
            ]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderTitle}>Licenses</Text>
              <PremiumButton
                title="Add License"
                onPress={() => {
                  (navigation as any).navigate('AddLicense');
                }}
                variant="secondary"
                style={styles.headerButton}
              />
            </View>

            <View style={styles.cardContent}>
              {licenses && licenses.length > 0 ? (
                licenses.map((license) => renderLicenseCard(license))
              ) : (
                <View style={styles.noLicensesContent}>
                  <Text style={styles.noLicensesTitle}>No Licenses Added</Text>
                  <Text style={styles.noLicensesSubtitle}>
                    Add your professional licenses to track renewal deadlines and receive reminders.
                  </Text>
                </View>
              )}
            </View>
            </PremiumCard>
          </View>

          {/* App Settings Section */}
          <View style={styles.sectionContainer}>
            <PremiumCard style={[
              styles.sectionCard,
              {
                                shadowOpacity: 0.08,
              }
            ]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderTitle}>App Settings</Text>
            </View>
            
            <View style={styles.cardContent}>
              <View style={styles.settingsGrid}>
                <TouchableOpacity
                  style={styles.modernSettingItem}
                  onPress={() => (navigation as any).navigate('NotificationSettings')}
                  accessibilityRole="button"
                  accessibilityLabel="Notifications"
                  accessibilityHint="Configure reminders and alerts"
                >
                  <View style={styles.settingIconWrapper}>
                    <SvgIcon name="bell" size={22} color="#1e40af" />
                  </View>
                  <View style={styles.settingDetails}>
                    <Text style={styles.modernSettingLabel}>Notifications</Text>
                    <Text style={styles.modernSettingValue}>Reminders & Alerts</Text>
                  </View>
                  <SvgIcon name="chevron-right" size={16} color="#9ca3af" />
                </TouchableOpacity>
                
                <View style={styles.modernSettingItem}>
                  <View style={styles.settingIconWrapper}>
                    <SvgIcon name="volume" size={22} color="#1e40af" />
                  </View>
                  <View style={styles.settingDetails}>
                    <Text style={styles.modernSettingLabel}>Sound Effects</Text>
                    <Text style={styles.modernSettingValue}>{soundEnabled ? 'Enabled' : 'Disabled'}</Text>
                  </View>
                  <Switch
                    value={soundEnabled}
                    onValueChange={async (enabled) => {
                      await playToggle();
                      setSoundEnabled(enabled);
                      await soundManager.setEnabled(enabled);
                    }}
                    trackColor={{ false: theme.colors.gray.light, true: theme.colors.primary }}
                    thumbColor={theme.colors.background}
                    accessibilityRole="switch"
                    accessibilityLabel="Sound effects"
                    accessibilityState={{ checked: soundEnabled }}
                  />
                </View>
                
                <View style={styles.modernSettingItem}>
                  <View style={styles.settingIconWrapper}>
                    <SvgIcon name="theme" size={22} color="#1e40af" />
                  </View>
                  <View style={styles.settingDetails}>
                    <Text style={styles.modernSettingLabel}>Theme</Text>
                    <Text style={styles.modernSettingValue}>Light <Text style={styles.comingSoonText}>(Coming Soon)</Text></Text>
                  </View>
                </View>

                <View style={styles.modernSettingItem}>
                  <View style={styles.settingIconWrapper}>
                    <SvgIcon name="sync" size={22} color="#1e40af" />
                  </View>
                  <View style={styles.settingDetails}>
                    <Text style={styles.modernSettingLabel}>Auto Backup</Text>
                    <Text style={styles.modernSettingValue}>Disabled <Text style={styles.comingSoonText}>(Coming Soon)</Text></Text>
                  </View>
                </View>
              </View>
            </View>
            </PremiumCard>
          </View>

          {/* About Section */}
          <View style={styles.sectionContainer}>
            <PremiumCard style={[
              styles.sectionCard,
              {
                                shadowOpacity: 0.08,
              }
            ]}>
            <View style={styles.cardHeader}>
              <Text style={styles.cardHeaderTitle}>About</Text>
            </View>
            
            <View style={styles.cardContent}>
              <View style={styles.modernAboutInfo}>
                <View style={styles.aboutIconWrapper}>
                  <SvgIcon name="medical" size={36} color="#1e40af" />
                </View>
                <Text style={styles.appName}>{APP_CONFIG.NAME}</Text>
                <Text style={styles.appVersion}>Version {APP_CONFIG.VERSION}</Text>
                <Text style={styles.appDescription}>
                  Your personal CME tracking companion. Track continuing education, 
                  manage certificates, and stay compliant with renewal requirements.
                </Text>
              </View>
            </View>
            </PremiumCard>
          </View>

          {/* Danger Zone Section - Keep as regular Card for danger styling */}
          <View style={styles.sectionContainer}>
            <Card style={[styles.sectionCard, styles.dangerCard]}>
            <LinearGradient
              colors={['#dc2626', '#991b1b']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardHeader}
            >
              <View style={styles.dangerHeaderContent}>
                <SvgIcon name="warning" size={24} color={theme.colors.white} />
                <Text style={styles.cardHeaderTitle}>Danger Zone</Text>
              </View>
            </LinearGradient>
            
            <LinearGradient
              colors={['#fef2f2', '#fecaca']}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.cardContent}
            >
              <Text style={styles.dangerSubtitle}>
                These actions are irreversible. Please proceed with caution.
              </Text>
          
          <View style={styles.dangerActions}>
            <TouchableOpacity
              style={styles.dangerButtonSecondary}
              onPress={handleResetOnboarding}
              accessibilityRole="button"
              accessibilityLabel="Reset onboarding"
              accessibilityHint="Warning: resets onboarding settings and returns to welcome screen"
            >
              <Text style={styles.dangerButtonSecondaryText}>Reset Onboarding</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.dangerButtonPrimary}
              onPress={handleResetCompleteApp}
              accessibilityRole="button"
              accessibilityLabel="Reset app"
              accessibilityHint="Warning: permanently deletes all data including entries, certificates, and settings"
            >
              <Text style={styles.dangerButtonPrimaryText}>Reset App</Text>
            </TouchableOpacity>
          </View>
          </LinearGradient>
            </Card>
          </View>

          {/* Bottom spacing for tab bar */}
          <View style={{ height: insets.bottom + 80 }} />
        </ScrollView>
      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent', // Let AnimatedGradientBackground show through
  },
  // Scroll Content
  scrollContent: {
    flex: 1,
    paddingHorizontal: theme.spacing[4],
    paddingTop: theme.spacing[4],
  },

  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: theme.spacing[4],
  },
  profilePictureContainer: {
    marginRight: theme.spacing[4],
  },
  profilePicture: {
    width: 60,
    height: 60,
    borderRadius: 30,
    borderWidth: 2,
    borderColor: theme.colors.primary,
  },
  profileInfo: {
    flex: 1,
  },
  profileName: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
  },
  profileRole: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
  },
  profileStats: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: theme.spacing[4],
    borderTopWidth: 1,
    borderTopColor: theme.colors.border.light,
    marginBottom: theme.spacing[4],
  },
  statItem: {
    alignItems: 'center',
    flex: 1,
  },
  statValue: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.primary,
    marginBottom: theme.spacing[1],
  },
  statLabel: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
  },
  statDivider: {
    width: 1,
    height: 30,
    backgroundColor: theme.colors.border.light,
    marginHorizontal: theme.spacing[4],
  },
  // Modern Button Grid
  modernButtonGrid: {
    flexDirection: 'row',
    gap: theme.spacing[3],
  },
  modernActionButton: {
    flex: 1,
    backgroundColor: theme.colors.accent,
    padding: theme.spacing[3], // Reduced padding
    borderRadius: theme.spacing[2],
    alignItems: 'center',
    borderWidth: 1,
    borderColor: theme.colors.border.light,
    marginHorizontal: theme.spacing[1],
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 1,
    },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 1,
  },
  modernActionText: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
    textAlign: 'center',
  },
  modernActionSubtext: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
    textAlign: 'center',
  },

  // Restore Button
  restoreButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: theme.colors.accent,
    padding: theme.spacing[3],
    borderRadius: theme.spacing[2],
    marginTop: theme.spacing[3],
    borderWidth: 1,
    borderColor: theme.colors.border.light,
  },
  restoreButtonDisabled: {
    opacity: 0.5,
  },
  restoreButtonTextContainer: {
    flex: 1,
    marginLeft: theme.spacing[3],
  },
  restoreButtonText: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: 2,
  },
  restoreButtonTextDisabled: {
    color: theme.colors.text.secondary,
  },
  restoreButtonSubtext: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
  },

  // Settings Grid
  settingsGrid: {
    gap: theme.spacing[3],
  },
  modernSettingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: theme.spacing[3],
    backgroundColor: theme.colors.accent,
    borderRadius: theme.spacing[2],
  },
  settingDetails: {
    flex: 1,
  },
  modernSettingLabel: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
  },
  modernSettingValue: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    fontWeight: theme.typography.fontWeight.medium,
  },

  // Modern About Section
  modernAboutInfo: {
    alignItems: 'center',
    paddingVertical: theme.spacing[4],
  },
  appName: {
    fontSize: theme.typography.fontSize.xl,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[1],
  },
  appVersion: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    marginBottom: theme.spacing[4],
  },
  appDescription: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    paddingHorizontal: theme.spacing[4],
  },

  // License Management (existing)
  licenseCard: {
    padding: theme.spacing[4],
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
    color: theme.colors.background,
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
  actionButton: {
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[2],
    borderRadius: theme.borderRadius.sm,
    minWidth: 60,
    alignItems: 'center',
  },
  remindButton: {
    backgroundColor: theme.colors.purple,
  },
  remindButtonText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.background,
    fontWeight: theme.typography.fontWeight.medium,
  },
  editButton: {
    backgroundColor: theme.colors.emerald,
  },
  editButtonText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.background,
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

  // Danger Zone
  dangerSubtitle: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray.dark,
    textAlign: 'center',
    marginBottom: theme.spacing[4],
    lineHeight: 20,
  },
  dangerActions: {
    gap: theme.spacing[3],
  },
  dangerButtonSecondary: {
    backgroundColor: 'transparent',
    borderColor: '#ff7675',
    borderWidth: 2,
    paddingVertical: theme.spacing[3],
    borderRadius: theme.spacing[2],
    alignItems: 'center',
  },
  dangerButtonSecondaryText: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.medium,
    color: '#ff7675',
  },
  dangerButtonPrimary: {
    backgroundColor: '#d63031',
    paddingVertical: theme.spacing[3],
    borderRadius: theme.spacing[2],
    alignItems: 'center',
    shadowColor: '#d63031',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.3,
    shadowRadius: 6,
    elevation: 8,
  },
  dangerButtonPrimaryText: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.background,
  },

  // bottomSpacing removed - now uses dynamic insets.bottom + 80 inline

  // New License Section Styles (from dashboard)
  sectionContainer: {
    paddingHorizontal: theme.spacing[2], // Reduced from [4]
    marginBottom: theme.spacing[4], // Reduced from [6]
    backgroundColor: 'transparent', // Let gradient show through
    paddingVertical: theme.spacing[2], // Reduced from [3]
  },
  sectionCard: {
    padding: 0,
    borderRadius: theme.spacing[3],
    overflow: 'hidden',
    backgroundColor: theme.colors.surface,
    shadowColor: '#000',
    shadowOffset: {
      width: 0,
      height: 4,
    },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  cardHeader: {
    backgroundColor: theme.colors.accent,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: theme.spacing[3],
    paddingVertical: theme.spacing[3],
  },
  cardHeaderTitle: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
  },
  headerButton: {
    minWidth: 100,
  },
  cardContent: {
    backgroundColor: theme.colors.surface,
    padding: theme.spacing[3],
  },
  licenseHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: theme.spacing[3],
  },
  licenseDetails: {
    flex: 1,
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
  licenseActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: theme.spacing[2],
  },
  noLicensesContent: {
    alignItems: 'center',
  },
  noLicensesTitle: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.text.primary,
    marginBottom: theme.spacing[2],
    textAlign: 'center',
  },
  noLicensesSubtitle: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: theme.spacing[4],
  },
  // Redesigned Settings styles
  dangerCard: {
    borderColor: '#dc2626',
  },
  dangerHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing[2],
  },
  // Icon wrappers for proper spacing
  settingIconWrapper: {
    marginRight: theme.spacing[3],
    marginLeft: theme.spacing[1],
  },
  aboutIconWrapper: {
    marginBottom: theme.spacing[3],
  },
  profileIconWrapper: {
    marginRight: theme.spacing[3],
    marginTop: theme.spacing[1],
  },
  comingSoonText: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.gray[400],
    fontWeight: theme.typography.fontWeight.normal,
    fontStyle: 'italic',
  },

  // What's New Section
  whatsNewCard: {
    borderColor: '#3b82f6',
    borderWidth: 1,
  },
  whatsNewHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: theme.spacing[2],
  },
  whatsNewHeaderTitle: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.bold,
    color: theme.colors.white,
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
    backgroundColor: '#3b82f6',
    marginTop: 6,
    marginRight: theme.spacing[3],
    flexShrink: 0,
  },
  changelogText: {
    fontSize: theme.typography.fontSize.base,
    color: theme.colors.text.primary,
    lineHeight: 22,
    flex: 1,
  },
  dismissButton: {
    marginTop: theme.spacing[3],
    backgroundColor: '#3b82f6',
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[4],
    borderRadius: theme.spacing[2],
    alignItems: 'center',
    alignSelf: 'center',
  },
  dismissButtonText: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.white,
  },
});