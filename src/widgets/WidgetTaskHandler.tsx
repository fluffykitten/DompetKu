import React from 'react';
import { Linking, NativeModules, Platform } from 'react-native';
import {
  requestWidgetUpdate,
  WidgetRepresentation,
  WidgetTaskHandlerProps,
} from 'react-native-android-widget';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { DompetKuWidget, WidgetLabels } from './DompetKuWidget';
import { DompetKuChatWidget, ChatWidgetLabels } from './DompetKuChatWidget';
import { DompetKuQuickChatWidget } from './DompetKuQuickChatWidget';
import { transactionRepo } from '../database/repositories/transactionRepo';
import { accountRepo } from '../database/repositories/accountRepo';
import { chatMessageRepo } from '../database/repositories/chatMessageRepo';
import { initDb } from '../database/migrations';
import { formatCurrencyWithSetting } from '../utils/formatCurrency';
import { CurrencySetting, defaultCurrency } from '../context/CurrencyContext';
import type { WidgetThemeMode } from '../store/useWidgetStore';
import { ACCENT_PRESETS, AccentKey } from '../theme/colors';

// Storage keys (consistent with app)
const CURRENCY_STORAGE_KEY = '@dompetku_currency_setting';
const LANGUAGE_KEY = '@dompetku_language';
const THEME_KEY = '@dompetku_theme_mode';
const ACCENT_KEY = '@dompetku_accent_color';
const HIDE_BALANCE_KEY = '@dompetku_hide_balance';
const WIDGET_PREFS_KEY = 'dompetku-widget-preferences';

const WIDGET_LABELS: Record<string, WidgetLabels> = {
  id: {
    appName: 'DompetKu',
    open: 'Buka',
    totalBalance: 'Total Saldo',
    income: 'Pemasukan',
    expense: 'Pengeluaran',
    transfer: 'Transfer',
    recentTransactions: 'Transaksi Terakhir',
    noTransactions: 'Tidak ada transaksi',
    transactionFallback: 'Transaksi',
  },
  en: {
    appName: 'DompetKu',
    open: 'Open',
    totalBalance: 'Total Balance',
    income: 'Income',
    expense: 'Expense',
    transfer: 'Transfer',
    recentTransactions: 'Recent Transactions',
    noTransactions: 'No transactions',
    transactionFallback: 'Transaction',
  },
};

const CHAT_WIDGET_LABELS: Record<string, ChatWidgetLabels> = {
  id: {
    title: 'DompetKu Chat',
    promptPlaceholder: 'Ketik transaksi... (cth: kopi 25rb)',
    emptyHint: 'Belum ada catatan chat. Ketuk untuk mulai.',
    privacyHidden: 'Pratinjau disembunyikan (Mode Privasi)',
  },
  en: {
    title: 'DompetKu Chat',
    promptPlaceholder: 'Type a transaction... (e.g. coffee 25k)',
    emptyHint: 'No chat entries yet. Tap to start.',
    privacyHidden: 'Preview hidden (Privacy Mode)',
  },
};

async function loadCurrencySetting(): Promise<CurrencySetting> {
  try {
    const saved = await AsyncStorage.getItem(CURRENCY_STORAGE_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        return { ...defaultCurrency, ...parsed };
      }
    }
  } catch (e) {}
  return defaultCurrency;
}

async function loadLanguage(): Promise<string> {
  try {
    const lang = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (lang && WIDGET_LABELS[lang]) return lang;
  } catch (e) {}
  return 'id';
}

async function loadThemeMode(): Promise<'system' | 'light' | 'dark'> {
  try {
    const mode = await AsyncStorage.getItem(THEME_KEY);
    if (mode === 'light' || mode === 'dark') return mode;
  } catch (e) {}
  return 'system';
}

async function loadAccentKey(): Promise<AccentKey> {
  try {
    const saved = await AsyncStorage.getItem(ACCENT_KEY);
    if (saved && saved in ACCENT_PRESETS) return saved as AccentKey;
  } catch (e) {}
  return 'purple';
}

