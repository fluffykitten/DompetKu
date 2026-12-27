import React, { useCallback, useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { enableFreeze } from 'react-native-screens';

import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { CurrencyProvider } from './src/context/CurrencyContext';
import AppNavigator from './src/navigation/AppNavigator';
import { initDb } from './src/database/migrations';
import { SecurityWrapper } from './src/components/SecurityWrapper';
import { UpdateModal } from './src/components/UpdateModal';
import { checkForUpdate, UpdateInfo } from './src/services/appUpdateService';
import { loadSavedLanguage } from './src/i18n';

// Freeze inactive tabs/screens so they never compete for JS/UI frames
enableFreeze(true);

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync().catch(() => {});

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  state: ErrorBoundaryState = { hasError: false, errorMessage: null };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message ? String(error.message) : String(error),
    };
  }

  componentDidCatch(error: Error) {
    console.error('Unhandled app error:', error);
  }

  handleReset = () => {
    this.setState({ hasError: false, errorMessage: null });
  };

  render() {
    if (this.state.hasError) {
      return (
        <View style={styles.fallbackContainer}>
          <Text style={styles.fallbackTitle}>Something went wrong</Text>
          <Text style={styles.fallbackSubtitle}>
            An unexpected error occurred. Your saved data is safe.
          </Text>
          {this.state.errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorBoxText} numberOfLines={4}>
                {this.state.errorMessage}
              </Text>
            </View>
          ) : null}
          <TouchableOpacity style={styles.retryButton} onPress={this.handleReset}>
            <Text style={styles.retryButtonText}>Try Again</Text>
          </TouchableOpacity>
        </View>
      );
    }
    return this.props.children;
  }
}

function MainApp() {
  const { colors, mode } = useTheme();
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    let cancelled = false;
    const timer = setTimeout(() => {
      checkForUpdate({ force: false })
        .then((info) => {
          if (!cancelled && info?.hasUpdate) {
            setUpdateInfo(info);
          }
        })
        .catch(() => {});
    }, 3000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  return (
    <View style={[styles.container, { backgroundColor: colors.background }]}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <AppNavigator />
      <UpdateModal
        visible={!!updateInfo}
        updateInfo={updateInfo}
        onClose={() => setUpdateInfo(null)}
      />
    </View>
  );
}

export default function App() {
  const [appIsReady, setAppIsReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);

  const prepare = useCallback(async () => {
    setInitError(null);
    try {
      await Promise.all([initDb(), loadSavedLanguage()]);
      setAppIsReady(true);
    } catch (e: any) {
      console.warn('Database init error:', e);
      setInitError(e?.message || 'Failed to initialize database.');
    } finally {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, []);

  useEffect(() => {
    prepare();
  }, [prepare]);

  if (initError) {
    return (
      <SafeAreaProvider>
        <View style={styles.fallbackContainer}>
          <Text style={styles.fallbackTitle}>Failed to Start</Text>
          <Text style={styles.fallbackSubtitle}>{initError}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={prepare}>
            <Text style={styles.retryButtonText}>Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaProvider>
    );
  }

  if (!appIsReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={styles.container}>
      <SafeAreaProvider>
        <AppErrorBoundary>
          <ThemeProvider>
            <CurrencyProvider>
              <SecurityWrapper>
                <MainApp />
              </SecurityWrapper>
            </CurrencyProvider>
          </ThemeProvider>
        </AppErrorBoundary>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  fallbackContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#F8F9FE',
  },
  fallbackTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1A1A2E',
    marginBottom: 8,
    textAlign: 'center',
  },
  fallbackSubtitle: {
    fontSize: 14,
    color: '#6B7280',
    textAlign: 'center',
    marginBottom: 16,
  },
  errorBox: {
    maxWidth: '100%',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginBottom: 20,
  },
  errorBoxText: {
    fontSize: 12,
    color: '#EF4444',
    textAlign: 'center',
  },
  retryButton: {
    backgroundColor: '#6C63FF',
    paddingHorizontal: 24,
    paddingVertical: 12,
    borderRadius: 12,
  },
  retryButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '600',
  },
});
