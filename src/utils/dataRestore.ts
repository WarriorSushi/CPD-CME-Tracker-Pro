// Data restore/import utilities for CPD & CME Tracker
import * as FileSystem from 'expo-file-system/legacy';
import * as DocumentPicker from 'expo-document-picker';
import { CMEEntry, LicenseRenewal, User } from '../types';
import { databaseOperations } from '../services/database/operations';
import { extractZipBackup, isValidBackupFile } from '../services/zipBackupService';
import { FILE_PATHS } from '../constants';

// Result summary returned after a restore operation
export interface RestoreSummary {
  entriesImported: number;
  entriesSkipped: number;
  licensesImported: number;
  licensesSkipped: number;
  cyclesImported: number;
  certificatesImported: number;
  settingsUpdated: boolean;
  errors: string[];
}

// Backup data structure (matches what createBackup / createCompleteBackup produce)
interface BackupData {
  version: string;
  exportDate: string;
  includedCertificates?: boolean;
  user?: User;
  cmeEntries?: CMEEntry[];
  licenses?: LicenseRenewal[];
  trackingCycles?: any[];
}

/**
 * Let the user pick a backup file (.json or .zip) from their device.
 * Returns the file URI and detected type, or null if cancelled.
 */
export const pickBackupFile = async (): Promise<{
  uri: string;
  type: 'json' | 'zip';
  name: string;
} | null> => {
  try {
    const result = await DocumentPicker.getDocumentAsync({
      type: [
        'application/json',
        'application/zip',
        'application/x-zip-compressed',
        'application/octet-stream', // fallback for some file managers
      ],
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return null;
    }

    const asset = result.assets[0];
    const fileName = asset.name.toLowerCase();

    let type: 'json' | 'zip';
    if (fileName.endsWith('.json')) {
      type = 'json';
    } else if (fileName.endsWith('.zip')) {
      type = 'zip';
    } else {
      // Try to infer from MIME type
      if (asset.mimeType?.includes('json')) {
        type = 'json';
      } else if (asset.mimeType?.includes('zip')) {
        type = 'zip';
      } else {
        throw new Error('Unsupported file format. Please select a .json or .zip backup file.');
      }
    }

    return {
      uri: asset.uri,
      type,
      name: asset.name,
    };
  } catch (error) {
    __DEV__ && console.error('Error picking backup file:', error);
    throw error;
  }
};

/**
 * Validates the structure of parsed backup JSON data.
 * Returns an array of error messages (empty = valid).
 */
function validateBackupStructure(data: any): string[] {
  const errors: string[] = [];

  if (!data || typeof data !== 'object') {
    errors.push('Backup file is not valid JSON.');
    return errors;
  }

  if (!data.version) {
    errors.push('Missing backup version identifier.');
  }

  if (!data.exportDate) {
    errors.push('Missing export date.');
  }

  // Validate CME entries if present
  if (data.cmeEntries) {
    if (!Array.isArray(data.cmeEntries)) {
      errors.push('CME entries data is malformed (not an array).');
    } else {
      for (let i = 0; i < data.cmeEntries.length; i++) {
        const entry = data.cmeEntries[i];
        if (!entry.title || typeof entry.title !== 'string') {
          errors.push(`CME entry #${i + 1} is missing a title.`);
        }
        if (!entry.provider || typeof entry.provider !== 'string') {
          errors.push(`CME entry #${i + 1} is missing a provider.`);
        }
        if (!entry.dateAttended) {
          errors.push(`CME entry #${i + 1} is missing a date attended.`);
        }
        if (entry.creditsEarned === undefined || entry.creditsEarned === null || typeof entry.creditsEarned !== 'number') {
          errors.push(`CME entry #${i + 1} has an invalid credits value.`);
        }
        if (!entry.category || typeof entry.category !== 'string') {
          errors.push(`CME entry #${i + 1} is missing a category.`);
        }
        // Stop reporting after 5 entry-level errors to avoid flooding
        if (errors.length > 5) {
          errors.push('...additional validation errors omitted.');
          return errors;
        }
      }
    }
  }

  // Validate licenses if present
  if (data.licenses) {
    if (!Array.isArray(data.licenses)) {
      errors.push('License data is malformed (not an array).');
    } else {
      for (let i = 0; i < data.licenses.length; i++) {
        const lic = data.licenses[i];
        if (!lic.licenseType || typeof lic.licenseType !== 'string') {
          errors.push(`License #${i + 1} is missing a license type.`);
        }
        if (!lic.issuingAuthority || typeof lic.issuingAuthority !== 'string') {
          errors.push(`License #${i + 1} is missing an issuing authority.`);
        }
        if (!lic.expirationDate) {
          errors.push(`License #${i + 1} is missing an expiration date.`);
        }
        if (errors.length > 5) {
          errors.push('...additional validation errors omitted.');
          return errors;
        }
      }
    }
  }

  return errors;
}

/**
 * Checks whether a CME entry already exists in the database by matching
 * title + dateAttended + provider (case-insensitive).
 */
async function cmeEntryExists(entry: CMEEntry, existingEntries: CMEEntry[]): Promise<boolean> {
  return existingEntries.some(
    (existing) =>
      existing.title.toLowerCase() === entry.title.toLowerCase() &&
      existing.dateAttended === entry.dateAttended &&
      existing.provider.toLowerCase() === entry.provider.toLowerCase()
  );
}

/**
 * Checks whether a license already exists in the database by matching
 * licenseType + issuingAuthority + expirationDate.
 */
function licenseExists(license: LicenseRenewal, existingLicenses: LicenseRenewal[]): boolean {
  return existingLicenses.some(
    (existing) =>
      existing.licenseType.toLowerCase() === license.licenseType.toLowerCase() &&
      existing.issuingAuthority.toLowerCase() === license.issuingAuthority.toLowerCase() &&
      existing.expirationDate === license.expirationDate
  );
}

/**
 * Imports data from parsed backup JSON into the database.
 * Merges with existing data (does not delete anything).
 */
async function importBackupData(data: BackupData): Promise<RestoreSummary> {
  const summary: RestoreSummary = {
    entriesImported: 0,
    entriesSkipped: 0,
    licensesImported: 0,
    licensesSkipped: 0,
    cyclesImported: 0,
    certificatesImported: 0,
    settingsUpdated: false,
    errors: [],
  };

  // 1. Import user settings if present (merge, don't overwrite everything)
  if (data.user) {
    try {
      const updateData: Partial<User> = {};

      // Only update fields that have meaningful values
      if (data.user.profession) updateData.profession = data.user.profession;
      if (data.user.creditSystem) updateData.creditSystem = data.user.creditSystem;
      if (data.user.annualRequirement !== undefined && data.user.annualRequirement > 0) {
        updateData.annualRequirement = data.user.annualRequirement;
      }
      if (data.user.requirementPeriod !== undefined && data.user.requirementPeriod > 0) {
        updateData.requirementPeriod = data.user.requirementPeriod;
      }
      if (data.user.cycleStartDate) updateData.cycleStartDate = data.user.cycleStartDate;
      if (data.user.cycleEndDate) updateData.cycleEndDate = data.user.cycleEndDate;
      if (data.user.profileName) updateData.profileName = data.user.profileName;
      if (data.user.age) updateData.age = data.user.age;

      if (Object.keys(updateData).length > 0) {
        const result = await databaseOperations.user.updateUser(updateData);
        if (result.success) {
          summary.settingsUpdated = true;
        } else {
          summary.errors.push(`User settings: ${result.error || 'Unknown error'}`);
        }
      }
    } catch (error) {
      summary.errors.push(`User settings: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // 2. Import CME entries
  if (data.cmeEntries && data.cmeEntries.length > 0) {
    try {
      // Fetch all existing entries once for duplicate detection
      const existingResult = await databaseOperations.cme.getAllEntries();
      const existingEntries = existingResult.success && existingResult.data ? existingResult.data : [];

      for (const entry of data.cmeEntries) {
        try {
          // Skip duplicates
          if (await cmeEntryExists(entry, existingEntries)) {
            summary.entriesSkipped++;
            continue;
          }

          const result = await databaseOperations.cme.addEntry({
            title: entry.title,
            provider: entry.provider,
            dateAttended: entry.dateAttended,
            creditsEarned: entry.creditsEarned,
            category: entry.category,
            notes: entry.notes || undefined,
            certificatePath: entry.certificatePath || undefined,
          });

          if (result.success) {
            summary.entriesImported++;
          } else {
            summary.errors.push(`Entry "${entry.title}": ${result.error || 'Failed to import'}`);
          }
        } catch (error) {
          summary.errors.push(`Entry "${entry.title}": ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
    } catch (error) {
      summary.errors.push(`CME entries: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // 3. Import licenses
  if (data.licenses && data.licenses.length > 0) {
    try {
      // Fetch all existing licenses once for duplicate detection
      const existingResult = await databaseOperations.licenses.getAllLicenses();
      const existingLicenses = existingResult.success && existingResult.data ? existingResult.data : [];

      for (const license of data.licenses) {
        try {
          // Skip duplicates
          if (licenseExists(license, existingLicenses)) {
            summary.licensesSkipped++;
            continue;
          }

          const result = await databaseOperations.licenses.addLicense({
            licenseType: license.licenseType,
            issuingAuthority: license.issuingAuthority,
            licenseNumber: license.licenseNumber || undefined,
            expirationDate: license.expirationDate,
            renewalDate: license.renewalDate || undefined,
            requiredCredits: license.requiredCredits || 0,
            completedCredits: license.completedCredits || 0,
            status: license.status || 'active',
          });

          if (result.success) {
            summary.licensesImported++;
          } else {
            summary.errors.push(`License "${license.licenseType}": ${result.error || 'Failed to import'}`);
          }
        } catch (error) {
          summary.errors.push(`License "${license.licenseType}": ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
    } catch (error) {
      summary.errors.push(`Licenses: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  // 4. Import tracking cycles
  if (data.trackingCycles && data.trackingCycles.length > 0) {
    try {
      for (const cycle of data.trackingCycles) {
        try {
          const result = await databaseOperations.cycles.createCycle({
            name: cycle.name,
            requiredCredits: cycle.requiredCredits,
            startDate: cycle.startDate,
            endDate: cycle.endDate,
            categoryFilter: cycle.categoryFilter,
            color: cycle.color || '#3B82F6',
            notes: cycle.notes,
            isActive: cycle.isActive !== false,
            sortOrder: cycle.sortOrder || 0,
          });

          if (result.success) {
            summary.cyclesImported++;
          } else {
            summary.errors.push(`Cycle "${cycle.name}": ${result.error || 'Failed to import'}`);
          }
        } catch (error) {
          summary.errors.push(`Cycle "${cycle.name}": ${error instanceof Error ? error.message : 'Unknown error'}`);
        }
      }
    } catch (error) {
      summary.errors.push(`Tracking Cycles: ${error instanceof Error ? error.message : 'Unknown error'}`);
    }
  }

  return summary;
}

/**
 * Restores data from a JSON backup file.
 * Reads the file, validates structure, and imports data.
 */
export const restoreFromJSONBackup = async (fileUri: string): Promise<RestoreSummary> => {
  try {
    // Validate the file first
    const validation = await isValidBackupFile(fileUri);
    if (!validation.isValid) {
      return {
        entriesImported: 0,
        entriesSkipped: 0,
        licensesImported: 0,
        licensesSkipped: 0,
        cyclesImported: 0,
        certificatesImported: 0,
        settingsUpdated: false,
        errors: [validation.message],
      };
    }

    // Read and parse the JSON file
    const content = await FileSystem.readAsStringAsync(fileUri);
    const data: BackupData = JSON.parse(content);

    // Validate structure
    const validationErrors = validateBackupStructure(data);
    if (validationErrors.length > 0) {
      return {
        entriesImported: 0,
        entriesSkipped: 0,
        licensesImported: 0,
        licensesSkipped: 0,
        cyclesImported: 0,
        certificatesImported: 0,
        settingsUpdated: false,
        errors: validationErrors,
      };
    }

    // Import data
    return await importBackupData(data);
  } catch (error) {
    __DEV__ && console.error('Error restoring from JSON backup:', error);
    return {
      entriesImported: 0,
      entriesSkipped: 0,
      licensesImported: 0,
      licensesSkipped: 0,
      cyclesImported: 0,
      certificatesImported: 0,
      settingsUpdated: false,
      errors: [error instanceof Error ? error.message : 'Failed to read backup file.'],
    };
  }
};

/**
 * Restores data from a ZIP backup file.
 * Extracts data + certificates, copies certificate files, and imports data.
 */
export const restoreFromZIPBackup = async (fileUri: string): Promise<RestoreSummary> => {
  try {
    // Validate the file first
    const validation = await isValidBackupFile(fileUri);
    if (!validation.isValid) {
      return {
        entriesImported: 0,
        entriesSkipped: 0,
        licensesImported: 0,
        licensesSkipped: 0,
        cyclesImported: 0,
        certificatesImported: 0,
        settingsUpdated: false,
        errors: [validation.message],
      };
    }

    // Extract ZIP contents using the existing service
    const extractResult = await extractZipBackup(fileUri);

    if (!extractResult.success || !extractResult.backupData) {
      return {
        entriesImported: 0,
        entriesSkipped: 0,
        licensesImported: 0,
        licensesSkipped: 0,
        cyclesImported: 0,
        certificatesImported: 0,
        settingsUpdated: false,
        errors: [extractResult.message || 'Failed to extract ZIP backup.'],
      };
    }

    // Validate extracted data structure
    const validationErrors = validateBackupStructure(extractResult.backupData);
    if (validationErrors.length > 0) {
      return {
        entriesImported: 0,
        entriesSkipped: 0,
        licensesImported: 0,
        licensesSkipped: 0,
        cyclesImported: 0,
        certificatesImported: 0,
        settingsUpdated: false,
        errors: validationErrors,
      };
    }

    // Import data (entries, licenses, user settings)
    const summary = await importBackupData(extractResult.backupData);

    // Copy certificate files to the app's certificate directory
    if (extractResult.certificates && extractResult.certificates.length > 0) {
      try {
        const certificatesDir = `${FileSystem.documentDirectory}${FILE_PATHS.CERTIFICATES}`;
        const dirInfo = await FileSystem.getInfoAsync(certificatesDir);

        if (!dirInfo.exists) {
          await FileSystem.makeDirectoryAsync(certificatesDir, { intermediates: true });
        }

        for (const cert of extractResult.certificates) {
          try {
            const destPath = `${certificatesDir}${cert.fileName}`;

            // Check if file already exists
            const existingFile = await FileSystem.getInfoAsync(destPath);
            if (existingFile.exists) {
              // Skip existing certificate files
              continue;
            }

            // Write the certificate file from base64
            await FileSystem.writeAsStringAsync(destPath, cert.base64Data, {
              encoding: FileSystem.EncodingType.Base64,
            });

            summary.certificatesImported++;
          } catch (certError) {
            __DEV__ && console.error(`Error restoring certificate ${cert.fileName}:`, certError);
            summary.errors.push(
              `Certificate "${cert.fileName}": ${certError instanceof Error ? certError.message : 'Failed to restore'}`
            );
          }
        }
      } catch (error) {
        summary.errors.push(
          `Certificates directory: ${error instanceof Error ? error.message : 'Failed to create directory'}`
        );
      }
    }

    return summary;
  } catch (error) {
    __DEV__ && console.error('Error restoring from ZIP backup:', error);
    return {
      entriesImported: 0,
      entriesSkipped: 0,
      licensesImported: 0,
      licensesSkipped: 0,
      cyclesImported: 0,
      certificatesImported: 0,
      settingsUpdated: false,
      errors: [error instanceof Error ? error.message : 'Failed to read ZIP backup file.'],
    };
  }
};

/**
 * Formats a RestoreSummary into a user-friendly message string.
 */
export function formatRestoreSummary(summary: RestoreSummary): string {
  const lines: string[] = [];

  if (summary.entriesImported > 0) {
    lines.push(`${summary.entriesImported} CME ${summary.entriesImported === 1 ? 'entry' : 'entries'} imported`);
  }
  if (summary.entriesSkipped > 0) {
    lines.push(`${summary.entriesSkipped} duplicate ${summary.entriesSkipped === 1 ? 'entry' : 'entries'} skipped`);
  }
  if (summary.licensesImported > 0) {
    lines.push(`${summary.licensesImported} ${summary.licensesImported === 1 ? 'license' : 'licenses'} imported`);
  }
  if (summary.licensesSkipped > 0) {
    lines.push(`${summary.licensesSkipped} duplicate ${summary.licensesSkipped === 1 ? 'license' : 'licenses'} skipped`);
  }
  if (summary.cyclesImported > 0) {
    lines.push(`${summary.cyclesImported} tracking ${summary.cyclesImported === 1 ? 'cycle' : 'cycles'} imported`);
  }
  if (summary.certificatesImported > 0) {
    lines.push(`${summary.certificatesImported} ${summary.certificatesImported === 1 ? 'certificate' : 'certificates'} restored`);
  }
  if (summary.settingsUpdated) {
    lines.push('User settings updated');
  }

  if (lines.length === 0 && summary.errors.length === 0) {
    return 'No new data found to import. Your data is already up to date.';
  }

  let message = lines.join('\n');

  if (summary.errors.length > 0) {
    const errorCount = summary.errors.length;
    message += `\n\n${errorCount} ${errorCount === 1 ? 'issue' : 'issues'} encountered:`;
    // Show first 3 errors to keep the alert readable
    const displayErrors = summary.errors.slice(0, 3);
    for (const err of displayErrors) {
      message += `\n- ${err}`;
    }
    if (summary.errors.length > 3) {
      message += `\n- ...and ${summary.errors.length - 3} more`;
    }
  }

  return message;
}
