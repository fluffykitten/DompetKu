import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Account, Category, RawNotificationPayload, SyncProvider } from '../types';
import { fetchAll } from '../database/db';
import { pendingTransactionRepo } from '../database/repositories/pendingTransactionRepo';
import { merchantRuleRepo } from '../database/repositories/merchantRuleRepo';
import {
  PROVIDER_LIST,
  SUPPORTED_PROVIDERS,
  parseNotification,
} from '../utils/notificationParser';

const STORAGE_KEY = '@dompetku_auto_sync_config';
const EVENT_NAME = 'DompetKuNotificationReceived';

export interface AutoSyncConfig {
  enabled: boolean;
  enabledProviders: Record<SyncProvider, boolean>;
  accountMap: Record<SyncProvider, number | null>;
}

const DEFAULT_CONFIG: AutoSyncConfig = {
  enabled: false,
  enabledProviders: {
    gopay: true,
    shopeepay: true,
    livin: true,
    jago: true,
  },
  accountMap: {
    gopay: null,
    shopeepay: null,
    livin: null,
    jago: null,
  },
};

interface NativeNotificationSyncInterface {
  isPermissionGranted(): Promise<boolean>;
  openNotificationAccessSettings(): Promise<boolean>;
  setSyncConfig(enabled: boolean, allowedPackages: string[]): Promise<boolean>;
  getSyncConfig(): Promise<{ enabled: boolean; allowedPackages: string[] }>;
  drainPendingNotifications(): Promise<string>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const getNativeModule = (): NativeNotificationSyncInterface | null => {
  if (Platform.OS !== 'android') return null;
  return (NativeModules.NotificationSync as NativeNotificationSyncInterface | undefined) ?? null;
};

export const isNativeSyncAvailable = (): boolean => getNativeModule() !== null;

export const isNotificationPermissionGranted = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native) return false;
  try {
    return await native.isPermissionGranted();
  } catch {
    return false;
  }
};

export const openNotificationAccessSettings = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native) return false;
  try {
    return await native.openNotificationAccessSettings();
  } catch {
    return false;
  }
};

const getAllowedPackagesFromConfig = (config: AutoSyncConfig): string[] => {
  const packages: string[] = [];
  for (const meta of PROVIDER_LIST) {
    if (config.enabledProviders[meta.id]) {
      packages.push(...meta.packages);
    }
  }
  return packages;
};

const pushConfigToNative = async (config: AutoSyncConfig): Promise<void> => {
  const native = getNativeModule();
  if (!native) return;
  try {
    const allowedPackages = getAllowedPackagesFromConfig(config);
    await native.setSyncConfig(config.enabled, allowedPackages);
  } catch (e) {
    console.warn('Failed to push auto-sync config to native:', e);
  }
};

export const loadAutoSyncConfig = async (): Promise<AutoSyncConfig> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG, enabledProviders: { ...DEFAULT_CONFIG.enabledProviders }, accountMap: { ...DEFAULT_CONFIG.accountMap } };
    const parsed = JSON.parse(raw) as Partial<AutoSyncConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      enabledProviders: {
        ...DEFAULT_CONFIG.enabledProviders,
        ...(parsed.enabledProviders || {}),
      },
      accountMap: {
        ...DEFAULT_CONFIG.accountMap,
        ...(parsed.accountMap || {}),
      },
    };
  } catch {
    return { ...DEFAULT_CONFIG, enabledProviders: { ...DEFAULT_CONFIG.enabledProviders }, accountMap: { ...DEFAULT_CONFIG.accountMap } };
  }
};

export const saveAutoSyncConfig = async (config: AutoSyncConfig): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  await pushConfigToNative(config);
};

export const autoResolveAccountMap = (
  accounts: Account[],
  currentMap: Record<SyncProvider, number | null>
): Record<SyncProvider, number | null> => {
  const next: Record<SyncProvider, number | null> = { ...currentMap };
  for (const meta of PROVIDER_LIST) {
    if (next[meta.id] !== null && accounts.some((a) => a.id === next[meta.id])) {
      continue;
    }
    const matched = accounts.find((acc) => {
      const nameLower = acc.name.toLowerCase();
      return meta.accountMatchKeywords.some((kw) => nameLower.includes(kw));
    });
    next[meta.id] = matched ? matched.id : null;
  }
  return next;
};

const resolveCategoryId = (
  categories: Category[],
  type: 'income' | 'expense',
  suggestedName: string
): number | null => {
  const ofType = categories.filter((c) => c.type === type);
  if (ofType.length === 0) return null;

  const exact = ofType.find((c) => c.name.toLowerCase() === suggestedName.toLowerCase());
  if (exact) return exact.id;

  const fallback = ofType.find((c) => {
    const lower = c.name.toLowerCase();
    return lower === 'lainnya' || lower === 'other' || lower === 'others';
  });
  return fallback ? fallback.id : ofType[0].id;
};

