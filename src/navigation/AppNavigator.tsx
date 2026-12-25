import React, { useEffect, useState, useMemo } from 'react';
import { Platform, TouchableOpacity, View } from 'react-native';
import { hapticLight } from '../utils/haptics';
import {
  NavigationContainer,
  LinkingOptions,
  DefaultTheme,
  DarkTheme,
  NavigatorScreenParams,
  Theme,
} from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { Transaction } from '../types';

import DashboardScreen from '../screens/DashboardScreen';
import TransactionsScreen from '../screens/TransactionsScreen';
import StatisticsScreen from '../screens/StatisticsScreen';
import SettingsScreen from '../screens/SettingsScreen';
import AddTransactionScreen from '../screens/AddTransactionScreen';
import BudgetScreen from '../screens/BudgetScreen';
import CategoriesScreen from '../screens/CategoriesScreen';
import AccountsScreen from '../screens/AccountsScreen';
import OnboardingScreen from '../screens/OnboardingScreen';
import AccountTransferScreen from '../screens/AccountTransferScreen';
import { WidgetSettingsScreen } from '../screens/WidgetSettingsScreen';
import AutoSyncSettingsScreen from '../screens/AutoSyncSettingsScreen';
import PendingTransactionsScreen from '../screens/PendingTransactionsScreen';
import ChatInputScreen from '../screens/ChatInputScreen';

// Navigation parameter types
export type RootStackParamList = {
  Onboarding: undefined;
  MainTabs: NavigatorScreenParams<MainTabParamList> | undefined;
  AddTransaction: { transaction?: Partial<Transaction>; pendingTransactionId?: number; learnMerchant?: boolean };
  Categories: undefined;
  Accounts: undefined;
  AccountTransfer: undefined;
  WidgetSettings: undefined;
  AutoSyncSettings: undefined;
  PendingTransactions: undefined;
  Settings: undefined;
};