export async function buildMainWidgetRepresentation(): Promise<WidgetRepresentation> {
  try {
    await initDb();

    const [recentTx, accounts, currencySetting, lang, themeMode, accentKey, hideVal, prefsStr] = await Promise.all([
      transactionRepo.getRecent(3),
      accountRepo.getAll(),
      loadCurrencySetting(),
      loadLanguage(),
      loadThemeMode(),
      loadAccentKey(),
      AsyncStorage.getItem(HIDE_BALANCE_KEY),
      AsyncStorage.getItem(WIDGET_PREFS_KEY),
    ]);
    const accentLight = ACCENT_PRESETS[accentKey].light.primary;
    const accentDark = ACCENT_PRESETS[accentKey].dark.primary;

    let total = 0;
    accounts.forEach((acc: any) => {
      total += acc.balance || 0;
    });

    const isHidden = hideVal === 'true';
    const formattedBalance = isHidden
      ? '••••••'
      : formatCurrencyWithSetting(total, currencySetting);
    const formattedAmounts = (recentTx || []).map((tx) =>
      isHidden ? '••••' : formatCurrencyWithSetting(tx.amount, currencySetting)
    );

    let prefs = {
      showQuickActions: true,
      showRecentTransactions: true,
      showTotalBalance: true,
    };
    if (prefsStr) {
      try {
        const parsed = JSON.parse(prefsStr);
        if (parsed.state) prefs = { ...prefs, ...parsed.state };
      } catch (e) {}
    }

    const labels = WIDGET_LABELS[lang] || WIDGET_LABELS.id;

    if (themeMode === 'system') {
      return {
        light: (
          <DompetKuWidget
            transactions={recentTx || []}
            formattedBalance={formattedBalance}
            formattedAmounts={formattedAmounts}
            showQuickActions={prefs.showQuickActions}
            showRecentTransactions={prefs.showRecentTransactions}
            showTotalBalance={prefs.showTotalBalance}
            isDarkMode={false}
            accentColor={accentLight}
            labels={labels}
          />
        ),
        dark: (
          <DompetKuWidget
            transactions={recentTx || []}
            formattedBalance={formattedBalance}
            formattedAmounts={formattedAmounts}
            showQuickActions={prefs.showQuickActions}
            showRecentTransactions={prefs.showRecentTransactions}
            showTotalBalance={prefs.showTotalBalance}
            isDarkMode={true}
            accentColor={accentDark}
            labels={labels}
          />
        ),
      };
    }

    return (
      <DompetKuWidget
        transactions={recentTx || []}
        formattedBalance={formattedBalance}
        formattedAmounts={formattedAmounts}
        showQuickActions={prefs.showQuickActions}
        showRecentTransactions={prefs.showRecentTransactions}
        showTotalBalance={prefs.showTotalBalance}
        isDarkMode={themeMode === 'dark'}
        accentColor={themeMode === 'dark' ? accentDark : accentLight}
        labels={labels}
      />
    );
  } catch (err) {
    console.error('Widget render error:', err);
    return (
      <DompetKuWidget
        transactions={[]}
        formattedBalance="–"
        formattedAmounts={[]}
        labels={WIDGET_LABELS.id}
      />
    );
  }
}

export async function buildChatWidgetRepresentation(
  widgetHeight?: number
): Promise<WidgetRepresentation> {
  try {
    await initDb();

    const [replies, lang, accentKey, hideVal, prefsStr] = await Promise.all([
      chatMessageRepo.getRecentBotReplies(2),
      loadLanguage(),
      loadAccentKey(),
      AsyncStorage.getItem(HIDE_BALANCE_KEY),
      AsyncStorage.getItem(WIDGET_PREFS_KEY),
    ]);
    const accentLight = ACCENT_PRESETS[accentKey].light.primary;
    const accentDark = ACCENT_PRESETS[accentKey].dark.primary;

    const isHidden = hideVal === 'true';
    const isCompact = typeof widgetHeight === 'number' && widgetHeight > 0 && widgetHeight < 105;
    const recentReplies = replies.map((r) => r.text.replace(/\s*\n+\s*/g, ' · ').trim());
    const labels = CHAT_WIDGET_LABELS[lang] || CHAT_WIDGET_LABELS.id;

    let chatTheme: WidgetThemeMode = 'system';
    if (prefsStr) {
      try {
        const parsed = JSON.parse(prefsStr);
        const savedTheme = parsed?.state?.chatWidgetTheme;
        if (savedTheme === 'system' || savedTheme === 'light' || savedTheme === 'dark') {
          chatTheme = savedTheme;
        }
      } catch (e) {}
    }

    if (chatTheme === 'system') {
      return {
        light: (
          <DompetKuChatWidget
            recentReplies={recentReplies}
            isHidden={isHidden}
            isCompact={isCompact}
            isDarkMode={false}
            accentColor={accentLight}
            labels={labels}
          />
        ),
        dark: (
          <DompetKuChatWidget
            recentReplies={recentReplies}
            isHidden={isHidden}
            isCompact={isCompact}
            isDarkMode={true}
            accentColor={accentDark}
            labels={labels}
          />
        ),
      };
    }

    return (
      <DompetKuChatWidget
        recentReplies={recentReplies}
        isHidden={isHidden}
        isCompact={isCompact}
        isDarkMode={chatTheme === 'dark'}
        accentColor={chatTheme === 'dark' ? accentDark : accentLight}
        labels={labels}
      />
    );
  } catch (err) {
    console.error('Chat widget render error:', err);
    return (
      <DompetKuChatWidget
        recentReplies={[]}
        labels={CHAT_WIDGET_LABELS.id}
      />
    );
  }
}

