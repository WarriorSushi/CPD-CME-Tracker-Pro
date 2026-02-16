import AsyncStorage from '@react-native-async-storage/async-storage';
import { APP_CONFIG } from '../constants';

const LAST_SEEN_VERSION_KEY = 'last_seen_version';

/**
 * Check if the app version has changed since the user last saw it.
 * Returns true if this is a new version the user hasn't acknowledged.
 */
export async function checkForNewVersion(): Promise<boolean> {
  try {
    const lastSeen = await AsyncStorage.getItem(LAST_SEEN_VERSION_KEY);
    return lastSeen !== APP_CONFIG.VERSION;
  } catch {
    return false;
  }
}

/**
 * Mark the current version as seen by the user.
 * Call this when the user dismisses the What's New section.
 */
export async function markVersionSeen(): Promise<void> {
  try {
    await AsyncStorage.setItem(LAST_SEEN_VERSION_KEY, APP_CONFIG.VERSION);
  } catch {
    __DEV__ && console.warn('Failed to save last seen version');
  }
}

/**
 * Get the current app version string.
 */
export function getCurrentVersion(): string {
  return APP_CONFIG.VERSION;
}

/**
 * Changelog entries keyed by version.
 * Add new entries at the top when releasing a new version.
 */
export const CHANGELOG: Record<string, string[]> = {
  '3.2.0': [
    'Backup restore functionality',
    'Entry duplication',
    'Improved accessibility',
    'Bug fixes and performance improvements',
  ],
  '3.1.1': [
    'Notification system improvements',
    'Sound effects for interactions',
    'Edge-to-edge display support on Android',
    'Stability and performance fixes',
  ],
};

/**
 * Get the changelog for the current version.
 * Returns the list of changes, or a default message if none are defined.
 */
export function getCurrentChangelog(): string[] {
  return CHANGELOG[APP_CONFIG.VERSION] ?? ['Bug fixes and improvements'];
}
