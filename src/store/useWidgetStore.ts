import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type WidgetThemeMode = 'system' | 'light' | 'dark';

export interface WidgetPreferences {
  showQuickActions: boolean;
  showRecentTransactions: boolean;
  showTotalBalance: boolean;
  chatWidgetTheme: WidgetThemeMode;
}

interface WidgetStore extends WidgetPreferences {
  setPreference: (key: 'showQuickActions' | 'showRecentTransactions' | 'showTotalBalance', value: boolean) => void;
  setChatWidgetTheme: (theme: WidgetThemeMode) => void;
}

export const useWidgetStore = create<WidgetStore>()(
  persist(
    (set) => ({
      showQuickActions: true,
      showRecentTransactions: true,
      showTotalBalance: true,
      chatWidgetTheme: 'system',
      setPreference: (key, value) => set({ [key]: value }),
      setChatWidgetTheme: (theme) => set({ chatWidgetTheme: theme }),
    }),
    {
      name: 'dompetku-widget-preferences',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state) => ({
        showQuickActions: state.showQuickActions,
        showRecentTransactions: state.showRecentTransactions,
        showTotalBalance: state.showTotalBalance,
        chatWidgetTheme: state.chatWidgetTheme,
      }),
    }
  )
);
