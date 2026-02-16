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
  Dimensions,
  Animated
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImagePicker from 'expo-image-picker';
import { Camera } from 'expo-camera';

import { Card, Button, LoadingSpinner, Input, StandardHeader, SvgIcon } from '../../components';
import { theme, withAlpha } from '../../constants/theme';
import { useAppContext } from '../../contexts/AppContext';
import { Certificate } from '../../types';
import { SUPPORTED_FILE_TYPES, MAX_FILE_SIZES, FILE_PATHS } from '../../constants';
import { ThumbnailService } from '../../services/thumbnailService';
import { databaseOperations } from '../../services/database';

const { width } = Dimensions.get('window');
const GRID_GAP = theme.spacing[3]; // 12px gap between cards
const GRID_PADDING = theme.spacing[4]; // 16px horizontal padding
const CARD_WIDTH = (width - GRID_PADDING * 2 - GRID_GAP) / 2;
const CARD_HEIGHT = 200; // Consistent card height

interface Props {
  navigation?: any; // We'll need navigation to go to AddCME screen
}

export const CertificateVaultScreen: React.FC<Props> = ({ navigation }) => {
  const insets = useSafeAreaInsets();
  const { certificates, isLoadingCertificates, refreshCertificates, refreshCMEData } = useAppContext();

  const [refreshing, setRefreshing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [cameraPermission, setCameraPermission] = useState<boolean | null>(null);
  const [isScanning, setIsScanning] = useState(false);

  // Animation values
  const fadeAnim = useRef(new Animated.Value(1)).current; // Start visible to prevent flash
  const slideAnim = useRef(new Animated.Value(30)).current;

  // Check camera permissions on mount
  useFocusEffect(
    useCallback(() => {
      refreshCertificates();
      checkCameraPermissions();

      // Entrance animation
      Animated.spring(slideAnim, {
        toValue: 0,
        tension: 30,
        friction: 8,
        useNativeDriver: true,
      }).start();
    }, [refreshCertificates])
  );

  const checkCameraPermissions = async () => {
    const { status } = await Camera.getCameraPermissionsAsync();
    setCameraPermission(status === 'granted');
  };

  const requestCameraPermissions = async () => {
    const { status } = await Camera.requestCameraPermissionsAsync();
    setCameraPermission(status === 'granted');
    return status === 'granted';
  };

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await refreshCertificates();
    setRefreshing(false);
  }, [refreshCertificates]);

  const handleCameraPress = async () => {
    if (!cameraPermission) {
      const granted = await requestCameraPermissions();
      if (!granted) {
        Alert.alert('Camera Permission', 'Camera access is required to scan certificates.');
        return;
      }
    }

    try {
      setIsScanning(true);
      const result = await ImagePicker.launchCameraAsync({
        allowsEditing: false,
        quality: 0.8,
        base64: false,
      });

      if (!result.canceled) {
        await processCertificateImage(result.assets[0]);
      }
    } catch (error) {
      __DEV__ && console.error('Camera error:', error);
      Alert.alert('Error', 'Failed to open camera. Please try again.');
    } finally {
      setIsScanning(false);
    }
  };

  const handleGalleryPress = async () => {
    try {
      setIsScanning(true);
      const result = await ImagePicker.launchImageLibraryAsync({
        allowsEditing: false,
        quality: 0.8,
        base64: false,
      });

      if (!result.canceled) {
        await processCertificateImage(result.assets[0]);
      }
    } catch (error) {
      __DEV__ && console.error('Gallery error:', error);
      Alert.alert('Error', 'Failed to open photo gallery. Please try again.');
    } finally {
      setIsScanning(false);
    }
  };

  const processCertificateImage = async (imageAsset: any) => {
    try {

      // Create certificates directory if it doesn't exist
      const certificatesDir = `${FileSystem.documentDirectory}${FILE_PATHS.CERTIFICATES}`;
      const dirInfo = await FileSystem.getInfoAsync(certificatesDir);

      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(certificatesDir, { intermediates: true });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const extension = imageAsset.uri.split('.').pop() || 'jpg';
      const newFileName = `certificate_${timestamp}.${extension}`;
      const newFilePath = `${certificatesDir}${newFileName}`;

      // Copy image to app documents
      await FileSystem.copyAsync({
        from: imageAsset.uri,
        to: newFilePath,
      });

      // Get file info
      const fileInfo = await FileSystem.getInfoAsync(newFilePath);

      // Generate thumbnail

      let thumbnailPath: string | undefined = undefined;
      try {
        const thumbnailResult = await ThumbnailService.generateThumbnail(imageAsset.uri, newFileName);
        thumbnailPath = thumbnailResult.thumbnailUri;

      } catch (thumbnailError) {
        __DEV__ && console.warn('[WARN] Thumbnail generation failed:', thumbnailError);
      }

      // Save certificate to database with thumbnail path
      const addResult = await databaseOperations.certificates.addCertificate({
        filePath: newFilePath,
        fileName: newFileName,
        fileSize: (fileInfo as any).size || 0,
        mimeType: 'image/jpeg',
        thumbnailPath: thumbnailPath || undefined,
        cmeEntryId: undefined // Standalone certificate, not linked to a CME entry
      });

      if (addResult.success && addResult.data) {

        Alert.alert('Success', 'Certificate saved to your vault!');
        await refreshCertificates();
      } else {
      __DEV__ && console.error('[ERROR] Failed to save certificate to database:', addResult.error);
        Alert.alert('Error', 'Certificate saved to device but failed to add to vault database.');
      }

    } catch (error) {
      __DEV__ && console.error('[ERROR] Error processing certificate:', error);
      Alert.alert('Error', 'Failed to process certificate. Please try again.');
    }
  };

  // No filtering needed since search is removed

  const handleUploadCertificate = async () => {
    try {
      setIsUploading(true);

      const result = await DocumentPicker.getDocumentAsync({
        type: [...SUPPORTED_FILE_TYPES.IMAGES, ...SUPPORTED_FILE_TYPES.DOCUMENTS],
        copyToCacheDirectory: false,
      });

      if (result.canceled) {
        return;
      }

      const file = result.assets[0];

      // Check file size
      const isImageType = file.mimeType && SUPPORTED_FILE_TYPES.IMAGES.includes(file.mimeType as any);
      const maxSize = isImageType ? MAX_FILE_SIZES.IMAGE : MAX_FILE_SIZES.DOCUMENT;

      if ((file.size || 0) > maxSize) {
        Alert.alert(
          'File Too Large',
          `File size must be less than ${Math.round(maxSize / 1024 / 1024)}MB`
        );
        return;
      }

      // Create certificates directory if it doesn't exist
      const certificatesDir = `${FileSystem.documentDirectory}${FILE_PATHS.CERTIFICATES}`;
      const dirInfo = await FileSystem.getInfoAsync(certificatesDir);

      if (!dirInfo.exists) {
        await FileSystem.makeDirectoryAsync(certificatesDir, { intermediates: true });
      }

      // Generate unique filename
      const timestamp = Date.now();
      const extension = file.name.split('.').pop() || 'pdf';
      const newFileName = `certificate_${timestamp}.${extension}`;
      const newFilePath = `${certificatesDir}${newFileName}`;

      // Copy file to app documents
      await FileSystem.copyAsync({
        from: file.uri,
        to: newFilePath,
      });

      // Generate thumbnail only for images

      let thumbnailPath: string | undefined = undefined;
      try {
        if (isImageType) {
          const thumbnailResult = await ThumbnailService.generateThumbnail(file.uri, file.name);
          thumbnailPath = thumbnailResult.thumbnailUri;

        } else {
          // For documents, we'll just use document name and icon - no thumbnail needed

        }
      } catch (thumbnailError) {
        __DEV__ && console.warn('[WARN] Thumbnail generation failed for uploaded file:', thumbnailError);
      }

      // Add certificate to database
      const certificateData = {
        fileName: file.name,
        filePath: newFilePath,
        fileSize: file.size || 0,
        mimeType: file.mimeType || 'application/pdf',
        thumbnailPath,
        cmeEntryId: undefined, // Not associated with any specific CME entry
      };

      const addResult = await databaseOperations.certificates.addCertificate(certificateData);

      if (addResult.success) {

        Alert.alert('Success', 'Certificate uploaded successfully!');
        // Refresh the list
        await refreshCertificates();
      } else {
      __DEV__ && console.error('[ERROR] Failed to add certificate to database:', addResult.error);
        Alert.alert('Error', 'Failed to save certificate to vault. Please try again.');
      }

    } catch (error) {
      __DEV__ && console.error('Error uploading certificate:', error);
      Alert.alert('Error', 'Failed to upload certificate. Please try again.');
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteCertificate = (certificate: Certificate) => {
    Alert.alert(
      'Delete Certificate',
      `Are you sure you want to delete "${certificate.fileName}"?`,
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
              // First, clear certificate path from any CME entries that reference this file
              try {
                // Use a workaround to clear certificate references
                const allEntries = await databaseOperations.cme.getAllEntries();
                if (allEntries.success && allEntries.data) {
                  const entriesToUpdate = allEntries.data.filter(entry =>
                    entry.certificatePath === certificate.filePath
                  );

                  for (const entry of entriesToUpdate) {
                    await databaseOperations.cme.updateEntry(entry.id, {
                      certificatePath: undefined
                    });
                  }

                  if (entriesToUpdate.length > 0) {

                  }
                }
              } catch (updateError) {
                __DEV__ && console.warn('[WARN] Could not clear certificate references from CME entries:', updateError);
              }

              // Delete from database
              const deleteResult = await databaseOperations.certificates.deleteCertificate(certificate.id);

              if (!deleteResult.success) {
                Alert.alert('Error', 'Failed to delete certificate from database.');
                return;
              }

              // Delete file from filesystem
              const fileInfo = await FileSystem.getInfoAsync(certificate.filePath);
              if (fileInfo.exists) {
                await FileSystem.deleteAsync(certificate.filePath);
              }

              // Also delete thumbnail if it exists
              if (certificate.thumbnailPath) {
                try {
                  // Handle both string paths and thumbnail result objects
                  let thumbnailUri = certificate.thumbnailPath;
                  if (typeof certificate.thumbnailPath === 'object' && (certificate.thumbnailPath as any).thumbnailUri) {
                    thumbnailUri = (certificate.thumbnailPath as any).thumbnailUri;
                  }

                  const thumbnailInfo = await FileSystem.getInfoAsync(thumbnailUri);
                  if (thumbnailInfo.exists) {
                    await FileSystem.deleteAsync(thumbnailUri);
                  }
                } catch (thumbnailError) {
                  __DEV__ && console.warn('Warning: Could not delete thumbnail:', thumbnailError);
                  // Continue with deletion even if thumbnail cleanup fails
                }
              }

              // Refresh both certificates and CME data to update all UIs
              await Promise.all([
                refreshCertificates(),
                refreshCMEData() // Refresh CME data to remove thumbnails from entries
              ]);

              Alert.alert('Success', 'Certificate deleted successfully!');
            } catch (error) {
      __DEV__ && console.error('Error deleting certificate:', error);
              Alert.alert('Error', 'Failed to delete certificate.');
            }
          },
        },
      ]
    );
  };

  const handleViewCertificate = async (certificate: Certificate) => {
    try {
      // Check if file still exists
      const fileInfo = await FileSystem.getInfoAsync(certificate.filePath);

      if (!fileInfo.exists) {
        Alert.alert('Error', 'Certificate file not found.');
        return;
      }

      // Navigate to the certificate viewer screen in the main stack
      (navigation.getParent() as any).navigate('CertificateViewer', { imageUri: certificate.filePath });
    } catch (error) {
      __DEV__ && console.error('Error viewing certificate:', error);
      Alert.alert('Error', 'Failed to view certificate.');
    }
  };

  const renderEmptyState = () => (
    <View style={styles.emptyState}>
      <Card style={styles.emptyCard}>
        <View style={styles.emptyIconContainer}>
          <SvgIcon name="files" size={48} color={theme.colors.primary} />
        </View>
        <Text style={styles.emptyTitle}>Your vault is empty</Text>
        <Text style={styles.emptySubtitle}>
          Upload certificates from your camera, gallery, or files to keep them organized and secure.
        </Text>
        <Button
          title="Upload Certificate"
          onPress={handleUploadCertificate}
          variant="primary"
          size="md"
          style={styles.emptyButton}
          loading={isUploading}
        />
      </Card>
    </View>
  );

  const renderCertificate = ({ item, index }: { item: Certificate; index: number }) => {
    const isImage = SUPPORTED_FILE_TYPES.IMAGES.includes(item.mimeType as any);

    return (
      <TouchableOpacity
        style={styles.gridCard}
        onPress={() => handleViewCertificate(item)}
        accessibilityRole="button"
        accessibilityLabel={`View certificate ${item.fileName.replace(/\.[^/.]+$/, "")}`}
        activeOpacity={0.85}
      >
        <View style={styles.gridCardInner}>
          {/* Certificate Preview */}
          <View style={styles.gridPreview}>
            {isImage ? (
              <Image
                source={{ uri: item.filePath }}
                style={styles.gridImage}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.gridPdfPreview}>
                <SvgIcon name="document" size={28} color={theme.colors.primary} style={styles.gridPdfIcon} />
                <Text style={styles.gridPdfLabel}>
                  {item.mimeType === 'application/pdf' ? 'PDF' : 'DOC'}
                </Text>
              </View>
            )}

            {/* Overlay with info and delete */}
            <View style={styles.gridOverlay}>
              <TouchableOpacity
                style={styles.overlayDeleteButton}
                onPress={(e) => {
                  e.stopPropagation();
                  handleDeleteCertificate(item);
                }}
                accessibilityRole="button"
                accessibilityLabel={`Delete certificate ${item.fileName.replace(/\.[^/.]+$/, "")}`}
              >
                <SvgIcon name="trash" size={16} color="#FFFFFF" />
              </TouchableOpacity>
            </View>

            {/* Bottom overlay info bar */}
            <View style={styles.gridInfoOverlay}>
              <Text style={styles.gridInfoName} numberOfLines={1}>
                {item.fileName.replace(/\.[^/.]+$/, "")}
              </Text>
              <View style={styles.gridInfoMeta}>
                <Text style={styles.gridInfoSize}>
                  {(item.fileSize / 1024).toFixed(0)}KB
                </Text>
                <Text style={styles.gridInfoDate}>
                  {new Date(item.createdAt).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric'
                  })}
                </Text>
              </View>
            </View>
          </View>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StandardHeader
        title="Certificate Vault"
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
        {/* Subtitle */}
        <View style={styles.subtitleSection}>
          <Text style={styles.subtitle}>Store and manage your certificates securely</Text>
        </View>

        {/* Upload Actions Section */}
        <Card style={styles.uploadSection}>
          <Text style={styles.uploadSectionTitle}>Add Certificate</Text>
          <View style={styles.uploadButtonsRow}>
            <TouchableOpacity
              style={styles.uploadButton}
              onPress={handleCameraPress}
              disabled={isScanning}
              accessibilityRole="button"
              accessibilityLabel="Take photo of certificate"
              accessibilityState={{ disabled: isScanning, busy: isScanning }}
              activeOpacity={0.7}
            >
              <View style={styles.uploadButtonIconWrap}>
                <SvgIcon name="camera" size={20} color={theme.colors.primary} />
              </View>
              <Text style={styles.uploadButtonLabel}>Camera</Text>
              {isScanning && <LoadingSpinner size={14} />}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.uploadButton}
              onPress={handleGalleryPress}
              disabled={isScanning}
              accessibilityRole="button"
              accessibilityLabel="Choose certificate from gallery"
              accessibilityState={{ disabled: isScanning }}
              activeOpacity={0.7}
            >
              <View style={styles.uploadButtonIconWrap}>
                <SvgIcon name="gallery" size={20} color={theme.colors.primary} />
              </View>
              <Text style={styles.uploadButtonLabel}>Gallery</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.uploadButton}
              onPress={handleUploadCertificate}
              disabled={isUploading}
              accessibilityRole="button"
              accessibilityLabel="Upload certificate from files"
              accessibilityState={{ disabled: isUploading, busy: isUploading }}
              activeOpacity={0.7}
            >
              <View style={styles.uploadButtonIconWrap}>
                <SvgIcon name="files" size={20} color={theme.colors.primary} />
              </View>
              <Text style={styles.uploadButtonLabel}>Files</Text>
              {isUploading && <LoadingSpinner size={14} />}
            </TouchableOpacity>
          </View>

          {/* Stats line */}
          <View style={styles.statsRow}>
            <Text style={styles.statsText}>
              {certificates?.length || 0} certificate{(certificates?.length || 0) !== 1 ? 's' : ''} — {((certificates || []).reduce((sum, cert) => sum + cert.fileSize, 0) / 1024 / 1024).toFixed(1)}MB used
            </Text>
          </View>
        </Card>

        {/* Certificates Grid */}
        <View style={styles.gridContainer}>
          {isLoadingCertificates ? (
            <View style={styles.loadingContainer}>
              <LoadingSpinner size={40} />
              <Text style={styles.loadingText}>Loading certificates...</Text>
            </View>
          ) : (
            <FlatList
              data={certificates}
              renderItem={renderCertificate}
              keyExtractor={(item) => item.id.toString()}
              numColumns={2}
              contentContainerStyle={[styles.gridList, { paddingBottom: insets.bottom + 80 }]}
              showsVerticalScrollIndicator={false}
              initialNumToRender={6}
              maxToRenderPerBatch={4}
              windowSize={5}
              removeClippedSubviews={true}
              refreshControl={
                <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
              }
              ListEmptyComponent={renderEmptyState}
              columnWrapperStyle={styles.gridRow}
            />
          )}
        </View>

      </Animated.View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.background, // #FFF5EE warm seashell
  },
  content: {
    flex: 1,
  },

  // Subtitle
  subtitleSection: {
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[3],
  },
  subtitle: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
  },

  // Upload Section
  uploadSection: {
    marginHorizontal: theme.spacing[4],
    marginBottom: theme.spacing[3],
    padding: theme.spacing[4],
  },
  uploadSectionTitle: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    textAlign: 'center',
    marginBottom: theme.spacing[3],
  },
  uploadButtonsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    gap: theme.spacing[3],
    marginBottom: theme.spacing[3],
  },
  uploadButton: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: theme.spacing[3],
    paddingHorizontal: theme.spacing[2],
    borderRadius: theme.borderRadius.base, // 8px
    backgroundColor: theme.colors.sectionBg,
    borderWidth: 1,
    borderColor: theme.colors.border.light,
  },
  uploadButtonIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: withAlpha(theme.colors.primary, '18'),
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: theme.spacing[2],
  },
  uploadButtonLabel: {
    fontSize: theme.typography.fontSize.xs, // 12px minimum
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.text.primary,
    textAlign: 'center',
  },
  statsRow: {
    alignItems: 'flex-end',
  },
  statsText: {
    fontSize: theme.typography.fontSize.micro, // 10px
    color: theme.colors.text.secondary,
    fontWeight: theme.typography.fontWeight.medium,
    fontStyle: 'italic',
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

  // Grid
  gridContainer: {
    flex: 1,
  },
  gridList: {
    paddingHorizontal: GRID_PADDING,
    paddingTop: theme.spacing[2],
    paddingBottom: theme.spacing[4],
  },
  gridRow: {
    justifyContent: 'space-between',
    marginBottom: GRID_GAP,
  },

  // Grid Certificate Cards
  gridCard: {
    width: CARD_WIDTH,
    height: CARD_HEIGHT,
  },
  gridCardInner: {
    flex: 1,
    backgroundColor: theme.colors.surface,
    borderRadius: theme.borderRadius.lg, // 12px
    overflow: 'hidden',
    ...theme.shadows.card,
  },
  gridPreview: {
    flex: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  gridImage: {
    width: '100%',
    height: '100%',
  },
  gridPdfPreview: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: theme.colors.sectionBg,
  },
  gridPdfIcon: {
    marginBottom: theme.spacing[1],
  },
  gridPdfLabel: {
    fontSize: theme.typography.fontSize.xs,
    color: theme.colors.text.secondary,
    fontWeight: theme.typography.fontWeight.medium,
  },

  // Overlay
  gridOverlay: {
    position: 'absolute',
    top: theme.spacing[2],
    right: theme.spacing[2],
  },
  overlayDeleteButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center',
    alignItems: 'center',
  },

  // Bottom info overlay on image
  gridInfoOverlay: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingVertical: theme.spacing[2],
    paddingHorizontal: theme.spacing[3],
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  gridInfoName: {
    fontSize: theme.typography.fontSize.xs,
    fontWeight: theme.typography.fontWeight.semibold,
    color: '#FFFFFF',
    marginBottom: 2,
  },
  gridInfoMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  gridInfoSize: {
    fontSize: theme.typography.fontSize.micro,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: theme.typography.fontWeight.medium,
  },
  gridInfoDate: {
    fontSize: theme.typography.fontSize.micro,
    color: 'rgba(255,255,255,0.8)',
    fontWeight: theme.typography.fontWeight.medium,
  },

  // Empty State
  emptyState: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: theme.spacing[4],
    paddingTop: theme.spacing[8],
  },
  emptyCard: {
    padding: theme.spacing[6],
    alignItems: 'center',
    width: '100%',
  },
  emptyIconContainer: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: withAlpha(theme.colors.primary, '15'),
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
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.text.secondary,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: theme.spacing[6],
    paddingHorizontal: theme.spacing[2],
  },
  emptyButton: {
    minWidth: 180,
  },

});