export type MainTabParamList = {
  Dashboard: undefined;
  Transactions: undefined;
  ChatTab: { autoFocus?: boolean } | undefined;
  Statistics: undefined;
  BudgetTab: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

function TabNavigator() {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  return (
    <Tab.Navigator
      detachInactiveScreens={false}
      screenOptions={({ route }) => ({
        freezeOnBlur: true,
        tabBarIcon: ({ focused, color, size }) => {
          let iconName: keyof typeof MaterialCommunityIcons.glyphMap = 'home';

          if (route.name === 'Dashboard') {
            iconName = focused ? 'home' : 'home-outline';
          } else if (route.name === 'Transactions') {
            iconName = 'swap-horizontal'; // swap-horizontal-outline doesn't exist
          } else if (route.name === 'ChatTab') {
            iconName = focused ? 'chat-processing' : 'chat-processing-outline';
          } else if (route.name === 'Statistics') {
            iconName = focused ? 'chart-bar' : 'chart-bar-stacked';
          } else if (route.name === 'BudgetTab') {
            iconName = focused ? 'bullseye' : 'bullseye-arrow';
          }

          return (
            <View
              style={{
                width: 48,
                height: 28,
                borderRadius: 14,
                alignItems: 'center',
                justifyContent: 'center',
                backgroundColor: focused ? colors.primary + '1A' : 'transparent',
              }}
            >
              <MaterialCommunityIcons name={iconName} size={22} color={color} />
            </View>
          );
        },
        tabBarIconStyle: {
          width: 52,
          height: 30,
        },
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textSecondary,
        tabBarStyle: {
          backgroundColor: colors.tabBar,
          borderTopWidth: 1,
          borderTopColor: colors.tabBarBorder,
          elevation: 0,
          shadowOpacity: 0,
          paddingTop: 6,
          paddingBottom: Math.max(insets.bottom, 6),
          height: 64 + Math.max(insets.bottom, 0),
        },
        tabBarLabelStyle: {
          fontSize: 11,
          fontWeight: '600',
          marginTop: 2,
        },
        headerStyle: {
          backgroundColor: colors.surface,
          borderBottomWidth: 1,
          borderBottomColor: colors.borderLight,
          shadowColor: 'transparent',
          elevation: 0,
        },
        headerTintColor: colors.text,
        headerTitleStyle: {
          fontWeight: 'bold',
        },
        // We handle custom header for Dashboard
        headerShown: route.name !== 'Dashboard', 
      })}
    >
      <Tab.Screen 
        name="Dashboard" 
        component={DashboardScreen} 
        options={{ title: t('navigation.dashboard') }}
      />
      <Tab.Screen 
        name="Transactions" 
        component={TransactionsScreen} 
        options={({ navigation }) => ({
          title: t('navigation.transactions'),
          headerRight: () => (
            <TouchableOpacity
              onPress={() => {
                hapticLight();
                navigation.getParent()?.navigate('Settings');
              }}
              style={{ paddingHorizontal: 14, paddingVertical: 6 }}
              accessibilityLabel={t('navigation.settings')}
            >
              <MaterialCommunityIcons name="cog-outline" size={24} color={colors.text} />
            </TouchableOpacity>
          ),
        })}
      />
      <Tab.Screen 
        name="ChatTab" 
        component={ChatInputScreen} 
        options={{ title: t('navigation.chatInput'), tabBarLabel: t('chat.openChat') }}
      />
      <Tab.Screen 
        name="Statistics" 
        component={StatisticsScreen} 
        options={{ title: t('navigation.statistics') }}
      />
      <Tab.Screen 
        name="BudgetTab" 
        component={BudgetScreen} 
        options={({ navigation }) => ({
          title: t('navigation.budgets'),
          headerRight: () => (
            <TouchableOpacity
              onPress={() => {
                hapticLight();
                navigation.getParent()?.navigate('Settings');
              }}
              style={{ paddingHorizontal: 14, paddingVertical: 6 }}
              accessibilityLabel={t('navigation.settings')}
            >
              <MaterialCommunityIcons name="cog-outline" size={24} color={colors.text} />
            </TouchableOpacity>
          ),
        })}
      />
    </Tab.Navigator>
  );
}

export default function AppNavigator() {
  const { colors, mode } = useTheme();
  const { t } = useTranslation();
  const [initialRoute, setInitialRoute] = useState<keyof RootStackParamList | null>(null);

  useEffect(() => {
    async function checkOnboarding() {
      try {
        const onboarded = await AsyncStorage.getItem('@dompetku_has_onboarded');
        setInitialRoute(onboarded === 'true' ? 'MainTabs' : 'Onboarding');
      } catch (e) {
        setInitialRoute('MainTabs');
      }
    }
    checkOnboarding();
  }, []);

  const navigationTheme: Theme = useMemo(() => {
    const base = mode === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.surface,
        text: colors.text,
        border: colors.border,
        notification: colors.danger,
      },
    };
  }, [mode, colors]);

  // Deep link configuration untuk widget OS
  // NOTE: useMemo must be called BEFORE any conditional return to comply with React's Rules of Hooks
  const linking: LinkingOptions<RootStackParamList> = useMemo(() => ({
    prefixes: ['dompetkufk://'],
    config: {
      screens: {
        MainTabs: {
          screens: {
            Dashboard: 'dashboard',
            ChatTab: 'chat',
          },
        },
        AddTransaction: {
          path: 'add-transaction',
          parse: {
            transaction: (_: string) => undefined, // handled below
          },
        },
        AccountTransfer: 'transfer',
      },
    },
    // Custom getStateFromPath (Hermes-safe, without URL.searchParams)
    getStateFromPath: (path) => {
      const normalized = path.replace(/^\/+/, '');

      // Handle add-transaction?type=income|expense
      if (normalized.startsWith('add-transaction')) {
        const typeMatch = normalized.match(/[?&]type=(income|expense)(?:&|$)/i);
        const type = typeMatch?.[1]?.toLowerCase() === 'income' ? 'income' : 'expense';
        return {
          routes: [
            { name: 'MainTabs' },
            {
              name: 'AddTransaction',
              params: {
                transaction: { type },
              },
            },
          ],
        };
      }
      // Handle transfer
      if (normalized === 'transfer' || normalized.startsWith('transfer?')) {
        return {
          routes: [
            { name: 'MainTabs' },
            { name: 'AccountTransfer' },
          ],
        };
      }
      // Handle chat?autofocus=1|true
      if (normalized === 'chat' || normalized.startsWith('chat?')) {
        const autoFocus = /[?&]autofocus=(?:1|true)(?:&|$)/i.test(normalized);
        return {
          routes: [
            {
              name: 'MainTabs',
              state: {
                routes: [
                  {
                    name: 'ChatTab',
                    params: { autoFocus },
                  },
                ],
              },
            },
          ],
        };
      }
      // Default: dashboard
      return {
        routes: [{ name: 'MainTabs' }],
      };
    },
  }), []);

  if (!initialRoute) return null;

  return (
    <NavigationContainer linking={linking} theme={navigationTheme}>
      <Stack.Navigator
        initialRouteName={initialRoute}
        screenOptions={{
          freezeOnBlur: true,
          animation: Platform.OS === 'android' ? 'slide_from_right' : 'ios_from_right',
          headerStyle: {
            backgroundColor: colors.surface,
          },
          headerTintColor: colors.text,
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.background }
        }}
      >
        <Stack.Screen 
          name="Onboarding" 
          component={OnboardingScreen} 
          options={{ headerShown: false }}
        />
        <Stack.Screen 
          name="MainTabs" 
          component={TabNavigator} 
          options={{ headerShown: false }}
        />
        <Stack.Screen 
          name="AddTransaction" 
          component={AddTransactionScreen} 
          options={{ 
            title: t('navigation.addTransaction'),
            presentation: 'modal' 
          }}
        />
        <Stack.Screen 
          name="Categories" 
          component={CategoriesScreen} 
          options={{ title: t('navigation.categories') }}
        />
        <Stack.Screen 
          name="Accounts" 
          component={AccountsScreen} 
          options={{ title: t('navigation.accounts') }}
        />
        <Stack.Screen 
          name="AccountTransfer" 
          component={AccountTransferScreen} 
          options={{ 
            title: t('transfer.title'),
            presentation: 'modal' 
          }}
        />
        <Stack.Screen 
          name="WidgetSettings" 
          component={WidgetSettingsScreen} 
          options={{ title: t('widget.settingsTitle') }}
        />
        <Stack.Screen 
          name="AutoSyncSettings" 
          component={AutoSyncSettingsScreen} 
          options={{ title: t('navigation.autoSync') }}
        />
        <Stack.Screen 
          name="PendingTransactions" 
          component={PendingTransactionsScreen} 
          options={{ title: t('navigation.pendingTransactions') }}
        />
        <Stack.Screen 
          name="Settings" 
          component={SettingsScreen} 
          options={{ title: t('navigation.settings') }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