export const processRawNotifications = async (
  rawItems: RawNotificationPayload[]
): Promise<number> => {
  if (!rawItems.length) return 0;

  const [config, accounts, categories] = await Promise.all([
    loadAutoSyncConfig(),
    fetchAll<Account>('SELECT * FROM accounts'),
    fetchAll<Category>('SELECT * FROM categories'),
  ]);

  const resolvedMap = autoResolveAccountMap(accounts, config.accountMap);
  let insertedCount = 0;

  for (const raw of rawItems) {
    try {
      const parsed = parseNotification(raw);
      if (!parsed) continue;

      const suggestedAccountId =
        resolvedMap[parsed.source_app] ??
        accounts.find((a) => a.is_default === 1)?.id ??
        accounts[0]?.id ??
        null;

      const learnedCategoryId = await merchantRuleRepo.getCategoryForMerchant(
        parsed.merchant,
        parsed.type
      );

      const suggestedCategoryId =
        learnedCategoryId ??
        resolveCategoryId(categories, parsed.type, parsed.suggestedCategoryName);

      const inserted = await pendingTransactionRepo.insertIfNotExists({
        notif_hash: parsed.notif_hash,
        source_app: parsed.source_app,
        package_name: parsed.package_name,
        type: parsed.type,
        amount: parsed.amount,
        merchant: parsed.merchant,
        raw_title: parsed.raw_title,
        raw_text: parsed.raw_text,
        suggested_account_id: suggestedAccountId,
        suggested_category_id: suggestedCategoryId,
        date: parsed.date,
      });

      if (inserted) insertedCount += 1;
    } catch (itemErr) {
      console.warn('Skipping failed notification item:', itemErr);
    }
  }

  return insertedCount;
};

let isSyncing = false;
let resyncRequested = false;
let hasSyncedConfigToNative = false;
let cachedEmitter: NativeEventEmitter | null = null;

const ensureNativeConfigSynced = async (): Promise<void> => {
  if (hasSyncedConfigToNative) return;
  const native = getNativeModule();
  if (!native) return;
  hasSyncedConfigToNative = true;
  try {
    const cfg = await loadAutoSyncConfig();
    await pushConfigToNative(cfg);
  } catch (e) {
    hasSyncedConfigToNative = false;
    console.warn('Failed to sync initial auto-sync config to native:', e);
  }
};

export const syncPendingNotifications = async (): Promise<number> => {
  const native = getNativeModule();
  if (!native) return 0;

  if (isSyncing) {
    resyncRequested = true;
    return 0;
  }

  isSyncing = true;
  let totalInserted = 0;
  try {
    await ensureNativeConfigSynced();
    do {
      resyncRequested = false;
      const rawJson = await native.drainPendingNotifications();
      if (!rawJson || rawJson === '[]') continue;
      const rawItems = JSON.parse(rawJson) as RawNotificationPayload[];
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        totalInserted += await processRawNotifications(rawItems);
      }
    } while (resyncRequested);
    return totalInserted;
  } catch (e) {
    console.warn('Error syncing pending notifications:', e);
    return totalInserted;
  } finally {
    isSyncing = false;
  }
};

export const simulateNotification = async (
  payload: Omit<RawNotificationPayload, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: number;
  }
): Promise<{ parsed: boolean; inserted: boolean }> => {
  const fullPayload: RawNotificationPayload = {
    id: payload.id || `sim_${payload.packageName}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    packageName: payload.packageName,
    title: payload.title,
    text: payload.text,
    timestamp: payload.timestamp || Date.now(),
  };

  const parsed = parseNotification(fullPayload);
  if (!parsed) {
    return { parsed: false, inserted: false };
  }

  const insertedCount = await processRawNotifications([fullPayload]);
  return { parsed: true, inserted: insertedCount > 0 };
};

export const subscribeToRealtimeNotifications = (
  onSynced: (insertedCount: number) => void
): (() => void) => {
  const native = getNativeModule();
  if (!native) return () => {};

  if (!cachedEmitter) {
    cachedEmitter = new NativeEventEmitter(native as any);
  }
  const sub = cachedEmitter.addListener(EVENT_NAME, async () => {
    const count = await syncPendingNotifications();
    onSynced(count);
  });

  return () => {
    sub.remove();
  };
};

export const getProviderMeta = (provider: SyncProvider) => SUPPORTED_PROVIDERS[provider];
