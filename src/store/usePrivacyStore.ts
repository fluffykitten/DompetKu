import { create } from 'zustand';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { refreshChatWidget, refreshMainWidget } from '../widgets/WidgetTaskHandler';

export const HIDE_BALANCE_KEY = '@dompetku_hide_balance';
export const MASKED_BALANCE = '••••••';

interface PrivacyStore {
  hideBalance: boolean;
  hydrated: boolean;
  hydrate: () => Promise<void>;
  toggleHideBalance: () => void;
}

export const usePrivacyStore = create<PrivacyStore>((set, get) => ({
  hideBalance: false,
  hydrated: false,
  hydrate: async () => {
    try {
      const val = await AsyncStorage.getItem(HIDE_BALANCE_KEY);
      set({ hideBalance: val === 'true', hydrated: true });
    } catch {
      set({ hydrated: true });
    }
  },
  toggleHideBalance: () => {
    const next = !get().hideBalance;
    set({ hideBalance: next, hydrated: true });
    AsyncStorage.setItem(HIDE_BALANCE_KEY, next ? 'true' : 'false')
      .then(() => {
        refreshMainWidget();
        refreshChatWidget();
      })
      .catch(() => {});
  },
}));
