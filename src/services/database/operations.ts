// Database operations for CME Tracker - using true singleton pattern
import * as SQLite from 'expo-sqlite';
import {
  CMEEntry,
  Certificate,
  LicenseRenewal,
  CMEEventReminder,
  TrackingCycle,
  User,
  DatabaseOperationResult
} from '../../types';
import { dbMutex } from '../../utils/AsyncMutex';
import { getDatabase, resetDatabaseForAppReset } from './singleton';
import { 
  getFirstSafe,
  getAllSafe,
  runSafe,
  runInTransaction
} from '../../utils/DatabaseUtils';

// Development logging helper
const isDevelopment = __DEV__;
const devLog = (...args: unknown[]) => {
  if (isDevelopment) {

  }
};

// Reset database instance (for complete app reset) - delegates to singleton
export const resetDatabaseInstance = async (): Promise<void> => {
  await resetDatabaseForAppReset();
};

// User operations
export const userOperations = {
  // Get current user (for now, we only support single user)
  getCurrentUser: async (): Promise<DatabaseOperationResult<User>> => {
    try {
      const db = await getDatabase(); // Get DB from singleton
      
      return dbMutex.runDatabaseRead('getCurrentUser', async () => {
        // First check which columns exist to build safe query
        const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(users)');
        const columnNames = columns.map((col: { name: string }) => col.name);
        
        const hasProfileColumns = columnNames.includes('profile_name') && columnNames.includes('age') && columnNames.includes('profile_picture_path');
        
        let query;
        if (hasProfileColumns) {
          query = `
            SELECT 
              id,
              profession,
              credit_system as creditSystem,
              annual_requirement as annualRequirement,
              requirement_period as requirementPeriod,
              cycle_start_date as cycleStartDate,
              cycle_end_date as cycleEndDate,
              profile_name as profileName,
              age,
              profile_picture_path as profilePicturePath,
              created_at as createdAt
            FROM users WHERE id = 1
          `;
        } else {
          query = `
            SELECT 
              id,
              profession,
              credit_system as creditSystem,
              annual_requirement as annualRequirement,
              requirement_period as requirementPeriod,
              cycle_start_date as cycleStartDate,
              cycle_end_date as cycleEndDate,
              created_at as createdAt
            FROM users WHERE id = 1
          `;
        }
        
        const user = await getFirstSafe<any>(db, query);
        
        return {
          success: true,
          data: user || undefined,
        };
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get user',
      };
    }
  },

  // Update user information
  updateUser: async (userData: Partial<User>): Promise<DatabaseOperationResult<User>> => {
    try {

      const db = await getDatabase();
      
      return dbMutex.runDatabaseWrite('updateUser', async () => {
        const columns = await db.getAllAsync<{ name: string }>('PRAGMA table_info(users)');
        const columnNames = columns.map((col: { name: string }) => col.name);
        const hasProfileColumns = columnNames.includes('profile_name') && columnNames.includes('age') && columnNames.includes('profile_picture_path');
        const hasUpdatedAt = columnNames.includes('updated_at');

        const selectFields = [
          'id',
          'profession',
          'credit_system as creditSystem',
          'annual_requirement as annualRequirement',
          'requirement_period as requirementPeriod',
          'cycle_start_date as cycleStartDate',
          'cycle_end_date as cycleEndDate',
          'created_at as createdAt',
        ];

        if (hasProfileColumns) {
          selectFields.push('profile_name as profileName', 'age', 'profile_picture_path as profilePicturePath');
        }

        if (hasUpdatedAt) {
          selectFields.push('updated_at as updatedAt');
        }

        const selectUserQuery = `
          SELECT ${selectFields.join(', ')}
          FROM users
          WHERE id = 1
        `;

        const fetchUpdatedUser = async () => {
          const user = await getFirstSafe<User>(db, selectUserQuery);
          return user || undefined;
        };

        const existingUser = await getFirstSafe<any>(db, 'SELECT id FROM users WHERE id = 1');

        if (!existingUser) {

          const createFields = ['id'];
          const createPlaceholders = ['1'];
          const createValues: any[] = [];
          
          if (userData.profession !== undefined) {
            createFields.push('profession');
            createPlaceholders.push('?');
            createValues.push(userData.profession);
          }
          if (userData.creditSystem !== undefined) {
            createFields.push('credit_system');
            createPlaceholders.push('?');
            createValues.push(userData.creditSystem);
          }
          if (userData.annualRequirement !== undefined) {
            createFields.push('annual_requirement');
            createPlaceholders.push('?');
            createValues.push(userData.annualRequirement);
          }
          if (userData.requirementPeriod !== undefined) {
            createFields.push('requirement_period');
            createPlaceholders.push('?');
            createValues.push(userData.requirementPeriod);
          }
          if (userData.cycleStartDate !== undefined) {
            createFields.push('cycle_start_date');
            createPlaceholders.push('?');
            createValues.push(userData.cycleStartDate);
          }
          if (userData.cycleEndDate !== undefined) {
            createFields.push('cycle_end_date');
            createPlaceholders.push('?');
            createValues.push(userData.cycleEndDate);
          }
          if (hasProfileColumns && userData.profileName !== undefined) {
            createFields.push('profile_name');
            createPlaceholders.push('?');
            createValues.push(userData.profileName);
          }
          if (hasProfileColumns && userData.age !== undefined) {
            createFields.push('age');
            createPlaceholders.push('?');
            createValues.push(userData.age);
          }
          if (hasProfileColumns && userData.profilePicturePath !== undefined) {
            createFields.push('profile_picture_path');
            createPlaceholders.push('?');
            createValues.push(userData.profilePicturePath);
          }
          
          await runSafe(db, `
            INSERT INTO users (${createFields.join(', ')})
            VALUES (${createPlaceholders.join(', ')})
          `, createValues);

          return { success: true, data: await fetchUpdatedUser() };
        }
        
        const fields: string[] = [];
        const values: any[] = [];
        
        if (userData.profession !== undefined) {
          fields.push('profession = ?');
          values.push(userData.profession);
        }
        if (userData.creditSystem !== undefined) {
          fields.push('credit_system = ?');
          values.push(userData.creditSystem);
        }
        if (userData.annualRequirement !== undefined) {
          fields.push('annual_requirement = ?');
          values.push(userData.annualRequirement);
        }
        if (userData.requirementPeriod !== undefined) {
          fields.push('requirement_period = ?');
          values.push(userData.requirementPeriod);
        }
        if (userData.cycleStartDate !== undefined) {
          fields.push('cycle_start_date = ?');
          values.push(userData.cycleStartDate);
        }
        if (userData.cycleEndDate !== undefined) {
          fields.push('cycle_end_date = ?');
          values.push(userData.cycleEndDate);
        }
        if (hasProfileColumns && userData.profileName !== undefined) {
          fields.push('profile_name = ?');
          values.push(userData.profileName);
        }
        if (hasProfileColumns && userData.age !== undefined) {
          fields.push('age = ?');
          values.push(userData.age);
        }
        if (hasProfileColumns && userData.profilePicturePath !== undefined) {
          fields.push('profile_picture_path = ?');
          values.push(userData.profilePicturePath);
        }
        if (hasUpdatedAt) {
          fields.push('updated_at = CURRENT_TIMESTAMP');
        }

        if (fields.length === 0) {
          return { success: true, data: await fetchUpdatedUser() };
        }

        values.push(1);

        const query = `UPDATE users SET ${fields.join(', ')} WHERE id = ?`;

        await runSafe(db, query, values);

        return { success: true, data: await fetchUpdatedUser() };
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update user',
      };
    }
  },

};

// CME entry operations
export const cmeOperations = {
  // Get all CME entries
  getAllEntries: async (year?: number): Promise<DatabaseOperationResult<CMEEntry[]>> => {
    try {
      const db = await getDatabase();
      
      return dbMutex.runDatabaseRead('getAllEntries', async () => {
        
        let query = `
          SELECT 
            id,
            title,
            provider,
            date_attended as dateAttended,
            credits_earned as creditsEarned,
            category,
            notes,
            certificate_path as certificatePath,
            created_at as createdAt,
            updated_at as updatedAt
          FROM cme_entries 
          WHERE user_id = 1
        `;
        
        const params = [];
        
        if (year) {
          query += ` AND strftime('%Y', date_attended) = ?`;
          params.push(year.toString());
        }
        
        query += ' ORDER BY date_attended DESC, id DESC';
        
        const entries = await getAllSafe<CMEEntry>(db, query, params);

        if (isDevelopment && entries.length > 0) {

          entries.slice(0, 3).forEach((entry, index) => {

          });
          if (entries.length > 3) devLog(`  ... and ${entries.length - 3} more entries`);
        }
        
        return {
          success: true,
          data: entries,
        };
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get CME entries',
      };
    }
  },

  // Get recent CME entries with optional limit
  getRecentEntries: async (limit: number = 10): Promise<DatabaseOperationResult<CMEEntry[]>> => {
    try {
      const db = await getDatabase();

      return dbMutex.runDatabaseRead('getRecentEntries', async () => {
        const safeLimit = Math.max(1, Math.min(Math.floor(limit) || 1, 100));

        const entries = await getAllSafe<CMEEntry>(db, `
          SELECT 
            id,
            title,
            provider,
            date_attended as dateAttended,
            credits_earned as creditsEarned,
            category,
            notes,
            certificate_path as certificatePath,
            created_at as createdAt,
            updated_at as updatedAt
          FROM cme_entries 
          WHERE user_id = 1
          ORDER BY date_attended DESC, id DESC
          LIMIT ?
        `, [safeLimit]);

        return {
          success: true,
          data: entries,
        };
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get recent CME entries',
      };
    }
  },

  // Get CME entry by ID
  getEntryById: async (id: number): Promise<DatabaseOperationResult<CMEEntry>> => {
    try {
      const db = await getDatabase();
      
      const entry = await db.getFirstAsync<CMEEntry>(`
        SELECT 
          id,
          title,
          provider,
          date_attended as dateAttended,
          credits_earned as creditsEarned,
          category,
          notes,
          certificate_path as certificatePath,
          created_at as createdAt,
          updated_at as updatedAt
        FROM cme_entries 
        WHERE id = ? AND user_id = 1
      `, [id]);
      
      return {
        success: true,
        data: entry || undefined,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get CME entry',
      };
    }
  },

  // Add new CME entry - with mutex protection to prevent Android NPEs
  addEntry: async (entry: Omit<CMEEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<DatabaseOperationResult<number>> => {
    try {

      // Get healthy database instance from singleton
      const db = await getDatabase();

      return dbMutex.runDatabaseWrite('addEntry', async () => {
        
        // Ensure user exists - should have been created during onboarding
        const userCheck = await getFirstSafe<any>(db, 'SELECT id FROM users WHERE id = 1');

        if (!userCheck) {
          __DEV__ && console.error('[ERROR] No user found - onboarding may not have completed properly');
          return {
            success: false,
            error: 'User profile not found. Please complete onboarding first.',
          };
        }

        // Validate credit value before inserting
        if (!entry.creditsEarned || !isFinite(entry.creditsEarned) || entry.creditsEarned <= 0) {
          return {
            success: false,
            error: 'Credits must be a valid positive number',
          };
        }
        if (entry.creditsEarned > 500) {
          return {
            success: false,
            error: 'Credits value seems unusually high (>500). Please verify the amount.',
          };
        }

        const result = await runSafe(db, `
          INSERT INTO cme_entries (
            title, provider, date_attended, credits_earned,
            category, notes, certificate_path, user_id
          ) VALUES (?, ?, ?, ?, ?, ?, ?, 1)
        `, [
          entry.title,
          entry.provider,
          entry.dateAttended,
          entry.creditsEarned,
          entry.category,
          entry.notes || null,
          entry.certificatePath || null,
        ]);

        return {
          success: true,
          data: result.lastInsertRowId,
        };
      });
    } catch (error) {
      __DEV__ && console.error('[ERROR] cmeOperations.addEntry: Database error occurred:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add CME entry',
      };
    }
  },

  // Update CME entry
  updateEntry: async (id: number, entry: Partial<CMEEntry>): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('updateEntry', async () => {
      try {

        const db = await getDatabase();

        // Validate credit value if being updated
        if (entry.creditsEarned !== undefined) {
          if (!entry.creditsEarned || !isFinite(entry.creditsEarned) || entry.creditsEarned <= 0) {
            return {
              success: false,
              error: 'Credits must be a valid positive number',
            };
          }
          if (entry.creditsEarned > 500) {
            return {
              success: false,
              error: 'Credits value seems unusually high (>500). Please verify the amount.',
            };
          }
        }

        const fields = [];
        const values = [];

        if (entry.title !== undefined) {
          fields.push('title = ?');
          values.push(entry.title);
        }
        if (entry.provider !== undefined) {
          fields.push('provider = ?');
          values.push(entry.provider);
        }
        if (entry.dateAttended !== undefined) {
          fields.push('date_attended = ?');
          values.push(entry.dateAttended);
        }
        if (entry.creditsEarned !== undefined) {
          fields.push('credits_earned = ?');
          values.push(entry.creditsEarned);
        }
        if (entry.category !== undefined) {
          fields.push('category = ?');
          values.push(entry.category);
        }
        if (entry.notes !== undefined) {
          fields.push('notes = ?');
          values.push(entry.notes);
        }
        if (entry.certificatePath !== undefined) {
          fields.push('certificate_path = ?');
          values.push(entry.certificatePath);
        }

        if (fields.length === 0) {

          return { success: true };
        }

        values.push(id);

        const query = `UPDATE cme_entries SET ${fields.join(', ')} WHERE id = ? AND user_id = 1`;

        const result = await runSafe(db, query, values);

        return { success: true };
      } catch (error) {
      __DEV__ && console.error('[ERROR] cmeOperations.updateEntry: Database error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update CME entry',
        };
      }
    });
  },

  // Delete CME entry
  deleteEntry: async (id: number): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('deleteEntry', async () => {
      try {

        const db = await getDatabase();
        
        // First check if entry exists
        const existingEntry = await getFirstSafe<any>(db,
          'SELECT id, title FROM cme_entries WHERE id = ? AND user_id = 1', 
          [id]
        );

        if (!existingEntry) {

          return { 
            success: false, 
            error: 'Entry not found' 
          };
        }
        
        const result = await runSafe(db, 'DELETE FROM cme_entries WHERE id = ? AND user_id = 1', [id]);

        return { success: true };
      } catch (error) {
      __DEV__ && console.error('[ERROR] cmeOperations.deleteEntry: Database error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to delete CME entry',
        };
      }
    });
  },

  // Get total credits for current year
  getTotalCredits: async (year?: number): Promise<DatabaseOperationResult<number>> => {
    try {
      const db = await getDatabase();
      
      const currentYear = year || new Date().getFullYear();
      
      const result = await db.getFirstAsync<{ total: number }>(`
        SELECT COALESCE(SUM(credits_earned), 0) as total
        FROM cme_entries 
        WHERE user_id = 1 
        AND strftime('%Y', date_attended) = ?
      `, [currentYear.toString()]);
      
      return {
        success: true,
        data: result?.total || 0,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get total credits',
      };
    }
  },

  // Get CME entries within a date range
  getEntriesInDateRange: async (startDate: string, endDate: string): Promise<DatabaseOperationResult<CMEEntry[]>> => {
    try {
      const db = await getDatabase();
      
      const entries = await db.getAllAsync<CMEEntry>(`
        SELECT 
          id,
          title,
          provider,
          date_attended as dateAttended,
          credits_earned as creditsEarned,
          category,
          notes,
          certificate_path as certificatePath,
          created_at as createdAt,
          updated_at as updatedAt
        FROM cme_entries 
        WHERE user_id = 1
        AND date_attended >= ?
        AND date_attended < ?
        ORDER BY date_attended DESC, id DESC
      `, [startDate, endDate]);

      if (isDevelopment && entries.length > 0) {

        entries.slice(0, 3).forEach((entry, index) => {

        });
        if (entries.length > 3) devLog(`  ... and ${entries.length - 3} more entries`);
      }
      
      return {
        success: true,
        data: entries,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get CME entries in date range',
      };
    }
  },

  // Get total credits within a date range
  getTotalCreditsInRange: async (startDate: string, endDate: string): Promise<DatabaseOperationResult<number>> => {
    try {
      const db = await getDatabase();
      
      const result = await db.getFirstAsync<{ total: number }>(`
        SELECT COALESCE(SUM(credits_earned), 0) as total
        FROM cme_entries 
        WHERE user_id = 1 
        AND date_attended >= ?
        AND date_attended < ?
      `, [startDate, endDate]);
      
      return {
        success: true,
        data: result?.total || 0,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get total credits in range',
      };
    }
  },
};

// Certificate operations
export const certificateOperations = {
  // Get all certificates
  getAllCertificates: async (): Promise<DatabaseOperationResult<Certificate[]>> => {
    try {
      const db = await getDatabase();
      
      const certificates = await db.getAllAsync<Certificate>(`
        SELECT 
          id,
          file_path as filePath,
          file_name as fileName,
          file_size as fileSize,
          mime_type as mimeType,
          thumbnail_path as thumbnailPath,
          cme_entry_id as cmeEntryId,
          created_at as createdAt
        FROM certificates 
        ORDER BY created_at DESC
      `);
      
      return {
        success: true,
        data: certificates,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get certificates',
      };
    }
  },

  // Add certificate
  addCertificate: async (certificate: Omit<Certificate, 'id' | 'createdAt'>): Promise<DatabaseOperationResult<number>> => {
    try {
      const db = await getDatabase();
      
      const result = await db.runAsync(`
        INSERT INTO certificates (
          file_path, file_name, file_size, mime_type, 
          thumbnail_path, cme_entry_id
        ) VALUES (?, ?, ?, ?, ?, ?)
      `, [
        certificate.filePath,
        certificate.fileName,
        certificate.fileSize,
        certificate.mimeType,
        certificate.thumbnailPath || null,
        certificate.cmeEntryId || null,
      ]);
      
      return {
        success: true,
        data: result.lastInsertRowId,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add certificate',
      };
    }
  },

  // Delete certificate
  deleteCertificate: async (id: number): Promise<DatabaseOperationResult> => {
    try {
      const db = await getDatabase();
      
      await db.runAsync('DELETE FROM certificates WHERE id = ?', [id]);
      
      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete certificate',
      };
    }
  },
};

// License renewal operations
export const licenseOperations = {
  // Get all licenses
  getAllLicenses: async (): Promise<DatabaseOperationResult<LicenseRenewal[]>> => {
    try {
      const db = await getDatabase();
      
      const licenses = await db.getAllAsync<LicenseRenewal>(`
        SELECT 
          id,
          license_type as licenseType,
          issuing_authority as issuingAuthority,
          license_number as licenseNumber,
          expiration_date as expirationDate,
          renewal_date as renewalDate,
          required_credits as requiredCredits,
          completed_credits as completedCredits,
          status,
          created_at as createdAt,
          updated_at as updatedAt
        FROM license_renewals 
        WHERE user_id = 1
        ORDER BY expiration_date ASC
      `);
      
      return {
        success: true,
        data: licenses,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get licenses',
      };
    }
  },

  // Add license
  addLicense: async (license: Omit<LicenseRenewal, 'id' | 'createdAt' | 'updatedAt'>): Promise<DatabaseOperationResult<number>> => {
    try {
      const db = await getDatabase();
      
      const result = await db.runAsync(`
        INSERT INTO license_renewals (
          license_type, issuing_authority, license_number,
          expiration_date, renewal_date, required_credits,
          completed_credits, status, user_id
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
      `, [
        license.licenseType,
        license.issuingAuthority,
        license.licenseNumber || null,
        license.expirationDate,
        license.renewalDate || null,
        license.requiredCredits,
        license.completedCredits,
        license.status,
      ]);
      
      return {
        success: true,
        data: result.lastInsertRowId,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to add license',
      };
    }
  },

  // Update license
  updateLicense: async (id: number, license: Partial<LicenseRenewal>): Promise<DatabaseOperationResult> => {
    try {
      const db = await getDatabase();
      
      const fields = [];
      const values = [];
      
      if (license.licenseType !== undefined) {
        fields.push('license_type = ?');
        values.push(license.licenseType);
      }
      if (license.issuingAuthority !== undefined) {
        fields.push('issuing_authority = ?');
        values.push(license.issuingAuthority);
      }
      if (license.licenseNumber !== undefined) {
        fields.push('license_number = ?');
        values.push(license.licenseNumber);
      }
      if (license.expirationDate !== undefined) {
        fields.push('expiration_date = ?');
        values.push(license.expirationDate);
      }
      if (license.renewalDate !== undefined) {
        fields.push('renewal_date = ?');
        values.push(license.renewalDate);
      }
      if (license.requiredCredits !== undefined) {
        fields.push('required_credits = ?');
        values.push(license.requiredCredits);
      }
      if (license.completedCredits !== undefined) {
        fields.push('completed_credits = ?');
        values.push(license.completedCredits);
      }
      if (license.status !== undefined) {
        fields.push('status = ?');
        values.push(license.status);
      }

      if (fields.length === 0) {
        return { success: true };
      }

      values.push(id);

      const query = `UPDATE license_renewals SET ${fields.join(', ')} WHERE id = ? AND user_id = 1`;
      await db.runAsync(query, values);

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to update license',
      };
    }
  },

  // Delete license
  deleteLicense: async (id: number): Promise<DatabaseOperationResult> => {
    try {
      const db = await getDatabase();

      // Get license before deletion to cancel notifications
      const license = await getFirstSafe<LicenseRenewal>(db,
        'SELECT * FROM license_renewals WHERE id = ? AND user_id = 1', [id]);

      // Delete from database
      await db.runAsync('DELETE FROM license_renewals WHERE id = ? AND user_id = 1', [id]);

      // Cancel all associated notifications
      if (license) {
        const { NotificationService } = await import('../notifications/NotificationService');
        await NotificationService.cancelLicenseNotifications(license.id);
      }

      return { success: true };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to delete license',
      };
    }
  },
};