const WIDGET_DEBOUNCE_MS = 400;
let mainWidgetTimer: ReturnType<typeof setTimeout> | null = null;
let chatWidgetTimer: ReturnType<typeof setTimeout> | null = null;

export function refreshMainWidget(): void {
  if (Platform.OS !== 'android') return;
  if (mainWidgetTimer) clearTimeout(mainWidgetTimer);
  mainWidgetTimer = setTimeout(() => {
    mainWidgetTimer = null;
    requestWidgetUpdate({
      widgetName: 'DompetKuWidget',
      renderWidget: () => buildMainWidgetRepresentation(),
    }).catch(() => {});
  }, WIDGET_DEBOUNCE_MS);
}

export function refreshChatWidget(): void {
  if (Platform.OS !== 'android') return;
  if (chatWidgetTimer) clearTimeout(chatWidgetTimer);
  chatWidgetTimer = setTimeout(() => {
    chatWidgetTimer = null;
    requestWidgetUpdate({
      widgetName: 'DompetKuChatWidget',
      renderWidget: (info) => buildChatWidgetRepresentation(info.height),
    }).catch(() => {});
  }, WIDGET_DEBOUNCE_MS);
}

export function refreshQuickChatWidget(): void {
  if (Platform.OS !== 'android') return;
  requestWidgetUpdate({
    widgetName: 'DompetKuQuickChatWidget',
    renderWidget: () => buildQuickChatWidgetRepresentation(),
  }).catch(() => {});
}

export function refreshAllWidgets(): void {
  refreshMainWidget();
  refreshChatWidget();
  refreshQuickChatWidget();
}

export async function buildQuickChatWidgetRepresentation(): Promise<WidgetRepresentation> {
  const [lang, accentKey] = await Promise.all([loadLanguage(), loadAccentKey()]);
  const label = lang === 'en' ? 'Quick Chat' : 'Chat Cepat';
  return {
    light: (
      <DompetKuQuickChatWidget
        label={label}
        isDarkMode={false}
        accentColor={ACCENT_PRESETS[accentKey].light.primary}
      />
    ),
    dark: (
      <DompetKuQuickChatWidget
        label={label}
        isDarkMode={true}
        accentColor={ACCENT_PRESETS[accentKey].dark.primary}
      />
    ),
  };
}

export async function widgetTaskHandler(props: WidgetTaskHandlerProps) {
  switch (props.widgetAction) {
    case 'WIDGET_ADDED':
    case 'WIDGET_UPDATE':
    case 'WIDGET_RESIZED': {
      if (props.widgetInfo.widgetName === 'DompetKuQuickChatWidget') {
        const widget = await buildQuickChatWidgetRepresentation();
        props.renderWidget(widget);
      } else if (props.widgetInfo.widgetName === 'DompetKuChatWidget') {
        const widget = await buildChatWidgetRepresentation(props.widgetInfo.height);
        props.renderWidget(widget);
      } else {
        const widget = await buildMainWidgetRepresentation();
        props.renderWidget(widget);
      }
      break;
    }

    case 'WIDGET_DELETED':
      break;

    case 'WIDGET_CLICK':
      if (props.clickAction === 'OPEN_QUICK_CHAT') {
        const quickChat = NativeModules.QuickChat;
        if (quickChat?.openQuickChat) {
          quickChat.openQuickChat().catch(() => {
            Linking.openURL('dompetkufk://chat?autofocus=1');
          });
        } else {
          Linking.openURL('dompetkufk://chat?autofocus=1');
        }
      } else if (props.clickAction === 'OPEN_CHAT') {
        Linking.openURL('dompetkufk://chat?autofocus=1');
      } else if (props.clickAction === 'OPEN_INCOME') {
        Linking.openURL('dompetkufk://add-transaction?type=income');
      } else if (props.clickAction === 'OPEN_EXPENSE') {
        Linking.openURL('dompetkufk://add-transaction?type=expense');
      } else if (props.clickAction === 'OPEN_TRANSFER') {
        Linking.openURL('dompetkufk://transfer');
      } else if (props.clickAction === 'OPEN_APP') {
        Linking.openURL('dompetkufk://dashboard');
      }
      break;

    default:
      break;
  }
}
