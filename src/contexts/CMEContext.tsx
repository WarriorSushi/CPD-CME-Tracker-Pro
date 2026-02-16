import React, { createContext, useContext, useState, useCallback, useMemo, useRef, ReactNode } from 'react';
import { CMEEntry, Progress, DatabaseOperationResult } from '../types';
import { databaseOperations } from '../services/database';
import { AuditTrailService } from '../services/AuditTrailService';
import { useUser } from './UserContext';

interface CMEContextType {
  recentCMEEntries: CMEEntry[];
  totalCredits: number;
  currentYearProgress: Progress | null;
  isLoadingCME: boolean;
  error: string | null;

  refreshCMEData: () => Promise<void>;
  forceRefreshCMEData: () => Promise<void>;
  loadAllCMEEntries: () => Promise<CMEEntry[]>;
  addCMEEntry: (entry: Omit<CMEEntry, 'id' | 'createdAt' | 'updatedAt'>) => Promise<boolean>;
  updateCMEEntry: (id: number, entry: Partial<CMEEntry>) => Promise<boolean>;
  deleteCMEEntry: (id: number) => Promise<boolean>;
  clearError: () => void;
}

const CMEContext = createContext<CMEContextType | undefined>(undefined);

export const useCME = () => {
  const context = useContext(CMEContext);
  if (!context) {
    throw new Error('useCME must be used within CMEProvider');
  }
  return context;
};

interface CMEProviderProps {
  children: ReactNode;
}

