import React, { createContext, useContext, useState, useCallback, ReactNode } from 'react';
import { TrackingCycle, DatabaseOperationResult } from '../types';
import { cycleOperations, settingsOperations } from '../services/database/operations';

interface CycleContextType {
  // State
  multiCycleEnabled: boolean;
  cycles: TrackingCycle[];
  cyclesWithProgress: Array<TrackingCycle & { completedCredits: number; percentage: number; daysRemaining: number }>;
  isLoading: boolean;

  // Actions
  toggleMultiCycle: (enabled: boolean) => Promise<void>;
  refreshCycles: () => Promise<void>;
  createCycle: (cycle: Omit<TrackingCycle, 'id' | 'createdAt' | 'updatedAt'>) => Promise<DatabaseOperationResult<number>>;
  updateCycle: (id: number, updates: Partial<TrackingCycle>) => Promise<DatabaseOperationResult>;
  deleteCycle: (id: number) => Promise<DatabaseOperationResult>;
  assignEntryToCycles: (entryId: number, cycleIds: number[]) => Promise<DatabaseOperationResult>;
  getCyclesForEntry: (entryId: number) => Promise<number[]>;
}

const CycleContext = createContext<CycleContextType | undefined>(undefined);

export const useCycle = () => {
  const context = useContext(CycleContext);
  if (!context) {
    throw new Error('useCycle must be used within CycleProvider');
  }
  return context;
};

interface CycleProviderProps {
  children: ReactNode;
}

export const CycleProvider: React.FC<CycleProviderProps> = ({ children }) => {
  const [multiCycleEnabled, setMultiCycleEnabled] = useState(false);
  const [cycles, setCycles] = useState<TrackingCycle[]>([]);
  const [cyclesWithProgress, setCyclesWithProgress] = useState<
    Array<TrackingCycle & { completedCredits: number; percentage: number; daysRemaining: number }>
  >([]);
  const [isLoading, setIsLoading] = useState(false);

  const refreshCycles = useCallback(async () => {
    if (!multiCycleEnabled) {
      setCycles([]);
      setCyclesWithProgress([]);
      return;
    }

    setIsLoading(true);

    try {
      const result = await cycleOperations.getAllCyclesWithProgress(true);

      if (result.success && result.data) {
        setCycles(result.data);

        // Compute progress for each cycle
        const now = new Date();
        const cyclesWithComputedProgress = result.data.map((cycle) => {
          const endDate = new Date(cycle.endDate);
          const daysRemaining = Math.max(
            0,
            Math.ceil((endDate.getTime() - now.getTime()) / (1000 * 60 * 60 * 24))
          );
          const percentage =
            cycle.requiredCredits > 0
              ? Math.min(100, (cycle.completedCredits / cycle.requiredCredits) * 100)
              : 0;

          return {
            ...cycle,
            percentage,
            daysRemaining,
          };
        });

        setCyclesWithProgress(cyclesWithComputedProgress);
      } else {
        __DEV__ && console.error('Failed to load cycles:', result.error);
      }
    } catch (error) {
      __DEV__ && console.error('Failed to load cycles:', error);
    } finally {
      setIsLoading(false);
    }
  }, [multiCycleEnabled]);

  const toggleMultiCycle = useCallback(
    async (enabled: boolean) => {
      try {
        const result = await settingsOperations.setSetting(
          'multi_cycle_enabled',
          enabled ? 'true' : 'false'
        );

        if (result.success) {
          setMultiCycleEnabled(enabled);

          if (enabled) {
            // Load cycles immediately when enabling
            await refreshCycles();
          } else {
            // Clear cycles when disabling
            setCycles([]);
            setCyclesWithProgress([]);
          }
        } else {
          __DEV__ && console.error('Failed to toggle multi-cycle:', result.error);
        }
      } catch (error) {
        __DEV__ && console.error('Failed to toggle multi-cycle:', error);
      }
    },
    [refreshCycles]
  );

  const createCycle = useCallback(
    async (
      cycle: Omit<TrackingCycle, 'id' | 'createdAt' | 'updatedAt'>
    ): Promise<DatabaseOperationResult<number>> => {
      try {
        const result = await cycleOperations.createCycle(cycle);

        if (result.success) {
          await refreshCycles();
        }

        return result;
      } catch (error) {
        __DEV__ && console.error('Failed to create cycle:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to create cycle',
        };
      }
    },
    [refreshCycles]
  );

  const updateCycle = useCallback(
    async (id: number, updates: Partial<TrackingCycle>): Promise<DatabaseOperationResult> => {
      try {
        const result = await cycleOperations.updateCycle(id, updates);

        if (result.success) {
          await refreshCycles();
        }

        return result;
      } catch (error) {
        __DEV__ && console.error('Failed to update cycle:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to update cycle',
        };
      }
    },
    [refreshCycles]
  );

  const deleteCycle = useCallback(
    async (id: number): Promise<DatabaseOperationResult> => {
      try {
        const result = await cycleOperations.deleteCycle(id);

        if (result.success) {
          await refreshCycles();
        }

        return result;
      } catch (error) {
        __DEV__ && console.error('Failed to delete cycle:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to delete cycle',
        };
      }
    },
    [refreshCycles]
  );

  const assignEntryToCycles = useCallback(
    async (entryId: number, cycleIds: number[]): Promise<DatabaseOperationResult> => {
      try {
        const result = await cycleOperations.assignEntryToCycles(entryId, cycleIds);

        if (result.success) {
          await refreshCycles();
        }

        return result;
      } catch (error) {
        __DEV__ && console.error('Failed to assign entry to cycles:', error);
        return {
          success: false,
          error: error instanceof Error ? error.message : 'Failed to assign entry to cycles',
        };
      }
    },
    [refreshCycles]
  );

  const getCyclesForEntry = useCallback(async (entryId: number): Promise<number[]> => {
    try {
      const result = await cycleOperations.getCyclesForEntry(entryId);

      if (result.success && result.data) {
        return result.data;
      }

      __DEV__ && console.error('Failed to get cycles for entry:', result.error);
      return [];
    } catch (error) {
      __DEV__ && console.error('Failed to get cycles for entry:', error);
      return [];
    }
  }, []);

  // Initialize multi-cycle setting on mount
  React.useEffect(() => {
    const initializeMultiCycle = async () => {
      try {
        const result = await settingsOperations.getSetting('multi_cycle_enabled');

        if (result.success && result.data) {
          const enabled = result.data === 'true';
          setMultiCycleEnabled(enabled);

          if (enabled) {
            // Load cycles if feature is enabled
            await refreshCycles();
          }
        }
      } catch (error) {
        __DEV__ && console.error('Failed to initialize multi-cycle setting:', error);
      }
    };

    initializeMultiCycle();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []); // Run once on mount only

  // Refresh cycles when multiCycleEnabled changes (except on mount)
  const isInitialMount = React.useRef(true);
  React.useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }

    refreshCycles();
  }, [multiCycleEnabled, refreshCycles]);

  const value: CycleContextType = {
    multiCycleEnabled,
    cycles,
    cyclesWithProgress,
    isLoading,
    toggleMultiCycle,
    refreshCycles,
    createCycle,
    updateCycle,
    deleteCycle,
    assignEntryToCycles,
    getCyclesForEntry,
  };

  return <CycleContext.Provider value={value}>{children}</CycleContext.Provider>;
};
