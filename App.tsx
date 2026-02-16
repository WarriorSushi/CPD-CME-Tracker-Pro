import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { AppNavigator } from './src/navigation';
import { OnboardingProvider } from './src/contexts/OnboardingContext';
import { AppProvider } from './src/contexts/AppContext';
import { CycleProvider } from './src/contexts/CycleContext';
import { ErrorBoundary } from './src/components/common/ErrorBoundary';
import { globalErrorHandler } from './src/utils/GlobalErrorHandler';

export default function App() {
  useEffect(() => {
    // Initialize global error handler
    globalErrorHandler.initialize();

    // Add error logging (optional - for debugging)
    const removeErrorHandler = globalErrorHandler.addErrorHandler((errorInfo) => {
      if (__DEV__) {
        console.log(`Error tracked: ${errorInfo.source} - Count: ${errorInfo.count}`);
      }
    });

    return removeErrorHandler;
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ErrorBoundary>
        <SafeAreaProvider>
          <OnboardingProvider>
            <AppProvider>
              <CycleProvider>
                <StatusBar style="auto" />
                <AppNavigator />
              </CycleProvider>
            </AppProvider>
          </OnboardingProvider>
        </SafeAreaProvider>
      </ErrorBoundary>
    </GestureHandlerRootView>
  );
}
