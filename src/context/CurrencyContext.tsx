import React, { createContext, useContext, useState, useEffect, ReactNode, useCallback, useMemo } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useTranslation } from 'react-i18next';
import { formatCompactCurrencyWithSetting, formatCurrencyWithSetting } from '../utils/formatCurrency';

export type CurrencyPosition = 'left' | 'right';

export interface CurrencySetting {
  code: string;
  symbol: string;
  position: CurrencyPosition;
  decimalSeparator: string;
  groupSeparator: string;
}

export const defaultCurrency: CurrencySetting = {
  code: 'IDR',
  symbol: 'Rp',
  position: 'left',
  decimalSeparator: ',',
  groupSeparator: '.',
};

type CurrencyContextType = {
  currency: CurrencySetting;
  setCurrency: (c: CurrencySetting) => Promise<void>;
  formatCurrency: (amount: number) => string;
  formatCompactCurrency: (amount: number) => string;
};

const CurrencyContext = createContext<CurrencyContextType | undefined>(undefined);

const CURRENCY_STORAGE_KEY = '@dompetku_currency_setting';

export const CurrencyProvider = ({ children }: { children: ReactNode }) => {
  const { i18n } = useTranslation();
  const [currency, setCurrencyState] = useState<CurrencySetting>(defaultCurrency);

  useEffect(() => {
    const loadCurrency = async () => {
      try {
        const saved = await AsyncStorage.getItem(CURRENCY_STORAGE_KEY);
        if (saved) {
          const parsed = JSON.parse(saved);
          if (parsed && typeof parsed === 'object') {
            setCurrencyState({ ...defaultCurrency, ...parsed });
          }
        }
      } catch (e) {
        console.warn('Failed to load currency setting', e);
      }
    };
    loadCurrency();
  }, []);

  const setCurrency = useCallback(async (c: CurrencySetting) => {
    try {
      await AsyncStorage.setItem(CURRENCY_STORAGE_KEY, JSON.stringify(c));
      setCurrencyState(c);
    } catch (e) {
      console.warn('Failed to save currency setting', e);
    }
  }, []);

  const formatCurrency = useCallback(
    (amount: number) => {
      return formatCurrencyWithSetting(amount, currency);
    },
    [currency]
  );

  const formatCompactCurrency = useCallback(
    (amount: number) => {
      return formatCompactCurrencyWithSetting(amount, currency, i18n.language);
    },
    [currency, i18n.language]
  );

  const value = useMemo(
    () => ({ currency, setCurrency, formatCurrency, formatCompactCurrency }),
    [currency, setCurrency, formatCurrency, formatCompactCurrency]
  );

  return (
    <CurrencyContext.Provider value={value}>
      {children}
    </CurrencyContext.Provider>
  );
};

export const useCurrency = () => {
  const context = useContext(CurrencyContext);
  if (context === undefined) {
    throw new Error('useCurrency must be used within a CurrencyProvider');
  }
  return context;
};
