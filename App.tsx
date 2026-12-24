import { StatusBar } from 'expo-status-bar';
import { StyleSheet, View } from 'react-native';
import { useEffect, useState } from 'react';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { enableFreeze } from 'react-native-screens';

// Freeze inactive tabs/screens so they never compete for JS/UI frames
enableFreeze(true);

import { ThemeProvider, useTheme } from './src/theme/ThemeContext';
import { CurrencyProvider } from './src/context/CurrencyContext';
import AppNavigator from './src/navigation/AppNavigator';
import { initDb } from './src/database/migrations';
import { SecurityWrapper } from './src/components/SecurityWrapper';
import { UpdateModal } from './src/components/UpdateModal';
import { checkForUpdate, UpdateInfo } from './src/services/appUpdateService';
import { loadSavedLanguage } from './src/i18n';

// Keep the splash screen visible while we fetch resources
SplashScreen.preventAutoHideAsync();

function MainApp() {
  const { colors, mode } = useTheme();
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(null);

  useEffect(() => {
    const timer = setTimeout(() => {
      checkForUpdate({ force: false })
        .then((info) => {
          if (info?.hasUpdate) {
            setUpdateInfo(info);
          }
        })
        .catch(() => {});
    }, 3000);
    return () => clearTimeout(timer);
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

  useEffect(() => {
    async function prepare() {
      try {
        // Pre-load database migrations and saved language
        await Promise.all([initDb(), loadSavedLanguage()]);
      } catch (e) {
        console.warn('Database init error:', e);
      } finally {
        // Set ready AND hide splash screen directly - don't rely on onLayout
        setAppIsReady(true);
        SplashScreen.hideAsync().catch(() => {});
      }
    }

    prepare();
  }, []);

  if (!appIsReady) {
    return null;
  }

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ThemeProvider>
        <CurrencyProvider>
          <SecurityWrapper>
            <MainApp />
          </SecurityWrapper>
        </CurrencyProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