// App settings operations
export const settingsOperations = {
  // Get setting by key
  getSetting: async (key: string): Promise<DatabaseOperationResult<string>> => {
    try {
      const db = await getDatabase();
      
      const setting = await db.getFirstAsync<{ value: string }>(
        'SELECT value FROM app_settings WHERE key = ?',
        [key]
      );
      
      return {
        success: true,
        data: setting?.value,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get setting',
      };
    }
  },

  // Set setting
  setSetting: async (key: string, value: string): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('setSetting', async () => {
      try {

        const db = await getDatabase();

        // First, ensure the app_settings table exists
        await db.execAsync(`
          CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL,
            updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
          )
        `);

        // Use safe prepared statement execution
        await runSafe(db, `
          INSERT OR REPLACE INTO app_settings (key, value) 
          VALUES (?, ?)
        `, [key, value]);

        return { success: true };
        
      } catch (error) {
      __DEV__ && console.error('[ERROR] settingsOperations.setSetting: Error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to set setting',
        };
      }
    });
  },

  // Complete app reset - wipe all data and reset database
  resetAllData: async (): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseCleanup('resetAllData', async () => {
      try {

        const db = await getDatabase();

        // Delete all data from all tables using transaction
        await runInTransaction(db, async () => {
          await runSafe(db, 'DELETE FROM cme_entries');

          await runSafe(db, 'DELETE FROM certificates');

          await runSafe(db, 'DELETE FROM license_renewals');

          await runSafe(db, 'DELETE FROM cme_event_reminders');

          await runSafe(db, 'DELETE FROM cycle_entries');

          await runSafe(db, 'DELETE FROM tracking_cycles');

          await runSafe(db, 'DELETE FROM users');

          await runSafe(db, 'DELETE FROM app_settings');

        });
        
        // Reset database version to 0 to force recreation of tables and data

        await db.execAsync('PRAGMA user_version = 0');
        
        // Reset the database singleton

        const { resetDatabaseForAppReset } = await import('./singleton');
        await resetDatabaseForAppReset();

        return { success: true };
      } catch (error) {
      __DEV__ && console.error('[ERROR] settingsOperations.resetAllData: Error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to reset app data',
        };
      }
    });
  },

  // Get all settings
  getAllSettings: async (): Promise<DatabaseOperationResult<Record<string, string>>> => {
    try {
      const db = await getDatabase();
      
      const settings = await db.getAllAsync<{ key: string; value: string }>(
        'SELECT key, value FROM app_settings'
      );
      
      const settingsObject = settings.reduce((acc, setting) => {
        acc[setting.key] = setting.value;
        return acc;
      }, {} as Record<string, string>);
      
      return {
        success: true,
        data: settingsObject,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get all settings',
      };
    }
  },
};

