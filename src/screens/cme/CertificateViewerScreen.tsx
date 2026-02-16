import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';
import { StackNavigationProp } from '@react-navigation/stack';
import { RouteProp } from '@react-navigation/native';
import * as Sharing from 'expo-sharing';
import { theme } from '../../constants/theme';
import { MainTabParamList } from '../../types/navigation';
import { StandardHeader } from '../../components';

type CertificateViewerScreenNavigationProp = StackNavigationProp<MainTabParamList, 'CertificateViewer'>;
type CertificateViewerScreenRouteProp = RouteProp<MainTabParamList, 'CertificateViewer'>;

interface Props {
  navigation: CertificateViewerScreenNavigationProp;
  route: CertificateViewerScreenRouteProp;
}

/**
 * Detect MIME type from a file URI based on its extension.
 */
const getMimeTypeFromUri = (uri: string): string => {
  const extension = uri.split('.').pop()?.toLowerCase();
  switch (extension) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'webp':
      return 'image/webp';
    case 'bmp':
      return 'image/bmp';
    case 'pdf':
      return 'application/pdf';
    default:
      return 'image/jpeg';
  }
};

export const CertificateViewerScreen: React.FC<Props> = ({ navigation, route }) => {
  const { imageUri } = route.params;

  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  const scale = useSharedValue(1);
  const savedScale = useSharedValue(1);

  const pinchGesture = Gesture.Pinch()
    .onUpdate((event) => {
      scale.value = Math.max(1, Math.min(savedScale.value * event.scale, 3));
    })
    .onEnd(() => {
      savedScale.value = scale.value;
      if (scale.value < 1) {
        scale.value = withSpring(1);
        savedScale.value = 1;
      } else if (scale.value > 3) {
        scale.value = withSpring(3);
        savedScale.value = 3;
      }
    });

  const imageStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const handleShare = async () => {
    if (!imageUri) return;

    try {
      const isAvailable = await Sharing.isAvailableAsync();
      if (!isAvailable) {
        Alert.alert('Sharing not available', 'Sharing is not available on this device.');
        return;
      }

      await Sharing.shareAsync(imageUri, {
        mimeType: getMimeTypeFromUri(imageUri),
        dialogTitle: 'Share Certificate',
      });
    } catch (error) {
      __DEV__ && console.error('Error sharing certificate:', error);
      Alert.alert('Error', 'Failed to share certificate.');
    }
  };

  const handleClose = () => {
    // Ensure we go back to the previous screen in the CME stack

    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      // Fallback: navigate to CMEHistory within the same stack

      navigation.navigate('CMEHistory');
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StandardHeader
        title="Certificate"
        onBackPress={handleClose}
        rightIcon="share"
        rightIconPress={handleShare}
        rightIconColor="#FFFFFF"
        rightIconSize={24}
      />

      <View style={styles.imageContainer}>
        {hasError ? (
          <View style={styles.errorContainer}>
            <Text style={styles.errorText}>Unable to load certificate</Text>
            <Text style={styles.errorSubtext}>
              The file may be missing or corrupted.
            </Text>
            <TouchableOpacity style={styles.errorButton} onPress={handleClose}>
              <Text style={styles.errorButtonText}>Go Back</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            {isLoading && (
              <View style={styles.loadingOverlay}>
                <ActivityIndicator size="large" color="#FFFFFF" />
              </View>
            )}
            <GestureDetector gesture={pinchGesture}>
              <Animated.View style={styles.imageWrapper}>
                <Animated.Image
                  source={{ uri: imageUri }}
                  style={[styles.image, imageStyle]}
                  resizeMode="contain"
                  onLoadStart={() => setIsLoading(true)}
                  onLoadEnd={() => setIsLoading(false)}
                  onError={() => {
                    setIsLoading(false);
                    setHasError(true);
                  }}
                />
              </Animated.View>
            </GestureDetector>
          </>
        )}
      </View>

      {!hasError && (
        <View style={styles.footer}>
          <Text style={styles.footerText}>
            Pinch to zoom
          </Text>
        </View>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.colors.black,
  },
  imageContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: theme.spacing[4],
  },
  imageWrapper: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  loadingOverlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 1,
  },
  errorContainer: {
    alignItems: 'center',
    paddingHorizontal: theme.spacing[6],
  },
  errorText: {
    fontSize: theme.typography.fontSize.lg,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.white,
    marginBottom: theme.spacing[2],
    textAlign: 'center',
  },
  errorSubtext: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.gray[400],
    marginBottom: theme.spacing[6],
    textAlign: 'center',
  },
  errorButton: {
    backgroundColor: theme.colors.primary,
    paddingHorizontal: theme.spacing[6],
    paddingVertical: theme.spacing[3],
    borderRadius: theme.borderRadius.base,
  },
  errorButtonText: {
    fontSize: theme.typography.fontSize.base,
    fontWeight: theme.typography.fontWeight.semibold,
    color: theme.colors.white,
  },
  footer: {
    paddingHorizontal: theme.spacing[4],
    paddingVertical: theme.spacing[3],
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    alignItems: 'center',
  },
  footerText: {
    fontSize: theme.typography.fontSize.sm,
    color: theme.colors.white,
    opacity: 0.8,
  },
});