export const CMEProvider: React.FC<CMEProviderProps> = ({ children }) => {
  const { user } = useUser();

  const [recentCMEEntries, setRecentCMEEntries] = useState<CMEEntry[]>([]);
  const [totalCredits, setTotalCredits] = useState(0);
  const [isLoadingCME, setIsLoadingCME] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const entriesStaleRef = useRef(false);

  const clearError = useCallback(() => {
    setError(null);
  }, []);

  // Total credits for the current year (fetched from DB, not limited to recent entries)
  const [currentYearTotalCredits, setCurrentYearTotalCredits] = useState(0);

  // Calculate progress based on current data (memoized)
  const currentYearProgress = useMemo((): Progress | null => {
    if (!user) return null;

    const annualRequirement = user.annualRequirement || 0;

    // Use totalCredits fetched from DB (all entries), not just recent 10
    const completed = currentYearTotalCredits;
    const percentage = annualRequirement > 0 ? (completed / annualRequirement) * 100 : 0;

    const remainingDays = (() => {
      if (user?.cycleEndDate) {
        const end = new Date(user.cycleEndDate);
        const today = new Date();

        // Validate end date before using it
        if (isNaN(end.getTime())) {
          return 0; // Invalid date, no remaining days
        }

        const diff = Math.ceil((end.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
        return Math.max(diff, 0);
      }
      return 0;
    })();

    let status: Progress['status'] = 'on_track';
    if (percentage >= 100) {
      status = 'completed';
    } else if (remainingDays === 0) {
      status = 'overdue';
    } else if (percentage < 50) {
      status = 'behind';
    }

    return {
      totalRequired: annualRequirement,
      totalCompleted: completed,
      percentage: Math.min(100, percentage),
      remainingDays,
      status,
    };
  }, [user, currentYearTotalCredits]);

  const refreshCMEData = useCallback(async () => {
    // Optimize: skip refresh if data is fresh (less than 5 seconds old)
    if (!entriesStaleRef.current) {
      return;
    }

    setIsLoadingCME(true);
    setError(null);

    try {
      const currentYear = new Date().getFullYear();
      const [entriesResult, yearCreditsResult] = await Promise.all([
        databaseOperations.cme.getRecentEntries(10),
        databaseOperations.cme.getTotalCredits(currentYear),
      ]);

      if (entriesResult.success && entriesResult.data) {
        setRecentCMEEntries(entriesResult.data);
        entriesStaleRef.current = false;

        const credits = entriesResult.data.reduce((sum, entry) => sum + (entry.creditsEarned || 0), 0);
        setTotalCredits(credits);
      } else {
        throw new Error(entriesResult.error || 'Failed to load CME entries');
      }

      // Update current year total credits from DB (all entries, not just recent 10)
      if (yearCreditsResult.success && yearCreditsResult.data !== undefined) {
        setCurrentYearTotalCredits(yearCreditsResult.data);
      }
    } catch (error) {
      __DEV__ && console.error('Failed to load CME data:', error);
      setError('Failed to load CME data');
    } finally {
      setIsLoadingCME(false);
    }
  }, []);

  const forceRefreshCMEData = useCallback(async () => {
    entriesStaleRef.current = true;
    await refreshCMEData();
  }, [refreshCMEData]);

  const loadAllCMEEntries = useCallback(async (): Promise<CMEEntry[]> => {
    try {
      const result = await databaseOperations.cme.getAllEntries();

      if (result.success && result.data) {
        return result.data;
      }

      throw new Error(result.error || 'Failed to load all CME entries');
    } catch (error) {
      __DEV__ && console.error('Failed to load all CME entries:', error);
      setError('Failed to load CME entries');
      return [];
    }
  }, []);

  const addCMEEntry = useCallback(
    async (entry: Omit<CMEEntry, 'id' | 'createdAt' | 'updatedAt'>): Promise<boolean> => {
      try {
        const result = await databaseOperations.cme.addEntry(entry);

        if (result.success) {
          entriesStaleRef.current = true;
          await refreshCMEData();

          await AuditTrailService.logCMEAction(
            'add_entry',
            (result.data ?? 0),
            {
              title: entry.title,
              credits: entry.creditsEarned,
              category: entry.category,
            },
            true
          );

          return true;
        }

        throw new Error(result.error || 'Failed to add CME entry');
      } catch (error) {
        __DEV__ && console.error('Failed to add CME entry:', error);
        setError(error instanceof Error ? error.message : 'Failed to add entry');

        await AuditTrailService.logCMEAction(
          'add_entry',
          0,
          { title: entry.title },
          false,
          error instanceof Error ? error.message : undefined
        );

        return false;
      }
    },
    [refreshCMEData]
  );

  const updateCMEEntry = useCallback(
    async (id: number, entry: Partial<CMEEntry>): Promise<boolean> => {
      try {
        const result = await databaseOperations.cme.updateEntry(id, entry);

        if (result.success) {
          entriesStaleRef.current = true;
          await refreshCMEData();

          await AuditTrailService.logCMEAction(
            'update_entry',
            id,
            { updatedFields: Object.keys(entry) },
            true
          );

          return true;
        }

        throw new Error(result.error || 'Failed to update CME entry');
      } catch (error) {
        __DEV__ && console.error('Failed to update CME entry:', error);
        setError(error instanceof Error ? error.message : 'Failed to update entry');

        await AuditTrailService.logCMEAction(
          'update_entry',
          id,
          { updatedFields: Object.keys(entry) },
          false,
          error instanceof Error ? error.message : undefined
        );

        return false;
      }
    },
    [refreshCMEData]
  );

  const deleteCMEEntry = useCallback(
    async (id: number): Promise<boolean> => {
      try {
        const result = await databaseOperations.cme.deleteEntry(id);

        if (result.success) {
          entriesStaleRef.current = true;
          await refreshCMEData();

          await AuditTrailService.logCMEAction('delete_entry', id, {}, true);

          return true;
        }

        throw new Error(result.error || 'Failed to delete CME entry');
      } catch (error) {
        __DEV__ && console.error('Failed to delete CME entry:', error);
        setError(error instanceof Error ? error.message : 'Failed to delete entry');

        await AuditTrailService.logCMEAction(
          'delete_entry',
          id,
          {},
          false,
          error instanceof Error ? error.message : undefined
        );

        return false;
      }
    },
    [refreshCMEData]
  );

  // Initialize CME data on mount
  React.useEffect(() => {
    entriesStaleRef.current = true;
    refreshCMEData();
  }, [refreshCMEData]);

  const value: CMEContextType = {
    recentCMEEntries,
    totalCredits,
    currentYearProgress,
    isLoadingCME,
    error,
    refreshCMEData,
    forceRefreshCMEData,
    loadAllCMEEntries,
    addCMEEntry,
    updateCMEEntry,
    deleteCMEEntry,
    clearError,
  };

  return <CMEContext.Provider value={value}>{children}</CMEContext.Provider>;
};