// Event Reminder operations
export const eventReminderOperations = {
  // Ensure the reminders table exists (manual migration helper)
  ensureTableExists: async (): Promise<DatabaseOperationResult> => {
    try {

      const db = await getDatabase();
      
      // Create the table if it doesn't exist
      await db.execAsync(`
        CREATE TABLE IF NOT EXISTS cme_event_reminders (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          event_name TEXT NOT NULL,
          event_date DATE NOT NULL,
          user_id INTEGER DEFAULT 1,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
        );
      `);

      // Create indexes
      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_cme_event_reminders_event_date ON cme_event_reminders (event_date);
      `);

      await db.execAsync(`
        CREATE INDEX IF NOT EXISTS idx_cme_event_reminders_user_id ON cme_event_reminders (user_id);
      `);

      // Create trigger
      await db.execAsync(`
        CREATE TRIGGER IF NOT EXISTS update_cme_event_reminders_timestamp 
        AFTER UPDATE ON cme_event_reminders
        FOR EACH ROW
        BEGIN
          UPDATE cme_event_reminders SET updated_at = CURRENT_TIMESTAMP WHERE id = NEW.id;
        END;
      `);

      return { success: true };
      
    } catch (error) {
      __DEV__ && console.error('[ERROR] eventReminderOperations.ensureTableExists: Error occurred:', error);
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to ensure table exists',
      };
    }
  },

  // Get all event reminders for the current user
  getAllReminders: async (): Promise<DatabaseOperationResult<CMEEventReminder[]>> => {
    try {

      // First ensure table exists (outside mutex to avoid blocking)
      await eventReminderOperations.ensureTableExists();
      
      return dbMutex.runDatabaseRead('getAllReminders', async () => {
        try {
          const db = await getDatabase();
          
          const reminders = await getAllSafe<any>(db, `
            SELECT 
              id,
              event_name as eventName,
              event_date as eventDate,
              created_at as createdAt,
              updated_at as updatedAt
            FROM cme_event_reminders
            WHERE user_id = 1
            ORDER BY event_date ASC
          `);

          return {
            success: true,
            data: reminders as CMEEventReminder[],
          };
          
        } catch (error) {
      __DEV__ && console.error('[ERROR] eventReminderOperations.getAllReminders: Error occurred:', error);
          return {
            success: false,
            error: error instanceof Error ? error.message : 'Failed to fetch event reminders',
          };
        }
      });
      
    } catch (error) {
      __DEV__ && console.error('[ERROR] eventReminderOperations.getAllReminders: Outer error occurred:', error);
      // Return empty array if table creation fails
      return {
        success: true,
        data: [],
      };
    }
  },

  // Add a new event reminder
  addReminder: async (reminder: Omit<CMEEventReminder, 'id' | 'createdAt' | 'updatedAt'>): Promise<DatabaseOperationResult<number>> => {
    return dbMutex.runDatabaseWrite('addReminder', async () => {
      try {

        const db = await getDatabase();

        const result = await runSafe(db, `
          INSERT INTO cme_event_reminders (event_name, event_date, user_id)
          VALUES (?, ?, 1)
        `, [reminder.eventName, reminder.eventDate]);
        
        const newId = result.lastInsertRowId as number;

        return {
          success: true,
          data: newId,
        };
        
      } catch (error) {
      __DEV__ && console.error('[ERROR] eventReminderOperations.addReminder: Error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to add event reminder',
        };
      }
    });
  },

  // Update an event reminder
  updateReminder: async (id: number, updates: Partial<CMEEventReminder>): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('updateReminder', async () => {
      try {

        const db = await getDatabase();
        
        const setParts = [];
        const values = [];
        
        if (updates.eventName !== undefined) {
          setParts.push('event_name = ?');
          values.push(updates.eventName);
        }
        if (updates.eventDate !== undefined) {
          setParts.push('event_date = ?');
          values.push(updates.eventDate);
        }
        
        if (setParts.length === 0) {

          return { success: true };
        }
        
        values.push(id);
        
        await runSafe(db, `
          UPDATE cme_event_reminders 
          SET ${setParts.join(', ')}, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND user_id = 1
        `, values);

        return { success: true };
        
      } catch (error) {
      __DEV__ && console.error('[ERROR] eventReminderOperations.updateReminder: Error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update event reminder',
        };
      }
    });
  },

  // Delete an event reminder
  deleteReminder: async (id: number): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('deleteReminder', async () => {
      try {
        const db = await getDatabase();

        // Get reminder before deletion to cancel notification
        const reminder = await getFirstSafe<CMEEventReminder>(db,
          'SELECT * FROM cme_event_reminders WHERE id = ? AND user_id = 1', [id]);

        // Delete from database
        await runSafe(db, `
          DELETE FROM cme_event_reminders
          WHERE id = ? AND user_id = 1
        `, [id]);

        // Cancel associated notification
        if (reminder) {
          const { NotificationService } = await import('../notifications/NotificationService');
          await NotificationService.cancelEventNotification(reminder.id);
        }

        return { success: true };

      } catch (error) {
      __DEV__ && console.error('[ERROR] eventReminderOperations.deleteReminder: Error occurred:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to delete event reminder',
        };
      }
    });
  },
};

// Tracking cycle operations
export const cycleOperations = {
  // Get all cycles (optionally only active ones)
  getCycles: async (activeOnly: boolean = false): Promise<DatabaseOperationResult<TrackingCycle[]>> => {
    try {
      const db = await getDatabase();

      return dbMutex.runDatabaseRead('getCycles', async () => {
        const whereClause = activeOnly ? 'WHERE is_active = 1' : '';
        const cycles = await getAllSafe<any>(db, `
          SELECT
            id,
            name,
            required_credits as requiredCredits,
            start_date as startDate,
            end_date as endDate,
            category_filter as categoryFilter,
            color,
            notes,
            is_active as isActive,
            sort_order as sortOrder,
            created_at as createdAt,
            updated_at as updatedAt
          FROM tracking_cycles
          ${whereClause}
          ORDER BY sort_order ASC, created_at ASC
        `);

        return {
          success: true,
          data: cycles.map((c: any) => ({
            ...c,
            isActive: !!c.isActive,
            categoryFilter: c.categoryFilter ? JSON.parse(c.categoryFilter) : undefined,
          })),
        };
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get cycles',
      };
    }
  },

  // Get cycle by ID
  getCycleById: async (id: number): Promise<DatabaseOperationResult<TrackingCycle>> => {
    try {
      const db = await getDatabase();

      const cycle = await getFirstSafe<any>(db, `
        SELECT
          id, name,
          required_credits as requiredCredits,
          start_date as startDate,
          end_date as endDate,
          category_filter as categoryFilter,
          color, notes,
          is_active as isActive,
          sort_order as sortOrder,
          created_at as createdAt,
          updated_at as updatedAt
        FROM tracking_cycles WHERE id = ?
      `, [id]);

      if (!cycle) {
        return { success: false, error: 'Cycle not found' };
      }

      return {
        success: true,
        data: {
          ...cycle,
          isActive: !!cycle.isActive,
          categoryFilter: cycle.categoryFilter ? JSON.parse(cycle.categoryFilter) : undefined,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get cycle',
      };
    }
  },

  // Create a new cycle
  createCycle: async (cycle: Omit<TrackingCycle, 'id' | 'createdAt' | 'updatedAt'>): Promise<DatabaseOperationResult<number>> => {
    return dbMutex.runDatabaseWrite('createCycle', async () => {
      try {
        const db = await getDatabase();

        const result = await runSafe(db, `
          INSERT INTO tracking_cycles (
            name, required_credits, start_date, end_date,
            category_filter, color, notes, is_active, sort_order
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
          cycle.name,
          cycle.requiredCredits,
          cycle.startDate,
          cycle.endDate,
          cycle.categoryFilter ? JSON.stringify(cycle.categoryFilter) : null,
          cycle.color || '#3B82F6',
          cycle.notes || null,
          cycle.isActive ? 1 : 0,
          cycle.sortOrder || 0,
        ]);

        return { success: true, data: result.lastInsertRowId };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to create cycle',
        };
      }
    });
  },

  // Update a cycle
  updateCycle: async (id: number, updates: Partial<TrackingCycle>): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('updateCycle', async () => {
      try {
        const db = await getDatabase();

        const fields: string[] = [];
        const values: any[] = [];

        if (updates.name !== undefined) { fields.push('name = ?'); values.push(updates.name); }
        if (updates.requiredCredits !== undefined) { fields.push('required_credits = ?'); values.push(updates.requiredCredits); }
        if (updates.startDate !== undefined) { fields.push('start_date = ?'); values.push(updates.startDate); }
        if (updates.endDate !== undefined) { fields.push('end_date = ?'); values.push(updates.endDate); }
        if (updates.categoryFilter !== undefined) {
          fields.push('category_filter = ?');
          values.push(updates.categoryFilter ? JSON.stringify(updates.categoryFilter) : null);
        }
        if (updates.color !== undefined) { fields.push('color = ?'); values.push(updates.color); }
        if (updates.notes !== undefined) { fields.push('notes = ?'); values.push(updates.notes || null); }
        if (updates.isActive !== undefined) { fields.push('is_active = ?'); values.push(updates.isActive ? 1 : 0); }
        if (updates.sortOrder !== undefined) { fields.push('sort_order = ?'); values.push(updates.sortOrder); }

        if (fields.length === 0) return { success: true };

        values.push(id);
        await runSafe(db, `UPDATE tracking_cycles SET ${fields.join(', ')} WHERE id = ?`, values);

        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update cycle',
        };
      }
    });
  },

  // Delete a cycle (cascade deletes cycle_entries)
  deleteCycle: async (id: number): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('deleteCycle', async () => {
      try {
        const db = await getDatabase();
        await runSafe(db, 'DELETE FROM tracking_cycles WHERE id = ?', [id]);
        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to delete cycle',
        };
      }
    });
  },

  // Assign an entry to specific cycles (replaces existing assignments)
  assignEntryToCycles: async (entryId: number, cycleIds: number[]): Promise<DatabaseOperationResult> => {
    return dbMutex.runDatabaseWrite('assignEntryToCycles', async () => {
      try {
        const db = await getDatabase();

        await runInTransaction(db, async () => {
          // Remove existing assignments
          await runSafe(db, 'DELETE FROM cycle_entries WHERE entry_id = ?', [entryId]);

          // Insert new assignments
          for (const cycleId of cycleIds) {
            await runSafe(db, `
              INSERT OR IGNORE INTO cycle_entries (cycle_id, entry_id) VALUES (?, ?)
            `, [cycleId, entryId]);
          }
        });

        return { success: true };
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to assign entry to cycles',
        };
      }
    });
  },

  // Get cycle IDs for an entry
  getCyclesForEntry: async (entryId: number): Promise<DatabaseOperationResult<number[]>> => {
    try {
      const db = await getDatabase();

      const rows = await getAllSafe<{ cycle_id: number }>(db,
        'SELECT cycle_id FROM cycle_entries WHERE entry_id = ?', [entryId]);

      return { success: true, data: rows.map(r => r.cycle_id) };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get cycles for entry',
      };
    }
  },

  // Get entries for a cycle
  getEntriesForCycle: async (cycleId: number): Promise<DatabaseOperationResult<CMEEntry[]>> => {
    try {
      const db = await getDatabase();

      const entries = await getAllSafe<CMEEntry>(db, `
        SELECT
          e.id, e.title, e.provider,
          e.date_attended as dateAttended,
          e.credits_earned as creditsEarned,
          e.category, e.notes,
          e.certificate_path as certificatePath,
          e.created_at as createdAt,
          e.updated_at as updatedAt
        FROM cme_entries e
        INNER JOIN cycle_entries ce ON ce.entry_id = e.id
        WHERE ce.cycle_id = ?
        ORDER BY e.date_attended DESC
      `, [cycleId]);

      return { success: true, data: entries };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get entries for cycle',
      };
    }
  },

  // Get completed credits for a cycle
  getCycleProgress: async (cycleId: number): Promise<DatabaseOperationResult<{ completed: number; required: number }>> => {
    try {
      const db = await getDatabase();

      // Get cycle info
      const cycle = await getFirstSafe<{ requiredCredits: number }>(db,
        'SELECT required_credits as requiredCredits FROM tracking_cycles WHERE id = ?', [cycleId]);

      if (!cycle) return { success: false, error: 'Cycle not found' };

      // Sum credits from assigned entries
      const result = await getFirstSafe<{ total: number }>(db, `
        SELECT COALESCE(SUM(e.credits_earned), 0) as total
        FROM cme_entries e
        INNER JOIN cycle_entries ce ON ce.entry_id = e.id
        WHERE ce.cycle_id = ?
      `, [cycleId]);

      return {
        success: true,
        data: {
          completed: result?.total || 0,
          required: cycle.requiredCredits,
        },
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get cycle progress',
      };
    }
  },

  // Get all cycles with their progress in one query
  getAllCyclesWithProgress: async (activeOnly: boolean = true): Promise<DatabaseOperationResult<Array<TrackingCycle & { completedCredits: number }>>> => {
    try {
      const db = await getDatabase();

      return dbMutex.runDatabaseRead('getAllCyclesWithProgress', async () => {
        const whereClause = activeOnly ? 'WHERE tc.is_active = 1' : '';
        const rows = await getAllSafe<any>(db, `
          SELECT
            tc.id, tc.name,
            tc.required_credits as requiredCredits,
            tc.start_date as startDate,
            tc.end_date as endDate,
            tc.category_filter as categoryFilter,
            tc.color, tc.notes,
            tc.is_active as isActive,
            tc.sort_order as sortOrder,
            tc.created_at as createdAt,
            tc.updated_at as updatedAt,
            COALESCE(SUM(e.credits_earned), 0) as completedCredits
          FROM tracking_cycles tc
          LEFT JOIN cycle_entries ce ON ce.cycle_id = tc.id
          LEFT JOIN cme_entries e ON e.id = ce.entry_id
          ${whereClause}
          GROUP BY tc.id
          ORDER BY tc.sort_order ASC, tc.created_at ASC
        `);

        return {
          success: true,
          data: rows.map((r: any) => ({
            ...r,
            isActive: !!r.isActive,
            categoryFilter: r.categoryFilter ? JSON.parse(r.categoryFilter) : undefined,
          })),
        };
      });
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : 'Failed to get cycles with progress',
      };
    }
  },
};

// Export all operations
export const databaseOperations = {
  user: userOperations,
  userOperations,
  cme: cmeOperations,
  cmeOperations,
  certificates: certificateOperations,
  certificateOperations,
  licenses: licenseOperations,
  licenseOperations,
  eventReminders: eventReminderOperations,
  eventReminderOperations,
  settings: settingsOperations,
  settingsOperations,
  cycles: cycleOperations,
  cycleOperations,
};
